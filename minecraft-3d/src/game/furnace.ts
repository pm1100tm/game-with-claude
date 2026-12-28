import { I, maxStack } from '../data/items';
import { FUEL, SMELT, SMELT_TIME } from '../data/recipes';
import type { Slot } from './inventory';

export class Furnace {
  readonly kind = 'furnace';
  /** 0 재료, 1 연료, 2 결과 */
  slots: Slot[] = [null, null, null];
  burn = 0;
  burnMax = 1;
  cook = 0;

  get lit(): boolean { return this.burn > 0; }
  private can(): boolean {
    const [a, , o] = this.slots;
    const r = a && SMELT[a.id];
    return !!r && (!o || (o.id === r && o.count < maxStack(r)));
  }
  tick(dt: number): void {
    if (this.burn > 0) this.burn = Math.max(0, this.burn - dt);
    const can = this.can();
    if (can && this.burn <= 0) {
      const f = this.slots[1];
      if (f && FUEL[f.id]) {
        this.burn = this.burnMax = FUEL[f.id];
        if (f.id === I.LAVA_BUCKET) this.slots[1] = { id: I.BUCKET, count: 1 };
        else if (--f.count <= 0) this.slots[1] = null;
      }
    }
    if (can && this.burn > 0) {
      this.cook += dt;
      if (this.cook >= SMELT_TIME) {
        this.cook = 0;
        const a = this.slots[0]!, r = SMELT[a.id], o = this.slots[2];
        if (o) o.count++;
        else this.slots[2] = { id: r, count: 1 };
        if (--a.count <= 0) this.slots[0] = null;
      }
    } else this.cook = Math.max(0, this.cook - dt * 2);
  }
}
export class ChestBox {
  readonly kind = 'chest';
  slots: Slot[] = Array(27).fill(null);
}
export type Tile = Furnace | ChestBox;
