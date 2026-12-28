/**
 * 정지 WebP 여러 장을 애니메이션 WebP 하나로 묶는다.
 * 컨테이너 규격: https://developers.google.com/speed/webp/docs/riff_container
 */
export interface WebpFrame { data: Uint8Array; ms: number }

const tag = (s: string) => Uint8Array.from(s, (c) => c.charCodeAt(0));
const u24 = (n: number) => [n & 0xff, (n >> 8) & 0xff, (n >> 16) & 0xff];

function chunk(name: string, ...payload: Uint8Array[]): Uint8Array {
  const size = payload.reduce((n, p) => n + p.length, 0);
  const out = new Uint8Array(8 + size + (size % 2));
  out.set(tag(name));
  new DataView(out.buffer).setUint32(4, size, true);
  let at = 8;
  for (const p of payload) { out.set(p, at); at += p.length; }
  return out;
}

/** 정지 WebP에서 픽셀 데이터 청크(ALPH, VP8, VP8L)만 꺼낸다. */
function imageChunks(webp: Uint8Array): Uint8Array[] {
  const name = (at: number) => String.fromCharCode(...webp.subarray(at, at + 4));
  if (name(0) !== 'RIFF' || name(8) !== 'WEBP') throw new Error('WebP 데이터가 아닙니다.');
  const view = new DataView(webp.buffer, webp.byteOffset, webp.byteLength);
  const found: Uint8Array[] = [];
  for (let at = 12; at + 8 <= webp.length;) {
    const size = view.getUint32(at + 4, true);
    if (['ALPH', 'VP8 ', 'VP8L'].includes(name(at))) found.push(chunk(name(at), webp.subarray(at + 8, at + 8 + size)));
    at += 8 + size + (size % 2);
  }
  if (!found.length) throw new Error('WebP에 이미지 데이터가 없습니다.');
  return found;
}

export function muxAnimatedWebp({ width, height, loop, frames }: { width: number; height: number; loop: number; frames: WebpFrame[] }): Uint8Array<ArrayBuffer> {
  const ANIMATION = 0x02, ALPHA = 0x10, NO_BLEND = 0x02;
  const size = [...u24(width - 1), ...u24(height - 1)];
  const chunks = [
    chunk('VP8X', Uint8Array.from([ANIMATION | ALPHA, 0, 0, 0, ...size])),
    chunk('ANIM', Uint8Array.from([0, 0, 0, 0, loop & 0xff, loop >> 8])),
    ...frames.map((f) => chunk('ANMF', Uint8Array.from([...u24(0), ...u24(0), ...size, ...u24(Math.round(f.ms)), NO_BLEND]), ...imageChunks(f.data))),
  ];
  return chunk('RIFF', tag('WEBP'), ...chunks) as Uint8Array<ArrayBuffer>;
}
