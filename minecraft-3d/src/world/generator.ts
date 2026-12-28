import { AREA, clamp, CS, H, idx, lerp, SEA, smooth, VOL } from '../core/const';
import { Noise } from '../core/noise';
import { hash, hash01, mulberry, type Rng } from '../core/rng';
import { B } from '../data/blocks';

export const Biome = { PLAINS: 0, FOREST: 1, BIRCH: 2, DESERT: 3, SNOW: 4, MOUNTAIN: 5, OCEAN: 6, BEACH: 7 } as const;
export const BIOME_NAMES = ['초원', '숲', '자작나무 숲', '사막', '설원', '산', '바다', '해변'];
export type TreeKind = 0 | 1 | 2; // 참나무, 자작나무, 가문비나무

export interface GenOut { blocks: Uint8Array; meta: Uint8Array; biome: Uint8Array }

const CELL = 5;
const GY = H / 4 + 1; // 동굴 격자의 y 칸 수

/** 나무 하나의 블록들. 줄기는 잎을 덮어쓴다 */
export function treeBlocks(kind: TreeKind, r: Rng, put: (dx: number, dy: number, dz: number, id: number) => void): void {
  const log = B.LOG + kind, leaf = B.LEAVES + kind;
  if (kind === 2) {
    const h = 7 + Math.floor(r() * 4);
    let w = 0;
    for (let y = h + 1; y >= 2; y--) {
      const d = h + 1 - y;
      w = d === 0 ? 0 : d % 2 === 1 ? Math.min(2, 1 + (d >> 2)) : Math.max(1, w - 1);
      for (let x = -w; x <= w; x++) for (let z = -w; z <= w; z++)
        if (w === 0 || Math.abs(x) + Math.abs(z) < w * 2) put(x, y, z, leaf);
    }
    for (let y = 0; y < h; y++) put(0, y, 0, log);
    return;
  }
  const h = (kind === 1 ? 5 : 4) + Math.floor(r() * 3);
  for (let y = h - 2; y <= h + 1; y++) {
    const w = y >= h ? 1 : 2;
    for (let x = -w; x <= w; x++) for (let z = -w; z <= w; z++) {
      const corner = Math.abs(x) === w && Math.abs(z) === w;
      if (corner && (y === h + 1 || r() < 0.5)) continue;
      put(x, y, z, leaf);
    }
  }
  for (let y = 0; y < h; y++) put(0, y, 0, log);
}

export class Generator {
  private nc: Noise; private nh: Noise; private nm: Noise; private nt: Noise; private nw: Noise;
  private n1: Noise; private n2: Noise; private n3: Noise; private nr: Noise;

  constructor(readonly seed: number) {
    const s = (k: number): Noise => new Noise(hash(seed, k, 77));
    this.nc = s(1); this.nh = s(2); this.nm = s(3); this.nt = s(4); this.nw = s(5);
    this.n1 = s(6); this.n2 = s(7); this.n3 = s(8); this.nr = s(9);
  }

  height(x: number, z: number): number {
    const c = this.nc.fbm(x / 620, z / 620, 4) + 0.1;
    const land = smooth(-0.14, 0.04, c);
    let h = lerp(SEA - 17, SEA + 4, land) + clamp(c, 0, 0.6) * 14;
    h += this.nh.fbm(x / 130, z / 130, 4) * lerp(5, 9, land);
    const m = smooth(0.12, 0.42, this.nm.fbm(x / 520, z / 520, 2)) * land;
    if (m > 0) {
      const ridge = 1 - Math.abs(this.nm.fbm(x / 170 + 50, z / 170, 4)) * 1.7;
      h += m * Math.max(0, ridge) * 48;
    }
    const rv = Math.abs(this.nr.fbm(x / 380, z / 380, 2));
    if (rv < 0.05 && h > SEA - 4) h = lerp(h, Math.min(h, SEA - 4), smooth(0.05, 0.018, rv) * (1 - m * 0.7));
    return clamp(Math.floor(h), 8, H - 16);
  }

