import { chunkKey, clamp, CS, DAY, DIRS, H, SEA, TICK } from '../core/const';
import { hash, hash01, mulberry } from '../core/rng';
import { B, BLOCKS, canStandOn, isLeaves, isLog, isSapling, LIQUID, OPAQUE } from '../data/blocks';
import { ARMOR, dropsOf, I, ITEMS, maxStack, TOOL, type Stack } from '../data/items';
import type { Entity } from '../entities/entity';
import { darkSpot, Mob, type MobType } from '../entities/mobs';
import { Drop, Falling, Tnt } from '../entities/objects';
import { Player, type Input } from '../entities/player';
import type { Chunk } from '../world/chunk';
import { Fluids } from '../world/fluids';
import { Biome, Generator, treeBlocks, type TreeKind } from '../world/generator';
import { boxFree, touches } from '../world/physics';
import { raycast } from '../world/raycast';
import { World } from '../world/world';
import type { Menu } from './container';
import { ChestBox, Furnace, type Tile } from './furnace';
import { GOALS } from './goals';
import { Interact } from './interact';
import { same, type Slot } from './inventory';
import { Stream, type Runner } from './stream';

export type Mode = 'survival' | 'creative';
export interface Hooks {
  sound(name: string, x?: number, y?: number, z?: number, vol?: number): void;
  /** 입자. id가 0 이상이면 그 블록 조각, -1 하트, -2 연기, -3 폭발, -4 불꽃 */
  burst(id: number, x: number, y: number, z: number, n: number): void;
  open(menu: Menu): void;
  toast(text: string): void;
  died(cause: string): void;
  goal(title: string): void;
  sleep(): void;
}
export const QUIET: Hooks = { sound() {}, burst() {}, open() {}, toast() {}, died() {}, goal() {}, sleep() {} };

interface TileSave { x: number; y: number; z: number; kind: Tile['kind']; slots: Slot[]; burn?: number; burnMax?: number; cook?: number }
export interface WorldSave {
  time: number; player: object; spawn: [number, number, number]; bed: [number, number, number] | null;
  tiles: TileSave[]; mobs: object[]; drops: { x: number; y: number; z: number; stack: Stack }[]; packs: number[]; goals: string[]; kills: number;
  /** 다 퍼지지 않은 액체, 공중에 뜬 모래와 불붙은 TNT. 예전 저장에는 없다 */
  fluids?: number[]; loose?: { x: number; y: number; z: number; block: number; fuse?: number }[];
}
export interface SessionOpts { seed: number; mode: Mode; difficulty: number; runner: Runner; hooks?: Hooks; save?: WorldSave | null; chunks?: Map<number, Uint8Array> }

const posKey = (x: number, y: number, z: number): string => `${x},${y},${z}`;
const SPREAD_R = 4;

export class Session {
  readonly world: World;
  readonly gen: Generator;
  readonly fluids: Fluids;
  readonly stream: Stream;
  readonly player: Player;
  readonly interact: Interact;
  mode: Mode;
  difficulty: number;
  hooks: Hooks;
  entities: Entity[] = [];
  tiles = new Map<string, Tile>();
  /** 흐른 시간(초). 하루는 DAY초 */
  time = DAY * 0.04;
  spawn: [number, number, number];
  bed: [number, number, number] | null = null;
  kills = 0;
  goals = new Set<string>();
  viewRadius = 8;
  /** 처음 자리 잡기 전이면 true */
  private settling = true;
  /** 부활했지만 아직 안전한 자리를 고르지 못했다 */
  private arriving = false;
  private packs = new Set<number>();
  private spawners = new Map<number, [number, number, number][]>();
  private checks: number[] = [];
  private decay: { x: number; y: number; z: number; t: number }[] = [];
  private acc = 0;
  private ticks = 0;
  private rnd = Math.random;

  constructor(o: SessionOpts) {
    this.world = new World(o.seed);
    this.gen = new Generator(o.seed);
    this.mode = o.mode;
    this.difficulty = o.difficulty;
    this.hooks = o.hooks ?? QUIET;
    this.fluids = new Fluids(this.world,
      (x, y, z) => { this.hooks.sound('fizz', x, y, z, 0.5); this.hooks.burst(-2, x + 0.5, y + 1, z + 0.5, 6); },
      (x, y, z, id, meta) => this.spill(x, y, z, id, meta, 0));
    this.stream = new Stream(this.world, o.runner, o.chunks ?? new Map());
    this.stream.onLoad = (c) => this.loaded(c);
    this.stream.onUnload = (c) => { this.spawners.delete(chunkKey(c.cx, c.cz)); };
    this.interact = new Interact(this);
    this.world.onChange = (x, y, z, old, now) => this.changed(x, y, z, old, now);
    if (o.save) {
      const s = o.save;
      this.spawn = s.spawn;
      this.player = new Player(0, 0, 0);
      this.player.load(s.player as never);
      this.restore(s);
      this.settling = false;
    } else {
      this.spawn = this.findSpawn();
      this.player = new Player(...this.spawn);
    }
  }

