import { clamp } from '../core/const';
import { B, BLOCKS } from '../data/blocks';
import { Inventory } from '../game/inventory';
import type { Session } from '../game/session';
import { boxFree, moveBox, touches, type Body } from '../world/physics';

export interface Input {
  fwd: number; side: number;
  jump: boolean; sneak: boolean; sprint: boolean;
  attack: boolean; use: boolean;
  /** 이번 프레임에 새로 눌렀는가 */
  attackHit: boolean; useHit: boolean; pick: boolean; drop: boolean; fly: boolean;
}
export const NO_INPUT: Input = {
  fwd: 0, side: 0, jump: false, sneak: false, sprint: false, attack: false, use: false,
  attackHit: false, useHit: false, pick: false, drop: false, fly: false,
};
const GRAV = 30, JUMP = 8.75;

export class Player implements Body {
  vx = 0; vy = 0; vz = 0;
  w = 0.6; h = 1.8;
  yaw = 0; pitch = 0;
  ground = false; wall = false;
  health = 20; food = 20; sat = 5; air = 15;
  flying = false; sprinting = false; sneaking = false;
  inWater = false; inLava = false; headIn = 0;
  inv = new Inventory();
  dead = false;
  /** 계단을 오를 때 시야가 튀지 않게 남겨두는 높이 */
  stepOff = 0;
  /** 걸음 위상(화면 흔들림)과 그 세기 */
  bob = 0; bobAmt = 0;
  hurtT = 0; hurtDir = 0;
  onFire = 0;
  private exhaust = 0;
  private fallTop = 0;
  private regenT = 0; private starveT = 0; private drownT = 0; private burnT = 0; private stepD = 0;

  constructor(public x: number, public y: number, public z: number) { this.fallTop = y; }

  get eye(): number { return this.y + (this.sneaking && !this.flying ? 1.42 : 1.62) - this.stepOff; }
  teleport(x: number, y: number, z: number): void {
    this.x = x; this.y = y; this.z = z;
    this.vx = this.vy = this.vz = 0;
    this.fallTop = y;
    this.stepOff = 0;
  }
  tire(n: number): void { this.exhaust += n; }

