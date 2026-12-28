import { AREA, H, VOL } from '../core/const';
import { ABSORB, EMIT } from '../data/blocks';
import { topOf } from './chunk';

const queue = new Int32Array(VOL * 4);

/** 청크 하나 안에서만 빛을 채운다. 옆 청크와는 World.stitch가 잇는다 */
export function initLight(blocks: Uint8Array, light: Uint8Array): void {
  const top = topOf(blocks);
  light.fill(0);
  light.fill(0xf0, Math.min(VOL, (top + 1) << 8));
  let n = 0;
  for (let c = 0; c < AREA; c++) {
    let lv = 15;
    for (let y = top; y >= 0 && lv > 0; y--) {
      const i = (y << 8) | c;
      const a = ABSORB[blocks[i]];
      if (a >= 15) break;
      if (a > 0 || lv < 15) lv -= Math.max(1, a);
      if (lv <= 0) break;
      light[i] = lv << 4;
    }
  }
  // 옆이 더 어두운 칸만 퍼뜨리기 시작한다
  for (let i = 0; i < (top + 1) << 8; i++) {
    const s = light[i] >> 4;
    if (s < 2) continue;
    const x = i & 15, z = (i >> 4) & 15;
    if ((x > 0 && light[i - 1] >> 4 < s - 1) || (x < 15 && light[i + 1] >> 4 < s - 1) ||
      (z > 0 && light[i - 16] >> 4 < s - 1) || (z < 15 && light[i + 16] >> 4 < s - 1) || (i >= 256 && light[i - 256] >> 4 < s - 1)) queue[n++] = i;
  }
  flood(blocks, light, n, 4);
  n = 0;
  for (let i = 0; i < (top + 1) << 8; i++) {
    const e = EMIT[blocks[i]];
    if (e) {
      light[i] = (light[i] & 0xf0) | e;
      queue[n++] = i;
    }
  }
  flood(blocks, light, n, 0);
}

function flood(blocks: Uint8Array, light: Uint8Array, n: number, sh: number): void {
  const keep = sh ? 0x0f : 0xf0;
  const cap = queue.length;
  for (let h = 0; h < n; h++) {
    const i = queue[h % cap];
    const lv = (light[i] >> sh) & 15;
    if (lv < 2) continue;
    const x = i & 15, z = (i >> 4) & 15, y = i >> 8;
    for (let d = 0; d < 6; d++) {
      let j: number;
      if (d === 0) { if (x === 0) continue; j = i - 1; }
      else if (d === 1) { if (x === 15) continue; j = i + 1; }
      else if (d === 2) { if (z === 0) continue; j = i - 16; }
      else if (d === 3) { if (z === 15) continue; j = i + 16; }
      else if (d === 4) { if (y === 0) continue; j = i - 256; }
      else { if (y === H - 1) continue; j = i + 256; }
      const a = ABSORB[blocks[j]];
      if (a >= 15) continue;
      const nl = sh && d === 4 && lv === 15 && a === 0 ? 15 : lv - Math.max(1, a);
      if (nl > ((light[j] >> sh) & 15)) {
        light[j] = (light[j] & keep) | (nl << sh);
        queue[n++ % cap] = j;
      }
    }
  }
}
