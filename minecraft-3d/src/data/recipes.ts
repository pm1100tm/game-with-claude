import { B, blockByKey } from './blocks';
import { ARMOR, I, ITEMS, TOOL, type ArmorMat, type Mat, type Stack } from './items';

/** 재료 한 칸: 허용되는 아이템 id 목록 */
export type Ing = number[];
export interface Recipe {
  out: Stack;
  /** 모양이 있으면 가로 너비, 없으면 0 */
  w: number;
  h: number;
  cells: (Ing | null)[];
}

export const PLANKS: Ing = [B.PLANKS, B.BIRCH_PLANKS, B.SPRUCE_PLANKS];
const LOGS: Ing = [B.LOG, B.BIRCH_LOG, B.SPRUCE_LOG];
const COALS: Ing = [I.COAL, I.CHARCOAL];
const WOOLS: Ing = [B.WOOL, B.RED_WOOL, B.YELLOW_WOOL];
export const RECIPES: Recipe[] = [];

type Key = Record<string, number | Ing>;
const ing = (v: number | Ing): Ing => (typeof v === 'number' ? [v] : v);
function shaped(out: number, count: number, rows: string[], key: Key): void {
  const w = Math.max(...rows.map((r) => r.length));
  const cells = rows.flatMap((r) => [...r.padEnd(w)].map((c) => (c === ' ' ? null : ing(key[c]))));
  RECIPES.push({ out: { id: out, count }, w, h: rows.length, cells });
}
const loose = (out: number, count: number, ...ins: (number | Ing)[]): void => {
  RECIPES.push({ out: { id: out, count }, w: 0, h: 0, cells: ins.map(ing) });
};

loose(B.PLANKS, 4, B.LOG);
loose(B.BIRCH_PLANKS, 4, B.BIRCH_LOG);
loose(B.SPRUCE_PLANKS, 4, B.SPRUCE_LOG);
shaped(I.STICK, 4, ['P', 'P'], { P: PLANKS });
shaped(B.TABLE, 1, ['PP', 'PP'], { P: PLANKS });
shaped(B.TORCH, 4, ['C', 'S'], { C: COALS, S: I.STICK });
shaped(B.FURNACE, 1, ['CCC', 'C C', 'CCC'], { C: B.COBBLE });
shaped(B.CHEST, 1, ['PPP', 'P P', 'PPP'], { P: PLANKS });

const SRC: Record<Mat, number | Ing> = { wood: PLANKS, stone: B.COBBLE, iron: I.IRON, gold: I.GOLD, diamond: I.DIAMOND };
for (const m of Object.keys(SRC) as Mat[]) {
  const k: Key = { M: SRC[m], S: I.STICK };
  shaped(TOOL[m].pickaxe, 1, ['MMM', ' S ', ' S '], k);
  shaped(TOOL[m].axe, 1, ['MM', 'MS', ' S'], k);
  shaped(TOOL[m].shovel, 1, ['M', 'S', 'S'], k);
  shaped(TOOL[m].sword, 1, ['M', 'M', 'S'], k);
  shaped(TOOL[m].hoe, 1, ['MM', ' S', ' S'], k);
}
const ASRC: Record<ArmorMat, number> = { leather: I.LEATHER, iron: I.IRON, gold: I.GOLD, diamond: I.DIAMOND };
for (const m of Object.keys(ASRC) as ArmorMat[]) {
  const k: Key = { M: ASRC[m] };
  shaped(ARMOR[m][0], 1, ['MMM', 'M M'], k);
  shaped(ARMOR[m][1], 1, ['M M', 'MMM', 'MMM'], k);
  shaped(ARMOR[m][2], 1, ['MMM', 'M M', 'M M'], k);
  shaped(ARMOR[m][3], 1, ['M M', 'M M'], k);
}

