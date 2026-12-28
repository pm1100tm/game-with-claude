import { AREA, H, VOL } from '../core/const';

export class Chunk {
  /** 플레이어나 세계의 변화가 있었는가 (저장 대상) */
  modified = false;
  /** 메시를 다시 만들어야 하는가 */
  dirty = true;
  /** 메시 요청 번호. 늦게 도착한 옛 결과를 버릴 때 쓴다 */
  rev = 0;
  meshed = false;
  /** 비어 있지 않은 가장 높은 칸 */
  top = 0;

  constructor(
    readonly cx: number,
    readonly cz: number,
    readonly blocks: Uint8Array = new Uint8Array(VOL),
    readonly meta: Uint8Array = new Uint8Array(VOL),
    readonly light: Uint8Array = new Uint8Array(VOL),
    readonly biome: Uint8Array = new Uint8Array(AREA),
  ) {
    this.top = topOf(blocks);
  }
}

export function topOf(blocks: Uint8Array): number {
  for (let y = H - 1; y > 0; y--) {
    const o = y << 8;
    for (let i = 0; i < AREA; i++) if (blocks[o + i]) return y;
  }
  return 0;
}
