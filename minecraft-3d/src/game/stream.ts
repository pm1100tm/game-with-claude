import { chunkKey, CS } from '../core/const';
import { decodeChunk, encodeChunk } from '../save/codec';
import { Chunk } from '../world/chunk';
import type { Done, Job } from '../world/jobs';
import type { World } from '../world/world';

type Plain<T> = T extends unknown ? Omit<T, 'id'> : never;
/** 일을 시키고 결과를 나중에 받는다. 브라우저에서는 워커 묶음, 테스트에서는 즉시 실행 */
export interface Runner { run(job: Plain<Job>, cb: (d: Done) => void, urgent?: boolean): void; readonly load: number }

/** 플레이어 둘레의 청크를 불러오고 내린다 */
export class Stream {
  /** 저장된(한 번이라도 고친) 청크 전체. DB는 쓰기만 한다 */
  readonly saved: Map<number, Uint8Array>;
  private unsaved = new Set<number>();
  private pending = new Set<number>();
  private order: [number, number][] = [];
  private orderR = -1;
  onLoad: (c: Chunk) => void = () => {};
  onUnload: (c: Chunk) => void = () => {};

  constructor(private w: World, private runner: Runner, saved: Map<number, Uint8Array>) { this.saved = saved; }

  update(px: number, pz: number, radius: number): void {
    const cx = Math.floor(px / CS), cz = Math.floor(pz / CS), r = radius + 1;
    if (this.orderR !== r) {
      this.orderR = r;
      this.order = [];
      for (let x = -r; x <= r; x++) for (let z = -r; z <= r; z++) if (x * x + z * z <= (r + 0.5) ** 2 + r) this.order.push([x, z]);
      this.order.sort((a, b) => a[0] ** 2 + a[1] ** 2 - b[0] ** 2 - b[1] ** 2);
    }
    for (const [dx, dz] of this.order) {
      if (this.pending.size >= 12) break;
      const x = cx + dx, z = cz + dz, k = chunkKey(x, z);
      if (this.w.chunks.has(k) || this.pending.has(k)) continue;
      this.pending.add(k);
      let saved: { blocks: Uint8Array; meta: Uint8Array } | undefined;
      const s = this.saved.get(k);
      if (s) try { saved = decodeChunk(s); } catch (e) { console.warn(e); }
      this.runner.run({ type: 'gen', seed: this.w.seed, cx: x, cz: z, saved }, (d) => {
        if (d.type !== 'gen' || !this.pending.delete(k)) return;
        const c = new Chunk(x, z, d.blocks, d.meta, d.light, d.biome);
        this.w.add(c);
        this.onLoad(c);
      });
    }
    const far = r + 2;
    for (const c of this.w.chunks.values()) if (Math.abs(c.cx - cx) > far || Math.abs(c.cz - cz) > far) {
      this.keep(c);
      this.onUnload(c);
      this.w.remove(c.cx, c.cz);
    }
  }
  private keep(c: Chunk): void {
    if (!c.modified) return;
    const k = chunkKey(c.cx, c.cz);
    this.saved.set(k, encodeChunk(c.blocks, c.meta));
    this.unsaved.add(k);
    c.modified = false;
  }
  /** 지난번 저장 뒤 바뀐 청크들 */
  changes(): Map<number, Uint8Array> {
    for (const c of this.w.chunks.values()) this.keep(c);
    const out = new Map([...this.unsaved].map((k) => [k, this.saved.get(k)!]));
    this.unsaved.clear();
    return out;
  }
  /** 저장에 실패했을 때 다음번에 다시 쓰게 한다 */
  retry(keys: Iterable<number>): void { for (const k of keys) this.unsaved.add(k); }
}
