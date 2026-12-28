import { B, BLOCKS, LIQUID } from '../data/blocks';
import { I, type Stack } from '../data/items';
import type { Session } from '../game/session';
import { moveBox, touches } from '../world/physics';
import { raycast } from '../world/raycast';
import { Entity, wrap, yawTo } from './entity';
import { Arrow } from './objects';

export type MobType = 'pig' | 'cow' | 'sheep' | 'chicken' | 'zombie' | 'skeleton' | 'creeper' | 'spider';
interface MobDef {
  name: string; w: number; h: number; hp: number; speed: number; hostile: boolean; dmg: number;
  drops: (r: () => number, m: Mob) => Stack[];
  /** 좋아하는 먹이 */
  likes?: number;
}
const some = (id: number, a: number, b: number) => (r: () => number): Stack[] => {
  const count = a + Math.floor(r() * (b - a + 1));
  return count ? [{ id, count }] : [];
};
export const MOBS: Record<MobType, MobDef> = {
  pig: { name: '돼지', w: 0.9, h: 0.9, hp: 10, speed: 1.4, hostile: false, dmg: 0, drops: some(I.PORK, 1, 3), likes: I.APPLE },
  cow: { name: '소', w: 0.9, h: 1.4, hp: 10, speed: 1.2, hostile: false, dmg: 0, drops: (r) => [...some(I.BEEF, 1, 3)(r), ...some(I.LEATHER, 0, 2)(r)], likes: I.WHEAT },
  sheep: { name: '양', w: 0.9, h: 1.3, hp: 8, speed: 1.3, hostile: false, dmg: 0, drops: (r, m) => [...some(I.MUTTON, 1, 2)(r), ...(m.sheared ? [] : [{ id: B.WOOL as number, count: 1 }])], likes: I.WHEAT },
  chicken: { name: '닭', w: 0.4, h: 0.7, hp: 4, speed: 1.2, hostile: false, dmg: 0, drops: (r) => [...some(I.CHICKEN, 1, 1)(r), ...some(I.FEATHER, 0, 2)(r)], likes: I.SEEDS },
  zombie: { name: '좀비', w: 0.6, h: 1.9, hp: 20, speed: 2.7, hostile: true, dmg: 3, drops: (r) => [...some(I.ROTTEN, 0, 2)(r), ...(r() < 0.03 ? [{ id: I.IRON, count: 1 }] : [])] },
  skeleton: { name: '스켈레톤', w: 0.6, h: 1.9, hp: 20, speed: 2.7, hostile: true, dmg: 3, drops: (r) => [...some(I.BONE, 0, 2)(r), ...some(I.ARROW, 0, 2)(r)] },
  creeper: { name: '크리퍼', w: 0.6, h: 1.7, hp: 20, speed: 2.6, hostile: true, dmg: 0, drops: some(I.GUNPOWDER, 0, 2) },
  spider: { name: '거미', w: 1.3, h: 0.85, hp: 16, speed: 3.3, hostile: true, dmg: 2, drops: some(I.STRING, 0, 2) },
};

export class Mob extends Entity {
  readonly kind = 'mob';
  readonly def: MobDef;
  hp: number;
  hurtT = 0;
  /** 걷는 위상과 세기 (다리 움직임) */
  phase = 0; stride = 0;
  headYaw = 0; headPitch = 0;
  /** 크리퍼 도화선 0..1.5초 */
  fuse = 0;
  /** 공격 동작 0..1 */
  swing = 0;
  onFire = 0;
  sheared = false;
  /** 남은 성장 시간(초). 0이면 다 자랐다 */
  baby = 0;
  love = 0;
  private go = 0; // 걷고 싶은 속도
  private want = 0; // 가고 싶은 방향
  private think = Math.random() * 3;
  private flee = 0;
  private cool = 0; private breedCool = 0; private detour = 0; private stuck = 0; private angry = 0;
  private burnT = 0; private sayT = 4 + Math.random() * 12; private layT = 200 + Math.random() * 300; private fallTop: number; private airT = 0;

  constructor(readonly type: MobType, x: number, y: number, z: number) {
    super(x, y, z, MOBS[type].w, MOBS[type].h);
    this.def = MOBS[type];
    this.hp = this.def.hp;
    this.yaw = this.want = Math.random() * 6.28;
    this.fallTop = y;
  }
  get eye(): number { return this.y + this.h * 0.85 * this.scale; }
  get scale(): number { return this.baby > 0 ? 0.55 : 1; }