  update(s: Session, dt: number, i: Input): void {
    const w = s.world;
    const creative = s.mode === 'creative';
    this.inWater = touches(w, this, (id, y, m) => id === B.WATER && this.y + 0.1 < y + (m >= 8 || m === 0 ? 0.9 : (8 - m) / 9));
    this.inLava = touches(w, this, (id) => id === B.LAVA);
    this.headIn = w.get(Math.floor(this.x), Math.floor(this.eye), Math.floor(this.z));
    const ladder = w.get(Math.floor(this.x), Math.floor(this.y + 0.1), Math.floor(this.z)) === B.LADDER;
    if (i.fly && creative) this.flying = !this.flying;
    if (!creative) this.flying = false;
    this.sneaking = i.sneak && !this.flying;
    const moving = i.fwd !== 0 || i.side !== 0;
    if (i.sprint && i.fwd > 0 && !this.sneaking && (this.food > 6 || creative)) this.sprinting = true;
    if (i.fwd <= 0 || this.sneaking || (this.wall && !this.flying) || (this.food <= 6 && !creative)) this.sprinting = false;

    let speed = this.sneaking ? 1.35 : this.sprinting ? 5.75 : 4.35;
    if (this.flying) speed = this.sprinting ? 21 : 10.5;
    else if (this.inLava) speed *= 0.35;
    else if (this.inWater) speed *= this.sprinting ? 0.75 : 0.55;
    if (s.interact.busy) speed *= 0.4;
    const len = Math.hypot(i.fwd, i.side) || 1;
    const sin = Math.sin(this.yaw), cos = Math.cos(this.yaw);
    const tx = ((-sin * i.fwd + cos * i.side) / len) * speed, tz = ((-cos * i.fwd - sin * i.side) / len) * speed;
    const under = w.get(Math.floor(this.x), Math.floor(this.y - 0.1), Math.floor(this.z));
    const grip = this.flying ? 7 : this.inWater || this.inLava ? 5 : this.ground ? (under === B.ICE ? 1.4 : 14) : moving ? 3.2 : 0.8;
    const k = 1 - Math.exp(-grip * dt);
    this.vx += (tx - this.vx) * k;
    this.vz += (tz - this.vz) * k;

    if (this.flying) {
      const ty = ((i.jump ? 1 : 0) - (i.sneak ? 1 : 0)) * (this.sprinting ? 13 : 8.5);
      this.vy += (ty - this.vy) * (1 - Math.exp(-10 * dt));
    } else if (this.inWater || this.inLava) {
      const sink = this.inLava ? -1.6 : -2.6;
      const ty = i.jump ? 3.6 : i.sneak ? -4.5 : sink;
      this.vy += (ty - this.vy) * (1 - Math.exp(-(this.inLava ? 3 : 4) * dt));
      if (i.jump && this.wall && moving) this.vy = 6.2;
    } else if (ladder) {
      this.vy = i.jump || (this.wall && moving) ? 3 : i.sneak ? 0 : Math.max(this.vy - GRAV * dt, -3);
    } else {
      this.vy = Math.max(this.vy - GRAV * dt, -60);
      if (i.jump && this.ground) {
        this.vy = JUMP;
        if (this.sprinting) {
          this.vx += -sin * 1.6;
          this.vz += -cos * 1.6;
        }
        this.tire(this.sprinting ? 0.2 : 0.05);
      }
    }

    let dx = this.vx * dt, dz = this.vz * dt;
    if (this.sneaking && this.ground) {
      // 웅크리면 모서리에서 떨어지지 않는다
      const safe = (a: number, b: number): boolean => !boxFree(w, this.x + a, this.y - 0.6, this.z + b, this.w, 0.55);
      for (let n = 0; n < 20 && dx && !safe(dx, 0); n++) dx = Math.abs(dx) < 0.02 ? 0 : dx - Math.sign(dx) * 0.02;
      for (let n = 0; n < 20 && dz && !safe(0, dz); n++) dz = Math.abs(dz) < 0.02 ? 0 : dz - Math.sign(dz) * 0.02;
      if (dx && dz && !safe(dx, dz)) dz = 0;
      if (dx !== this.vx * dt) this.vx = 0;
      if (dz !== this.vz * dt) this.vz = 0;
    }
    const wasGround = this.ground, y0 = this.y, x0 = this.x, z0 = this.z;
    moveBox(w, this, dx, this.vy * dt, dz, this.flying ? 0 : 0.6);
    if (wasGround && this.ground && this.y > y0 + 0.01) this.stepOff += this.y - y0;
    this.stepOff *= Math.exp(-14 * dt);
    if (this.flying && this.ground && i.sneak) this.flying = false;

    const d = Math.hypot(this.x - x0, this.z - z0);
    const walk = this.ground && !this.flying;
    this.bobAmt += ((walk && moving ? Math.min(1, d / dt / 4.35) : 0) - this.bobAmt) * (1 - Math.exp(-10 * dt));
    this.bob += d * 1.55;
    if (d > 0) this.tire((this.sprinting ? 0.1 : this.inWater ? 0.015 : 0) * d);
    if (walk && !this.sneaking && (this.stepD += d) > 2.1) {
      this.stepD = 0;
      if (under) s.hooks.sound('step_' + BLOCKS[under].sound, this.x, this.y, this.z, 0.35);
    }

    // 떨어진 높이
    if (this.flying || this.inWater || ladder || this.inLava) this.fallTop = this.y;
    else if (this.ground) {
      const fell = this.fallTop - this.y;
      this.fallTop = this.y;
      if (fell > 1.2 && under) s.hooks.sound('step_' + BLOCKS[under].sound, this.x, this.y, this.z, 0.7);
      const dmg = Math.floor(fell - 3 + 0.01);
      if (dmg > 0) {
        this.hurt(s, dmg, 'fall');
        if (under === B.FARMLAND) s.untill(Math.floor(this.x), Math.floor(this.y - 0.1), Math.floor(this.z));
      }
    } else this.fallTop = Math.max(this.fallTop, this.y);
    if (this.y < -20) this.hurt(s, 100, 'void');
    this.hurtT = Math.max(0, this.hurtT - dt);
    if (!creative) this.vitals(s, dt);
    else this.onFire = 0;
  }