  // ---------- 시간과 빛 ----------
  get day(): number { return (this.time % DAY) / DAY; }
  get dayCount(): number { return Math.floor(this.time / DAY) + 1; }
  /** 하늘빛이 몇 배로 들어오는가. 한낮 1, 한밤 0.2 */
  get daylight(): number { return clamp(Math.sin(this.day * Math.PI * 2) * 2.4 + 0.55, 0.2, 1); }
  get hurtScale(): number { return this.difficulty > 1 ? 1.5 : 1; }
  lightAt(x: number, y: number, z: number): number {
    const l = this.world.light(Math.floor(x), Math.floor(y), Math.floor(z));
    return Math.max(Math.round((l >> 4) * this.daylight), l & 15);
  }
  get mobs(): Mob[] { return this.entities.filter((e): e is Mob => e.kind === 'mob'); }
  /** 플레이어 둘레 땅이 준비됐는가 */
  get ready(): boolean { return !this.settling && !this.arriving && this.world.surrounded(Math.floor(this.player.x) >> 4, Math.floor(this.player.z) >> 4); }

  // ---------- 한 프레임 ----------
  update(dt: number, input: Input): void {
    const p = this.player;
    this.stream.update(p.x, p.z, this.viewRadius);
    if (this.settling) this.settle();
    if (this.arriving) this.arrive();
    if (!this.ready) return;
    dt = Math.min(dt, 0.25);
    const n = Math.max(1, Math.ceil(dt / 0.05));
    for (let k = 0; k < n; k++) {
      const i = k ? { ...input, attackHit: false, useHit: false, pick: false, drop: false, fly: false } : input;
      this.step(dt / n, i);
    }
  }
  private step(dt: number, i: Input): void {
    this.time += dt;
    if (!this.player.dead) {
      this.player.update(this, dt, i);
      if (!this.player.dead) this.interact.update(dt, i);
    }
    for (const e of [...this.entities]) if (!e.dead && this.world.loaded(e.x, e.z)) e.update(this, dt);
    this.entities = this.entities.filter((e) => !e.dead);
    this.acc += dt;
    while (this.acc >= TICK) {
      this.acc -= TICK;
      this.tick();
    }
  }
  private tick(): void {
    this.ticks++;
    this.fluids.tick();
    this.support();
    this.randomTicks();
    for (const [k, t] of this.tiles) if (t.kind === 'furnace') this.runFurnace(k, t);
    if (this.decay.length && this.ticks % 4 === 0) this.runDecay();
    if (this.ticks % 10 === 0) {
      this.spawnHostile();
      this.despawn();
      this.checkGoals();
    }
    if (this.ticks % 20 === 0) this.mergeDrops();
  }

