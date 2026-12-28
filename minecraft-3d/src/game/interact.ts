import { DIRS } from '../core/const';
import { B, BLOCKS, canStandOn, isLeaves, LIQUID, OPAQUE } from '../data/blocks';
import { attackDamage, breakTime, I, ITEMS, SPAWN_EGGS } from '../data/items';
import { dirOf, lookVec } from '../entities/entity';
import type { Mob, MobType } from '../entities/mobs';
import { Arrow, Tnt } from '../entities/objects';
import type { Input } from '../entities/player';
import { raycast, rayBox, type Hit } from '../world/raycast';
import { collisionBoxes, fenceConn } from '../world/shapes';
import { Menu } from './container';
import type { Session } from './session';

const SLAB_FULL: Record<number, number> = { [B.PLANK_SLAB]: B.PLANKS, [B.COBBLE_SLAB]: B.COBBLE, [B.STONE_SLAB]: B.STONE_BRICKS };

/** 플레이어가 보고, 캐고, 놓고, 쓰는 일 */
export class Interact {
  target: Hit | null = null;
  mob: Mob | null = null;
  /** 캐는 중인 칸과 진행도 0..1 */
  mining: { x: number; y: number; z: number; p: number } | null = null;
  /** 손 휘두르기 1→0 */
  swing = 0;
  /** 먹는 중 0..1 */
  eating = 0;
  /** 활 당기기 0..1 */
  draw = 0;
  private hitCool = 0; private digCool = 0; private useCool = 0; private digSound = 0;

  constructor(private s: Session) {}
  get busy(): boolean { return this.eating > 0 || this.draw > 0; }
  /** 창을 열거나 멈출 때 하던 동작을 거둔다 */
  reset(): void { this.mining = null; this.eating = 0; this.draw = 0; }

  update(dt: number, i: Input): void {
    const s = this.s, p = s.player;
    this.swing = Math.max(0, this.swing - dt * 4);
    this.hitCool -= dt;
    this.digCool -= dt;
    this.useCool -= dt;
    this.look();
    if (i.pick) this.pick();
    if (i.drop && p.inv.held) {
      s.toss({ ...p.inv.held, count: 1 });
      p.inv.useHeld();
    }
    if (i.attackHit) this.attack();
    if (i.attack && !this.mob) this.mine(dt);
    else this.mining = null;
    this.use(dt, i);
  }

  private look(): void {
    const s = this.s, p = s.player, far = s.mode === 'creative' ? 5.5 : 4.6;
    const [dx, dy, dz] = lookVec(p.yaw, p.pitch);
    const bucket = p.inv.heldId === I.BUCKET;
    this.target = raycast(s.world, p.x, p.eye, p.z, dx, dy, dz, far, bucket);
    let best = Math.min(far - 1, this.target?.t ?? 99);
    this.mob = null;
    for (const m of s.mobs) {
      if (m.dead || Math.abs(m.x - p.x) > 6 || Math.abs(m.z - p.z) > 6) continue;
      const r = (m.w / 2) * m.scale + 0.08;
      const h = rayBox(p.x, p.eye, p.z, dx, dy, dz, m.x - r, m.y, m.z - r, m.x + r, m.y + m.h * m.scale + 0.1, m.z + r);
      if (h && h[0] < best) {
        best = h[0];
        this.mob = m;
      }
    }
  }

  private attack(): void {
    const s = this.s, p = s.player;
    this.swing = 1;
    if (!this.mob) {
      if (!this.target) s.hooks.sound('swing', undefined, undefined, undefined, 0.3);
      return;
    }
    if (this.hitCool > 0) return;
    this.hitCool = 0.3;
    const crit = p.vy < -0.5 && !p.ground && !p.inWater && !p.flying;
    const dmg = attackDamage(p.inv.heldId) * (crit ? 1.5 : 1);
    if (this.mob.hurt(s, dmg, p.x, p.z, p.sprinting ? 1.5 : 1, true)) {
      if (crit) s.hooks.burst(-4, this.mob.x, this.mob.y + this.mob.h * 0.7, this.mob.z, 6);
      p.tire(0.1);
      if (s.mode !== 'creative' && ITEMS[p.inv.heldId]?.tool && p.inv.wearHeld()) s.hooks.sound('break_tool');
    }
  }

