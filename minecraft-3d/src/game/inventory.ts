import { ITEMS, maxStack, type Stack } from '../data/items';

export type Slot = Stack | null;
export const same = (a: Slot, b: Slot): boolean => !!a && !!b && a.id === b.id && !a.dmg && !b.dmg;

/** 배열의 칸들에 넣는다. 같은 것 위에 먼저 쌓고, 빈 칸을 쓴다. 못 넣은 개수를 돌려준다 */
export function pour(slots: Slot[], order: number[], s: Stack): number {
  let left = s.count;
  const max = maxStack(s.id);
  for (const i of order) {
    const t = slots[i];
    if (!left) break;
    if (same(t, s) && t!.count < max) {
      const n = Math.min(left, max - t!.count);
      t!.count += n;
      left -= n;
    }
  }
  for (const i of order) {
    if (!left) break;
    if (!slots[i]) {
      const n = Math.min(left, max);
      slots[i] = { ...s, count: n };
      left -= n;
    }
  }
  return left;
}

const ALL = Array.from({ length: 36 }, (_, i) => i);

export class Inventory {
  /** 0..8 단축칸, 9..35 배낭 */
  slots: Slot[] = Array(36).fill(null);
  armor: Slot[] = Array(4).fill(null);
  sel = 0;

  get held(): Slot { return this.slots[this.sel]; }
  get heldId(): number { return this.held?.id ?? 0; }

  add(s: Stack): number { return pour(this.slots, ALL, s); }
  count(ids: number[]): number { return this.slots.reduce((n, s) => n + (s && ids.includes(s.id) ? s.count : 0), 0); }
  /** 하나 꺼낸다. 없으면 0 */
  take(ids: number[]): number {
    const i = this.slots.findIndex((s) => s && ids.includes(s.id) && !s.dmg);
    if (i < 0) return 0;
    const s = this.slots[i]!;
    if (--s.count <= 0) this.slots[i] = null;
    return s.id;
  }
  useHeld(n = 1): void {
    const s = this.held;
    if (s && (s.count -= n) <= 0) this.slots[this.sel] = null;
  }
  /** 손에 든 도구를 닳게 한다. 부서지면 true */
  wearHeld(n = 1): boolean {
    const s = this.held;
    const d = s && ITEMS[s.id].durability;
    if (!s || !d) return false;
    s.dmg = (s.dmg ?? 0) + n;
    if (s.dmg < d) return false;
    this.slots[this.sel] = null;
    return true;
  }
  get armorPoints(): number { return this.armor.reduce((n, s) => n + (s ? ITEMS[s.id].armor!.points : 0), 0); }
  wearArmor(n: number): boolean {
    let broke = false;
    this.armor.forEach((s, i) => {
      if (!s) return;
      s.dmg = (s.dmg ?? 0) + n;
      if (s.dmg >= ITEMS[s.id].durability!) {
        this.armor[i] = null;
        broke = true;
      }
    });
    return broke;
  }
  /** 가진 것을 모두 비워 돌려준다 */
  empty(): Stack[] {
    const out = [...this.slots, ...this.armor].filter((s): s is Stack => !!s);
    this.slots.fill(null);
    this.armor.fill(null);
    return out;
  }
}