  update(s: Session, dt: number): void {
    this.age += dt;
    this.hurtT = Math.max(0, this.hurtT - dt);
    this.cool -= dt;
    this.breedCool -= dt;
    this.swing = Math.max(0, this.swing - dt * 3);
    if (this.baby > 0) this.baby = Math.max(0, this.baby - dt);
    const inWater = touches(s.world, this, (id) => id === B.WATER);
    const inLava = touches(s.world, this, (id) => id === B.LAVA);
    this.go = 0;
    if (this.def.hostile) this.hunt(s, dt);
    else this.graze(s, dt);

    if (this.detour > 0) {
      this.detour -= dt;
      this.go = Math.max(this.go, this.def.speed);
    }
    const turn = wrap(this.want - this.yaw);
    this.yaw += turn * Math.min(1, dt * 8);
    const slow = inWater ? 0.6 : 1;
    const a = 1 - Math.exp(-(this.ground || inWater ? 10 : 1.5) * dt);
    this.vx += (-Math.sin(this.want) * this.go * slow - this.vx) * a;
    this.vz += (-Math.cos(this.want) * this.go * slow - this.vz) * a;
    if (inWater || inLava) this.vy += (2.2 - this.vy) * (1 - Math.exp(-4 * dt));
    else this.vy = Math.max(this.vy - (this.type === 'chicken' && this.vy < 0 ? 6 : 28) * dt, this.type === 'chicken' ? -2.5 : -50);
    if (this.type === 'spider' && this.wall && this.go > 0) this.vy = 2.6;
    else if (this.wall && this.go > 0 && (this.ground || inWater)) this.vy = inWater ? 5 : 8.4;

    const x0 = this.x, z0 = this.z;
    moveBox(s.world, this, this.vx * dt, this.vy * dt, this.vz * dt, 0.6);
    const d = Math.hypot(this.x - x0, this.z - z0);
    this.phase += d * (this.h < 1 ? 5 : 3.2);
    this.stride += (Math.min(1, d / dt / 2) - this.stride) * Math.min(1, dt * 10);
    // 벽에 오래 막히면 옆으로 돌아간다
    this.stuck = this.go > 0.5 && d < this.go * dt * 0.25 ? this.stuck + dt : 0;
    if (this.stuck > 0.9 && this.detour <= 0) {
      this.want += (Math.random() < 0.5 ? 1 : -1) * (1 + Math.random());
      this.detour = 0.5 + Math.random() * 0.8;
      this.stuck = 0;
    }

    if (this.ground || inWater || this.type === 'chicken' || this.type === 'spider') {
      const fell = this.fallTop - this.y;
      this.fallTop = this.y;
      if (this.ground && fell > 4 && !inWater && this.type !== 'chicken') this.hurt(s, Math.floor(fell - 3));
    } else this.fallTop = Math.max(this.fallTop, this.y);
    if (this.y < -10) this.dead = true;

    if (inLava) this.onFire = 5;
    if (inWater) this.onFire = 0;
    if ((this.type === 'zombie' || this.type === 'skeleton') && s.daylight > 0.75 && s.world.sky(Math.floor(this.x), Math.floor(this.eye), Math.floor(this.z))) this.onFire = Math.max(this.onFire, 2);
    if (this.onFire > 0) {
      this.onFire -= dt;
      if ((this.burnT += dt) > 0.8) {
        this.burnT = 0;
        this.hurt(s, inLava ? 4 : 2);
      }
    }
    const headBlock = s.world.get(Math.floor(this.x), Math.floor(this.eye), Math.floor(this.z));
    if (BLOCKS[headBlock].opaque && (this.airT += dt) > 1) { this.airT = 0; this.hurt(s, 1); }
    if ((this.sayT -= dt) < 0) {
      this.sayT = 6 + Math.random() * 14;
      s.hooks.sound('say_' + this.type, this.x, this.y, this.z, 0.6);
    }
  }

  private lookAt(x: number, y: number, z: number, dt: number): void {
    const dx = x - this.x, dz = z - this.z;
    const ty = Math.max(-1.2, Math.min(1.2, wrap(yawTo(dx, dz) - this.yaw)));
    this.headYaw += (ty - this.headYaw) * Math.min(1, dt * 8);
    this.headPitch += (Math.atan2(y - this.eye, Math.hypot(dx, dz)) - this.headPitch) * Math.min(1, dt * 8);
  }
  private roam(s: Session, dt: number, speed: number): void {
    if ((this.think -= dt) < 0) {
      if (this.think < -(1.5 + (this.id % 3))) this.think = 2 + Math.random() * 5;
      else {
        if (this.think > -dt * 1.5) this.want = Math.random() * 6.28;
        this.go = speed;
        if (this.danger(s)) {
          this.go = 0;
          this.think = 0.5 + Math.random();
        }
      }
    }
    this.headYaw *= 1 - Math.min(1, dt * 3);
    this.headPitch *= 1 - Math.min(1, dt * 3);
  }
  /** 바로 앞이 낭떠러지나 액체인가 */
  private danger(s: Session): boolean {
    const x = Math.floor(this.x - Math.sin(this.want) * 1.1), z = Math.floor(this.z - Math.cos(this.want) * 1.1), y = Math.floor(this.y + 0.1);
    for (let d = 0; d < 4; d++) {
      const id = s.world.get(x, y - d, z);
      if (LIQUID[id]) return !touches(s.world, this, (i) => i === B.WATER);
      if (id === B.CACTUS) return true;
      if (BLOCKS[id].solid) return false;
    }
    return true;
  }