  private mine(dt: number): void {
    const s = this.s, p = s.player, t = this.target;
    if (!t || LIQUID[t.id]) { this.mining = null; return; }
    const b = BLOCKS[t.id];
    this.swing = this.swing <= 0.05 ? 1 : this.swing;
    if (s.mode === 'creative') {
      if (this.digCool > 0 || b.hard < 0) return;
      this.digCool = 0.22;
      s.breakBlock(t.x, t.y, t.z, 0, false);
      return;
    }
    let m = this.mining;
    if (!m || m.x !== t.x || m.y !== t.y || m.z !== t.z) m = this.mining = { x: t.x, y: t.y, z: t.z, p: 0 };
    if (b.hard < 0 || this.digCool > 0) return;
    if ((this.digSound -= dt) <= 0) {
      this.digSound = 0.24;
      s.hooks.sound('dig_' + b.sound, t.px, t.py, t.pz, 0.5);
      s.hooks.burst(t.id, t.px + t.nx * 0.06, t.py + t.ny * 0.06, t.pz + t.nz * 0.06, 3);
    }
    let time = breakTime(t.id, p.inv.heldId);
    if (p.headIn === B.WATER) time *= 4;
    if (!p.ground && !p.inWater) time *= 2.5;
    m.p += time > 0 ? dt / time : 1;
    if (m.p < 1) return;
    this.mining = null;
    this.digCool = time > 0.05 ? 0.12 : 0.18;
    s.breakBlock(t.x, t.y, t.z, p.inv.heldId, true);
    p.tire(0.01);
    if (b.hard > 0 && ITEMS[p.inv.heldId]?.durability && p.inv.heldId !== I.BOW && p.inv.wearHeld()) s.hooks.sound('break_tool');
  }

  private pick(): void {
    const t = this.target, inv = this.s.player.inv;
    // 양동이를 들면 물도 조준되지만, 물은 들 수 있는 물건이 아니다
    if (!t || LIQUID[t.id]) return;
    const id = t.id === B.FURNACE_LIT ? B.FURNACE : t.id === B.WHEAT ? I.SEEDS : t.id === B.FARMLAND ? B.DIRT : t.id;
    const hot = inv.slots.findIndex((k, i) => i < 9 && k?.id === id);
    if (hot >= 0) inv.sel = hot;
    else if (this.s.mode === 'creative') {
      const free = inv.slots.findIndex((k, i) => i < 9 && !k);
      if (free >= 0) inv.sel = free;
      inv.slots[inv.sel] = { id, count: 1 };
    } else {
      const k = inv.slots.findIndex((q) => q?.id === id);
      if (k >= 0) [inv.slots[k], inv.slots[inv.sel]] = [inv.slots[inv.sel], inv.slots[k]];
    }
  }

  private spend(): void { if (this.s.mode !== 'creative') this.s.player.inv.useHeld(); }
  private wear(): void { if (this.s.mode !== 'creative' && this.s.player.inv.wearHeld()) this.s.hooks.sound('break_tool'); }
  private give(id: number): void {
    const s = this.s;
    if (s.mode === 'creative') return;
    s.player.inv.useHeld();
    if (!s.player.inv.held) s.player.inv.slots[s.player.inv.sel] = { id, count: 1 };
    else if (s.player.inv.add({ id, count: 1 })) s.toss({ id, count: 1 });
  }

