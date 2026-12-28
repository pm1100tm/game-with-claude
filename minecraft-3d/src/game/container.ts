import { ITEMS, maxStack, type Stack } from '../data/items';
import { FUEL, matchRecipe, SMELT, type Recipe } from '../data/recipes';
import type { Furnace, Tile } from './furnace';
import { pour, same, type Inventory, type Slot } from './inventory';

export type MenuKind = 'inventory' | 'table' | 'furnace' | 'chest';
export type Group = 'main' | 'hot' | 'armor' | 'grid' | 'out' | 'box' | 'input' | 'fuel' | 'result';
interface Ref { arr: Slot[]; i: number; group: Group }

/** 열린 창 하나. 화면은 slots의 순서와 group만 보고 그린다 */
export class Menu {
  readonly refs: Ref[] = [];
  readonly grid: Slot[];
  readonly gw: number;
  cursor: Slot = null;
  recipe: Recipe | null = null;
  onCraft: ((id: number, n: number) => void) | null = null;

  constructor(readonly kind: MenuKind, readonly inv: Inventory, readonly tile?: Tile) {
    this.gw = kind === 'inventory' ? 2 : kind === 'table' ? 3 : 0;
    this.grid = Array(this.gw * this.gw).fill(null);
    const add = (arr: Slot[], group: Group, from = 0, to = arr.length): void => {
      for (let i = from; i < to; i++) this.refs.push({ arr, i, group });
    };
    if (this.gw) {
      add(this.grid, 'grid');
      add([null], 'out');
    }
    if (kind === 'inventory') add(inv.armor, 'armor');
    if (tile?.kind === 'chest') add(tile.slots, 'box');
    if (tile?.kind === 'furnace') {
      add(tile.slots, 'input', 0, 1);
      add(tile.slots, 'fuel', 1, 2);
      add(tile.slots, 'result', 2, 3);
    }
    add(inv.slots, 'main', 9, 36);
    add(inv.slots, 'hot', 0, 9);
  }
  get furnace(): Furnace | null { return this.tile?.kind === 'furnace' ? this.tile : null; }

  get(i: number): Slot {
    const r = this.refs[i];
    return r.group === 'out' ? this.recipe && { ...this.recipe.out } : r.arr[r.i];
  }
  private put(r: Ref, s: Slot): void { r.arr[r.i] = s && s.count > 0 ? s : null; }
  private sync(): void { if (this.gw) this.recipe = matchRecipe(this.grid, this.gw); }

  accepts(r: Ref, s: Stack): boolean {
    switch (r.group) {
      case 'out': case 'result': return false;
      case 'armor': return ITEMS[s.id].armor?.slot === r.i;
      case 'fuel': return !!FUEL[s.id];
      default: return true;
    }
  }
  private cap(r: Ref, s: Stack): number { return r.group === 'armor' ? 1 : maxStack(s.id); }

  click(i: number, button: 0 | 1, shift = false): void {
    const r = this.refs[i];
    if (r.group === 'out') return this.takeOut(shift);
    const s = r.arr[r.i];
    if (shift) {
      if (s) this.quick(r);
      return this.sync();
    }
    const c = this.cursor;
    if (!c) {
      if (s) {
        const n = button === 1 ? Math.ceil(s.count / 2) : s.count;
        this.cursor = { ...s, count: n };
        this.put(r, { ...s, count: s.count - n });
      }
    } else if (!this.accepts(r, c)) {
      // 결과 칸에서는 같은 아이템을 커서에 더 쌓을 수 있다
      if (r.group === 'result' && same(s, c)) {
        const n = Math.min(s!.count, maxStack(c.id) - c.count);
        c.count += n;
        this.put(r, { ...s!, count: s!.count - n });
      }
    } else if (!s || same(s, c)) {
      const n = Math.min(button === 1 ? 1 : c.count, this.cap(r, c) - (s?.count ?? 0));
      if (n > 0) {
        this.put(r, { ...c, count: (s?.count ?? 0) + n });
        this.cursor = c.count > n ? { ...c, count: c.count - n } : null;
      }
    } else if (c.count <= this.cap(r, c)) {
      this.put(r, c);
      this.cursor = s;
    }
    this.sync();
  }

  /** 끌면서 지나간 칸에 하나씩 놓는다 */
  dropOne(i: number): void {
    const s = this.get(i);
    if (this.cursor && this.refs[i].group !== 'out' && (!s || same(s, this.cursor))) this.click(i, 1);
  }

  /** 커서와 같은 아이템을 한 묶음까지 모은다 */
  collect(): void {
    const c = this.cursor;
    if (!c) return;
    for (const r of this.refs) {
      if (r.group === 'out' || r.group === 'result' || c.count >= maxStack(c.id)) continue;
      const s = r.arr[r.i];
      if (!same(s, c)) continue;
      const n = Math.min(s!.count, maxStack(c.id) - c.count);
      c.count += n;
      this.put(r, { ...s!, count: s!.count - n });
    }
    this.sync();
  }

