import type { Runner } from '../game/stream';
import type { Done, Job } from './jobs';

/** 지형 만들기와 메시 만들기를 여러 워커에 나눠 맡긴다 */
export class Pool implements Runner {
  private workers: { w: Worker; busy: number }[] = [];
  private queue: Job[] = [];
  private cbs = new Map<number, (d: Done) => void>();
  private n = 0;

  constructor(size = Math.min(4, Math.max(1, (navigator.hardwareConcurrency || 4) - 2))) {
    for (let i = 0; i < size; i++) {
      const s = { w: new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' }), busy: 0 };
      s.w.onmessage = (e: MessageEvent<Done>) => {
        s.busy--;
        const cb = this.cbs.get(e.data.id);
        this.cbs.delete(e.data.id);
        this.pump();
        cb?.(e.data);
      };
      s.w.onerror = (e) => console.error('워커 오류', e.message);
      this.workers.push(s);
    }
  }
  get load(): number { return this.cbs.size; }
  run(job: Parameters<Runner['run']>[0], cb: (d: Done) => void, urgent = false): void {
    const j = { ...job, id: ++this.n } as Job;
    this.cbs.set(j.id, cb);
    if (urgent) this.queue.unshift(j);
    else this.queue.push(j);
    this.pump();
  }
  private pump(): void {
    for (const s of this.workers) while (s.busy < 2 && this.queue.length) {
      const j = this.queue.shift()!;
      s.busy++;
      s.w.postMessage(j, j.type === 'mesh' ? [j.input.blocks.buffer, j.input.meta.buffer, j.input.light.buffer, j.input.biome.buffer] as Transferable[] : []);
    }
  }
  destroy(): void {
    for (const s of this.workers) s.w.terminate();
    this.cbs.clear();
    this.queue = [];
  }
}
