import { VOL } from '../core/const';

/** 같은 값이 이어지는 구간을 (길이, 값)으로 줄인다. 길이는 7비트씩 나눠 적는다 */
function pack(src: Uint8Array, out: number[]): void {
  for (let i = 0; i < src.length;) {
    let j = i + 1;
    while (j < src.length && src[j] === src[i]) j++;
    let n = j - i;
    while (n > 127) { out.push((n & 127) | 128); n >>= 7; }
    out.push(n, src[i]);
    i = j;
  }
}
function unpack(src: Uint8Array, p: number, dst: Uint8Array): number {
  let i = 0;
  while (i < dst.length) {
    let n = 0, s = 0, b: number;
    do {
      b = src[p++];
      n |= (b & 127) << s;
      s += 7;
    } while (b & 128);
    if (!n || p >= src.length || i + n > dst.length) throw new Error('저장된 청크가 깨졌습니다');
    dst.fill(src[p++], i, i + n);
    i += n;
  }
  return p;
}
export function encodeChunk(blocks: Uint8Array, meta: Uint8Array): Uint8Array {
  const out: number[] = [];
  pack(blocks, out);
  pack(meta, out);
  return Uint8Array.from(out);
}
export function decodeChunk(b: Uint8Array): { blocks: Uint8Array; meta: Uint8Array } {
  const blocks = new Uint8Array(VOL), meta = new Uint8Array(VOL);
  unpack(b, unpack(b, 0, blocks), meta);
  return { blocks, meta };
}
