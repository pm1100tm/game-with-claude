export type Shape = 'air' | 'cube' | 'cross' | 'crop' | 'torch' | 'slab' | 'stairs' | 'door' | 'ladder' | 'bed'
  | 'cactus' | 'layer' | 'farmland' | 'liquid' | 'chest' | 'fence';
export type ToolKind = 'pickaxe' | 'axe' | 'shovel' | 'sword' | 'hoe';
export type SoundKind = 'stone' | 'wood' | 'grass' | 'sand' | 'gravel' | 'glass' | 'cloth' | 'snow';

export interface BlockDef {
  id: number;
  key: string;
  name: string;
  shape: Shape;
  /** 그림 이름. 하나면 모든 면, 셋이면 [위, 아래, 옆], 넷이면 [위, 아래, 옆, 앞] */
  tex: string[];
  /** 빛을 완전히 막고, 맞닿은 면을 가린다 */
  opaque: boolean;
  /** 부딪힌다 */
  solid: boolean;
  /** 내는 빛 0..15 */
  light: number;
  /** 지나가는 빛이 더 줄어드는 양 */
  absorb: number;
  /** 맨손 기준 단단함. -1은 부술 수 없음 */
  hard: number;
  tool?: ToolKind;
  /** 이 등급 이상의 도구가 있어야 아이템이 나온다. 0은 맨손 가능 */
  tier: number;
  sound: SoundKind;
  /** 위에 다른 블록을 놓으면 덮어쓴다 */
  replace: boolean;
  /** 아래가 비면 떨어진다 */
  falls: boolean;
  /** 아래 블록이 받쳐줘야 한다 */
  needsFloor: boolean;
  /** 놓을 때 보는 방향을 기억한다 */
  facing: boolean;
  /** 폭발에 견딘다 */
  blastproof: boolean;
}

type Opt = Partial<Omit<BlockDef, 'id' | 'key' | 'name' | 'tex'>>;
export const BLOCKS: BlockDef[] = [];
const byKey = new Map<string, number>();

function def(id: number, key: string, name: string, tex: string | string[], o: Opt = {}): number {
  const shape = o.shape ?? 'cube';
  const full = shape === 'cube';
  BLOCKS[id] = {
    id, key, name, shape,
    tex: typeof tex === 'string' ? [tex] : tex,
    opaque: full, solid: full, light: 0, absorb: 0, hard: 1, tier: 0, sound: 'stone',
    replace: false, falls: false, needsFloor: false, facing: false, blastproof: false,
    ...o,
  };
  byKey.set(key, id);
  return id;
}

const stone = (hard: number, tier = 1): Opt => ({ hard, tool: 'pickaxe', tier, sound: 'stone' });
const wood = (hard = 2): Opt => ({ hard, tool: 'axe', sound: 'wood' });
const soil = (hard = 0.6): Opt => ({ hard, tool: 'shovel', sound: 'gravel' });
const plant: Opt = { shape: 'cross', opaque: false, solid: false, hard: 0, sound: 'grass', needsFloor: true };
const part = (shape: Shape, o: Opt): Opt => ({ ...o, shape, opaque: false, solid: true });

