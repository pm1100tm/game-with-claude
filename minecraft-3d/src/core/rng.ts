export type Rng = () => number;

export function mulberry(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** 좌표마다 고정된 32비트 해시 */
export function hash(seed: number, x: number, y: number, z = 0): number {
  let h = seed ^ Math.imul(x, 0x27d4eb2d) ^ Math.imul(y, 0x165667b1) ^ Math.imul(z, 0x9e3779b1);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
}
export const hash01 = (seed: number, x: number, y: number, z = 0): number => hash(seed, x, y, z) / 4294967296;

/** 숫자면 그대로, 글자면 해시. 비어 있으면 무작위 */
export function parseSeed(text: string): number {
  const t = text.trim();
  if (!t) return (Math.random() * 0x7fffffff) | 0;
  if (/^-?\d{1,9}$/.test(t)) return parseInt(t, 10);
  let h = 7;
  for (const ch of t) h = (Math.imul(h, 31) + ch.codePointAt(0)!) | 0;
  return h;
}
