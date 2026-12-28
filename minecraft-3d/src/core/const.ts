export const CS = 16;
export const H = 128;
export const SEA = 48;
export const AREA = CS * CS;
export const VOL = AREA * H;
/** 하루 길이(초). 0 = 해뜰녘, 0.25 = 정오, 0.5 = 해질녘, 0.75 = 자정 */
export const DAY = 1200;
export const TICK = 1 / 20;

export const idx = (x: number, y: number, z: number): number => (y << 8) | (z << 4) | x;
export const chunkKey = (cx: number, cz: number): number => (cx + 0x100000) * 0x200000 + (cz + 0x100000);

/** 방향: 0 북(-z), 1 동(+x), 2 남(+z), 3 서(-x) */
export const DIRS: readonly (readonly [number, number])[] = [[0, -1], [1, 0], [0, 1], [-1, 0]];

export const clamp = (v: number, a: number, b: number): number => (v < a ? a : v > b ? b : v);
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
export const smooth = (a: number, b: number, v: number): number => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
