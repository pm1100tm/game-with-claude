import { B, BLOCKS, type ToolKind } from './blocks';

export type ArmorSlot = 0 | 1 | 2 | 3; // 투구, 흉갑, 레깅스, 부츠
export interface ItemDef {
  id: number;
  key: string;
  name: string;
  max: number;
  block?: number;
  tool?: { kind: ToolKind; tier: number; speed: number; damage: number };
  durability?: number;
  food?: { hunger: number; sat: number; poison?: number };
  armor?: { slot: ArmorSlot; points: number };
}
export interface Stack { id: number; count: number; dmg?: number }

export const ITEMS: ItemDef[] = [];
const HIDDEN: number[] = [B.AIR, B.WATER, B.LAVA, B.FURNACE_LIT, B.WHEAT, B.FARMLAND];
for (const b of BLOCKS) if (b) ITEMS[b.id] = { id: b.id, key: b.key, name: b.name, max: b.id === B.BED ? 1 : 64, block: b.id };

let next = 256;
function def(key: string, name: string, o: Partial<ItemDef> = {}): number {
  const id = next++;
  ITEMS[id] = { id, key, name, max: 64, ...o };
  return id;
}

/** [이름, 등급, 속도, 내구도, 추가 피해] */
const MATS = {
  wood: ['나무', 1, 2, 60, 0], stone: ['돌', 2, 4, 132, 1], iron: ['철', 3, 6, 251, 2],
  gold: ['금', 1, 12, 33, 0], diamond: ['다이아몬드', 4, 8, 1562, 3],
} as const;
const KINDS: [ToolKind, string, number][] = [['pickaxe', '곡괭이', 2], ['axe', '도끼', 4], ['shovel', '삽', 1.5], ['sword', '검', 4], ['hoe', '괭이', 1]];
export type Mat = keyof typeof MATS;
export const TOOL = {} as Record<Mat, Record<ToolKind, number>>;
for (const m of Object.keys(MATS) as Mat[]) {
  const [mn, tier, speed, durability, bonus] = MATS[m];
  TOOL[m] = {} as Record<ToolKind, number>;
  for (const [kind, kn, base] of KINDS)
    TOOL[m][kind] = def(`${m}_${kind}`, `${mn} ${kn}`, { max: 1, durability, tool: { kind, tier, speed, damage: base + (kind === 'hoe' ? 0 : bonus) } });
}

export type ArmorMat = 'leather' | 'iron' | 'gold' | 'diamond';
const AM: Record<ArmorMat, [string, number[], number]> = {
  leather: ['가죽', [1, 3, 2, 1], 60], iron: ['철', [2, 6, 5, 2], 180],
  gold: ['금', [2, 5, 3, 1], 85], diamond: ['다이아몬드', [3, 8, 6, 3], 400],
};
const PIECES = ['helmet', 'chestplate', 'leggings', 'boots'];
const PN = ['투구', '흉갑', '레깅스', '부츠'];
export const ARMOR = {} as Record<ArmorMat, number[]>;
for (const m of Object.keys(AM) as ArmorMat[])
  ARMOR[m] = PIECES.map((p, i) => def(`${m}_${p}`, `${AM[m][0]} ${PN[i]}`, { max: 1, durability: AM[m][2], armor: { slot: i as ArmorSlot, points: AM[m][1][i] } }));

const food = (hunger: number, sat: number, poison = 0): Partial<ItemDef> => ({ food: { hunger, sat, poison } });
export const I = {
  STICK: def('stick', '막대기'),
  COAL: def('coal', '석탄'),
  CHARCOAL: def('charcoal', '숯'),
  IRON: def('iron_ingot', '철 주괴'),
  GOLD: def('gold_ingot', '금 주괴'),
  DIAMOND: def('diamond', '다이아몬드'),
  FLINT: def('flint', '부싯돌'),
  LEATHER: def('leather', '가죽'),
  FEATHER: def('feather', '깃털'),
  STRING: def('string', '실'),
  BONE: def('bone', '뼈'),
  BONE_MEAL: def('bone_meal', '뼛가루'),
  GUNPOWDER: def('gunpowder', '화약'),
  ARROW: def('arrow', '화살'),
  BOW: def('bow', '활', { max: 1, durability: 385 }),
  FLINT_STEEL: def('flint_steel', '부싯돌과 부시', { max: 1, durability: 65 }),
  SHEARS: def('shears', '가위', { max: 1, durability: 239 }),
  BUCKET: def('bucket', '양동이', { max: 16 }),
  WATER_BUCKET: def('water_bucket', '물 양동이', { max: 1 }),
  LAVA_BUCKET: def('lava_bucket', '용암 양동이', { max: 1 }),
  SEEDS: def('seeds', '밀 씨앗'),
  WHEAT: def('wheat', '밀'),
  BREAD: def('bread', '빵', food(5, 6)),
  APPLE: def('apple', '사과', food(4, 2.4)),
  GOLD_APPLE: def('gold_apple', '황금 사과', food(4, 9.6)),
  PORK: def('pork', '익히지 않은 돼지고기', food(3, 1.8)),
  COOKED_PORK: def('cooked_pork', '익힌 돼지고기', food(8, 12.8)),
  BEEF: def('beef', '익히지 않은 소고기', food(3, 1.8)),
  COOKED_BEEF: def('cooked_beef', '스테이크', food(8, 12.8)),
  MUTTON: def('mutton', '익히지 않은 양고기', food(2, 1.2)),
  COOKED_MUTTON: def('cooked_mutton', '익힌 양고기', food(6, 9.6)),
  CHICKEN: def('chicken', '익히지 않은 닭고기', food(2, 1.2, 0.3)),
  COOKED_CHICKEN: def('cooked_chicken', '익힌 닭고기', food(6, 7.2)),
  ROTTEN: def('rotten_flesh', '썩은 살점', food(4, 0.8, 0.8)),
  BRICK: def('brick', '벽돌'),
  CLAY_BALL: def('clay_ball', '점토 덩이'),
  PAPER_BOOK: def('book', '책'),
  EGG: def('egg', '달걀', { max: 16 }),
  SNOWBALL: def('snowball', '눈덩이', { max: 16 }),
  PIG_EGG: def('pig_egg', '돼지 생성 알'),
  COW_EGG: def('cow_egg', '소 생성 알'),
  SHEEP_EGG: def('sheep_egg', '양 생성 알'),
  CHICKEN_EGG: def('chicken_egg', '닭 생성 알'),
  ZOMBIE_EGG: def('zombie_egg', '좀비 생성 알'),
  SKELETON_EGG: def('skeleton_egg', '스켈레톤 생성 알'),
  CREEPER_EGG: def('creeper_egg', '크리퍼 생성 알'),
  SPIDER_EGG: def('spider_egg', '거미 생성 알'),
};
export const SPAWN_EGGS: Record<number, string> = {
  [I.PIG_EGG]: 'pig', [I.COW_EGG]: 'cow', [I.SHEEP_EGG]: 'sheep', [I.CHICKEN_EGG]: 'chicken',
  [I.ZOMBIE_EGG]: 'zombie', [I.SKELETON_EGG]: 'skeleton', [I.CREEPER_EGG]: 'creeper', [I.SPIDER_EGG]: 'spider',
};

