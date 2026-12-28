import { AREA, H, idx } from '../core/const';
import { hash } from '../core/rng';
import { B, BLOCKS, isLeaves, LIQUID, OPAQUE } from '../data/blocks';
import { BLOCK_TILES, tile } from '../data/tiles';
import { fenceConn, visualBoxes, type Box } from './shapes';
import type { World } from './world';

/** 사방 한 칸씩 덧댄 18x18 층. y는 -1부터 */
export const P = 18;
const PA = P * P;
const PV = PA * (H + 2);
export const pi = (x: number, y: number, z: number): number => (y + 1) * PA + (z + 1) * P + x + 1;

export interface MeshInput {
  cx: number; cz: number; top: number;
  blocks: Uint8Array; meta: Uint8Array; light: Uint8Array; biome: Uint8Array;
}
/** Phaser World3D.createGeometry에 그대로 넣는 배열들. 위치는 (8, cy, 8)을 원점으로 한 칸 단위 */
export interface Geo { cy: number; pos: Float32Array; uv: Float32Array; nor: Float32Array; col: Uint32Array; quads: number }
/** solid 불투명, glass 얼음, water 물, lava 용암 */
export interface MeshOut { solid: Geo; glass: Geo; water: Geo; lava: Geo }

/** 그림판: 32픽셀 칸 한가운데에 16픽셀 그림. 둘레 8픽셀은 번짐을 막는 여백 */
export const ATLAS_W = 512, ATLAS_H = 256, ATLAS_COLS = 16, CELL = 32, PAD = 8;

/** 빛 세기 0..255 → 밝기 0..1 */
export const CURVE = Float32Array.from({ length: 256 }, (_, i) => {
  const l = i / 255;
  return 0.05 + 0.95 * (l / (1 + (1 - l) * 1.05));
});
/**
 * 빛 싣는 법. World3D 셰이더의 밝기는 `환경광 + 태양색 * 법선.y`이고 정점색이 곱해진다.
 * 정점색에 m = max(하늘, 블록), 법선.y에 r = max(하늘 - 블록, 0) / m 을 넣고
 * 환경광 = 블록빛 색, 태양색 = 하늘빛 색 - 블록빛 색으로 두면
 * 밝기는 블록*블록빛색 + (하늘 - 블록)*하늘빛색이 된다.
 * 낮밤은 두 색만 바꾸면 되므로 메시를 다시 만들 필요가 없다.
 */
export function padInput(w: World, cx: number, cz: number): MeshInput {
  const blocks = new Uint8Array(PV), meta = new Uint8Array(PV), light = new Uint8Array(PV);
  blocks.fill(B.BEDROCK, 0, PA);
  light.fill(0xf0);
  const c = w.chunk(cx, cz)!;
  let top = 0;
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) top = Math.max(top, w.chunk(cx + i, cz + j)?.top ?? 0);
  const yMax = Math.min(H - 1, top + 1);
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
    const n = w.chunk(cx + i, cz + j);
    if (!n) continue;
    const x0 = i < 0 ? 15 : 0, x1 = i > 0 ? 1 : 16;
    const z0 = j < 0 ? 15 : 0, z1 = j > 0 ? 1 : 16;
    for (let y = 0; y <= yMax; y++) for (let z = z0; z < z1; z++) {
      const s = idx(x0, y, z), e = s + (x1 - x0);
      const o = pi(i * 16 + x0, y, j * 16 + z);
      if (x1 - x0 === 1) {
        blocks[o] = n.blocks[s]; meta[o] = n.meta[s]; light[o] = n.light[s];
      } else {
        blocks.set(n.blocks.subarray(s, e), o);
        meta.set(n.meta.subarray(s, e), o);
        light.set(n.light.subarray(s, e), o);
      }
    }
  }
  return { cx, cz, top: c.top, blocks, meta, light, biome: c.biome.slice(0, AREA) };
}