  biome(x: number, z: number, h: number): number {
    if (h < SEA - 1) return Biome.OCEAN;
    const j = (hash01(this.seed, x, z, 5) - 0.5) * 0.03;
    const t = this.nt.fbm(x / 480, z / 480, 2) + j - Math.max(0, h - SEA - 22) * 0.012;
    const w = this.nw.fbm(x / 360, z / 360, 2) + j;
    if (t < -0.2) return Biome.SNOW;
    if (h > SEA + 30) return Biome.MOUNTAIN;
    if (h <= SEA + 1) return Biome.BEACH;
    if (t > 0.2 && w < 0.12) return Biome.DESERT;
    if (w > 0.2) return Biome.BIRCH;
    if (w > -0.02) return Biome.FOREST;
    return Biome.PLAINS;
  }

  private lattice(gx: number, gy: number, gz: number, out: Float32Array, o: number): void {
    const x = gx * 4, y = gy * 4, z = gz * 4;
    out[o] = this.n1.n3(x / 52, y / 30, z / 52);
    out[o + 1] = this.n2.n3(x / 38, y / 28, z / 38);
    out[o + 2] = this.n3.n3(x / 38, y / 28, z / 38);
  }
  private static hollow(a: number, b: number, c: number, y: number): boolean {
    const deep = y < 40 ? 1 : 0.8;
    return a > 0.62 - 0.12 * smooth(34, 12, y) || (Math.abs(b) < 0.085 * deep && Math.abs(c) < 0.085 * deep);
  }
  private readonly one = new Float32Array(24);
  /** 한 칸만 볼 때. 격자가 세계 좌표에 맞춰져 있어 청크와 무관하게 같은 답이 나온다 */
  carved(x: number, y: number, z: number, h: number): boolean {
    if (y < 2 || y > h || (h < SEA + 2 && y > h - 7)) return false;
    const gx = x >> 2, gy = y >> 2, gz = z >> 2, v = this.one;
    for (let i = 0; i < 8; i++) this.lattice(gx + (i & 1), gy + ((i >> 1) & 1), gz + (i >> 2), v, i * 3);
    const u = (x & 3) / 4, w = (y & 3) / 4, t = (z & 3) / 4;
    const f = (k: number): number => lerp(
      lerp(lerp(v[k], v[3 + k], u), lerp(v[6 + k], v[9 + k], u), w),
      lerp(lerp(v[12 + k], v[15 + k], u), lerp(v[18 + k], v[21 + k], u), w), t);
    return Generator.hollow(f(0), f(1), f(2), y);
  }