export const B = {
  AIR: def(0, 'air', '공기', 'stone', { shape: 'air', opaque: false, solid: false, replace: true }),
  STONE: def(1, 'stone', '돌', 'stone', stone(1.5)),
  GRASS: def(2, 'grass', '잔디 블록', ['grass_top', 'dirt', 'grass_side'], { ...soil(), sound: 'grass' }),
  DIRT: def(3, 'dirt', '흙', 'dirt', soil(0.5)),
  COBBLE: def(4, 'cobble', '조약돌', 'cobble', stone(2)),
  PLANKS: def(5, 'planks', '참나무 판자', 'planks', wood()),
  BIRCH_PLANKS: def(6, 'birch_planks', '자작나무 판자', 'birch_planks', wood()),
  SPRUCE_PLANKS: def(7, 'spruce_planks', '가문비나무 판자', 'spruce_planks', wood()),
  BEDROCK: def(8, 'bedrock', '기반암', 'bedrock', { hard: -1, blastproof: true }),
  WATER: def(9, 'water', '물', 'water', { shape: 'liquid', opaque: false, solid: false, absorb: 1, hard: -1, replace: true, blastproof: true }),
  LAVA: def(10, 'lava', '용암', 'lava', { shape: 'liquid', opaque: false, solid: false, light: 15, hard: -1, replace: true, blastproof: true }),
  SAND: def(11, 'sand', '모래', 'sand', { ...soil(0.5), sound: 'sand', falls: true }),
  GRAVEL: def(12, 'gravel', '자갈', 'gravel', { ...soil(), falls: true }),
  GOLD_ORE: def(13, 'gold_ore', '금광석', 'gold_ore', stone(3, 3)),
  IRON_ORE: def(14, 'iron_ore', '철광석', 'iron_ore', stone(3, 2)),
  COAL_ORE: def(15, 'coal_ore', '석탄 광석', 'coal_ore', stone(3)),
  DIAMOND_ORE: def(16, 'diamond_ore', '다이아몬드 광석', 'diamond_ore', stone(3, 3)),
  LOG: def(17, 'log', '참나무 원목', ['log_top', 'log_top', 'log'], wood()),
  BIRCH_LOG: def(18, 'birch_log', '자작나무 원목', ['birch_top', 'birch_top', 'birch_log'], wood()),
  SPRUCE_LOG: def(19, 'spruce_log', '가문비나무 원목', ['spruce_top', 'spruce_top', 'spruce_log'], wood()),
  LEAVES: def(20, 'leaves', '참나무 잎', 'leaves', { opaque: false, absorb: 1, hard: 0.2, sound: 'grass' }),
  BIRCH_LEAVES: def(21, 'birch_leaves', '자작나무 잎', 'birch_leaves', { opaque: false, absorb: 1, hard: 0.2, sound: 'grass' }),
  SPRUCE_LEAVES: def(22, 'spruce_leaves', '가문비나무 잎', 'spruce_leaves', { opaque: false, absorb: 1, hard: 0.2, sound: 'grass' }),
  GLASS: def(23, 'glass', '유리', 'glass', { opaque: false, hard: 0.3, sound: 'glass' }),
  SANDSTONE: def(24, 'sandstone', '사암', ['sandstone_top', 'sandstone_top', 'sandstone'], stone(0.8)),
  SNOW_GRASS: def(25, 'snow_grass', '눈 덮인 잔디', ['snow', 'dirt', 'snow_side'], { ...soil(), sound: 'snow' }),
  SNOW: def(26, 'snow', '눈 블록', 'snow', { ...soil(0.2), sound: 'snow' }),
  ICE: def(27, 'ice', '얼음', 'ice', { opaque: false, absorb: 1, hard: 0.5, tool: 'pickaxe', sound: 'glass' }),
  CACTUS: def(28, 'cactus', '선인장', ['cactus_top', 'cactus_top', 'cactus'], part('cactus', { hard: 0.4, sound: 'cloth', needsFloor: true })),
  TALL_GRASS: def(29, 'tall_grass', '잔디', 'tall_grass', { ...plant, replace: true }),
  DEAD_BUSH: def(30, 'dead_bush', '마른 덤불', 'dead_bush', { ...plant, replace: true }),
  DANDELION: def(31, 'dandelion', '민들레', 'dandelion', plant),
  POPPY: def(32, 'poppy', '양귀비', 'poppy', plant),
  RED_MUSHROOM: def(33, 'red_mushroom', '빨간 버섯', 'red_mushroom', plant),
  BROWN_MUSHROOM: def(34, 'brown_mushroom', '갈색 버섯', 'brown_mushroom', { ...plant, light: 1 }),
  TORCH: def(35, 'torch', '횃불', 'torch', { shape: 'torch', opaque: false, solid: false, light: 14, hard: 0, sound: 'wood' }),
  TABLE: def(36, 'table', '작업대', ['table_top', 'planks', 'table_side'], wood(2.5)),
  FURNACE: def(37, 'furnace', '화로', ['furnace_top', 'furnace_top', 'furnace_side', 'furnace_front'], { ...stone(3.5), facing: true }),
  FURNACE_LIT: def(38, 'furnace_lit', '타는 화로', ['furnace_top', 'furnace_top', 'furnace_side', 'furnace_lit'], { ...stone(3.5), facing: true, light: 13 }),
  CHEST: def(39, 'chest', '상자', ['chest_top', 'chest_top', 'chest_side', 'chest_front'], part('chest', { ...wood(2.5), facing: true })),
  WOOL: def(40, 'wool', '하얀 양털', 'wool', { hard: 0.8, sound: 'cloth' }),
  RED_WOOL: def(41, 'red_wool', '빨간 양털', 'red_wool', { hard: 0.8, sound: 'cloth' }),
  YELLOW_WOOL: def(42, 'yellow_wool', '노란 양털', 'yellow_wool', { hard: 0.8, sound: 'cloth' }),
  BRICKS: def(43, 'bricks', '벽돌', 'bricks', stone(2)),
  STONE_BRICKS: def(44, 'stone_bricks', '석재 벽돌', 'stone_bricks', stone(1.5)),
  MOSSY: def(45, 'mossy', '이끼 낀 조약돌', 'mossy', stone(2)),
  OBSIDIAN: def(46, 'obsidian', '흑요석', 'obsidian', { ...stone(50, 4), blastproof: true }),
  COAL_BLOCK: def(47, 'coal_block', '석탄 블록', 'coal_block', stone(5)),
  IRON_BLOCK: def(48, 'iron_block', '철 블록', 'iron_block', stone(5, 2)),
  GOLD_BLOCK: def(49, 'gold_block', '금 블록', 'gold_block', stone(3, 3)),
  DIAMOND_BLOCK: def(50, 'diamond_block', '다이아몬드 블록', 'diamond_block', stone(5, 3)),
  BOOKSHELF: def(51, 'bookshelf', '책장', ['planks', 'planks', 'bookshelf'], wood(1.5)),
  PUMPKIN: def(52, 'pumpkin', '호박', ['pumpkin_top', 'pumpkin_top', 'pumpkin_side', 'pumpkin_side'], { ...wood(1), facing: true }),
  JACK: def(53, 'jack', '잭오랜턴', ['pumpkin_top', 'pumpkin_top', 'pumpkin_side', 'jack'], { ...wood(1), facing: true, light: 15 }),
  TNT: def(54, 'tnt', 'TNT', ['tnt_top', 'tnt_bottom', 'tnt_side'], { hard: 0, sound: 'grass' }),
  FARMLAND: def(55, 'farmland', '경작지', ['farmland', 'dirt', 'dirt'], part('farmland', soil())),
  WHEAT: def(56, 'wheat_crop', '밀', 'wheat0', { ...plant, shape: 'crop' }),
  BED: def(57, 'bed', '침대', ['bed_foot', 'planks', 'bed_side', 'bed_head'], part('bed', { hard: 0.2, sound: 'cloth', facing: true, needsFloor: true })),
  DOOR: def(58, 'door', '나무 문', ['planks', 'planks', 'door_bottom', 'door_top'], part('door', { ...wood(3), facing: true, needsFloor: true })),
  LADDER: def(59, 'ladder', '사다리', 'ladder', part('ladder', { hard: 0.4, tool: 'axe', sound: 'wood', facing: true })),
  FENCE: def(60, 'fence', '나무 울타리', 'planks', part('fence', wood())),
  PLANK_SLAB: def(61, 'plank_slab', '나무 반블록', 'planks', part('slab', wood())),
  COBBLE_SLAB: def(62, 'cobble_slab', '조약돌 반블록', 'cobble', part('slab', stone(2))),
  STONE_SLAB: def(63, 'stone_slab', '석재 벽돌 반블록', 'stone_bricks', part('slab', stone(2))),
  PLANK_STAIRS: def(64, 'plank_stairs', '나무 계단', 'planks', part('stairs', { ...wood(), facing: true })),
  COBBLE_STAIRS: def(65, 'cobble_stairs', '조약돌 계단', 'cobble', part('stairs', { ...stone(2), facing: true })),
  STONE_STAIRS: def(66, 'stone_stairs', '석재 벽돌 계단', 'stone_bricks', part('stairs', { ...stone(1.5), facing: true })),
  SNOW_LAYER: def(67, 'snow_layer', '쌓인 눈', 'snow', { ...soil(0.1), shape: 'layer', opaque: false, solid: false, sound: 'snow', replace: true, needsFloor: true }),
  CRYSTAL: def(68, 'crystal', '빛나는 수정', 'crystal', { hard: 0.5, tool: 'pickaxe', light: 14, sound: 'glass' }),
  CLAY: def(69, 'clay', '점토', 'clay', soil(0.6)),
  SPAWNER: def(70, 'spawner', '몬스터 생성기', 'spawner', { ...stone(5), opaque: false }),
  SAPLING: def(71, 'sapling', '참나무 묘목', 'sapling', plant),
  BIRCH_SAPLING: def(72, 'birch_sapling', '자작나무 묘목', 'birch_sapling', plant),
  SPRUCE_SAPLING: def(73, 'spruce_sapling', '가문비나무 묘목', 'spruce_sapling', plant),
} as const;