  private graze(s: Session, dt: number): void {
    const p = s.player;
    const d = Math.hypot(p.x - this.x, p.z - this.z);
    if (this.flee > 0) {
      this.flee -= dt;
      this.go = this.def.speed * 2.3;
      if ((this.think -= dt) < 0) {
        this.think = 0.7;
        this.want = yawTo(this.x - p.x, this.z - p.z) + (Math.random() - 0.5) * 1.6;
      }
      return;
    }
    if (this.love > 0) {
      this.love -= dt;
      const mate = s.mobs.find((m) => m !== this && m.type === this.type && m.love > 0 && !m.dead && Math.hypot(m.x - this.x, m.z - this.z) < 8);
      if (mate) {
        this.want = yawTo(mate.x - this.x, mate.z - this.z);
        this.go = this.def.speed;
        if (Math.hypot(mate.x - this.x, mate.z - this.z) < 1.4) {
          this.love = mate.love = 0;
          this.breedCool = mate.breedCool = 120;
          s.spawnMob(this.type, (this.x + mate.x) / 2, this.y, (this.z + mate.z) / 2, true);
          s.hooks.burst(-1, this.x, this.y + 1, this.z, 8);
        }
        return;
      }
    }
    if (d < 7 && p.inv.heldId === this.def.likes && !p.dead) {
      this.want = yawTo(p.x - this.x, p.z - this.z);
      if (d > 2) this.go = this.def.speed * 1.2;
      this.lookAt(p.x, p.eye, p.z, dt);
      return;
    }
    if (this.type === 'chicken' && !this.baby && (this.layT -= dt) < 0) {
      this.layT = 240 + Math.random() * 300;
      s.drop(this.x, this.y + 0.2, this.z, { id: I.EGG, count: 1 });
      s.hooks.sound('pop', this.x, this.y, this.z, 0.5);
    }
    // 양은 풀을 뜯으면 털이 다시 자란다
    if (this.sheared && this.ground && Math.random() < dt / 60) {
      const x = Math.floor(this.x), y = Math.floor(this.y - 0.1), z = Math.floor(this.z);
      if (s.world.get(x, y, z) === B.GRASS) {
        s.world.set(x, y, z, B.DIRT);
        this.sheared = false;
      }
    }
    if (d < 6 && this.think > 0) {
      this.think -= dt;
      this.lookAt(p.x, p.eye, p.z, dt);
    } else this.roam(s, dt, this.def.speed);
  }

  /** 먹이를 주었다. 받았으면 true */
  feed(s: Session): boolean {
    if (this.baby > 0) this.baby *= 0.7;
    else if (this.love <= 0 && this.breedCool <= 0) this.love = 25;
    else return false;
    s.hooks.burst(-1, this.x, this.y + this.h, this.z, 6);
    return true;
  }

  private sees(s: Session): boolean {
    const p = s.player, dx = p.x - this.x, dy = p.eye - this.eye, dz = p.z - this.z, d = Math.hypot(dx, dy, dz);
    const h = raycast(s.world, this.x, this.eye, this.z, dx / d, dy / d, dz / d, d);
    return !h || !BLOCKS[h.id].solid;
  }

