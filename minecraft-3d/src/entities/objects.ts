import { B, BLOCKS } from '../data/blocks';
import { I, type Stack } from '../data/items';
import type { Session } from '../game/session';
import { moveBox, touches } from '../world/physics';
import { raycast, rayBox } from '../world/raycast';
import { Entity, yawTo } from './entity';
import type { Mob } from './mobs';

export class Drop extends Entity {
  readonly kind = 'drop';
  wait = 0.5;
  constructor(x: number, y: number, z: number, public stack: Stack) {
    super(x, y, z, 0.25, 0.25);
    this.vx = (Math.random() - 0.5) * 2.4;
    this.vy = 2.5 + Math.random();
    this.vz = (Math.random() - 0.5) * 2.4;
    this.yaw = Math.random() * 6;
  }
  update(s: Session, dt: number): void {
    this.age += dt;
    if (this.age > 300) this.dead = true;
    const inWater = touches(s.world, this, (id) => id === B.WATER);
    if (touches(s.world, this, (id) => id === B.LAVA)) {
      this.dead = true;
      s.hooks.sound('fizz', this.x, this.y, this.z, 0.4);
      return;
    }
    this.vy += (inWater ? 5 : -22) * dt;
    if (inWater) this.vy = Math.min(this.vy, 0.8);
    const f = Math.exp(-(this.ground ? 8 : inWater ? 2 : 0.6) * dt);
    this.vx *= f;
    this.vz *= f;
    const p = s.player;
    if (this.age > this.wait && !p.dead) {
      const dx = p.x - this.x, dy = p.y + 0.9 - this.y, dz = p.z - this.z, d = Math.hypot(dx, dy, dz);
      if (d < 2.2 && s.canHold(this.stack)) {
        const a = Math.min(1, dt * 14);
        this.vx += ((dx / d) * 8 - this.vx) * a;
        this.vy += ((dy / d) * 8 - this.vy) * a;
        this.vz += ((dz / d) * 8 - this.vz) * a;
        if (d < 1.1) {
          const left = p.inv.add(this.stack);
          if (left < this.stack.count) s.hooks.sound('pop', this.x, this.y, this.z, 0.5);
          if (left) this.stack.count = left;
          else this.dead = true;
          return;
        }
      }
    }
    moveBox(s.world, this, this.vx * dt, this.vy * dt, this.vz * dt);
  }
}

export class Falling extends Entity {
  readonly kind = 'falling';
  constructor(x: number, y: number, z: number, readonly block: number) { super(x, y, z, 0.98, 0.98); }
  update(s: Session, dt: number): void {
    this.age += dt;
    this.vy = Math.max(this.vy - 26 * dt, -40);
    moveBox(s.world, this, 0, this.vy * dt, 0);
    if (!this.ground && this.age < 20) return;
    this.dead = true;
    const x = Math.floor(this.x), y = Math.floor(this.y + 0.1), z = Math.floor(this.z);
    const at = BLOCKS[s.world.get(x, y, z)];
    if (this.ground && !at.solid && y >= 0) {
      if (at.id && at.shape !== 'liquid') s.breakBlock(x, y, z, 0, true);
      s.world.set(x, y, z, this.block);
      s.hooks.sound('place_' + BLOCKS[this.block].sound, x, y, z, 0.5);
    } else s.drop(this.x, this.y, this.z, { id: this.block, count: 1 });
  }
}

export class Tnt extends Entity {
  readonly kind = 'tnt';
  constructor(x: number, y: number, z: number, public fuse = 4) {
    super(x, y, z, 0.98, 0.98);
    this.vy = 4;
  }
  update(s: Session, dt: number): void {
    this.age += dt;
    this.vy -= 26 * dt;
    if (this.ground) this.vx = this.vz = 0;
    moveBox(s.world, this, this.vx * dt, this.vy * dt, this.vz * dt);
    if (this.age > this.fuse) {
      this.dead = true;
      s.explode(this.x, this.y + 0.5, this.z, 4);
    }
  }
}

