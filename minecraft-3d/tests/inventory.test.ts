import { describe, expect, it } from 'vitest';
import { mulberry } from '../src/core/rng';
import { B } from '../src/data/blocks';
import { ARMOR, I, TOOL, type Stack } from '../src/data/items';
import { RECIPES } from '../src/data/recipes';
import { Menu } from '../src/game/container';
import { ChestBox, Furnace } from '../src/game/furnace';
import { Inventory } from '../src/game/inventory';

const total = (m: Menu, extra: Stack[] = []): number =>
  m.refs.filter((r) => r.group !== 'out').reduce((n, r) => n + (r.arr[r.i]?.count ?? 0), 0) + (m.cursor?.count ?? 0) + extra.reduce((n, s) => n + s.count, 0);
const at = (m: Menu, group: string, k = 0): number => m.refs.map((r, i) => [r, i] as const).filter(([r]) => r.group === group)[k][1];

describe('창', () => {
  it('아무렇게나 5000번 눌러도 아이템이 늘거나 줄지 않는다', () => {
    const r = mulberry(3);
    for (const kind of ['chest', 'furnace', 'inventory'] as const) {
      const inv = new Inventory();
      inv.add({ id: B.OBSIDIAN, count: 100 });
      inv.add({ id: I.COAL, count: 90 });
      inv.add({ id: B.SAND, count: 7 });
      inv.add({ id: TOOL.iron.sword, count: 1, dmg: 5 });
      inv.add({ id: ARMOR.iron[1], count: 1 });
      const m = new Menu(kind, inv, kind === 'chest' ? new ChestBox() : kind === 'furnace' ? new Furnace() : undefined);
      const n = total(m);
      for (let i = 0; i < 5000; i++) {
        const k = Math.floor(r() * m.refs.length);
        if (m.refs[k].group === 'out') continue;
        const a = r();
        if (a < 0.6) m.click(k, r() < 0.5 ? 0 : 1, r() < 0.3);
        else if (a < 0.8) m.swap(k, Math.floor(r() * 9));
        else if (a < 0.9) m.dropOne(k);
        else m.collect();
        expect(total(m)).toBe(n);
        for (const q of m.refs) if (q.arr[q.i]) expect(q.arr[q.i]!.count).toBeGreaterThan(0);
      }
      const rest = m.close();
      expect(total(m, rest)).toBe(n);
    }
  });
  it('결과를 시프트클릭하면 재료가 있는 만큼 만든다', () => {
    const inv = new Inventory();
    const m = new Menu('inventory', inv);
    m.cursor = { id: B.LOG, count: 5 };
    m.click(at(m, 'grid'), 0);
    m.click(at(m, 'out'), 0, true);
    expect(inv.count([B.PLANKS])).toBe(20);
    expect(m.grid.every((s) => !s)).toBe(true);
  });
  it('배낭이 꽉 찬 채 닫으면 나머지를 돌려준다', () => {
    const inv = new Inventory();
    for (let i = 0; i < 36; i++) inv.slots[i] = { id: B.STONE, count: 64 };
    const m = new Menu('table', inv);
    m.grid[0] = { id: B.DIRT, count: 3 };
    m.cursor = { id: B.SAND, count: 9 };
    expect(m.close()).toEqual([{ id: B.DIRT, count: 3 }, { id: B.SAND, count: 9 }]);
  });
  it('제작법 자동 채우기는 재료를 쓰고, 모자라면 되돌린다', () => {
    const inv = new Inventory();
    inv.add({ id: B.PLANKS, count: 3 });
    inv.add({ id: B.BIRCH_PLANKS, count: 1 });
    const m = new Menu('inventory', inv);
    const table = RECIPES.find((r) => r.out.id === B.TABLE)!;
    expect(m.craftable(table)).toBe(true);
    expect(m.fill(table)).toBe(true);
    expect(m.recipe).toBe(table);
    expect(m.fill(table)).toBe(false);
    expect(m.recipe).toBe(table);
    m.click(at(m, 'out'), 0);
    expect(m.cursor).toEqual({ id: B.TABLE, count: 1 });
    expect(m.fill(RECIPES.find((r) => r.out.id === B.FURNACE)!)).toBe(false);
  });
  it('화로는 석탄 하나로 8개를 굽는다', () => {
    const f = new Furnace();
    f.slots = [{ id: B.IRON_ORE, count: 9 }, { id: I.COAL, count: 1 }, null];
    for (let i = 0; i < 20 * 120; i++) f.tick(1 / 20);
    expect(f.slots[2]).toEqual({ id: I.IRON, count: 8 });
    expect(f.slots[0]).toEqual({ id: B.IRON_ORE, count: 1 });
    expect(f.lit).toBe(false);
  });
});
