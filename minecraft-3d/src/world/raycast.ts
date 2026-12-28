import { B, LIQUID } from '../data/blocks';
import { fenceConn, visualBoxes } from './shapes';
import type { World } from './world';

export interface Hit {
  x: number; y: number; z: number; id: number; meta: number;
  /** 맞은 면이 바라보는 쪽 */
  nx: number; ny: number; nz: number;
  t: number;
  px: number; py: number; pz: number;
}

/** 광선과 상자. 맞으면 [거리, 축, 부호] */
export function rayBox(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number,
  x0: number, y0: number, z0: number, x1: number, y1: number, z1: number): [number, number, number] | null {
  let lo = 0, hi = Infinity, ax = -1, sg = 0;
  const o = [ox, oy, oz], d = [dx, dy, dz], a = [x0, y0, z0], b = [x1, y1, z1];
  for (let i = 0; i < 3; i++) {
    if (Math.abs(d[i]) < 1e-9) {
      if (o[i] < a[i] || o[i] > b[i]) return null;
      continue;
    }
    let t0 = (a[i] - o[i]) / d[i], t1 = (b[i] - o[i]) / d[i], s = -1;
    if (t0 > t1) { [t0, t1] = [t1, t0]; s = 1; }
    if (t0 > lo) { lo = t0; ax = i; sg = s; }
    if (t1 < hi) hi = t1;
    if (lo > hi) return null;
  }
  return [lo, ax, sg];
}

export function raycast(w: World, ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, max: number, liquids = false): Hit | null {
  let x = Math.floor(ox), y = Math.floor(oy), z = Math.floor(oz);
  const sx = Math.sign(dx), sy = Math.sign(dy), sz = Math.sign(dz);
  const ix = sx ? Math.abs(1 / dx) : Infinity, iy = sy ? Math.abs(1 / dy) : Infinity, iz = sz ? Math.abs(1 / dz) : Infinity;
  let tx = sx ? (sx > 0 ? x + 1 - ox : ox - x) * ix : Infinity;
  let ty = sy ? (sy > 0 ? y + 1 - oy : oy - y) * iy : Infinity;
  let tz = sz ? (sz > 0 ? z + 1 - oz : oz - z) * iz : Infinity;
  let t = 0;
  while (t <= max) {
    const id = w.get(x, y, z);
    if (id !== B.AIR && (!LIQUID[id] || (liquids && w.meta(x, y, z) === 0))) {
      const meta = w.meta(x, y, z);
      let best: [number, number, number] | null = null;
      for (const b of visualBoxes(id, meta, id === B.FENCE ? fenceConn(w.get, x, y, z) : 0)) {
        const h = rayBox(ox, oy, oz, dx, dy, dz, x + b[0] / 16, y + b[1] / 16, z + b[2] / 16, x + b[3] / 16, y + b[4] / 16, z + b[5] / 16);
        if (h && h[0] <= max && (!best || h[0] < best[0])) best = h;
      }
      if (best) {
        const [d, a, s] = best;
        return { x, y, z, id, meta, nx: a === 0 ? s : 0, ny: a === 1 ? s : 0, nz: a === 2 ? s : 0, t: d, px: ox + dx * d, py: oy + dy * d, pz: oz + dz * d };
      }
    }
    if (tx < ty && tx < tz) { t = tx; tx += ix; x += sx; }
    else if (ty < tz) { t = ty; ty += iy; y += sy; }
    else { t = tz; tz += iz; z += sz; }
    if (!sx && !sy && !sz) return null;
  }
  return null;
}