class Builder {
  pos = new Float32Array(12 * 2048);
  uv = new Float32Array(8 * 2048);
  nor = new Float32Array(12 * 2048);
  col = new Uint32Array(4 * 2048);
  n = 0; // 정점 수
  /** x,y,z는 1/16칸, u,v는 0..16 픽셀, sky/blk/shade는 0..255. layer가 -1이면 4칸짜리 물결 그림 */
  v(x: number, y: number, z: number, u: number, v: number, layer: number, sky: number, blk: number, shade: number): void {
    if (this.n >= this.col.length) this.grow();
    const a = this.n * 3, b = this.n * 2;
    this.pos[a] = x / 16; this.pos[a + 1] = y / 16; this.pos[a + 2] = z / 16;
    if (layer < 0) { this.uv[b] = u / 64; this.uv[b + 1] = v / 64; }
    else {
      this.uv[b] = ((layer % ATLAS_COLS) * CELL + PAD + u) / ATLAS_W;
      this.uv[b + 1] = (((layer / ATLAS_COLS) | 0) * CELL + PAD + v) / ATLAS_H;
    }
    const s = CURVE[sky | 0], k = CURVE[blk | 0], m = Math.max(s, k), r = Math.max(0, s - k) / m;
    this.nor[a] = Math.sqrt(1 - r * r); this.nor[a + 1] = r; this.nor[a + 2] = 0;
    const c = (m * shade) | 0;
    this.col[this.n++] = (c << 16) | (c << 8) | c;
  }
  private grow(): void {
    const g = <T extends Float32Array | Uint32Array>(a: T): T => {
      const b = new (a.constructor as new (n: number) => T)(a.length * 2);
      b.set(a);
      return b;
    };
    this.pos = g(this.pos); this.uv = g(this.uv); this.nor = g(this.nor); this.col = g(this.col);
  }
  take(): Geo {
    const n = this.n;
    this.n = 0;
    let lo = Infinity, hi = -Infinity;
    for (let i = 1; i < n * 3; i += 3) { lo = Math.min(lo, this.pos[i]); hi = Math.max(hi, this.pos[i]); }
    const cy = n ? (lo + hi) / 2 : 0;
    for (let i = 0; i < n * 3; i += 3) { this.pos[i] -= 8; this.pos[i + 1] -= cy; this.pos[i + 2] -= 8; }
    return { cy, pos: this.pos.slice(0, n * 3), uv: this.uv.slice(0, n * 2), nor: this.nor.slice(0, n * 3), col: this.col.slice(0, n), quads: n / 4 };
  }
}
const solid = new Builder(), glass = new Builder(), water = new Builder(), lava = new Builder();

/** 면: 0 위, 1 아래, 2 북(-z), 3 남(+z), 4 서(-x), 5 동(+x) */
interface Face { n: [number, number, number]; shade: number; c: { p: [number, number, number]; uv: [number, number]; s1: number; s2: number; sc: number }[]; off: number }
const off = (x: number, y: number, z: number): number => y * PA + z * P + x;
function face(n: [number, number, number], shade: number, ps: [number, number, number][], uv: (p: [number, number, number]) => [number, number]): Face {
  return {
    n, shade, off: off(...n),
    c: ps.map((p) => {
      const d = p.map((k) => k * 2 - 1);
      const t = [0, 1, 2].filter((a) => n[a] === 0);
      const o = (axes: number[]): number => {
        const q = [...n];
        for (const a of axes) q[a] = d[a];
        return off(q[0], q[1], q[2]);
      };
      return { p, uv: uv(p), s1: o([t[0]]), s2: o([t[1]]), sc: o(t) };
    }),
  };
}
const FACES: Face[] = [
  face([0, 1, 0], 1, [[0, 1, 0], [0, 1, 1], [1, 1, 1], [1, 1, 0]], (p) => [p[0], p[2]]),
  face([0, -1, 0], 0.52, [[0, 0, 1], [0, 0, 0], [1, 0, 0], [1, 0, 1]], (p) => [p[0], p[2]]),
  face([0, 0, -1], 0.78, [[1, 1, 0], [1, 0, 0], [0, 0, 0], [0, 1, 0]], (p) => [1 - p[0], 1 - p[1]]),
  face([0, 0, 1], 0.78, [[0, 1, 1], [0, 0, 1], [1, 0, 1], [1, 1, 1]], (p) => [p[0], 1 - p[1]]),
  face([-1, 0, 0], 0.62, [[0, 1, 0], [0, 0, 0], [0, 0, 1], [0, 1, 1]], (p) => [p[2], 1 - p[1]]),
  face([1, 0, 0], 0.62, [[1, 1, 1], [1, 0, 1], [1, 0, 0], [1, 1, 0]], (p) => [1 - p[2], 1 - p[1]]),
];
/** 바라보는 방향(0 북, 1 동, 2 남, 3 서) → 면 번호 */
export const DIR_FACE = [2, 5, 3, 4];
const AO = [0.48, 0.68, 0.85, 1];
const VARIED = new Uint8Array(256);
for (const b of [B.GRASS, B.DIRT, B.SAND, B.SNOW, B.SNOW_GRASS, B.GRAVEL]) VARIED[b] = 1;
const GT = [tile('grass_top'), tile('grass_top_1'), tile('grass_top_2')];
const GS = [tile('grass_side'), tile('grass_side_1'), tile('grass_side_2')];
/** 생물군계별 잔디 색 번호 */
const TINT = [0, 1, 0, 2, 2, 2, 0, 0];
const FARM_WET = tile('farmland_wet');
const CROPS = [tile('wheat0'), tile('wheat1'), tile('wheat2'), tile('wheat3')];
const DOOR_T = [tile('door_bottom'), tile('door_top')];
const BED_T = [tile('bed_foot'), tile('bed_head'), tile('bed_side')];