  chunk(cx: number, cz: number): GenOut {
    const blocks = new Uint8Array(VOL), meta = new Uint8Array(VOL), biome = new Uint8Array(AREA);
    const X = cx * CS, Z = cz * CS;
    const hs = new Int16Array(AREA);
    let maxH = 0;
    for (let z = 0; z < CS; z++) for (let x = 0; x < CS; x++) {
      const h = this.height(X + x, Z + z);
      hs[(z << 4) | x] = h;
      biome[(z << 4) | x] = this.biome(X + x, Z + z, h);
      if (h > maxH) maxH = h;
    }
    // 동굴 격자
    const ny = Math.min(GY, (maxH >> 2) + 2);
    const lat = new Float32Array(5 * 5 * ny * 3);
    for (let gy = 0; gy < ny; gy++) for (let gz = 0; gz < 5; gz++) for (let gx = 0; gx < 5; gx++)
      this.lattice(cx * 4 + gx, gy, cz * 4 + gz, lat, (gy * 25 + gz * 5 + gx) * 3);

    for (let z = 0; z < CS; z++) for (let x = 0; x < CS; x++) {
      const c = (z << 4) | x, h = hs[c], b = biome[c], wx = X + x, wz = Z + z;
      const soil = 3 + (hash(this.seed, wx, wz, 3) % 3);
      let top: number = B.GRASS, under: number = B.DIRT;
      if (b === Biome.DESERT || b === Biome.BEACH) { top = B.SAND; under = B.SAND; }
      else if (b === Biome.SNOW) top = B.SNOW_GRASS;
      else if (b === Biome.MOUNTAIN) {
        const rocky = h > SEA + 38 || this.nh.n2(wx / 23, wz / 23) > 0.05;
        if (h > SEA + 50) { top = B.SNOW; under = B.STONE; }
        else if (rocky) { top = B.STONE; under = B.STONE; }
      } else if (b === Biome.OCEAN) {
        const k = this.nh.n2(wx / 31 + 9, wz / 31);
        top = under = k > 0.35 ? B.CLAY : k < -0.3 ? B.GRAVEL : h > SEA - 10 ? B.SAND : B.GRAVEL;
      }
      for (let y = 0; y <= h; y++) {
        const i = idx(x, y, z);
        blocks[i] = y === 0 || (y < 3 && hash(this.seed, wx, y, wz) % 3 >= y) ? B.BEDROCK
          : y === h ? top : y > h - soil ? under
            : under === B.SAND && b === Biome.DESERT && y > h - soil - 5 ? B.SANDSTONE : B.STONE;
      }
      for (let y = h + 1; y <= SEA; y++) blocks[idx(x, y, z)] = y === SEA && this.icy(wx, wz) ? B.ICE : B.WATER;
    }
    this.ores(cx, cz, blocks);
    for (let z = 0; z < CS; z++) for (let x = 0; x < CS; x++) {
      const h = hs[(z << 4) | x];
      const gx = x >> 2, gz = z >> 2, u = (x & 3) / 4, t = (z & 3) / 4;
      const lim = h < SEA + 2 ? h - 7 : h;
      for (let y = 2; y <= lim; y++) {
        const i = idx(x, y, z);
        if (blocks[i] === B.BEDROCK) continue;
        const o = ((y >> 2) * 25 + gz * 5 + gx) * 3, w = (y & 3) / 4;
        const f = (k: number): number => lerp(
          lerp(lerp(lat[o + k], lat[o + 3 + k], u), lerp(lat[o + 75 + k], lat[o + 78 + k], u), w),
          lerp(lerp(lat[o + 15 + k], lat[o + 18 + k], u), lerp(lat[o + 90 + k], lat[o + 93 + k], u), w), t);
        if (Generator.hollow(f(0), f(1), f(2), y)) blocks[i] = y <= 7 ? B.LAVA : B.AIR;
      }
    }
    // 동굴이 표면을 깎아 드러난 흙 위에 잔디를 다시 얹지는 않는다. 떠 있는 모래·자갈은 사암·돌로 굳힌다
    for (let y = 2; y < H - 1; y++) for (let c = 0; c < AREA; c++) {
      const i = (y << 8) | c;
      if ((blocks[i] === B.SAND || blocks[i] === B.GRAVEL) && blocks[i - 256] === B.AIR) blocks[i] = blocks[i] === B.SAND ? B.SANDSTONE : B.STONE;
    }
    this.caveDecor(cx, cz, blocks, meta);
    this.dungeon(cx, cz, blocks, meta, hs);
    this.trees(X, Z, blocks);
    this.plants(X, Z, blocks, meta, hs, biome);
    return { blocks, meta, biome };
  }

  private icy(x: number, z: number): boolean { return this.nt.fbm(x / 480, z / 480, 2) < -0.22; }