  private use(dt: number, i: Input): void {
    const s = this.s, p = s.player, inv = p.inv, id = inv.heldId, it = ITEMS[id];
    // 활은 놓을 때 나간다
    if (id === I.BOW && (i.use || this.draw > 0)) {
      const ammo = s.mode === 'creative' || inv.count([I.ARROW]) > 0;
      if (i.use && ammo) {
        this.draw = Math.min(1, this.draw + dt / 0.9);
        return;
      }
      if (this.draw > 0.15) {
        const [dx, dy, dz] = lookVec(p.yaw, p.pitch), v = 12 + this.draw * 26;
        s.entities.push(new Arrow(p.x + dx * 0.3, p.eye - 0.08, p.z + dz * 0.3, dx * v, dy * v, dz * v, 2 + this.draw * 7, null));
        s.hooks.sound('bow');
        if (s.mode !== 'creative') inv.take([I.ARROW]);
        this.wear();
      }
      this.draw = 0;
      return;
    }
    this.draw = 0;
    if (!i.use) { this.eating = 0; this.useCool = Math.min(this.useCool, 0); return; }

    const canEat = it?.food && (p.food < 20 || id === I.GOLD_APPLE) && s.mode !== 'creative';
    if (this.eating > 0 && canEat) return this.eat(dt);
    if (this.useCool > 0 && !i.useHit) return;
    this.useCool = 0.22;
    if (i.useHit && this.mob && this.useMob(this.mob)) { this.swing = 1; return; }
    const t = this.target;
    if (t && !this.mob) {
      if (i.useHit && !(p.sneaking && id) && this.open(t)) { this.swing = 1; return; }
      if (id && this.apply(t, id)) { this.swing = 1; return; }
    }
    if (canEat) return this.eat(dt);
    if (!i.useHit || !it) return;
    if (id === I.SNOWBALL || id === I.EGG) {
      const [dx, dy, dz] = lookVec(p.yaw, p.pitch);
      s.entities.push(new Arrow(p.x + dx * 0.3, p.eye - 0.1, p.z + dz * 0.3, dx * 20, dy * 20 + 1, dz * 20, 0.5, null, id));
      s.hooks.sound('swing');
      this.spend();
      this.swing = 1;
    } else if (it.armor) {
      const k = it.armor.slot, old = inv.armor[k];
      inv.armor[k] = inv.held;
      inv.slots[inv.sel] = old;
      s.hooks.sound('equip');
    }
  }

  private eat(dt: number): void {
    const s = this.s, p = s.player, f = ITEMS[p.inv.heldId].food!;
    const before = Math.floor(this.eating * 6);
    this.eating += dt / 1.5;
    if (Math.floor(this.eating * 6) !== before) s.hooks.sound('eat', undefined, undefined, undefined, 0.6);
    if (this.eating < 1) return;
    this.eating = 0;
    this.useCool = 0.3;
    p.eat(f.hunger, f.sat);
    if (p.inv.heldId === I.GOLD_APPLE) p.health = 20;
    if (f.poison && Math.random() < f.poison) {
      p.tire(24);
      s.hooks.toast('배탈이 났습니다. 배가 더 빨리 꺼집니다');
    }
    s.hooks.sound('burp');
    this.spend();
  }

  private useMob(m: Mob): boolean {
    const s = this.s, id = s.player.inv.heldId;
    if (id === m.def.likes && !m.def.hostile) {
      if (!m.feed(s)) return false;
      this.spend();
      s.hooks.sound('eat', m.x, m.y, m.z);
      return true;
    }
    if (id === I.SHEARS && m.type === 'sheep' && !m.sheared && !m.baby) {
      m.sheared = true;
      s.drop(m.x, m.y + 1, m.z, { id: B.WOOL, count: 1 + Math.floor(Math.random() * 3) });
      s.hooks.sound('shear', m.x, m.y, m.z);
      this.wear();
      return true;
    }
    return false;
  }