const L = new Float32Array(12);

export function buildMesh(inp: MeshInput): MeshOut {
  const { blocks, meta, light, biome } = inp;
  const X = inp.cx * 16, Z = inp.cz * 16;
  const getAt = (x: number, y: number, z: number): number => blocks[pi(x, y, z)];

  for (let y = 0; y <= inp.top; y++) for (let z = 0; z < 16; z++) for (let x = 0; x < 16; x++) {
    const i = pi(x, y, z);
    const id = blocks[i];
    if (id === 0) continue;
    const shape = BLOCKS[id].shape;
    const own = light[i];
    if (shape === 'cube') {
      const front = BLOCKS[id].facing ? DIR_FACE[meta[i] & 3] : -1;
      const out = id === B.ICE ? glass : solid;
      const self = OPAQUE[id] === 0;
      for (let f = 0; f < 6; f++) {
        const F = FACES[f];
        const nb = blocks[i + F.off];
        if (OPAQUE[nb] || (self && (nb === id || (isLeaves(id) && isLeaves(nb))))) continue;
        let layer = BLOCK_TILES[id * 4 + (f === 0 ? 0 : f === 1 ? 1 : f === front ? 3 : 2)];
        if (id === B.GRASS && f !== 1) layer = (f === 0 ? GT : GS)[TINT[biome[(z << 4) | x]]];
        cubeFace(out, F, x, y, z, i, layer, blocks, light, f < 2 && VARIED[id] ? hash(7, X + x, y, Z + z) & 3 : 0);
      }
    } else if (shape === 'liquid') liquid(blocks, meta, light, x, y, z, i, id);
    else if (shape === 'cross' || shape === 'crop') {
      const h = hash(3, X + x, 0, Z + z);
      const layer = shape === 'crop' ? CROPS[meta[i] >= 7 ? 3 : meta[i] >> 1 > 2 ? 2 : meta[i] >> 1] : BLOCK_TILES[id * 4];
      const jx = shape === 'cross' ? ((h & 7) - 3.5) * 0.7 : 0, jz = shape === 'cross' ? (((h >> 3) & 7) - 3.5) * 0.7 : 0;
      const planes = shape === 'cross' ? [[1, 1, 15, 15], [15, 1, 1, 15]] : [[4, 0, 4, 16], [12, 0, 12, 16], [0, 4, 16, 4], [0, 12, 16, 12]];
      const dy = shape === 'crop' ? -1 : 0;
      for (const [x0, z0, x1, z1] of planes) plane(x, y, z, x0 + jx, z0 + jz, x1 + jx, z1 + jz, dy, layer, own);
    } else if (shape === 'torch') torch(x, y, z, meta[i], BLOCK_TILES[id * 4], own);
    else {
      const m = meta[i];
      const conn = shape === 'fence' ? fenceConn(getAt, x, y, z) : 0;
      const boxes = visualBoxes(id, m, conn);
      for (const b of boxes) box(blocks, i, x, y, z, b, own, light, (f) => {
        if (shape === 'door') return DOOR_T[m & 8 ? 1 : 0];
        if (shape === 'bed') return f === 0 ? BED_T[m & 4 ? 1 : 0] : f === 1 ? BLOCK_TILES[B.PLANKS * 4] : BED_T[2];
        if (shape === 'farmland' && f === 0) return m ? FARM_WET : BLOCK_TILES[id * 4];
        if (shape === 'chest' && f === DIR_FACE[m & 3]) return BLOCK_TILES[id * 4 + 3];
        return BLOCK_TILES[id * 4 + (f === 0 ? 0 : f === 1 ? 1 : 2)];
      }, shape === 'bed' ? m & 3 : 0);
    }
  }
  return { solid: solid.take(), glass: glass.take(), water: water.take(), lava: lava.take() };
}

