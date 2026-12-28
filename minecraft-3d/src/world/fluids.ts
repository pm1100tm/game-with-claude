import { B, BLOCKS, LIQUID } from '../data/blocks';
import type { World } from './world';

const key = (x: number, y: number, z: number): number => ((x + 0x100000) * 0x200000 + (z + 0x100000)) * 128 + y;
const SIDE = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const DELAY = { [B.WATER]: 5, [B.LAVA]: 20 } as Record<number, number>;
const STEP = { [B.WATER]: 1, [B.LAVA]: 2 } as Record<number, number>;

/** meta: 0 원천, 1..7 흐르는 물(클수록 얕다), 8 떨어지는 물 */
export class Fluids {
  private due = new Map<number, number>();
  private now = 0;

  constructor(private w: World, private onFizz: (x: number, y: number, z: number) => void = () => {},
    private onWash: (x: number, y: number, z: number, id: number, meta: number) => void = () => {}) {}

  get pending(): number { return this.due.size; }
  /** 아직 다 퍼지지 않은 자리들. 저장했다가 load로 되돌린다 */
  save(): number[] { return [...this.due.keys()]; }
  load(keys: number[]): void { for (const k of keys) this.due.set(k, this.now + 5); }

  /** 블록이 바뀐 자리와 그 이웃의 액체를 깨운다 */
  wake(x: number, y: number, z: number): void {
    this.schedule(x, y, z);
    this.schedule(x, y + 1, z);
    this.schedule(x, y - 1, z);
    for (const [dx, dz] of SIDE) this.schedule(x + dx, y, z + dz);
  }
  private schedule(x: number, y: number, z: number): void {
    const id = this.w.get(x, y, z);
    if (!LIQUID[id]) return;
    const k = key(x, y, z);
    if (!this.due.has(k)) this.due.set(k, this.now + DELAY[id]);
  }

  tick(): void {
    this.now++;
    if (!this.due.size) return;
    let budget = 400;
    for (const [k, t] of this.due) {
      if (t > this.now) continue;
      const y = k % 128, r = (k - y) / 128;
      const zz = r % 0x200000, x = (r - zz) / 0x200000 - 0x100000, z = zz - 0x100000;
      if (!this.w.loaded(x, z)) {
        // 멀어져 내려간 땅이면 돌아올 때까지 남겨 둔다
        this.due.set(k, this.now + 40);
        continue;
      }
      if (budget-- <= 0) break;
      this.due.delete(k);
      this.update(x, y, z);
    }
  }

  private passable(id: number, liquid: number): boolean {
    if (id === B.AIR) return true;
    if (LIQUID[id]) return id !== liquid;
    const s = BLOCKS[id].shape;
    return s === 'cross' || s === 'crop' || s === 'torch' || s === 'layer';
  }
  /** 옆으로 퍼지는 상태인가: 원천이거나 아래가 막혀 있을 때 */
  private feeds(x: number, y: number, z: number, id: number): number {
    if (this.w.get(x, y, z) !== id) return 99;
    const m = this.w.meta(x, y, z);
    if (m === 0) return 0;
    const below = this.w.get(x, y - 1, z);
    if (this.passable(below, id) || (below === id && this.w.meta(x, y - 1, z) !== 0)) return 99;
    return m >= 8 ? 0 : m;
  }

  private update(x: number, y: number, z: number): void {
    const w = this.w, id = w.get(x, y, z);
    if (!LIQUID[id] || !w.loaded(x, z)) return;
    let m = w.meta(x, y, z);
    const step = STEP[id];
    if (m !== 0) {
      let want = 99, sources = 0;
      if (w.get(x, y + 1, z) === id) want = 8;
      else for (const [dx, dz] of SIDE) {
        want = Math.min(want, this.feeds(x + dx, y, z + dz, id) + step);
        if (w.get(x + dx, y, z + dz) === id && w.meta(x + dx, y, z + dz) === 0) sources++;
      }
      const below = w.get(x, y - 1, z);
      if (id === B.WATER && sources >= 2 && (BLOCKS[below].solid || (below === id && w.meta(x, y - 1, z) === 0))) want = 0;
      if (want > 8 || (want === 8 && w.get(x, y + 1, z) !== id)) {
        w.set(x, y, z, B.AIR);
        this.wake(x, y, z);
        return;
      }
      if (want !== m) {
        w.set(x, y, z, id, want);
        this.wake(x, y, z);
        m = want;
      }
    }
    if (this.react(x, y, z, id, m)) return;
    const below = w.get(x, y - 1, z);
    const down = y > 0 && this.passable(below, id);
    if (down) this.flow(x, y - 1, z, id, 8, below);
    else if (below === id && w.meta(x, y - 1, z) !== 0 && w.meta(x, y - 1, z) !== 8) {
      w.set(x, y - 1, z, id, 8);
      this.wake(x, y - 1, z);
    }
    if (m === 0 || !(down || (below === id && w.meta(x, y - 1, z) !== 0))) {
      const n = (m >= 8 ? 0 : m) + step;
      if (n < 8) for (const [dx, dz] of SIDE) {
        const o = w.get(x + dx, y, z + dz);
        if (!w.loaded(x + dx, z + dz)) {
          // 옆 땅이 아직 없으면 나중에 다시 퍼진다
          this.due.set(key(x, y, z), this.now + 40);
          continue;
        }
        if (this.passable(o, id)) this.flow(x + dx, y, z + dz, id, n, o);
        else if (o === id) {
          const om = w.meta(x + dx, y, z + dz);
          if (om > n && om < 8) {
            w.set(x + dx, y, z + dz, id, n);
            this.wake(x + dx, y, z + dz);
          }
        }
      }
    }
  }

  private flow(x: number, y: number, z: number, id: number, m: number, old: number): void {
    if (LIQUID[old]) {
      // 물과 용암이 만난다
      const lava = old === B.LAVA;
      const made = lava ? (this.w.meta(x, y, z) === 0 ? B.OBSIDIAN : B.COBBLE) : B.STONE;
      this.w.set(x, y, z, made);
      this.onFizz(x, y, z);
      return;
    }
    if (old !== B.AIR) this.onWash(x, y, z, old, this.w.meta(x, y, z));
    this.w.set(x, y, z, id, m);
    this.wake(x, y, z);
  }

  /** 용암이 물에 닿았으면 굳는다 */
  private react(x: number, y: number, z: number, id: number, m: number): boolean {
    const w = this.w;
    if (id === B.LAVA) {
      if (w.get(x, y + 1, z) === B.WATER || SIDE.some(([dx, dz]) => w.get(x + dx, y, z + dz) === B.WATER)) {
        w.set(x, y, z, m === 0 ? B.OBSIDIAN : B.COBBLE);
        this.onFizz(x, y, z);
        return true;
      }
    } else for (const [dx, dy, dz] of [[1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1], [0, -1, 0]])
      if (w.get(x + dx, y + dy, z + dz) === B.LAVA) {
        w.set(x + dx, y + dy, z + dz, w.meta(x + dx, y + dy, z + dz) === 0 ? B.OBSIDIAN : B.COBBLE);
        this.onFizz(x + dx, y + dy, z + dz);
      }
    return false;
  }
}