/** 화살, 달걀, 눈덩이 */
export class Arrow extends Entity {
  readonly kind: 'arrow' | 'thrown';
  pitch = 0;
  stuck = false;
  constructor(x: number, y: number, z: number, vx: number, vy: number, vz: number, readonly dmg: number, readonly owner: Mob | null, readonly item: number = I.ARROW) {
    super(x, y, z, 0.2, 0.2);
    this.kind = item === I.ARROW ? 'arrow' : 'thrown';
    this.vx = vx; this.vy = vy; this.vz = vz;
    this.aim();
  }
  private aim(): void {
    this.yaw = yawTo(this.vx, this.vz);
    this.pitch = Math.atan2(this.vy, Math.hypot(this.vx, this.vz));
  }
  update(s: Session, dt: number): void {
    this.age += dt;
    if (this.stuck) {
      if (this.age > 60 || !BLOCKS[s.world.get(Math.floor(this.x + this.vx), Math.floor(this.y + this.vy), Math.floor(this.z + this.vz))].solid) this.dead = true;
      const p = s.player;
      if (!this.owner && this.age > 0.5 && Math.hypot(p.x - this.x, p.y + 0.9 - this.y, p.z - this.z) < 1.5) {
        if (s.mode === 'creative' || !p.inv.add({ id: I.ARROW, count: 1 })) {
          this.dead = true;
          s.hooks.sound('pop', this.x, this.y, this.z, 0.4);
        }
      }
      return;
    }
    if (this.age > 20 || !s.world.loaded(this.x, this.z)) { this.dead = true; return; }
    this.vy -= 18 * dt;
    const v = Math.hypot(this.vx, this.vy, this.vz), dx = this.vx / v, dy = this.vy / v, dz = this.vz / v, len = v * dt;
    const hit = raycast(s.world, this.x, this.y, this.z, dx, dy, dz, len);
    const solid = hit && BLOCKS[hit.id].solid ? hit : null;
    const max = solid ? solid.t : len;
    const test = (b: { x: number; y: number; z: number; w: number; h: number }): boolean => {
      const r = b.w / 2 + 0.12;
      const h = rayBox(this.x, this.y, this.z, dx, dy, dz, b.x - r, b.y - 0.1, b.z - r, b.x + r, b.y + b.h + 0.1, b.z + r);
      return !!h && h[0] <= max;
    };
    if (this.owner && test(s.player)) {
      if (s.player.hurt(s, this.dmg, 'arrow', this.x - dx * 5, this.z - dz * 5)) this.dead = true;
      if (this.dead) return;
    }
    for (const m of s.mobs) if (m !== this.owner && !m.dead && test(m)) {
      m.hurt(s, this.dmg, this.x - dx * 5, this.z - dz * 5, 0.8, !this.owner);
      s.hooks.sound('arrow_hit', this.x, this.y, this.z);
      this.end(s);
      return;
    }
    if (solid) {
      if (this.kind === 'thrown') return this.end(s);
      this.x = solid.px - dx * 0.05; this.y = solid.py - dy * 0.05; this.z = solid.pz - dz * 0.05;
      this.vx = dx * 0.2; this.vy = dy * 0.2; this.vz = dz * 0.2;
      this.stuck = true;
      this.age = 0;
      s.hooks.sound('arrow_hit', this.x, this.y, this.z);
      return;
    }
    this.x += dx * len; this.y += dy * len; this.z += dz * len;
    this.aim();
  }
  private end(s: Session): void {
    this.dead = true;
    if (this.kind === 'thrown') {
      s.hooks.burst(this.item === I.EGG ? B.SAND : B.SNOW, this.x, this.y, this.z, 6);
      if (this.item === I.EGG && Math.random() < 0.125) s.spawnMob('chicken', this.x, this.y, this.z, true);
    }
  }
}