function cubeFace(out: Builder, F: Face, x: number, y: number, z: number, i: number, layer: number, blocks: Uint8Array, light: Uint8Array, rot: number): void {
  const n = i + F.off, ln = light[n];
  for (let k = 0; k < 4; k++) {
    const c = F.c[k];
    const o1 = OPAQUE[blocks[i + c.s1]], o2 = OPAQUE[blocks[i + c.s2]], oc = OPAQUE[blocks[i + c.sc]];
    let s = ln >> 4, b = ln & 15, w = 1;
    if (!o1) { const l = light[i + c.s1]; s += l >> 4; b += l & 15; w++; }
    if (!o2) { const l = light[i + c.s2]; s += l >> 4; b += l & 15; w++; }
    if (!oc && !(o1 && o2)) { const l = light[i + c.sc]; s += l >> 4; b += l & 15; w++; }
    L[k * 3] = (s / w) * 17;
    L[k * 3 + 1] = (b / w) * 17;
    L[k * 3 + 2] = AO[o1 && o2 ? 0 : 3 - o1 - o2 - oc];
  }
  // 대각선 방향을 골라 그림자 얼룩을 막는다
  const st = L[2] + L[8] < L[5] + L[11] ? 1 : 0;
  for (let q = 0; q < 4; q++) {
    const k = (q + st) & 3, c = F.c[k];
    let u = c.uv[0], v = c.uv[1];
    for (let r = 0; r < rot; r++) { const t = u; u = 1 - v; v = t; }
    out.v((x + c.p[0]) * 16, (y + c.p[1]) * 16, (z + c.p[2]) * 16, u * 16, v * 16, layer, L[k * 3], L[k * 3 + 1], F.shade * L[k * 3 + 2] * 255);
  }
}

function box(blocks: Uint8Array, i: number, x: number, y: number, z: number, b: Box, own: number, light: Uint8Array, layer: (f: number) => number, rot: number): void {
  for (let f = 0; f < 6; f++) {
    const F = FACES[f];
    const edge = f === 0 ? b[4] === 16 : f === 1 ? b[1] === 0 : f === 2 ? b[2] === 0 : f === 3 ? b[5] === 16 : f === 4 ? b[0] === 0 : b[3] === 16;
    if (edge && OPAQUE[blocks[i + F.off]]) continue;
    const l = edge ? Math.max(light[i + F.off] >> 4, own >> 4) : own >> 4;
    const bl = edge ? Math.max(light[i + F.off] & 15, own & 15) : own & 15;
    const lay = layer(f);
    for (const c of F.c) {
      const px = c.p[0] ? b[3] : b[0], py = c.p[1] ? b[4] : b[1], pz = c.p[2] ? b[5] : b[2];
      let u: number, v: number;
      if (f < 2) { u = px; v = pz; }
      else if (f === 2) { u = 16 - px; v = 16 - py; }
      else if (f === 3) { u = px; v = 16 - py; }
      else if (f === 4) { u = pz; v = 16 - py; }
      else { u = 16 - pz; v = 16 - py; }
      if (f === 0) for (let r = 0; r < rot; r++) { const t = u; u = v; v = 16 - t; }
      solid.v(x * 16 + px, y * 16 + py, z * 16 + pz, u, v, lay, l * 17, bl * 17, F.shade * 255);
    }
  }
}