  // ---------- 시작 위치 ----------
  private findSpawn(): [number, number, number] {
    for (let r = 0; r < 60; r++) for (let k = 0; k < Math.max(1, r * 4); k++) {
      const a = (k / Math.max(1, r * 4)) * Math.PI * 2;
      const x = Math.round(Math.cos(a) * r * 28), z = Math.round(Math.sin(a) * r * 28), h = this.gen.height(x, z);
      const b = this.gen.biome(x, z, h);
      if (h > SEA + 1 && h < SEA + 18 && (b === Biome.PLAINS || b === Biome.FOREST || b === Biome.BIRCH)) return [x + 0.5, h + 1, z + 0.5];
    }
    return [0.5, H - 10, 0.5];
  }
  private settle(): void {
    const p = this.player;
    if (!this.world.surrounded(Math.floor(p.x) >> 4, Math.floor(p.z) >> 4)) return;
    p.teleport(...(this.standable(p.x, p.z, true) ?? this.standable(p.x, p.z, false)!));
    // 벽이 아니라 트인 쪽을 보고 시작한다
    const open = this.openness(p.x, p.y, p.z);
    p.yaw = (open.indexOf(Math.max(...open)) * Math.PI) / 4;
    this.spawn = [p.x, p.y, p.z];
    this.settling = false;
  }
  /** 눈높이에서 여덟 방향으로 몇 칸이나 트여 있는가 (yaw 0부터 45도씩) */
  private openness(x: number, y: number, z: number): number[] {
    return Array.from({ length: 8 }, (_, i) => {
      const a = (i * Math.PI) / 4;
      return raycast(this.world, x, y + 1.6, z, -Math.sin(a), 0, -Math.cos(a), 20, false)?.t ?? 20;
    });
  }
  /** 하늘이 보이는 곳 중 (x,z)에서 가장 가까운 설 자리. roomy면 구덩이나 나무 틈은 건너뛴다 */
  private standable(x: number, z: number, roomy: boolean): [number, number, number] | null {
    for (let r = 0; r < 14; r++) for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) {
      if (Math.max(Math.abs(a), Math.abs(b)) !== r) continue;
      const X = Math.floor(x) + a, Z = Math.floor(z) + b;
      if (!this.world.loaded(X, Z)) continue;
      let y = H - 2;
      while (y > 1 && !BLOCKS[this.world.get(X, y, Z)].solid && !LIQUID[this.world.get(X, y, Z)]) y--;
      const g = this.world.get(X, y, Z);
      if (LIQUID[g] || isLeaves(g) || g === B.CACTUS || isLog(g)) continue;
      if (roomy && this.openness(X + 0.5, y + 1, Z + 0.5).filter((t) => t > 5).length < 6) continue;
      return [X + 0.5, y + 1, Z + 0.5];
    }
    if (roomy) return null;
    // 둘레가 온통 물이나 나무면 그 자리의 가장 높은 곳에 선다
    let y = H - 2;
    while (y > 1 && this.world.get(Math.floor(x), y, Math.floor(z)) === B.AIR) y--;
    return [x, y + 1, z];
  }

  // ---------- 블록 규칙 ----------
  private changed(x: number, y: number, z: number, old: number, now: number): void {
    this.fluids.wake(x, y, z);
    this.checks.push(x, y, z);
    if (old === B.SPAWNER) for (const l of this.spawners.values()) {
      const i = l.findIndex((s) => s[0] === x && s[1] === y && s[2] === z);
      if (i >= 0) l.splice(i, 1);
    }
    if (now === B.SPAWNER) this.noteSpawner(x, y, z);
    if (isLog(old) && !isLog(now)) for (let a = -4; a <= 4; a++) for (let b = -4; b <= 4; b++) for (let c = -2; c <= 5; c++)
      if (isLeaves(this.world.get(x + a, y + c, z + b)) && !this.world.meta(x + a, y + c, z + b)) this.decay.push({ x: x + a, y: y + c, z: z + b, t: this.ticks + 20 + this.rnd() * 160 });
  }
  /** 바뀐 칸 둘레에서 받침을 잃은 블록을 무너뜨린다 */
  private support(): void {
    if (!this.checks.length) return;
    const q = this.checks;
    this.checks = [];
    for (let i = 0; i < q.length; i += 3) {
      const [x, y, z] = [q[i], q[i + 1], q[i + 2]];
      this.check(x, y, z);
      this.check(x, y + 1, z);
      this.check(x, y - 1, z);
      for (const [dx, dz] of DIRS) this.check(x + dx, y, z + dz);
    }
  }
  private check(x: number, y: number, z: number): void {
    const w = this.world, id = w.get(x, y, z);
    if (id === B.AIR || y <= 0) return;
    const b = BLOCKS[id], below = w.get(x, y - 1, z), m = w.meta(x, y, z);
    if (b.falls) {
      if (!BLOCKS[below].solid && w.loaded(x, z)) {
        w.set(x, y, z, B.AIR);
        this.entities.push(new Falling(x + 0.5, y, z + 0.5, id));
      }
      return;
    }
    let ok = true;
    if (id === B.TORCH || id === B.LADDER) {
      const d = id === B.LADDER ? DIRS[m & 3] : m ? DIRS[m - 1] : null;
      ok = d ? OPAQUE[w.get(x - d[0], y, z - d[1])] === 1 : OPAQUE[below] === 1 || below === B.FENCE;
    } else if (id === B.DOOR) {
      const up = (m & 8) !== 0;
      ok = up ? below === B.DOOR : w.get(x, y + 1, z) === B.DOOR && OPAQUE[below] === 1;
      if (!ok) {
        w.set(x, y, z, B.AIR);
        if (!up) this.drop(x + 0.5, y + 0.3, z + 0.5, { id: B.DOOR, count: 1 });
        return;
      }
    } else if (id === B.BED) {
      const d = DIRS[m & 3], s = m & 4 ? -1 : 1;
      if (w.loaded(x + d[0] * s, z + d[1] * s) && w.get(x + d[0] * s, y, z + d[1] * s) !== B.BED) {
        w.set(x, y, z, B.AIR);
        return;
      }
    } else if (id === B.CACTUS) ok = canStandOn(id, below) && !DIRS.some(([dx, dz]) => BLOCKS[w.get(x + dx, y, z + dz)].solid);
    else if (b.needsFloor) ok = canStandOn(id, below);
    else if (id === B.FARMLAND && OPAQUE[w.get(x, y + 1, z)]) this.untill(x, y, z);
    if (!ok) this.breakBlock(x, y, z, 0, true);
  }

  /** 밭을 흙으로 되돌린다. 밭은 한 칸보다 낮아서, 위에 선 몸을 올려 주지 않으면 땅에 박힌다 */
  untill(x: number, y: number, z: number): void {
    this.world.set(x, y, z, B.DIRT);
    for (const e of [this.player, ...this.entities]) {
      const r = 0.5 + e.w / 2;
      if (e.y > y + 0.9 && e.y < y + 1 && Math.abs(e.x - x - 0.5) < r && Math.abs(e.z - z - 0.5) < r) e.y = y + 1;
    }
  }
  /** 블록이 사라지며 나오는 것들을 떨어뜨린다 */
  private spill(x: number, y: number, z: number, id: number, meta: number, held: number): void {
    for (const s of dropsOf(id, meta, held, this.rnd)) this.drop(x + 0.5, y + 0.3, z + 0.5, s);
  }
  /** 블록을 부순다. drops가 false면 아이템이 안 나온다(크리에이티브) */
  breakBlock(x: number, y: number, z: number, held: number, drops: boolean): void {
    const w = this.world, id = w.get(x, y, z), m = w.meta(x, y, z);
    if (id === B.AIR || LIQUID[id] || BLOCKS[id].hard < 0) return;
    const t = id === B.CHEST ? this.chestAt(x, y, z) : this.tiles.get(posKey(x, y, z));
    this.hooks.sound('break_' + BLOCKS[id].sound, x + 0.5, y + 0.5, z + 0.5);
    this.hooks.burst(id, x + 0.5, y + 0.5, z + 0.5, 22);
    this.tiles.delete(posKey(x, y, z));
    if (id === B.DOOR) {
      const o = m & 8 ? y - 1 : y + 1;
      w.set(x, y, z, B.AIR);
      if (w.get(x, o, z) === B.DOOR) w.set(x, o, z, B.AIR);
    } else if (id === B.BED) {
      const d = DIRS[m & 3], s = m & 4 ? -1 : 1;
      w.set(x, y, z, B.AIR);
      if (w.get(x + d[0] * s, y, z + d[1] * s) === B.BED) w.set(x + d[0] * s, y, z + d[1] * s, B.AIR);
    } else w.set(x, y, z, id === B.ICE && drops && BLOCKS[w.get(x, y - 1, z)].id !== B.AIR ? B.WATER : B.AIR);
    if (drops) this.spill(x, y, z, id, m, held);
    this.dumpTile(t, x, y, z);
  }
  /** 상자나 화로의 내용물을 쏟는다. 창이 열려 있어도 복제되지 않게 칸을 비운다 */
  private dumpTile(t: Tile | undefined, x: number, y: number, z: number): void {
    if (!t) return;
    for (const s of t.slots) if (s) this.drop(x + 0.5, y + 0.4, z + 0.5, s);
    t.slots.fill(null);
  }
  hasTile(t: Tile): boolean {
    for (const v of this.tiles.values()) if (v === t) return true;
    return false;
  }
  drop(x: number, y: number, z: number, s: Stack): Drop {
    const d = new Drop(x, y, z, { ...s });
    this.entities.push(d);
    return d;
  }
  /** 바라보는 쪽으로 던진다 */
  toss(s: Stack): void {
    const p = this.player, d = this.drop(p.x, p.eye - 0.3, p.z, s);
    const c = Math.cos(p.pitch);
    d.vx = -Math.sin(p.yaw) * c * 6;
    d.vy = Math.sin(p.pitch) * 6 + 1.5;
    d.vz = -Math.cos(p.yaw) * c * 6;
    d.wait = 1.6;
  }
  canHold(s: Stack): boolean { return this.player.inv.slots.some((t) => !t || (same(t, s) && t.count < maxStack(s.id))); }

  // ---------- 상자와 화로 ----------
  chestAt(x: number, y: number, z: number): ChestBox {
    const k = posKey(x, y, z);
    let t = this.tiles.get(k);
    if (t?.kind !== 'chest') this.tiles.set(k, (t = new ChestBox()));
    const m = this.world.meta(x, y, z);
    if (m & 8) {
      this.world.set(x, y, z, B.CHEST, m & 3);
      this.loot(t, x, y, z);
    }
    return t;
  }
  private loot(t: ChestBox, x: number, y: number, z: number): void {
    const r = mulberry(hash(this.world.seed, x, y, z));
    const table: [number, number, number][] = [[I.BREAD, 1, 3], [I.IRON, 1, 5], [I.GOLD, 1, 4], [I.COAL, 3, 10], [I.STRING, 2, 6], [I.GUNPOWDER, 2, 6], [I.ARROW, 4, 14], [I.APPLE, 1, 4], [I.BONE, 2, 6], [B.TORCH, 4, 12], [I.SEEDS, 2, 6], [I.PAPER_BOOK, 1, 3], [B.SAPLING, 1, 3], [I.BUCKET, 1, 1]];
    for (let n = 0; n < 7; n++) {
      const [id, a, b] = table[Math.floor(r() * table.length)];
      t.slots[Math.floor(r() * 27)] = { id, count: a + Math.floor(r() * (b - a + 1)) };
    }
    const rare = [I.DIAMOND, I.GOLD_APPLE, ARMOR.iron[1], TOOL.iron.sword, I.BOW, ARMOR.gold[0]];
    if (r() < 0.6) t.slots[13] = { id: rare[Math.floor(r() * rare.length)], count: 1 };
  }
  furnaceAt(x: number, y: number, z: number): Furnace {
    const k = posKey(x, y, z);
    let t = this.tiles.get(k);
    if (t?.kind !== 'furnace') this.tiles.set(k, (t = new Furnace()));
    return t;
  }
  private runFurnace(k: string, t: Furnace): void {
    t.tick(TICK);
    const [x, y, z] = k.split(',').map(Number);
    if (!this.world.loaded(x, z)) return;
    const id = this.world.get(x, y, z);
    if (id !== B.FURNACE && id !== B.FURNACE_LIT) return;
    if (t.lit !== (id === B.FURNACE_LIT)) this.world.set(x, y, z, t.lit ? B.FURNACE_LIT : B.FURNACE, this.world.meta(x, y, z));
    if (t.lit && this.rnd() < 0.02) this.hooks.burst(-2, x + 0.5, y + 1, z + 0.5, 2);
  }

  // ---------- 자연 ----------
  private randomTicks(): void {
    const w = this.world, pcx = Math.floor(this.player.x) >> 4, pcz = Math.floor(this.player.z) >> 4;
    for (let a = -SPREAD_R; a <= SPREAD_R; a++) for (let b = -SPREAD_R; b <= SPREAD_R; b++) {
      const c = w.chunk(pcx + a, pcz + b);
      if (!c) continue;
      for (let n = 0; n < 12; n++) {
        const x = c.cx * CS + Math.floor(this.rnd() * 16), z = c.cz * CS + Math.floor(this.rnd() * 16), y = Math.floor(this.rnd() * (c.top + 1));
        this.grow(x, y, z);
      }
    }
  }
  private grow(x: number, y: number, z: number): void {
    const w = this.world, id = w.get(x, y, z);
    if (id === B.WHEAT) {
      if (this.lightAt(x, y, z) >= 9 && w.meta(x, y, z) < 7 && this.rnd() < (w.meta(x, y - 1, z) ? 0.8 : 0.35)) w.set(x, y, z, id, w.meta(x, y, z) + 1);
    } else if (isSapling(id)) {
      if (this.lightAt(x, y, z) >= 9 && this.rnd() < 0.3) this.growTree(x, y, z);
    } else if (id === B.GRASS || id === B.SNOW_GRASS) {
      const up = w.get(x, y + 1, z);
      if (OPAQUE[up] || LIQUID[up]) w.set(x, y, z, B.DIRT);
      else if (this.lightAt(x, y + 1, z) >= 9) {
        const nx = x + Math.floor(this.rnd() * 3) - 1, ny = y + Math.floor(this.rnd() * 5) - 3, nz = z + Math.floor(this.rnd() * 3) - 1;
        const above = w.get(nx, ny + 1, nz);
        if (w.get(nx, ny, nz) === B.DIRT && !OPAQUE[above] && !LIQUID[above] && this.lightAt(nx, ny + 1, nz) >= 4) w.set(nx, ny, nz, id);
      }
    } else if (id === B.FARMLAND) {
      let wet = false;
      for (let a = -4; a <= 4 && !wet; a++) for (let b = -4; b <= 4 && !wet; b++) wet = w.get(x + a, y, z + b) === B.WATER || w.get(x + a, y + 1, z + b) === B.WATER;
      if (wet !== !!w.meta(x, y, z)) w.set(x, y, z, id, wet ? 1 : 0);
      else if (!wet && w.get(x, y + 1, z) !== B.WHEAT && this.rnd() < 0.3) this.untill(x, y, z);
    } else if (id === B.CACTUS && w.get(x, y + 1, z) === B.AIR && this.rnd() < 0.1) {
      let h = 1;
      while (w.get(x, y - h, z) === B.CACTUS) h++;
      if (h < 3) w.set(x, y + 1, z, B.CACTUS);
    }
  }
  growTree(x: number, y: number, z: number): boolean {
    const w = this.world, kind = (w.get(x, y, z) - B.SAPLING) as TreeKind;
    for (let k = 1; k < 6; k++) {
      const id = w.get(x, y + k, z);
      if (id !== B.AIR && !isLeaves(id)) return false;
    }
    if (!w.surrounded(x >> 4, z >> 4)) return false;
    w.set(x, y, z, B.AIR);
    if (w.get(x, y - 1, z) === B.GRASS) w.set(x, y - 1, z, B.DIRT);
    treeBlocks(kind, this.rnd, (dx, dy, dz, id) => {
      const cur = w.get(x + dx, y + dy, z + dz);
      if (cur === B.AIR || BLOCKS[cur].replace && !LIQUID[cur] || (isLog(id) && isLeaves(cur))) w.set(x + dx, y + dy, z + dz, id);
    });
    return true;
  }
  /** 뼛가루. 효과가 있었으면 true */
  fertilize(x: number, y: number, z: number): boolean {
    const w = this.world, id = w.get(x, y, z);
    let ok = false;
    if (id === B.WHEAT && w.meta(x, y, z) < 7) ok = w.set(x, y, z, id, Math.min(7, w.meta(x, y, z) + 2 + Math.floor(this.rnd() * 3)));
    else if (isSapling(id)) { if (this.rnd() < 0.45) this.growTree(x, y, z); ok = true; }
    else if (id === B.GRASS) {
      for (let n = 0; n < 24; n++) {
        const a = x + Math.floor(this.rnd() * 7) - 3, c = z + Math.floor(this.rnd() * 7) - 3;
        for (let d = 1; d >= -1; d--) if (w.get(a, y + d, c) === B.GRASS && w.get(a, y + d + 1, c) === B.AIR) {
          const r = this.rnd();
          w.set(a, y + d + 1, c, r < 0.8 ? B.TALL_GRASS : r < 0.9 ? B.POPPY : B.DANDELION);
          break;
        }
      }
      ok = true;
    }
    if (ok) this.hooks.burst(B.LEAVES, x + 0.5, y + 0.8, z + 0.5, 8);
    return ok;
  }
  private runDecay(): void {
    const due = this.decay.filter((d) => d.t <= this.ticks);
    if (!due.length) return;
    this.decay = this.decay.filter((d) => d.t > this.ticks);
    const w = this.world;
    for (const { x, y, z } of due) {
      const id = w.get(x, y, z);
      if (!isLeaves(id) || w.meta(x, y, z)) continue;
      // 잎을 타고 네 칸 안에 원목이 있으면 살아남는다
      const seen = new Set([posKey(x, y, z)]);
      let ring = [[x, y, z]], alive = false;
      for (let d = 0; d < 4 && !alive && ring.length; d++) {
        const nxt: number[][] = [];
        for (const [a, b, c] of ring) for (const [i, j, k] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]) {
          const p = posKey(a + i, b + j, c + k);
          if (seen.has(p)) continue;
          seen.add(p);
          const n = w.get(a + i, b + j, c + k);
          if (isLog(n)) alive = true;
          else if (isLeaves(n)) nxt.push([a + i, b + j, c + k]);
        }
        ring = nxt;
      }
      if (alive) continue;
      w.set(x, y, z, B.AIR);
      this.spill(x, y, z, id, 0, 0);
    }
  }

  // ---------- 폭발 ----------
  explode(x: number, y: number, z: number, power: number): void {
    const w = this.world;
    this.hooks.sound('explode', x, y, z, 1);
    this.hooks.burst(-3, x, y, z, 40);
    const wet = w.get(Math.floor(x), Math.floor(y), Math.floor(z)) === B.WATER;
    const R = Math.ceil(power * 1.3);
    if (!wet) for (let a = -R; a <= R; a++) for (let b = -R; b <= R; b++) for (let c = -R; c <= R; c++) {
      const X = Math.floor(x) + a, Y = Math.floor(y) + b, Z = Math.floor(z) + c, id = w.get(X, Y, Z);
      if (id === B.AIR || Y < 0 || BLOCKS[id].blastproof) continue;
      const d = Math.hypot(X + 0.5 - x, Y + 0.5 - y, Z + 0.5 - z);
      if (d > (power * (0.8 + this.rnd() * 0.5)) / (1 + Math.min(BLOCKS[id].hard, 6) * 0.1)) continue;
      if (id === B.TNT) {
        w.set(X, Y, Z, B.AIR);
        this.entities.push(new Tnt(X + 0.5, Y, Z + 0.5, 0.4 + this.rnd() * 0.8));
        continue;
      }
      const t = id === B.CHEST ? this.chestAt(X, Y, Z) : this.tiles.get(posKey(X, Y, Z));
      const m = w.meta(X, Y, Z);
      this.tiles.delete(posKey(X, Y, Z));
      w.set(X, Y, Z, B.AIR);
      // 침대와 문은 두 칸이 한 물건이다. 함께 없애야 두 번 떨어지지 않는다
      const [ox, oy, oz] = id === B.DOOR ? [0, m & 8 ? -1 : 1, 0] : id === B.BED ? [DIRS[m & 3][0] * (m & 4 ? -1 : 1), 0, DIRS[m & 3][1] * (m & 4 ? -1 : 1)] : [0, 0, 0];
      if ((ox || oy || oz) && w.get(X + ox, Y + oy, Z + oz) === id) w.set(X + ox, Y + oy, Z + oz, B.AIR);
      if (this.rnd() < 0.35) this.spill(X, Y, Z, id, m, TOOL.iron.pickaxe);
      this.dumpTile(t, X, Y, Z);
    }
    const blast = (e: { x: number; y: number; z: number; h: number }): number => {
      const dx = e.x - x, dy = e.y + e.h / 2 - y, dz = e.z - z, d = Math.hypot(dx, dy, dz);
      const reach = power * 2;
      if (d >= reach) return 0;
      const hit = d > 0.1 ? raycast(w, x, y, z, dx / d, dy / d, dz / d, d) : null;
      return (1 - d / reach) * (hit && OPAQUE[hit.id] ? 0.35 : 1);
    };
    const f = blast(this.player);
    if (f > 0) {
      this.player.hurt(this, Math.ceil(f * power * 7 * this.hurtScale), 'explosion', x, z);
      this.player.vy += f * 7;
    }
    for (const e of this.entities) {
      if (e.kind === 'mob') {
        const g = blast(e);
        if (g > 0) (e as Mob).hurt(this, Math.ceil(g * power * 7), x, z, 1 + g);
      } else if (e.kind === 'drop' && e.age > 0.1 && blast(e) > 0.4) e.dead = true;
    }
  }

  // ---------- 생물 ----------
  spawnMob(type: MobType, x: number, y: number, z: number, baby = false): Mob {
    const m = new Mob(type, x, y, z);
    if (baby) m.baby = 300;
    this.entities.push(m);
    return m;
  }
  private noteSpawner(x: number, y: number, z: number): void {
    const k = chunkKey(x >> 4, z >> 4);
    this.spawners.set(k, [...(this.spawners.get(k) ?? []), [x, y, z]]);
  }
  private loaded(c: Chunk): void {
    for (let i = c.blocks.indexOf(B.SPAWNER); i >= 0; i = c.blocks.indexOf(B.SPAWNER, i + 1)) this.noteSpawner(c.cx * 16 + (i & 15), i >> 8, c.cz * 16 + ((i >> 4) & 15));
    const k = chunkKey(c.cx, c.cz);
    const r = hash01(this.world.seed, c.cx, c.cz, 41);
    if (r > 0.07 || this.packs.has(k)) return;
    this.packs.add(k);
    const kinds: MobType[] = ['pig', 'cow', 'sheep', 'chicken', 'sheep'];
    const type = kinds[Math.floor((r / 0.07) * kinds.length)];
    for (let n = 0; n < 3; n++) {
      const x = 3 + Math.floor(this.rnd() * 10), z = 3 + Math.floor(this.rnd() * 10);
      let y = c.top;
      const at = (h: number): number => c.blocks[(h << 8) | (z << 4) | x];
      while (y > SEA && !BLOCKS[at(y)].solid) y--;
      if (at(y) === B.GRASS || at(y) === B.SNOW_GRASS) this.spawnMob(type, c.cx * 16 + x + 0.5, y + 1, c.cz * 16 + z + 0.5);
    }
  }
  private spawnHostile(): void {
    if (this.difficulty === 0) return;
    const p = this.player, foes = this.mobs.filter((m) => m.def.hostile).length;
    const r = this.rnd;
    if (foes < 24) for (let t = 0; t < 5; t++) {
      const a = r() * 6.283, d = 22 + r() * 26;
      const x = Math.floor(p.x + Math.cos(a) * d), z = Math.floor(p.z + Math.sin(a) * d);
      const c = this.world.at(x, z);
      if (!c) continue;
      let y = clamp(Math.floor(p.y + (r() - 0.5) * 40), 3, c.top + 2);
      while (y > 2 && !BLOCKS[this.world.get(x, y - 1, z)].solid) y--;
      if (!darkSpot(this, x, y, z) || Math.hypot(x - this.spawn[0], z - this.spawn[2]) < 14 && this.dayCount === 1) continue;
      const k = r();
      const type: MobType = k < 0.38 ? 'zombie' : k < 0.62 ? 'skeleton' : k < 0.82 ? 'creeper' : 'spider';
      this.spawnMob(type, x + 0.5, y, z + 0.5);
      if (foes > 14) break;
    }
    if (this.ticks % 120 === 0) for (const list of this.spawners.values()) for (const [x, y, z] of list) {
      if (Math.hypot(x - p.x, y - p.y, z - p.z) > 16 || this.mobs.filter((m) => Math.hypot(m.x - x, m.z - z) < 9 && m.def.hostile).length >= 5) continue;
      const type = (['zombie', 'skeleton', 'spider'] as MobType[])[hash(this.world.seed, x, z) % 3];
      for (let n = 0; n < 2; n++) {
        const X = x + Math.floor(r() * 7) - 3, Z = z + Math.floor(r() * 7) - 3;
        if (darkSpot(this, X, y, Z)) {
          this.spawnMob(type, X + 0.5, y, Z + 0.5);
          this.hooks.burst(-4, X + 0.5, y + 1, Z + 0.5, 8);
        }
      }
    }
  }
  private despawn(): void {
    const p = this.player;
    for (const m of this.mobs) {
      if (!m.def.hostile) continue;
      const d = Math.hypot(m.x - p.x, m.y - p.y, m.z - p.z);
      if (this.difficulty === 0 || d > 90 || (d > 36 && this.rnd() < 0.015) || !this.world.loaded(m.x, m.z)) m.dead = true;
    }
  }
  private mergeDrops(): void {
    const ds = this.entities.filter((e): e is Drop => e.kind === 'drop');
    for (let i = 0; i < ds.length; i++) for (let j = i + 1; j < ds.length; j++) {
      const a = ds[i], b = ds[j];
      if (a.dead || b.dead || !same(a.stack, b.stack) || a.stack.count + b.stack.count > maxStack(a.stack.id)) continue;
      if (Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) > 1) continue;
      a.stack.count += b.stack.count;
      a.age = Math.min(a.age, b.age);
      b.dead = true;
    }
  }

  // ---------- 진행 ----------
  private checkGoals(): void {
    if (this.mode === 'creative') return;
    const inv = this.player.inv;
    for (const g of GOALS) {
      if (this.goals.has(g.id)) continue;
      if (g.items ? inv.slots.some((s) => s && g.items!.includes(s.id)) : this.kills >= (g.kills ?? 0)) {
        this.goals.add(g.id);
        this.hooks.goal(g.title);
      }
    }
  }
  die(cause: string): void {
    const p = this.player;
    p.dead = true;
    for (const s of p.inv.empty()) this.drop(p.x, p.y + 0.8, p.z, s);
    this.hooks.died(cause);
  }
  /** 침대나 처음 자리로 돌아간다. 그 땅이 아직 없으면 생긴 뒤에 자리를 고른다 */
  respawn(): void {
    const p = this.player;
    Object.assign(p, { health: 20, food: 20, sat: 5, air: 15, onFire: 0, dead: false, hurtT: 0, flying: false });
    p.teleport(...(this.bed ? [this.bed[0] + 0.5, this.bed[1] + 0.6, this.bed[2] + 0.5] as [number, number, number] : this.spawn));
    this.arriving = true;
    this.arrive();
  }
  private arrive(): void {
    const p = this.player, w = this.world;
    if (!w.surrounded(Math.floor(p.x) >> 4, Math.floor(p.z) >> 4)) return;
    if (this.bed) {
      const [x, y, z] = this.bed, there = w.get(x, y, z) === B.BED, to = there ? this.beside(x, y, z) : null;
      if (to) {
        p.teleport(...to);
        this.arriving = false;
        return;
      }
      this.hooks.toast(there ? '침대 둘레가 막혀 처음 자리에서 일어났습니다' : '침대가 없어져 처음 자리로 돌아왔습니다');
      this.bed = null;
      // 처음 자리의 땅은 아직 없을 수 있다. 있으면 바로 아래에서 고르고, 없으면 다음 프레임에 다시 온다
      p.teleport(...this.spawn);
      if (!w.surrounded(Math.floor(p.x) >> 4, Math.floor(p.z) >> 4)) return;
    }
    const [x, y, z] = this.spawn;
    if (!this.fits(x, y, z)) p.teleport(...(this.standable(x, z, true) ?? this.standable(x, z, false)!));
    this.arriving = false;
  }
  /** 이 자리에 서 있을 수 있는가: 몸이 들어가고, 바닥이 있고, 데이지 않는다 */
  private fits(x: number, y: number, z: number): boolean {
    const w = this.world, p = this.player;
    if (!boxFree(w, x, y, z, p.w, p.h) || boxFree(w, x, y - 0.1, z, p.w, 0.1)) return false;
    return !touches(w, { x, y, z, w: p.w, h: p.h }, (id) => id === B.LAVA || id === B.WATER || id === B.CACTUS, 0.05);
  }
  /** 침대 옆이나 위에서 일어날 자리 */
  private beside(x: number, y: number, z: number): [number, number, number] | null {
    for (const dy of [0, 1, -1]) for (let r = 1; r <= 2; r++) for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++)
      if (Math.max(Math.abs(a), Math.abs(b)) === r && this.fits(x + a + 0.5, y + dy, z + b + 0.5)) return [x + a + 0.5, y + dy, z + b + 0.5];
    return this.fits(x + 0.5, y + 9 / 16, z + 0.5) ? [x + 0.5, y + 9 / 16, z + 0.5] : null;
  }
  get canSleep(): boolean { return this.day > 0.5 && this.day < 0.97; }
  /** 아침으로 건너뛴다 */
  wake(): void {
    this.time = Math.ceil(this.time / DAY) * DAY + DAY * 0.02;
    for (const m of this.mobs) if (m.def.hostile) m.dead = true;
  }

  // ---------- 저장 ----------
  serialize(): WorldSave {
    const tiles = [...this.tiles].map(([k, t]): TileSave => {
      const [x, y, z] = k.split(',').map(Number);
      return t.kind === 'furnace' ? { x, y, z, kind: t.kind, slots: t.slots, burn: t.burn, burnMax: t.burnMax, cook: t.cook } : { x, y, z, kind: t.kind, slots: t.slots };
    });
    return structuredClone({
      // 일어날 자리를 고르기 전에 저장하면, 불러올 때 다시 고르게 한다
      time: this.time, player: this.arriving ? { ...this.player.save(), health: 0 } : this.player.save(), spawn: this.spawn, bed: this.bed, tiles,
      mobs: this.mobs.filter((m) => !m.def.hostile && !m.dead).map((m) => m.save()),
      drops: this.entities.filter((e): e is Drop => e.kind === 'drop' && !e.dead).map(({ x, y, z, stack }) => ({ x, y, z, stack })),
      packs: [...this.packs], goals: [...this.goals], kills: this.kills, fluids: this.fluids.save(),
      loose: this.entities.flatMap((e) => (e.dead ? [] : e.kind === 'falling' ? [{ x: e.x, y: e.y, z: e.z, block: (e as Falling).block }]
        : e.kind === 'tnt' ? [{ x: e.x, y: e.y, z: e.z, block: B.TNT, fuse: Math.max(0.1, (e as Tnt).fuse - e.age) }] : [])),
    });
  }
  private restore(s: WorldSave): void {
    this.time = s.time;
    this.bed = s.bed;
    this.kills = s.kills;
    this.packs = new Set(s.packs);
    this.goals = new Set(s.goals);
    for (const t of structuredClone(s.tiles)) {
      const n = t.kind === 'furnace' ? Object.assign(new Furnace(), { slots: t.slots, burn: t.burn, burnMax: t.burnMax, cook: t.cook }) : Object.assign(new ChestBox(), { slots: t.slots });
      this.tiles.set(posKey(t.x, t.y, t.z), n);
    }
    for (const m of s.mobs as (Partial<Mob> & { type: MobType; x: number; y: number; z: number })[]) this.entities.push(Object.assign(new Mob(m.type, m.x, m.y, m.z), m));
    for (const d of s.drops) this.drop(d.x, d.y, d.z, d.stack);
    for (const l of s.loose ?? []) this.entities.push(l.fuse === undefined ? new Falling(l.x, l.y, l.z, l.block) : new Tnt(l.x, l.y, l.z, l.fuse));
    this.fluids.load(s.fluids ?? []);
    // 죽은 채로 저장했으면 부활한 상태로 시작한다
    if (this.player.health <= 0) this.respawn();
  }
  describe(id: number): string { return ITEMS[id]?.name ?? ''; }
}