  /** 오른쪽 버튼으로 여는 블록 */
  private open(t: Hit): boolean {
    const s = this.s, w = s.world, { x, y, z, meta } = t;
    switch (t.id) {
      case B.TABLE: s.hooks.open(new Menu('table', s.player.inv)); return true;
      case B.FURNACE: case B.FURNACE_LIT: s.hooks.open(new Menu('furnace', s.player.inv, s.furnaceAt(x, y, z))); return true;
      case B.CHEST:
        s.hooks.sound('chest', x, y, z);
        s.hooks.open(new Menu('chest', s.player.inv, s.chestAt(x, y, z)));
        return true;
      case B.DOOR: {
        const o = meta & 8 ? y - 1 : y + 1;
        w.set(x, y, z, B.DOOR, meta ^ 4);
        if (w.get(x, o, z) === B.DOOR) w.set(x, o, z, B.DOOR, w.meta(x, o, z) ^ 4);
        s.hooks.sound('door', x, y, z);
        return true;
      }
      case B.BED: {
        const d = DIRS[meta & 3];
        s.bed = meta & 4 ? [x - d[0], y, z - d[1]] : [x, y, z];
        if (!s.canSleep) s.hooks.toast('부활 지점을 정했습니다. 잠은 밤에만 잘 수 있습니다');
        else if (s.mobs.some((m) => m.def.hostile && Math.hypot(m.x - x, m.y - y, m.z - z) < 8)) s.hooks.toast('근처에 몬스터가 있어 잘 수 없습니다');
        else s.hooks.sleep();
        return true;
      }
      case B.TNT:
        if (s.player.inv.heldId !== I.FLINT_STEEL) return false;
        w.set(x, y, z, B.AIR);
        s.entities.push(new Tnt(x + 0.5, y, z + 0.5));
        s.hooks.sound('fuse', x, y, z);
        this.wear();
        return true;
      default: return false;
    }
  }

  /** 손에 든 것을 블록에 쓴다 */
  private apply(t: Hit, id: number): boolean {
    const s = this.s, w = s.world, it = ITEMS[id];
    const { x, y, z } = t;
    const free = BLOCKS[t.id].replace;
    const ax = free ? x : x + t.nx, ay = free ? y : y + t.ny, az = free ? z : z + t.nz;
    if (it.tool?.kind === 'hoe' && (t.id === B.GRASS || t.id === B.DIRT || t.id === B.SNOW_GRASS) && !BLOCKS[w.get(x, y + 1, z)].solid) {
      if (w.get(x, y + 1, z) !== B.AIR) s.breakBlock(x, y + 1, z, 0, true);
      w.set(x, y, z, B.FARMLAND);
      s.hooks.sound('place_gravel', x, y, z);
      this.wear();
      return true;
    }
    if (id === I.SEEDS) {
      if (t.id !== B.FARMLAND || w.get(x, y + 1, z) !== B.AIR) return false;
      w.set(x, y + 1, z, B.WHEAT, 0);
      s.hooks.sound('place_grass', x, y, z);
      this.spend();
      return true;
    }
    if (id === I.BONE_MEAL) {
      if (!s.fertilize(x, y, z)) return false;
      this.spend();
      return true;
    }
    if (id === I.BUCKET) {
      if (!LIQUID[t.id]) return false;
      w.set(x, y, z, B.AIR);
      s.hooks.sound('splash', x, y, z);
      this.give(t.id === B.WATER ? I.WATER_BUCKET : I.LAVA_BUCKET);
      return true;
    }
    if (id === I.WATER_BUCKET || id === I.LAVA_BUCKET) {
      const at = w.get(ax, ay, az);
      if (BLOCKS[at].solid || !w.loaded(ax, az)) return false;
      if (at !== B.AIR && !LIQUID[at]) s.breakBlock(ax, ay, az, 0, true);
      w.set(ax, ay, az, id === I.WATER_BUCKET ? B.WATER : B.LAVA);
      s.hooks.sound('splash', ax, ay, az);
      this.give(I.BUCKET);
      return true;
    }
    if (SPAWN_EGGS[id]) {
      s.spawnMob(SPAWN_EGGS[id] as MobType, ax + 0.5, ay, az + 0.5);
      this.spend();
      return true;
    }
    if (it.block !== undefined) return this.place(t, it.block, ax, ay, az);
    return false;
  }

  /** 이 모양이 플레이어나 생물과 겹치는가 */
  private blocked(id: number, meta: number, x: number, y: number, z: number): boolean {
    const s = this.s;
    const boxes = collisionBoxes(id, meta, id === B.FENCE ? fenceConn(s.world.get, x, y, z) : 0);
    return [s.player, ...s.mobs].some((e) => {
      const r = e.w / 2;
      return boxes.some((b) => e.x + r > x + b[0] / 16 + 1e-4 && e.x - r < x + b[3] / 16 - 1e-4 && e.y + e.h > y + b[1] / 16 + 1e-4 &&
        e.y < y + b[4] / 16 - 1e-4 && e.z + r > z + b[2] / 16 + 1e-4 && e.z - r < z + b[5] / 16 - 1e-4);
    });
  }