shaped(B.BED, 1, ['WWW', 'PPP'], { W: WOOLS, P: PLANKS });
shaped(B.DOOR, 3, ['PP', 'PP', 'PP'], { P: PLANKS });
shaped(B.LADDER, 3, ['S S', 'SSS', 'S S'], { S: I.STICK });
shaped(B.FENCE, 3, ['PSP', 'PSP'], { P: PLANKS, S: I.STICK });
for (const [src, slab, stairs] of [[PLANKS, B.PLANK_SLAB, B.PLANK_STAIRS], [[B.COBBLE], B.COBBLE_SLAB, B.COBBLE_STAIRS], [[B.STONE_BRICKS], B.STONE_SLAB, B.STONE_STAIRS]] as [Ing, number, number][]) {
  shaped(slab, 6, ['MMM'], { M: src });
  shaped(stairs, 4, ['M  ', 'MM ', 'MMM'], { M: src });
}
shaped(B.STONE_BRICKS, 4, ['SS', 'SS'], { S: B.STONE });
shaped(B.SANDSTONE, 1, ['SS', 'SS'], { S: B.SAND });
shaped(B.BRICKS, 1, ['BB', 'BB'], { B: I.BRICK });
shaped(B.CLAY, 1, ['CC', 'CC'], { C: I.CLAY_BALL });
shaped(B.SNOW, 1, ['SS', 'SS'], { S: I.SNOWBALL });
shaped(B.WOOL, 1, ['SS', 'SS'], { S: I.STRING });
loose(B.RED_WOOL, 1, B.WOOL, B.POPPY);
loose(B.YELLOW_WOOL, 1, B.WOOL, B.DANDELION);
shaped(B.JACK, 1, ['P', 'T'], { P: B.PUMPKIN, T: B.TORCH });
shaped(B.TNT, 1, ['GSG', 'SGS', 'GSG'], { G: I.GUNPOWDER, S: B.SAND });
loose(I.PAPER_BOOK, 1, I.LEATHER, I.WHEAT, I.WHEAT);
shaped(B.BOOKSHELF, 1, ['PPP', 'BBB', 'PPP'], { P: PLANKS, B: I.PAPER_BOOK });
shaped(I.BOW, 1, [' SX', 'S X', ' SX'], { S: I.STICK, X: I.STRING });
shaped(I.ARROW, 4, ['F', 'S', 'E'], { F: I.FLINT, S: I.STICK, E: I.FEATHER });
shaped(I.BUCKET, 1, ['I I', ' I '], { I: I.IRON });
loose(I.FLINT_STEEL, 1, I.IRON, I.FLINT);
shaped(I.SHEARS, 1, [' I', 'I '], { I: I.IRON });
shaped(I.BREAD, 1, ['WWW'], { W: I.WHEAT });
shaped(I.GOLD_APPLE, 1, ['GGG', 'GAG', 'GGG'], { G: I.GOLD, A: I.APPLE });
loose(I.BONE_MEAL, 3, I.BONE);
for (const [i, b] of [[I.COAL, B.COAL_BLOCK], [I.IRON, B.IRON_BLOCK], [I.GOLD, B.GOLD_BLOCK], [I.DIAMOND, B.DIAMOND_BLOCK]]) {
  shaped(b, 1, ['MMM', 'MMM', 'MMM'], { M: i });
  loose(i, 9, b);
}
loose(B.MOSSY, 1, B.COBBLE, B.TALL_GRASS);

/** grid는 w칸 너비의 정사각형 격자. 맞는 제작법을 돌려준다 */
export function matchRecipe(grid: (Stack | null)[], w: number): Recipe | null {
  let x0 = w, y0 = w, x1 = -1, y1 = -1;
  const filled: number[] = [];
  grid.forEach((s, i) => {
    if (!s) return;
    const x = i % w, y = (i / w) | 0;
    x0 = Math.min(x0, x); x1 = Math.max(x1, x);
    y0 = Math.min(y0, y); y1 = Math.max(y1, y);
    filled.push(s.id);
  });
  if (!filled.length) return null;
  const gw = x1 - x0 + 1, gh = y1 - y0 + 1;
  for (const r of RECIPES) {
    if (r.w === 0) {
      if (r.cells.length !== filled.length) continue;
      const left = [...filled];
      if (r.cells.every((c) => {
        const k = left.findIndex((id) => c!.includes(id));
        if (k < 0) return false;
        left.splice(k, 1);
        return true;
      })) return r;
      continue;
    }
    if (r.w !== gw || r.h !== gh) continue;
    for (const flip of [false, true]) {
      let ok = true;
      for (let y = 0; y < gh && ok; y++)
        for (let x = 0; x < gw && ok; x++) {
          const c = r.cells[y * gw + (flip ? gw - 1 - x : x)];
          const s = grid[(y + y0) * w + x + x0];
          ok = c ? !!s && c.includes(s.id) : !s;
        }
      if (ok) return r;
    }
  }
  return null;
}

/** 화로에서 굽는 것 */
export const SMELT: Record<number, number> = {
  [B.IRON_ORE]: I.IRON, [B.GOLD_ORE]: I.GOLD, [B.COAL_ORE]: I.COAL, [B.DIAMOND_ORE]: I.DIAMOND,
  [B.SAND]: B.GLASS, [B.COBBLE]: B.STONE, [I.CLAY_BALL]: I.BRICK,
  [B.LOG]: I.CHARCOAL, [B.BIRCH_LOG]: I.CHARCOAL, [B.SPRUCE_LOG]: I.CHARCOAL,
  [I.PORK]: I.COOKED_PORK, [I.BEEF]: I.COOKED_BEEF, [I.MUTTON]: I.COOKED_MUTTON, [I.CHICKEN]: I.COOKED_CHICKEN,
};
export const SMELT_TIME = 10;

/** 연료가 타는 초 */
export const FUEL: Record<number, number> = { [I.COAL]: 80, [I.CHARCOAL]: 80, [B.COAL_BLOCK]: 800, [I.LAVA_BUCKET]: 1000, [I.STICK]: 5 };
for (const k of ['planks', 'birch_planks', 'spruce_planks', 'log', 'birch_log', 'spruce_log', 'table', 'chest', 'bookshelf', 'fence', 'ladder', 'plank_stairs', 'door']) FUEL[blockByKey(k)] = 15;
FUEL[B.PLANK_SLAB] = 7.5;
for (const k of Object.values(TOOL.wood)) FUEL[k] = 10;
for (const s of [B.SAPLING, B.BIRCH_SAPLING, B.SPRUCE_SAPLING, B.WOOL, B.RED_WOOL, B.YELLOW_WOOL]) FUEL[s] = 5;

export const LOG_IDS = LOGS;
export const itemExists = (id: number): boolean => !!ITEMS[id];