export const blockByKey = (key: string): number => {
  const id = byKey.get(key);
  if (id === undefined) throw new Error('없는 블록: ' + key);
  return id;
};

/** 빠른 조회용 표 */
const table = (f: (b: BlockDef) => number): Uint8Array => {
  const t = new Uint8Array(256);
  for (const b of BLOCKS) if (b) t[b.id] = f(b);
  return t;
};
export const OPAQUE = table((b) => (b.opaque ? 1 : 0));
export const SOLID = table((b) => (b.solid ? 1 : 0));
export const EMIT = table((b) => b.light);
export const ABSORB = table((b) => (b.opaque ? 15 : b.absorb));
export const LIQUID = table((b) => (b.shape === 'liquid' ? 1 : 0));

export const isLeaves = (id: number): boolean => id >= B.LEAVES && id <= B.SPRUCE_LEAVES;
export const isLog = (id: number): boolean => id >= B.LOG && id <= B.SPRUCE_LOG;
export const isSoil = (id: number): boolean => id === B.GRASS || id === B.DIRT || id === B.SNOW_GRASS || id === B.FARMLAND;
export const isSapling = (id: number): boolean => id >= B.SAPLING && id <= B.SPRUCE_SAPLING;

/** 바닥에 놓을 수 있는 자리인가 (아래 블록 기준) */
export function canStandOn(id: number, below: number): boolean {
  switch (id) {
    case B.CACTUS: return below === B.SAND || below === B.CACTUS;
    case B.DEAD_BUSH: return below === B.SAND || isSoil(below);
    case B.TALL_GRASS: case B.DANDELION: case B.POPPY:
    case B.SAPLING: case B.BIRCH_SAPLING: case B.SPRUCE_SAPLING: return isSoil(below);
    case B.WHEAT: return below === B.FARMLAND;
    default: return OPAQUE[below] === 1;
  }
}