  private place(t: Hit, id: number, x: number, y: number, z: number): boolean {
    const s = this.s, w = s.world, p = s.player, b = BLOCKS[id];
    const look = dirOf(-Math.sin(p.yaw), -Math.cos(p.yaw));
    const done = (): true => {
      s.hooks.sound('place_' + b.sound, x + 0.5, y + 0.5, z + 0.5);
      this.spend();
      return true;
    };
    // 반블록 두 장은 온전한 블록이 된다
    if (SLAB_FULL[id]) {
      const onto = (X: number, Y: number, Z: number, m: number): boolean => {
        if (w.get(X, Y, Z) !== id || w.meta(X, Y, Z) !== m || this.blocked(SLAB_FULL[id], 0, X, Y, Z)) return false;
        w.set(X, Y, Z, SLAB_FULL[id]);
        return done();
      };
      if ((t.ny === 1 && onto(t.x, t.y, t.z, 0)) || (t.ny === -1 && onto(t.x, t.y, t.z, 1)) || onto(x, y, z, 0) || onto(x, y, z, 1)) return true;
    }
    if (y < 1 || y > 126 || !w.loaded(x, z)) return false;
    const at = w.get(x, y, z);
    if (!BLOCKS[at].replace || (at === id && !LIQUID[at])) return false;
    const below = w.get(x, y - 1, z);
    const upper = t.ny === -1 || (t.ny === 0 && t.py - Math.floor(t.py) > 0.5);
    let meta = 0;
    if (id === B.TORCH) {
      const wall = t.ny === 0 && OPAQUE[t.id] ? dirOf(t.nx, t.nz) + 1 : 0;
      if (wall && !(x === t.x && z === t.z)) meta = wall;
      else if (!OPAQUE[below] && below !== B.FENCE) {
        const d = DIRS.findIndex(([dx, dz]) => OPAQUE[w.get(x - dx, y, z - dz)]);
        if (d < 0) return false;
        meta = d + 1;
      }
    } else if (id === B.LADDER) {
      if (t.ny !== 0 || !OPAQUE[t.id]) return false;
      meta = dirOf(t.nx, t.nz);
    } else if (b.shape === 'slab') meta = upper ? 1 : 0;
    else if (b.shape === 'stairs') meta = look | (upper ? 4 : 0);
    else if (id === B.DOOR) {
      const up = w.get(x, y + 1, z);
      if (!OPAQUE[below] || !BLOCKS[up].replace || LIQUID[up] || this.blocked(id, look, x, y, z)) return false;
      w.set(x, y, z, id, look);
      w.set(x, y + 1, z, id, look | 8);
      return done();
    } else if (id === B.BED) {
      const [dx, dz] = DIRS[look], h = w.get(x + dx, y, z + dz);
      if (!OPAQUE[below] || !OPAQUE[w.get(x + dx, y - 1, z + dz)] || !BLOCKS[h].replace || LIQUID[h]) return false;
      if (this.blocked(id, 0, x, y, z) || this.blocked(id, 0, x + dx, y, z + dz)) return false;
      w.set(x, y, z, id, look);
      w.set(x + dx, y, z + dz, id, look | 4);
      return done();
    } else if (b.facing) meta = (look + 2) & 3;
    else if (isLeaves(id)) meta = 1; // 손으로 놓은 잎은 시들지 않는다
    else if (id === B.CACTUS && DIRS.some(([dx, dz]) => BLOCKS[w.get(x + dx, y, z + dz)].solid)) return false;
    else if (b.needsFloor && !canStandOn(id, below)) return false;
    if (b.solid && this.blocked(id, meta, x, y, z)) return false;
    w.set(x, y, z, id, meta);
    return done();
  }
}