  private ores(cx: number, cz: number, blocks: Uint8Array): void {
    const r = mulberry(hash(this.seed, cx, cz, 11));
    const vein = (id: number, tries: number, size: number, y0: number, y1: number): void => {
      for (let t = 0; t < tries; t++) {
        let x = Math.floor(r() * 16), y = y0 + Math.floor(r() * (y1 - y0)), z = Math.floor(r() * 16);
        for (let n = 0; n < size; n++) {
          if (x >= 0 && x < 16 && z >= 0 && z < 16 && y > 0 && y < H && blocks[idx(x, y, z)] === B.STONE) blocks[idx(x, y, z)] = id;
          const d = Math.floor(r() * 6);
          if (d === 0) x++; else if (d === 1) x--; else if (d === 2) z++; else if (d === 3) z--; else if (d === 4) y++; else y--;
        }
      }
    };
    vein(B.DIRT, 5, 34, 8, 80);
    vein(B.GRAVEL, 4, 30, 6, 70);
    vein(B.COAL_ORE, 18, 13, 6, 74);
    vein(B.IRON_ORE, 14, 9, 4, 60);
    vein(B.GOLD_ORE, 4, 8, 4, 28);
    if (r() < 0.9) vein(B.DIAMOND_ORE, 2, 6, 3, 15);
  }

  private caveDecor(cx: number, cz: number, blocks: Uint8Array, meta: Uint8Array): void {
    const r = mulberry(hash(this.seed, cx, cz, 12));
    for (let t = 0; t < 7; t++) {
      const x = 1 + Math.floor(r() * 14), z = 1 + Math.floor(r() * 14), y = 9 + Math.floor(r() * 30);
      const i = idx(x, y, z);
      if (blocks[i] !== B.AIR) continue;
      let up = i;
      while (up < VOL - 256 && blocks[up] === B.AIR) up += 256;
      let dn = i;
      while (dn > 256 && blocks[dn] === B.AIR) dn -= 256;
      if (t < 2 && r() < 0.45 && blocks[up] === B.STONE) {
        blocks[up] = B.CRYSTAL;
        if (blocks[up + 1] === B.STONE) blocks[up + 1] = B.CRYSTAL;
        if (up - 256 > dn && r() < 0.6) blocks[up - 256] = B.CRYSTAL;
      } else if (t > 4 && (blocks[dn] === B.STONE || blocks[dn] === B.DIRT) && r() < 0.5) {
        blocks[dn + 256] = r() < 0.5 ? B.BROWN_MUSHROOM : B.RED_MUSHROOM;
        meta[dn + 256] = 0;
      }
    }
  }

  private dungeon(cx: number, cz: number, blocks: Uint8Array, meta: Uint8Array, hs: Int16Array): void {
    const r = mulberry(hash(this.seed, cx, cz, 13));
    if (r() > 1 / 28) return;
    const x0 = 2 + Math.floor(r() * 4), z0 = 2 + Math.floor(r() * 4), y0 = 12 + Math.floor(r() * 18);
    if (y0 + 8 > hs[(8 << 4) | 8]) return;
    for (let y = 0; y < 6; y++) for (let z = 0; z < 8; z++) for (let x = 0; x < 8; x++) {
      const wall = x === 0 || z === 0 || x === 7 || z === 7 || y === 0 || y === 5;
      const i = idx(x0 + x, y0 + y, z0 + z);
      if (wall) {
        // 동굴과 만나는 벽 일부는 뚫어 두어 들어갈 수 있게 한다
        if (blocks[i] === B.AIR && y > 0 && y < 4) continue;
        blocks[i] = r() < 0.4 ? B.MOSSY : B.COBBLE;
      } else blocks[i] = B.AIR;
      meta[i] = 0;
    }
    blocks[idx(x0 + 3, y0 + 1, z0 + 3)] = B.SPAWNER;
    for (let k = 0; k < 2; k++) {
      const i = idx(x0 + (k ? 6 : 1), y0 + 1, z0 + 2 + Math.floor(r() * 4));
      blocks[i] = B.CHEST;
      meta[i] = (k ? 3 : 1) | 8; // 8: 아직 열지 않은 보물 상자
    }
  }

