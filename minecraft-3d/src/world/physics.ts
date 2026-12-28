import { B, BLOCKS, SOLID } from '../data/blocks';
import { collisionBoxes, fenceConn } from './shapes';
import type { World } from './world';

/** 발밑 가운데가 (x,y,z), 가로 w, 높이 h */
export interface Body { x: number; y: number; z: number; vx: number; vy: number; vz: number; w: number; h: number; ground: boolean; wall: boolean }
type AABB = [number, number, number, number, number, number];
const EPS = 1e-6;

export function collect(w: World, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number): AABB[] {
  const out: AABB[] = [];
  // 울타리는 한 칸보다 높아서 한 칸 아래까지 살핀다
  for (let x = Math.floor(x0); x <= Math.floor(x1); x++) for (let z = Math.floor(z0); z <= Math.floor(z1); z++) {
    if (!w.loaded(x, z)) {
      out.push([x, -1e3, z, x + 1, 1e3, z + 1]);
      continue;
    }
    for (let y = Math.floor(y0) - 1; y <= Math.floor(y1); y++) {
      const id = w.get(x, y, z);
      if (!SOLID[id]) continue;
      for (const b of collisionBoxes(id, w.meta(x, y, z), id === B.FENCE ? fenceConn(w.get, x, y, z) : 0)) {
        const a: AABB = [x + b[0] / 16, y + b[1] / 16, z + b[2] / 16, x + b[3] / 16, y + b[4] / 16, z + b[5] / 16];
        if (a[0] < x1 && a[3] > x0 && a[1] < y1 && a[4] > y0 && a[2] < z1 && a[5] > z0) out.push(a);
      }
    }
  }
  return out;
}

function sweep(bs: AABB[], e: AABB, axis: 0 | 1 | 2, d: number): number {
  const p = (axis + 1) % 3, q = (axis + 2) % 3;
  for (const b of bs) {
    if (e[p] >= b[p + 3] - EPS || e[p + 3] <= b[p] + EPS || e[q] >= b[q + 3] - EPS || e[q + 3] <= b[q] + EPS) continue;
    if (d > 0 && b[axis] >= e[axis + 3] - EPS) d = Math.min(d, Math.max(0, b[axis] - e[axis + 3] - EPS));
    else if (d < 0 && b[axis + 3] <= e[axis] + EPS) d = Math.max(d, Math.min(0, b[axis + 3] - e[axis] + EPS));
  }
  return d;
}
const shift = (e: AABB, axis: number, d: number): void => { e[axis] += d; e[axis + 3] += d; };

/** 부딪히며 움직인다. step만큼의 턱은 걸어 올라간다 */
export function moveBox(w: World, b: Body, dx: number, dy: number, dz: number, step = 0): void {
  const r = b.w / 2;
  const e: AABB = [b.x - r, b.y, b.z - r, b.x + r, b.y + b.h, b.z + r];
  const bs = collect(w, e[0] + Math.min(dx, 0) - 0.01, e[1] + Math.min(dy, 0) - 0.01, e[2] + Math.min(dz, 0) - 0.01,
    e[3] + Math.max(dx, 0) + 0.01, e[4] + Math.max(dy, 0) + step + 0.01, e[5] + Math.max(dz, 0) + 0.01);
  const my = sweep(bs, e, 1, dy);
  shift(e, 1, my);
  const ground = dy < 0 && my !== dy;
  const start: AABB = [...e];
  const mx = sweep(bs, e, 0, dx);
  shift(e, 0, mx);
  const mz = sweep(bs, e, 2, dz);
  shift(e, 2, mz);
  let hitX = mx !== dx, hitZ = mz !== dz;
  if (step > 0 && (ground || b.ground) && (hitX || hitZ)) {
    const s = start;
    const up = sweep(bs, s, 1, step);
    shift(s, 1, up);
    const ux = sweep(bs, s, 0, dx);
    shift(s, 0, ux);
    const uz = sweep(bs, s, 2, dz);
    shift(s, 2, uz);
    shift(s, 1, sweep(bs, s, 1, -up));
    if (ux * ux + uz * uz > mx * mx + mz * mz + 1e-9) {
      for (let i = 0; i < 6; i++) e[i] = s[i];
      hitX = ux !== dx;
      hitZ = uz !== dz;
    }
  }
  b.x = (e[0] + e[3]) / 2;
  b.y = e[1];
  b.z = (e[2] + e[5]) / 2;
  if (hitX) b.vx = 0;
  if (hitZ) b.vz = 0;
  if (my !== dy) b.vy = 0;
  b.ground = ground;
  b.wall = hitX || hitZ;
}

export function boxFree(w: World, x: number, y: number, z: number, wd: number, h: number): boolean {
  const r = wd / 2;
  return collect(w, x - r + EPS, y + EPS, z - r + EPS, x + r - EPS, y + h - EPS, z + r - EPS).length === 0;
}

/** 몸이 닿은 칸들에 이 조건의 블록이 있는가 */
export function touches(w: World, b: { x: number; y: number; z: number; w: number; h: number }, test: (id: number, y: number, meta: number) => boolean, grow = 0): boolean {
  const r = b.w / 2 + grow;
  for (let x = Math.floor(b.x - r); x <= Math.floor(b.x + r); x++)
    for (let y = Math.floor(b.y - grow); y <= Math.floor(b.y + b.h); y++)
      for (let z = Math.floor(b.z - r); z <= Math.floor(b.z + r); z++)
        if (test(w.get(x, y, z), y, w.meta(x, y, z))) return true;
  return false;
}
export const isSolid = (id: number): boolean => BLOCKS[id].solid;
