import { describe, expect, it } from 'vitest';
import { B, BLOCKS } from '../src/data/blocks';
import { breakTime, dropsOf, I, ITEMS, TOOL, type Stack } from '../src/data/items';
import { FUEL, matchRecipe, RECIPES, SMELT } from '../src/data/recipes';

const g3 = (rows: string[], key: Record<string, number>): (Stack | null)[] =>
  rows.join('').split('').map((c) => (c === '.' ? null : { id: key[c], count: 1 }));
const K = { P: B.PLANKS, S: I.STICK, C: B.COBBLE };

describe('데이터 표', () => {
  it('제작·제련·연료가 모두 등록된 아이템을 가리킨다', () => {
    for (const r of RECIPES) {
      expect(ITEMS[r.out.id], JSON.stringify(r.out)).toBeTruthy();
      expect(r.out.count).toBeLessThanOrEqual(ITEMS[r.out.id].max);
      for (const c of r.cells) c?.forEach((id) => expect(ITEMS[id], r.out.id + '').toBeTruthy());
    }
    for (const [a, b] of Object.entries(SMELT)) { expect(ITEMS[+a]).toBeTruthy(); expect(ITEMS[b]).toBeTruthy(); }
    for (const a of Object.keys(FUEL)) expect(ITEMS[+a]).toBeTruthy();
    expect(BLOCKS.every((b, i) => b.id === i)).toBe(true);
  });
  it('모든 제작법은 자기 모양을 넣으면 자기 자신이 나온다', () => {
    for (const r of RECIPES) {
      const grid: (Stack | null)[] = Array(9).fill(null);
      if (r.w === 0) r.cells.forEach((c, i) => { grid[i] = { id: c![0], count: 1 }; });
      else r.cells.forEach((c, i) => { if (c) grid[((i / r.w) | 0) * 3 + (i % r.w)] = { id: c[0], count: 1 }; });
      expect(matchRecipe(grid, 3)?.out.id, ITEMS[r.out.id].name).toBe(r.out.id);
    }
  });
  it('자리를 옮기거나 좌우를 뒤집어도 인식한다', () => {
    const axe = TOOL.wood.axe;
    expect(matchRecipe(g3(['PP.', 'PS.', '.S.'], K), 3)?.out.id).toBe(axe);
    expect(matchRecipe(g3(['.PP', '.SP', '.S.'], K), 3)?.out.id).toBe(axe);
    expect(matchRecipe(g3(['.PP', '.PS', '..S'], K), 3)?.out.id).toBe(axe);
    expect(matchRecipe(g3(['...', '..P', '..P'], K), 3)?.out.id).toBe(I.STICK);
    expect(matchRecipe(g3(['PPP', 'SS.', '.S.'], K), 3)).toBeNull();
  });
  it('도구 등급이 낮으면 광석이 나오지 않는다', () => {
    const r = () => 0.5;
    expect(dropsOf(B.IRON_ORE, 0, TOOL.wood.pickaxe, r)).toEqual([]);
    expect(dropsOf(B.IRON_ORE, 0, TOOL.stone.pickaxe, r)).toEqual([{ id: B.IRON_ORE, count: 1 }]);
    expect(dropsOf(B.STONE, 0, 0, r)).toEqual([]);
    expect(dropsOf(B.LOG, 0, 0, r)).toEqual([{ id: B.LOG, count: 1 }]);
    expect(dropsOf(B.OBSIDIAN, 0, TOOL.iron.pickaxe, r)).toEqual([]);
  });
  it('알맞은 도구가 더 빠르다', () => {
    expect(breakTime(B.STONE, TOOL.wood.pickaxe)).toBeLessThan(breakTime(B.STONE, 0) / 3);
    expect(breakTime(B.LOG, TOOL.iron.axe)).toBeLessThan(breakTime(B.LOG, 0));
    expect(breakTime(B.BEDROCK, TOOL.diamond.pickaxe)).toBe(Infinity);
  });
});
