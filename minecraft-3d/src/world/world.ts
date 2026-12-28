import { chunkKey, CS, H, idx } from '../core/const';
import { ABSORB, B, EMIT } from '../data/blocks';
import { Chunk } from './chunk';

const DX = [-1, 1, 0, 0, 0, 0];
const DY = [0, 0, 0, 0, -1, 1];
const DZ = [0, 0, -1, 1, 0, 0];

export class World {
  readonly chunks = new Map<number, Chunk>();
  /** 블록이 바뀔 때마다 불린다 */
  onChange: ((x: number, y: number, z: number, old: number, now: number) => void) | null = null;
  private last: Chunk | undefined;

  constructor(readonly seed: number) {}

  chunk(cx: number, cz: number): Chunk | undefined {
    const l = this.last;
    if (l && l.cx === cx && l.cz === cz) return l;
    const c = this.chunks.get(chunkKey(cx, cz));
    if (c) this.last = c;
    return c;
  }
  at(x: number, z: number): Chunk | undefined { return this.chunk(x >> 4, z >> 4); }
  loaded(x: number, z: number): boolean { return !!this.at(Math.floor(x), Math.floor(z)); }

  get = (x: number, y: number, z: number): number => {
    if (y < 0) return B.BEDROCK;
    if (y >= H) return B.AIR;
    const c = this.at(x, z);
    return c ? c.blocks[idx(x & 15, y, z & 15)] : B.AIR;
  };
  meta(x: number, y: number, z: number): number {
    if (y < 0 || y >= H) return 0;
    const c = this.at(x, z);
    return c ? c.meta[idx(x & 15, y, z & 15)] : 0;
  }
  /** 위 4비트 하늘빛, 아래 4비트 블록빛 */
  light(x: number, y: number, z: number): number {
    if (y >= H) return 0xf0;
    if (y < 0) return 0;
    const c = this.at(x, z);
    return c ? c.light[idx(x & 15, y, z & 15)] : 0xf0;
  }
  biome(x: number, z: number): number {
    return this.at(x, z)?.biome[((z & 15) << 4) | (x & 15)] ?? 0;
  }

  /** 그 칸에서 하늘까지 막힌 것이 없는가 */
  sky(x: number, y: number, z: number): boolean { return this.light(x, y, z) >> 4 === 15; }

  set(x: number, y: number, z: number, id: number, meta = 0): boolean {
    if (y < 0 || y >= H) return false;
    const c = this.at(x, z);
    if (!c) return false;
    const i = idx(x & 15, y, z & 15);
    const old = c.blocks[i];
    if (old === id && c.meta[i] === meta) return false;
    c.blocks[i] = id;
    c.meta[i] = meta;
    c.modified = true;
    if (id && y > c.top) c.top = y;
    this.touch(x, z);
    if (old !== id) {
      if (ABSORB[old] !== ABSORB[id]) this.relight(x, y, z, 4);
      if (ABSORB[old] !== ABSORB[id] || EMIT[old] !== EMIT[id]) this.relight(x, y, z, 0);
      this.onChange?.(x, y, z, old, id);
    }
    return true;
  }

  /** 이 칸을 그리는 데 쓰는 모든 청크를 다시 그리게 한다 (경계면 옆 청크 포함) */
  private touch(x: number, z: number): void {
    const cx = x >> 4, cz = z >> 4, lx = x & 15, lz = z & 15;
    const x0 = lx === 0 ? -1 : 0, x1 = lx === 15 ? 1 : 0;
    const z0 = lz === 0 ? -1 : 0, z1 = lz === 15 ? 1 : 0;
    for (let i = x0; i <= x1; i++)
      for (let j = z0; j <= z1; j++) {
        const c = this.chunk(cx + i, cz + j);
        if (c) c.dirty = true;
      }
  }