  private hunt(s: Session, dt: number): void {
    const p = s.player;
    const dx = p.x - this.x, dy = p.y - this.y, dz = p.z - this.z, d = Math.hypot(dx, dz), d3 = Math.hypot(dx, dy, dz);
    const calm = p.dead || s.mode === 'creative' || s.difficulty === 0 ||
      (this.type === 'spider' && this.angry <= 0 && s.lightAt(this.x, this.y, this.z) > 11);
    if (!calm && d3 < 18 && (this.angry > 0 || d3 < 4 || this.sees(s))) this.angry = 6;
    if (calm || (this.angry -= dt) <= 0 || d3 > 40) {
      this.fuse = Math.max(0, this.fuse - dt * 2);
      return this.roam(s, dt, this.def.speed * 0.4);
    }
    this.lookAt(p.x, p.eye, p.z, dt);
    if (this.detour <= 0) this.want = yawTo(dx, dz);
    this.go = this.def.speed;
    const touch = d < this.w / 2 + 0.95 && dy < this.h + 0.2 && dy > -2;
    if (this.type === 'spider' && d > 2 && d < 5 && this.ground && this.cool < 0.5 && Math.random() < dt * 1.5) {
      this.vy = 6;
      this.vx = (dx / d) * 7;
      this.vz = (dz / d) * 7;
    }
    switch (this.type) {
      case 'skeleton': {
        const see = this.sees(s);
        if (see && d < 12) this.go = d < 5 ? -this.def.speed * 0.7 : 0;
        if (see && d3 < 16) {
          this.swing = Math.max(this.swing, 0.5);
          if (this.cool < 0) {
            this.cool = s.difficulty > 1 ? 1.4 : 2;
            const v = 24, t = d3 / v, sp = 0.06;
            const ay = p.eye - 0.3 - this.eye + 9 * t * t;
            const n = Math.hypot(dx, ay, dz), j = (): number => (Math.random() - 0.5) * sp * 2;
            s.entities.push(new Arrow(this.x, this.eye, this.z, (dx / n + j()) * v, (ay / n + j()) * v, (dz / n + j()) * v, this.def.dmg * s.hurtScale, this));
            s.hooks.sound('bow', this.x, this.y, this.z);
          }
        }
        break;
      }
      case 'creeper':
        if (d3 < (this.fuse > 0 ? 6 : 2.8) && this.sees(s)) {
          if (this.fuse === 0) s.hooks.sound('fuse', this.x, this.y, this.z);
          this.fuse += dt;
          this.go = 0;
          if (this.fuse > 1.5) {
            this.dead = true;
            s.explode(this.x, this.y + 0.6, this.z, 3);
          }
        } else this.fuse = Math.max(0, this.fuse - dt);
        break;
      default:
        if (touch && this.cool < 0) {
          this.cool = 1.1;
          this.swing = 1;
          p.hurt(s, this.def.dmg * s.hurtScale, 'mob:' + this.type, this.x, this.z);
        }
        if (d < 0.7) this.go = 0;
    }
  }

  hurt(s: Session, dmg: number, fx?: number, fz?: number, knock = 1, byPlayer = false): boolean {
    if (this.dead || this.hurtT > 0.15) return false;
    this.hp -= dmg;
    this.hurtT = 0.45;
    if (fx !== undefined && fz !== undefined) {
      const dx = this.x - fx, dz = this.z - fz, l = Math.hypot(dx, dz) || 1;
      this.vx = (dx / l) * 6.5 * knock;
      this.vz = (dz / l) * 6.5 * knock;
      this.vy = Math.max(this.vy, 4.6);
      this.ground = false;
      if (!this.def.hostile) {
        this.flee = 5;
        this.think = 0;
      }
    }
    if (byPlayer) this.angry = 20;
    if (this.hp <= 0) {
      this.dead = true;
      s.hooks.sound('die_' + this.type, this.x, this.y, this.z);
      s.hooks.burst(-2, this.x, this.y + this.h / 2, this.z, 12);
      if (this.baby <= 0) for (const d of this.def.drops(Math.random, this)) {
        const cooked = this.onFire > 0 ? COOKED[d.id] : 0;
        s.drop(this.x, this.y + 0.4, this.z, { id: cooked || d.id, count: d.count });
      }
      if (byPlayer && this.def.hostile) s.kills++;
    } else s.hooks.sound('hurt_' + this.type, this.x, this.y, this.z);
    return true;
  }
  save(): object {
    const { type, x, y, z, hp, sheared, baby, yaw } = this;
    return { type, x, y, z, hp, sheared, baby, yaw };
  }
}
const COOKED: Record<number, number> = { [I.PORK]: I.COOKED_PORK, [I.BEEF]: I.COOKED_BEEF, [I.MUTTON]: I.COOKED_MUTTON, [I.CHICKEN]: I.COOKED_CHICKEN };

/** 이 자리에 몬스터가 생길 수 있는가 */
export function darkSpot(s: Session, x: number, y: number, z: number): boolean {
  const w = s.world;
  if (y < 2 || !BLOCKS[w.get(x, y - 1, z)].opaque || w.get(x, y - 1, z) === B.BEDROCK) return false;
  if (BLOCKS[w.get(x, y, z)].solid || BLOCKS[w.get(x, y + 1, z)].solid || LIQUID[w.get(x, y, z)]) return false;
  return s.lightAt(x, y, z) <= 6;
}