  private vitals(s: Session, dt: number): void {
    const every = (key: 'regenT' | 'starveT' | 'drownT' | 'burnT', gap: number, on: boolean, f: () => void): void => {
      this[key] = on ? this[key] + dt : 0;
      if (this[key] >= gap) {
        this[key] = 0;
        f();
      }
    };
    if (this.headIn === B.WATER) this.air = Math.max(0, this.air - dt);
    else this.air = Math.min(15, this.air + dt * 6);
    every('drownT', 1, this.air <= 0, () => this.hurt(s, 2, 'drown'));
    if (this.inLava) this.onFire = 6;
    if (this.inWater) this.onFire = 0;
    if (this.onFire > 0) this.onFire -= dt;
    every('burnT', this.inLava ? 0.5 : 1, this.onFire > 0, () => this.hurt(s, this.inLava ? 4 : 1, this.inLava ? 'lava' : 'fire'));
    if (touches(s.world, this, (id) => id === B.CACTUS, 0.05)) this.hurt(s, 1, 'cactus');
    const head = s.world.get(Math.floor(this.x), Math.floor(this.y + 1.5), Math.floor(this.z));
    if (BLOCKS[head].opaque) this.hurt(s, 1, 'wall');

    while (this.exhaust >= 4) {
      this.exhaust -= 4;
      if (this.sat > 0) this.sat = Math.max(0, this.sat - 1);
      else if (s.difficulty > 0) this.food = Math.max(0, this.food - 1);
    }
    const quick = this.food >= 20 && this.sat > 0;
    every('regenT', s.difficulty === 0 ? 1 : quick ? 1 : 3.5, this.health < 20 && (this.food >= 18 || s.difficulty === 0), () => {
      this.health = Math.min(20, this.health + 1);
      this.tire(quick ? 4 : 5);
    });
    every('starveT', 4, this.food <= 0 && this.health > (s.difficulty > 1 ? 0 : 1), () => this.hurt(s, 1, 'hunger'));
  }

  /** 맞았으면 true */
  hurt(s: Session, dmg: number, cause: string, fx?: number, fz?: number): boolean {
    if (this.dead || (s.mode === 'creative' && cause !== 'void')) return false;
    if (this.hurtT > 0 && cause !== 'void') return false;
    const armored = ['mob', 'arrow', 'explosion', 'cactus', 'lava', 'fire'].includes(cause.split(':')[0]);
    if (armored) {
      const p = this.inv.armorPoints;
      if (p) {
        dmg = Math.max(0.5, dmg * (1 - p * 0.04));
        if (this.inv.wearArmor(1)) s.hooks.sound('break_tool');
      }
    }
    this.health = Math.max(0, this.health - dmg);
    this.hurtT = 0.5;
    if (fx !== undefined && fz !== undefined) {
      const dx = this.x - fx, dz = this.z - fz, l = Math.hypot(dx, dz) || 1;
      this.vx += (dx / l) * 7;
      this.vz += (dz / l) * 7;
      if (this.ground) this.vy = 5;
      this.hurtDir = Math.atan2(-dx, -dz) - this.yaw;
    } else this.hurtDir = 0;
    this.tire(0.1);
    s.hooks.sound(cause === 'fall' ? 'fall' : 'hurt');
    if (this.health <= 0) s.die(cause);
    return true;
  }
  eat(hunger: number, sat: number): void {
    this.food = clamp(this.food + hunger, 0, 20);
    this.sat = clamp(this.sat + sat, 0, this.food);
  }
  save(): object {
    const { x, y, z, yaw, pitch, health, food, sat, air, flying, inv } = this;
    return { x, y, z, yaw, pitch, health, food, sat, air, flying, slots: inv.slots, armor: inv.armor, sel: inv.sel };
  }
  load(d: Record<string, never>): void {
    const { slots, armor, sel, ...rest } = d as unknown as { slots: Inventory['slots']; armor: Inventory['armor']; sel: number };
    Object.assign(this, rest);
    this.inv.slots = slots;
    this.inv.armor = armor;
    this.inv.sel = sel;
    this.fallTop = this.y;
  }
}