  /** 숫자키: 그 칸과 단축칸을 맞바꾼다 */
  swap(i: number, hot: number): void {
    const r = this.refs[i];
    const h = this.inv.slots[hot];
    if (r.group === 'out') {
      if (!h && this.recipe) {
        this.inv.slots[hot] = { ...this.recipe.out };
        this.useGrid();
      }
      return this.sync();
    }
    const s = r.arr[r.i];
    if (h && (!this.accepts(r, h) || h.count > this.cap(r, h))) return;
    if (r.arr === this.inv.slots && r.i === hot) return;
    this.put(r, h);
    this.inv.slots[hot] = s;
    this.sync();
  }

  /** 시프트클릭: 어울리는 반대편으로 보낸다 */
  private quick(r: Ref): void {
    const s = r.arr[r.i]!;
    const go = (...groups: Group[]): void => {
      for (const g of groups) {
        const to = this.refs.filter((t) => t.group === g);
        if (!to.length || !s.count) continue;
        if (g === 'armor' || g === 'fuel' || g === 'input') {
          for (const t of to) {
            if (!this.accepts(t, s) || (t.arr[t.i] && !same(t.arr[t.i], s))) continue;
            const n = Math.min(s.count, this.cap(t, s) - (t.arr[t.i]?.count ?? 0));
            if (n <= 0) continue;
            this.put(t, { ...s, count: (t.arr[t.i]?.count ?? 0) + n });
            s.count -= n;
          }
        } else s.count = pour(to[0].arr, to.map((t) => t.i), s);
      }
    };
    if (r.group !== 'main' && r.group !== 'hot') go('main', 'hot');
    else if (this.kind === 'chest') go('box');
    else {
      if (ITEMS[s.id].armor) go('armor');
      if (this.kind === 'furnace') {
        if (SMELT[s.id]) go('input');
        else if (FUEL[s.id]) go('fuel');
      }
      go(r.group === 'main' ? 'hot' : 'main');
    }
    this.put(r, s);
  }

  private useGrid(): void {
    const out = this.recipe!.out;
    this.onCraft?.(out.id, out.count);
    this.grid.forEach((s, i) => { if (s && --s.count <= 0) this.grid[i] = null; });
    this.sync();
  }
  private takeOut(shift: boolean): void {
    const out = this.recipe?.out;
    if (!out) return;
    if (shift) {
      const id = out.id;
      for (let k = 0; k < 64 && this.recipe?.out.id === id; k++) {
        const o = this.recipe.out;
        if (!this.fits(o)) break;
        this.inv.add({ ...o });
        this.useGrid();
      }
      return;
    }
    const c = this.cursor;
    if (c && (!same(c, out) || c.count + out.count > maxStack(out.id))) return;
    this.cursor = { ...out, count: (c?.count ?? 0) + out.count };
    this.useGrid();
  }
  private fits(s: Stack): boolean {
    const max = maxStack(s.id);
    let room = 0;
    for (const t of this.inv.slots) room += !t ? max : same(t, s) ? max - t.count : 0;
    return room >= s.count;
  }

  /** 지금 가진 재료로 만들 수 있는가 */
  craftable(r: Recipe): boolean {
    if (r.w > this.gw || r.h > this.gw || (r.w === 0 && r.cells.length > this.grid.length)) return false;
    const have = new Map<number, number>();
    for (const s of [...this.inv.slots, ...this.grid]) if (s && !s.dmg) have.set(s.id, (have.get(s.id) ?? 0) + s.count);
    return r.cells.every((c) => {
      if (!c) return true;
      const id = c.find((k) => (have.get(k) ?? 0) > 0);
      if (id === undefined) return false;
      have.set(id, have.get(id)! - 1);
      return true;
    });
  }
  /** 제작법을 격자에 채운다. 이미 그 제작법이면 한 벌 더 얹는다 */
  fill(r: Recipe): boolean {
    if (this.recipe !== r) {
      const rest = this.clearGrid();
      if (rest.length) {
        rest.forEach((s, i) => { this.grid[i] = s; });
        this.sync();
        return false;
      }
    }
    if (this.recipe !== r && !this.craftable(r)) return false;
    const cells = r.cells.map((c, i) => ({ c, g: r.w ? ((i / r.w) | 0) * this.gw + (i % r.w) : i })).filter((k) => k.c);
    const got: [number, number][] = [];
    for (const { c, g } of cells) {
      const cur = this.grid[g];
      const id = cur && cur.count >= maxStack(cur.id) ? 0 : this.inv.take(cur ? [cur.id] : c!);
      if (!id) {
        for (const [, k] of got) this.inv.add({ id: k, count: 1 });
        this.sync();
        return false;
      }
      got.push([g, id]);
    }
    for (const [g, id] of got) this.grid[g] = { id, count: (this.grid[g]?.count ?? 0) + 1 };
    this.sync();
    return true;
  }
  /** 격자를 비워 배낭으로. 안 들어간 것을 돌려준다 */
  private clearGrid(): Stack[] {
    const rest: Stack[] = [];
    this.grid.forEach((s, i) => {
      if (!s) return;
      const left = this.inv.add(s);
      if (left) rest.push({ ...s, count: left });
      this.grid[i] = null;
    });
    this.sync();
    return rest;
  }
  /** 창을 닫는다. 가방에 못 넣어 바닥에 떨어뜨릴 것을 돌려준다 */
  close(): Stack[] {
    const rest = this.clearGrid();
    if (this.cursor) {
      const left = this.inv.add(this.cursor);
      if (left) rest.push({ ...this.cursor, count: left });
      this.cursor = null;
    }
    return rest;
  }
}