  private trees(X: number, Z: number, blocks: Uint8Array): void {
    const c0 = Math.floor((X - 3) / CELL), c1 = Math.floor((X + 18) / CELL);
    const d0 = Math.floor((Z - 3) / CELL), d1 = Math.floor((Z + 18) / CELL);
    for (let gx = c0; gx <= c1; gx++) for (let gz = d0; gz <= d1; gz++) {
      const r = mulberry(hash(this.seed, gx, gz, 21));
      const x = gx * CELL + Math.floor(r() * 4), z = gz * CELL + Math.floor(r() * 4);
      const h = this.height(x, z);
      const b = this.biome(x, z, h);
      const p = r();
      const chance = b === Biome.FOREST ? 0.62 : b === Biome.BIRCH ? 0.55 : b === Biome.SNOW ? 0.32 : b === Biome.PLAINS ? 0.05 : b === Biome.MOUNTAIN && h < SEA + 38 ? 0.12 : 0;
      if (p > chance || h <= SEA || this.carved(x, h, z, h)) continue;
      const kind: TreeKind = b === Biome.SNOW || b === Biome.MOUNTAIN ? 2 : b === Biome.BIRCH ? (r() < 0.85 ? 1 : 0) : b === Biome.FOREST && r() < 0.18 ? 1 : 0;
      treeBlocks(kind, r, (dx, dy, dz, id) => {
        const lx = x + dx - X, lz = z + dz - Z, y = h + 1 + dy;
        if (lx < 0 || lx > 15 || lz < 0 || lz > 15 || y >= H) return;
        const i = idx(lx, y, lz);
        const cur = blocks[i];
        const log = id <= B.SPRUCE_LOG;
        if (cur === B.AIR || (log && cur >= B.LEAVES && cur <= B.SPRUCE_LEAVES)) blocks[i] = id;
      });
      if (x >= X && x < X + 16 && z >= Z && z < Z + 16) {
        const i = idx(x - X, h, z - Z);
        if (blocks[i] === B.GRASS || blocks[i] === B.SNOW_GRASS) blocks[i] = B.DIRT;
      }
    }
  }

  private plants(X: number, Z: number, blocks: Uint8Array, meta: Uint8Array, hs: Int16Array, biome: Uint8Array): void {
    const r = mulberry(hash(this.seed, X, Z, 31));
    const pumpkin = r() < 0.05;
    for (let z = 0; z < CS; z++) for (let x = 0; x < CS; x++) {
      const c = (z << 4) | x, h = hs[c], b = biome[c];
      const i = idx(x, h, z), up = i + 256;
      const p = r(), q = r();
      if (h <= SEA || blocks[up] !== B.AIR) continue;
      const g = blocks[i];
      if (g === B.GRASS) {
        const patch = this.nw.n2((X + x) / 14, (Z + z) / 14);
        const grass = b === Biome.PLAINS ? 0.2 : 0.1;
        if (pumpkin && p > 0.985) { blocks[up] = B.PUMPKIN; meta[up] = Math.floor(q * 4); }
        else if (p < grass) blocks[up] = B.TALL_GRASS;
        else if (p < grass + 0.05 && patch > 0.25) blocks[up] = q < 0.5 ? B.DANDELION : B.POPPY;
        else if (b === Biome.FOREST && p > 0.996) blocks[up] = q < 0.5 ? B.BROWN_MUSHROOM : B.RED_MUSHROOM;
      } else if (g === B.SAND && b === Biome.DESERT) {
        if (p < 0.01 && x > 0 && x < 15 && z > 0 && z < 15 && [1, -1, 16, -16].every((d) => blocks[up + d] === B.AIR)) {
          const n = 1 + Math.floor(q * 3);
          for (let k = 0; k < n; k++) if ([1, -1, 16, -16].every((d) => blocks[up + k * 256 + d] === B.AIR)) blocks[up + k * 256] = B.CACTUS;
        } else if (p > 0.988) blocks[up] = B.DEAD_BUSH;
      } else if (g === B.SNOW_GRASS && p < 0.03) blocks[up] = B.TALL_GRASS;
    }
  }
}
