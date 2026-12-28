import { B, BLOCKS, OPAQUE } from '../data/blocks';
import { DIRS } from '../core/const';

/** 1/16 칸 단위 상자 [x0,y0,z0,x1,y1,z1] */
export type Box = readonly [number, number, number, number, number, number];
const FULL: Box[] = [[0, 0, 0, 16, 16, 16]];
const NONE: Box[] = [];
const SLAB: Box[][] = [[[0, 0, 0, 16, 8, 16]], [[0, 8, 0, 16, 16, 16]]];
const HALF: [number, number, number, number][] = [[0, 0, 16, 8], [8, 0, 16, 16], [0, 8, 16, 16], [0, 0, 8, 16]];
const STAIRS: Box[][] = [];
for (let m = 0; m < 8; m++) {
  const [x0, z0, x1, z1] = HALF[m & 3];
  STAIRS[m] = m & 4
    ? [[0, 8, 0, 16, 16, 16], [x0, 0, z0, x1, 8, z1]]
    : [[0, 0, 0, 16, 8, 16], [x0, 8, z0, x1, 16, z1]];
}
/** 문이 붙는 변: 북쪽을 보고 놓으면 남쪽 변에 선다 */
const DOOR: Box[][] = [[[0, 0, 13, 16, 16, 16]], [[0, 0, 0, 3, 16, 16]], [[0, 0, 0, 16, 16, 3]], [[13, 0, 0, 16, 16, 16]]];
const LADDER: Box[][] = [[[0, 0, 14, 16, 16, 16]], [[0, 0, 0, 2, 16, 16]], [[0, 0, 0, 16, 16, 2]], [[14, 0, 0, 16, 16, 16]]];
const TORCH: Box[][] = [[[7, 0, 7, 9, 10, 9]], [[6, 3, 10, 10, 13, 16]], [[0, 3, 6, 6, 13, 10]], [[6, 3, 0, 10, 13, 6]], [[10, 3, 6, 16, 13, 10]]];
const PLANT: Box[] = [[3, 0, 3, 13, 13, 13]];
const CROP: Box[] = [[0, 0, 0, 16, 6, 16]];
const BED: Box[] = [[0, 0, 0, 16, 9, 16]];
const CHEST: Box[] = [[1, 0, 1, 15, 14, 15]];
const LAYER: Box[] = [[0, 0, 0, 16, 2, 16]];
const FARM: Box[] = [[0, 0, 0, 16, 15, 16]];
const CACTUS: Box[] = [[1, 0, 1, 15, 16, 15]];
const FENCE: Box[][] = [];
const FENCE_HIT: Box[][] = [];
for (let c = 0; c < 16; c++) {
  const v: Box[] = [[6, 0, 6, 10, 16, 10]];
  const h: Box[] = [[6, 0, 6, 10, 24, 10]];
  const arm = (x0: number, z0: number, x1: number, z1: number, hx0: number, hz0: number, hx1: number, hz1: number): void => {
    v.push([x0, 6, z0, x1, 9, z1], [x0, 12, z0, x1, 15, z1]);
    h.push([hx0, 0, hz0, hx1, 24, hz1]);
  };
  if (c & 1) arm(7, 0, 9, 6, 6, 0, 10, 6);
  if (c & 2) arm(10, 7, 16, 9, 10, 6, 16, 10);
  if (c & 4) arm(7, 10, 9, 16, 6, 10, 10, 16);
  if (c & 8) arm(0, 7, 6, 9, 0, 6, 6, 10);
  FENCE[c] = v;
  FENCE_HIT[c] = h;
}

export const doorSide = (meta: number): number => (meta & 4 ? (meta + 1) & 3 : meta & 3);

/** 보이는 모양. conn은 울타리가 이어진 방향 비트 */
export function visualBoxes(id: number, meta: number, conn = 0): readonly Box[] {
  switch (BLOCKS[id].shape) {
    case 'air': return NONE;
    case 'slab': return SLAB[meta & 1];
    case 'stairs': return STAIRS[meta & 7];
    case 'door': return DOOR[doorSide(meta)];
    case 'ladder': return LADDER[meta & 3];
    case 'torch': return TORCH[Math.min(meta, 4)];
    case 'cross': return PLANT;
    case 'crop': return CROP;
    case 'bed': return BED;
    case 'chest': return CHEST;
    case 'layer': return LAYER;
    case 'farmland': return FARM;
    case 'cactus': return CACTUS;
    case 'fence': return FENCE[conn];
    default: return FULL;
  }
}

export function collisionBoxes(id: number, meta: number, conn = 0): readonly Box[] {
  const b = BLOCKS[id];
  if (!b.solid) return NONE;
  return b.shape === 'fence' ? FENCE_HIT[conn] : visualBoxes(id, meta, conn);
}

type Get = (x: number, y: number, z: number) => number;
export function fenceConn(get: Get, x: number, y: number, z: number): number {
  let c = 0;
  for (let d = 0; d < 4; d++) {
    const n = get(x + DIRS[d][0], y, z + DIRS[d][1]);
    if (n === B.FENCE || OPAQUE[n]) c |= 1 << d;
  }
  return c;
}
