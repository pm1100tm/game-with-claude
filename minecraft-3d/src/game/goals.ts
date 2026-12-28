import { B } from '../data/blocks';
import { I, TOOL } from '../data/items';

export interface Goal { id: string; title: string; hint: string; items?: number[]; kills?: number }
/** 처음 하는 사람이 다음에 뭘 할지 알 수 있게 순서대로 보여준다 */
export const GOALS: Goal[] = [
  { id: 'log', title: '나무 캐기', hint: '나무를 바라보고 왼쪽 버튼을 길게 누르세요', items: [B.LOG, B.BIRCH_LOG, B.SPRUCE_LOG] },
  { id: 'table', title: '작업대 만들기', hint: 'E를 눌러 원목 → 판자, 판자 4개 → 작업대', items: [B.TABLE] },
  { id: 'wpick', title: '나무 곡괭이 만들기', hint: '작업대를 놓고 오른쪽 버튼으로 여세요', items: [TOOL.wood.pickaxe] },
  { id: 'cobble', title: '돌 캐기', hint: '땅을 파서 회색 돌을 곡괭이로 캐세요', items: [B.COBBLE] },
  { id: 'spick', title: '돌 곡괭이 만들기', hint: '조약돌 3개와 막대기 2개', items: [TOOL.stone.pickaxe] },
  { id: 'torch', title: '횃불 만들기', hint: '석탄(또는 숯)과 막대기. 밝은 곳에는 몬스터가 안 나와요', items: [B.TORCH] },
  { id: 'furnace', title: '화로 만들기', hint: '작업대에서 조약돌 8개로', items: [B.FURNACE] },
  { id: 'iron', title: '철 주괴 굽기', hint: '철광석을 돌 곡괭이로 캐서 화로에', items: [I.IRON] },
  { id: 'bed', title: '침대 만들기', hint: '양털 3개와 판자 3개. 밤에 자면 아침이 돼요', items: [B.BED] },
  { id: 'ipick', title: '철 곡괭이 만들기', hint: '철 주괴 3개와 막대기 2개', items: [TOOL.iron.pickaxe] },
  { id: 'kill', title: '몬스터 5마리 물리치기', hint: '검을 들고 밤이나 동굴에서', kills: 5 },
  { id: 'diamond', title: '다이아몬드 찾기', hint: '높이 15 아래, 용암 가까운 깊은 곳', items: [I.DIAMOND] },
  { id: 'dpick', title: '다이아몬드 곡괭이 만들기', hint: '이제 흑요석도 캘 수 있어요', items: [TOOL.diamond.pickaxe] },
];
/** 다음에 보여줄 목표. 평화로움에서는 몬스터가 없으므로 물리치기 목표를 건너뛴다 */
export const openGoal = (done: ReadonlySet<string>, difficulty: number): Goal | undefined => GOALS.find((g) => !done.has(g.id) && !(g.kills && difficulty === 0));