  private relight(x: number, y: number, z: number, sh: number): void {
    const add: number[] = [];
    const rem: number[] = [x, y, z, this.level(x, y, z, sh)];
    this.put(x, y, z, sh, 0);
    for (let h = 0; h < rem.length; h += 4) {
      const lv = rem[h + 3];
      for (let d = 0; d < 6; d++) {
        const nx = rem[h] + DX[d], ny = rem[h + 1] + DY[d], nz = rem[h + 2] + DZ[d];
        if (ny < 0 || ny >= H) continue;
        const nl = this.level(nx, ny, nz, sh);
        if (nl <= 0) continue;
        if (nl < lv || (sh && d === 4 && lv === 15 && nl === 15)) {
          this.put(nx, ny, nz, sh, 0);
          rem.push(nx, ny, nz, nl);
          const e = sh ? 0 : EMIT[this.get(nx, ny, nz)];
          if (e) {
            this.put(nx, ny, nz, sh, e);
            add.push(nx, ny, nz);
          }
        } else add.push(nx, ny, nz);
      }
    }
    const id = this.get(x, y, z);
    if (sh === 0 && EMIT[id]) {
      this.put(x, y, z, 0, EMIT[id]);
      add.push(x, y, z);
    }
    if (sh && y === H - 1 && ABSORB[id] < 15) {
      this.put(x, y, z, 4, 15 - ABSORB[id]);
      add.push(x, y, z);
    }
    this.spread(add, sh);
  }

  /** -1: 불러오지 않은 곳 */
  private level(x: number, y: number, z: number, sh: number): number {
    const c = this.at(x, z);
    return c ? (c.light[idx(x & 15, y, z & 15)] >> sh) & 15 : -1;
  }
  private put(x: number, y: number, z: number, sh: number, v: number): void {
    const c = this.at(x, z)!;
    const i = idx(x & 15, y, z & 15);
    c.light[i] = sh ? (c.light[i] & 0x0f) | (v << 4) : (c.light[i] & 0xf0) | v;
    this.touch(x, z);
  }
  private spread(q: number[], sh: number): void {
    for (let h = 0; h < q.length; h += 3) {
      const x = q[h], y = q[h + 1], z = q[h + 2];
      const lv = this.level(x, y, z, sh);
      if (lv < 2) continue;
      for (let d = 0; d < 6; d++) {
        const nx = x + DX[d], ny = y + DY[d], nz = z + DZ[d];
        if (ny < 0 || ny >= H) continue;
        const cur = this.level(nx, ny, nz, sh);
        if (cur < 0 || cur >= lv) continue;
        const a = ABSORB[this.get(nx, ny, nz)];
        if (a >= 15) continue;
        const nl = sh && d === 4 && lv === 15 && a === 0 ? 15 : lv - Math.max(1, a);
        if (nl > cur) {
          this.put(nx, ny, nz, sh, nl);
          q.push(nx, ny, nz);
        }
      }
    }
  }

  /** 새 청크를 넣고 네 이웃과 빛을 잇는다 */
  add(c: Chunk): void {
    this.chunks.set(chunkKey(c.cx, c.cz), c);
    this.last = undefined;
    const sky: number[] = [], blk: number[] = [];
    const X = c.cx * CS, Z = c.cz * CS;
    for (const [dx, dz] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
      const n = this.chunks.get(chunkKey(c.cx + dx, c.cz + dz));
      if (!n) continue;
      const top = Math.min(H - 1, Math.max(c.top, n.top) + 1);
      for (let k = 0; k < 16; k++) {
        const ax = dx ? (dx > 0 ? 15 : 0) : k, az = dz ? (dz > 0 ? 15 : 0) : k;
        const bx = dx ? 15 - ax : k, bz = dz ? 15 - az : k;
        for (let y = 0; y <= top; y++) {
          const a = c.light[idx(ax, y, az)], b = n.light[idx(bx, y, bz)];
          if (a === b) continue;
          const as = a >> 4, bs = b >> 4, ab = a & 15, bb = b & 15;
          if (as > bs + 1) sky.push(X + ax, y, Z + az);
          else if (bs > as + 1) sky.push(X + ax + dx, y, Z + az + dz);
          if (ab > bb + 1) blk.push(X + ax, y, Z + az);
          else if (bb > ab + 1) blk.push(X + ax + dx, y, Z + az + dz);
        }
      }
    }
    if (sky.length) this.spread(sky, 4);
    if (blk.length) this.spread(blk, 0);
  }

  remove(cx: number, cz: number): Chunk | undefined {
    const k = chunkKey(cx, cz);
    const c = this.chunks.get(k);
    this.chunks.delete(k);
    this.last = undefined;
    return c;
  }

  /** 3x3 이웃이 모두 있어야 빛과 면이 확정된다 */
  surrounded(cx: number, cz: number): boolean {
    for (let x = -1; x <= 1; x++) for (let z = -1; z <= 1; z++) if (!this.chunks.has(chunkKey(cx + x, cz + z))) return false;
    return true;
  }
}