export const item = (id: number): ItemDef => ITEMS[id];
export const maxStack = (id: number): number => ITEMS[id].max;
/** 크리에이티브 목록과 도감에 보이는 아이템 */
export const VISIBLE: number[] = ITEMS.filter((i) => i && !HIDDEN.includes(i.id)).map((i) => i.id);

/** 블록을 캤을 때 나오는 것. held는 손에 든 아이템 id(없으면 0) */
export function dropsOf(id: number, meta: number, held: number, rnd: () => number): Stack[] {
  const b = BLOCKS[id];
  const t = held ? ITEMS[held].tool : undefined;
  if (b.tier > 0 && !(t && t.kind === b.tool && t.tier >= b.tier)) return [];
  const one = (i: number, count = 1): Stack[] => (count > 0 ? [{ id: i, count }] : []);
  switch (id) {
    case B.STONE: return one(B.COBBLE);
    case B.GRASS: case B.SNOW_GRASS: case B.FARMLAND: return one(B.DIRT);
    case B.COAL_ORE: return one(I.COAL);
    case B.DIAMOND_ORE: return one(I.DIAMOND);
    case B.GRAVEL: return one(rnd() < 0.12 ? I.FLINT : B.GRAVEL);
    case B.CLAY: return one(I.CLAY_BALL, 4);
    case B.SNOW: return one(I.SNOWBALL, 4);
    case B.SNOW_LAYER: return t?.kind === 'shovel' ? one(I.SNOWBALL) : [];
    case B.GLASS: case B.ICE: case B.SPAWNER: return [];
    case B.LEAVES: case B.BIRCH_LEAVES: case B.SPRUCE_LEAVES: {
      if (held === I.SHEARS) return one(id);
      const out: Stack[] = [];
      if (rnd() < 0.06) out.push({ id: B.SAPLING + (id - B.LEAVES), count: 1 });
      if (id === B.LEAVES && rnd() < 0.05) out.push({ id: I.APPLE, count: 1 });
      if (rnd() < 0.04) out.push({ id: I.STICK, count: 1 });
      return out;
    }
    case B.TALL_GRASS: return held === I.SHEARS ? one(id) : rnd() < 0.15 ? one(I.SEEDS) : [];
    case B.DEAD_BUSH: return one(I.STICK, Math.floor(rnd() * 3));
    case B.WHEAT: return meta >= 7 ? [{ id: I.WHEAT, count: 1 }, ...one(I.SEEDS, 1 + Math.floor(rnd() * 3))] : one(I.SEEDS);
    case B.FURNACE_LIT: return one(B.FURNACE);
    case B.WATER: case B.LAVA: case B.AIR: return [];
    default: return one(id);
  }
}

/** 이 블록을 캐는 데 걸리는 초 */
export function breakTime(id: number, held: number): number {
  const b = BLOCKS[id];
  if (b.hard < 0) return Infinity;
  if (b.hard === 0) return 0;
  const it = held ? ITEMS[held] : undefined;
  const t = it?.tool;
  const right = !!t && t.kind === b.tool;
  const can = b.tier === 0 || (right && t.tier >= b.tier);
  let speed = right ? t.speed : 1;
  if (held === I.SHEARS && (b.sound === 'cloth' || b.sound === 'grass')) speed = 5;
  return (b.hard * (can ? 1.5 : 5)) / speed;
}
export const attackDamage = (held: number): number => (held && ITEMS[held].tool ? 1 + ITEMS[held].tool!.damage : 1);