function plane(x: number, y: number, z: number, x0: number, z0: number, x1: number, z1: number, dy: number, layer: number, own: number): void {
  const s = (own >> 4) * 17, b = (own & 15) * 17;
  const X = x * 16, Y = y * 16 + dy, Z = z * 16;
  const q: [number, number, number, number, number][] = [
    [X + x0, Y + 16, Z + z0, 0, 0], [X + x0, Y, Z + z0, 0, 16], [X + x1, Y, Z + z1, 16, 16], [X + x1, Y + 16, Z + z1, 16, 0]];
  for (const k of [0, 1, 2, 3, 3, 2, 1, 0]) {
    const p = q[k];
    solid.v(p[0], p[1], p[2], p[3], p[4], layer, s, b, 235);
  }
}

function torch(x: number, y: number, z: number, m: number, layer: number, own: number): void {
  const s = (own >> 4) * 17, b = 255;
  // 벽에 붙으면 아래쪽은 벽에, 위쪽은 바깥으로 기운다. m-1은 횃불이 향하는 방향
  const d = m ? [[0, -1], [1, 0], [0, 1], [-1, 0]][m - 1] : [0, 0];
  const up = m ? 3 : 0;
  const lean = (h: number): number => (m ? -7 + h * 0.45 : 0);
  for (let f = 0; f < 6; f++) {
    if (f === 1 && !m) continue;
    for (const c of FACES[f].c) {
      const px = c.p[0] ? 9 : 7, pz = c.p[2] ? 9 : 7, py = c.p[1] ? 10 : 0;
      const u = f < 2 ? px : f === 2 ? 16 - px : f === 3 ? px : f === 4 ? pz : 16 - pz;
      const v = f === 0 ? pz - 1 : f === 1 ? pz + 6 : 16 - py;
      const k = lean(py);
      solid.v(x * 16 + px + d[0] * k, y * 16 + py + up, z * 16 + pz + d[1] * k, u, v, layer, s, b, 255);
    }
  }
}

const level = (m: number): number => (m >= 8 ? 8 : 8 - m);
function liquid(blocks: Uint8Array, meta: Uint8Array, light: Uint8Array, x: number, y: number, z: number, i: number, id: number): void {
  const out = id === B.WATER ? water : lava;
  const full = blocks[i + PA] === id;
  /** 모서리 높이: 만나는 네 칸 중 물이 있는 칸의 평균 */
  const corner = (cx: number, cz: number): number => {
    if (full) return 16;
    let sum = 0, n = 0;
    for (const dx of [cx - 1, cx]) for (const dz of [cz - 1, cz]) {
      const j = i + dz * P + dx;
      if (blocks[j + PA] === id) return 16;
      if (blocks[j] === id) { sum += level(meta[j]); n++; } else if (!OPAQUE[blocks[j]] && !LIQUID[blocks[j]]) { n += 0.6; }
    }
    return Math.max(1, Math.round((sum / n) * 1.75));
  };
  const h = [corner(0, 0), corner(1, 0), corner(0, 1), corner(1, 1)];
  const own = light[i];
  for (let f = 0; f < 6; f++) {
    const F = FACES[f], j = i + F.off, nb = blocks[j];
    if (nb === id || (OPAQUE[nb] && !(f === 0 && !full)) || (nb === B.ICE && f !== 0)) continue;
    const a = Math.max(light[j] >> 4, own >> 4) * 17, b = Math.max(light[j] & 15, own & 15) * 17;
    for (const c of F.c) {
      const ht = h[c.p[2] * 2 + c.p[0]];
      const py = c.p[1] ? ht : 0;
      const u = ((f < 4 ? x : z) & 3) * 16 + c.uv[0] * 16;
      const v = f < 2 ? (z & 3) * 16 + c.uv[1] * 16 : (3 - (y & 3)) * 16 + 16 - py;
      out.v((x + c.p[0]) * 16, y * 16 + py, (z + c.p[2]) * 16, u, v, -1, a, id === B.LAVA ? 255 : b, F.shade * 255);
    }
  }
}
