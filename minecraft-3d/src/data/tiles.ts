import { BLOCKS } from './blocks';

/** 텍스처 배열의 층 번호. 그리는 코드는 render/textures.ts */
export const TILES: string[] = [];
const map = new Map<string, number>();
const add = (n: string): void => {
  if (!map.has(n)) {
    map.set(n, TILES.length);
    TILES.push(n);
  }
};
for (const b of BLOCKS) b.tex.forEach(add);
['grass_top_1', 'grass_side_1', 'grass_top_2', 'grass_side_2', 'farmland_wet', 'wheat1', 'wheat2', 'wheat3'].forEach(add);
for (let i = 0; i < 10; i++) add('crack' + i);

export const tile = (n: string): number => {
  const v = map.get(n);
  if (v === undefined) throw new Error('없는 그림: ' + n);
  return v;
};

/** 블록 id*4 + (0 위, 1 아래, 2 옆, 3 앞) */
export const BLOCK_TILES = new Uint8Array(256 * 4);
for (const b of BLOCKS) {
  const t = b.tex.map(tile);
  BLOCK_TILES[b.id * 4] = t[0];
  BLOCK_TILES[b.id * 4 + 1] = t[1] ?? t[0];
  BLOCK_TILES[b.id * 4 + 2] = t[2] ?? t[0];
  BLOCK_TILES[b.id * 4 + 3] = t[3] ?? t[2] ?? t[0];
}
