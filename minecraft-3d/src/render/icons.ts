import { B, BLOCKS } from '../data/blocks';
import { I, ITEMS, VISIBLE } from '../data/items';
import { BLOCK_TILES } from '../data/tiles';
import { visualBoxes } from '../world/shapes';
import { mix, Px, shade } from './pixels';
import { paintTile } from './tiles';

const MAT: Record<string, string> = { wood: '#a5773d', stone: '#8e8e8e', iron: '#dedede', gold: '#f5d03a', diamond: '#4fe3dc', leather: '#a5633a' };
const STICK = '#8b6330';

function toolIcon(p: Px, kind: string, m: string): void {
  if (kind === 'sword') {
    p.line(5, 9, 12, 2, m, 2).line(6, 9, 12, 3, shade(m, 1.25));
    p.line(3, 8, 7, 12, '#5d4426', 1).line(3, 7, 8, 12, '#7b5a33').line(2, 13, 4, 11, STICK, 1).line(1, 13, 3, 11, STICK);
    return;
  }
  p.line(2, 13, 10, 5, STICK).line(2, 12, 10, 4, STICK).line(3, 13, 11, 5, shade(STICK, 0.75));
  if (kind === 'pickaxe') p.line(5, 1, 9, 2, m, 2).line(9, 2, 12, 5, m, 2).line(12, 5, 13, 9, m, 2);
  else if (kind === 'axe') p.poly([6, 3, 9, 0, 13, 3, 14, 7, 11, 8, 9.4, 6.4], m).poly([5, 4, 8, 1, 11, 4.4, 8.5, 7], m);
  else if (kind === 'shovel') p.disc(11, 4, 2.9, 2.9, m).set(13, 1, m).set(13, 2, m).set(12, 1, m);
  else p.line(6, 2, 11, 2, m, 2).line(10, 2, 11, 5, m, 2);
}
function armorIcon(p: Px, slot: number, m: string): void {
  if (slot === 0) p.rect(3, 4, 10, 8, m).rect(6, 8, 4, 5, m).each((x, y) => (y >= 8 && x > 5 && x < 10 ? null : null));
  if (slot === 0) { for (let y = 8; y < 13; y++) for (let x = 6; x < 10; x++) p.set(x, y, '#000000', 0); p.rect(3, 12, 3, 1, m).rect(10, 12, 3, 1, m); }
  if (slot === 1) { p.rect(1, 2, 14, 5, m).rect(4, 7, 8, 7, m); for (let x = 6; x < 10; x++) for (let y = 2; y < 4; y++) p.set(x, y, '#000000', 0); }
  if (slot === 2) p.rect(4, 2, 8, 4, m).rect(4, 6, 3, 8, m).rect(9, 6, 3, 8, m);
  if (slot === 3) p.rect(3, 5, 3, 6, m).rect(10, 5, 3, 6, m).rect(1, 9, 5, 4, m).rect(10, 9, 5, 4, m);
  p.dust(0.05);
}
const meat = (c: string, fat: string) => (p: Px): void => {
  p.poly([2, 9, 5, 4, 10, 2, 14, 4, 14, 8, 10, 12, 5, 13], c).poly([4, 9, 6, 6, 10, 4, 12, 5, 11, 8, 8, 10, 5, 11], shade(c, 1.14));
  p.line(3, 11, 8, 13, fat).line(8, 13, 13, 9, fat).set(8, 7, fat).set(7, 7, fat);
};
const drum = (c: string) => (p: Px): void => { p.disc(9.5, 6, 4.6, 4.2, c).disc(8.6, 5, 2, 1.6, shade(c, 1.2)).line(5, 9, 2, 12, '#efe6d2', 2).set(1, 13, '#efe6d2').set(3, 14, '#efe6d2'); };
const lump = (c: string, hi: string) => (p: Px): void => { p.poly([3, 9, 5, 4, 10, 3, 13, 7, 12, 12, 6, 13], c).line(5, 7, 8, 5, hi).set(10, 6, hi).set(7, 10, shade(c, 1.3)); };
const ingot = (c: string) => (p: Px): void => { p.poly([1, 11, 4, 5, 14.6, 5, 15, 9, 12, 13, 1, 13], c).poly([4, 6, 13, 6, 11, 9, 2, 9], shade(c, 1.2)).line(2, 10, 11, 10, shade(c, 0.8)); };
const bucket = (fill: string | null) => (p: Px): void => {
  p.poly([2, 5, 14, 5, 12, 14.5, 4, 14.5], '#c9c9c9').disc(7.5, 5, 5.8, 2, '#9a9a9a').disc(7.5, 5, 4.6, 1.2, fill ?? '#5c5c5c');
  if (fill) p.rect(4, 5, 8, 1, shade(fill, 1.2));
};
const egg = (a: string, b: string) => (p: Px): void => {
  p.each((x, y) => (((x - 7.5) / (y < 8 ? 4.3 : 4.9)) ** 2 + ((y - 8.4) / (y < 8 ? 6.6 : 5.4)) ** 2 <= 1 ? a : null));
  for (const [x, y] of [[5, 6], [9, 4], [10, 9], [6, 11], [8, 7], [4, 9]]) p.set(x, y, b).set(x + 1, y, b).set(x, y + 1, b);
};

const DRAW: Record<number, (p: Px) => void> = {
  [I.STICK]: (p) => p.line(3, 12, 11, 4, STICK, 2),
  [I.COAL]: lump('#2d2d2d', '#5d5d5d'), [I.CHARCOAL]: lump('#3a3026', '#6b5b49'),
  [I.IRON]: ingot('#d9d9d9'), [I.GOLD]: ingot('#f5cf35'), [I.BRICK]: ingot('#b05a48'),
  [I.DIAMOND]: (p) => p.poly([4, 3, 12, 3, 15, 7, 8, 14.6, 1, 7], '#4fe3dc').poly([5, 4, 8, 4, 6, 7, 3, 7], '#c9fffb').line(5, 7, 8, 12, '#9df5f0').line(11, 7, 8, 12, '#2fb8b4'),
  [I.FLINT]: (p) => p.poly([8, 1, 12, 6, 11, 12, 7, 14, 4, 11, 5, 5], '#4a4a4f').line(7, 4, 6, 10, '#85858c'),
  [I.LEATHER]: (p) => p.poly([2, 4, 6, 3, 8, 4.5, 10, 3, 14, 4, 13, 8, 14.5, 13, 9, 12, 6, 13.6, 1.5, 12, 3, 8], '#b0683a').dust(0.08),
  [I.FEATHER]: (p) => p.poly([13, 1, 14, 4, 9, 11, 5, 12, 5, 8], '#f1f1f1').line(2, 14, 12, 3, '#b9b9b9'),
  [I.STRING]: (p) => p.line(2, 11, 6, 5, '#ededed').line(6, 5, 9, 9, '#ededed').line(9, 9, 13, 3, '#ededed').line(3, 13, 11, 12, '#d0d0d0').line(11, 12, 13, 8, '#d0d0d0'),
  [I.BONE]: (p) => p.line(4, 11, 10, 5, '#ece8d8', 2).disc(3, 11, 1.4, 1.4, '#ece8d8').disc(5, 13, 1.4, 1.4, '#ece8d8').disc(11, 3, 1.4, 1.4, '#ece8d8').disc(13, 5, 1.4, 1.4, '#ece8d8'),
  [I.BONE_MEAL]: (p) => p.each((x, y) => (Math.hypot(x - 7.5, (y - 10) * 1.6) < 5.8 && p.r() > 0.12 ? shade('#f0eee4', 0.85 + p.r() * 0.2) : null)),
  [I.GUNPOWDER]: (p) => p.each((x, y) => (Math.hypot(x - 7.5, (y - 10) * 1.6) < 5.8 && p.r() > 0.12 ? shade('#6a6a6a', 0.6 + p.r() * 0.7) : null)),
  [I.ARROW]: (p) => p.line(3, 12, 12, 3, STICK).poly([10, 1.5, 14.6, 1, 14, 5.6, 11.6, 4.4], '#a9a9a9').line(1, 12, 3, 10, '#f0f0f0', 2).line(3, 14, 5, 12, '#e0e0e0'),
  [I.BOW]: (p) => p.line(4, 1, 10, 3, STICK, 2).line(10, 3, 13, 6, STICK, 2).line(13, 6, 14, 11, STICK, 1).line(3, 1, 13, 12, '#e8e8e8').line(12, 7, 13, 12, STICK, 2),
  [I.FLINT_STEEL]: (p) => p.line(3, 3, 3, 8, '#c4c4c4', 2).line(3, 3, 8, 3, '#c4c4c4', 2).line(3, 8, 6, 9, '#c4c4c4').poly([9, 7, 14, 9, 13, 13, 9, 14, 7, 11], '#4a4a4f').line(9, 10, 12, 10, '#85858c'),
  [I.SHEARS]: (p) => p.line(4, 2, 9, 9, '#d5d5d5', 2).line(12, 2, 7, 9, '#bdbdbd', 2).disc(4.5, 12, 2.4, 2.4, '#8a4a34').disc(11.5, 12, 2.4, 2.4, '#8a4a34').set(4, 12, '#000', 0).set(5, 12, '#000', 0).set(11, 12, '#000', 0).set(12, 12, '#000', 0),
  [I.BUCKET]: bucket(null), [I.WATER_BUCKET]: bucket('#3a6fd8'), [I.LAVA_BUCKET]: bucket('#f07a1c'),
  [I.SEEDS]: (p) => { for (const [x, y] of [[4, 5], [9, 3], [7, 8], [12, 7], [3, 11], [10, 12]]) p.set(x, y, '#5fae3a').set(x + 1, y, '#79c84e').set(x, y + 1, '#3f7d2b'); },
  [I.WHEAT]: (p) => { for (const k of [0, 3, 6]) p.line(3 + k, 14, 6 + k, 5, '#b8933a').line(5 + k, 7, 7 + k, 2, '#eacb62', 2); p.line(3, 11, 11, 11, '#8a6330'); },
  [I.BREAD]: (p) => p.poly([1, 11, 4, 6, 11, 3, 15, 5, 14.6, 9, 9, 13, 3, 14], '#c08536').line(4, 8, 6, 11, '#e5b766').line(7, 6, 9, 9, '#e5b766').line(10, 5, 12, 7, '#e5b766'),
  [I.APPLE]: (p) => p.disc(7.5, 9, 5, 4.8, '#d3302a').disc(5.8, 7.4, 1.3, 1.3, '#f58a80').line(8, 5, 9, 2, '#6b4a2a').set(10, 3, '#4c9333').set(11, 3, '#4c9333').set(11, 2, '#4c9333'),
  [I.GOLD_APPLE]: (p) => p.disc(7.5, 9, 5, 4.8, '#f3cb2f').disc(5.8, 7.4, 1.3, 1.3, '#fff6b8').line(8, 5, 9, 2, '#6b4a2a').set(10, 3, '#4c9333').set(11, 3, '#4c9333'),
  [I.PORK]: meat('#ee9a93', '#f8d5cc'), [I.COOKED_PORK]: meat('#b97a47', '#e3b98a'),
  [I.BEEF]: meat('#c4392e', '#efc4ae'), [I.COOKED_BEEF]: meat('#7a4a2c', '#b78a60'),
  [I.MUTTON]: meat('#d65a4a', '#f1d6c4'), [I.COOKED_MUTTON]: meat('#96603a', '#cfa67a'),
  [I.CHICKEN]: drum('#efc3ab'), [I.COOKED_CHICKEN]: drum('#b8743a'),
  [I.ROTTEN]: meat('#8a5a3a', '#6d7a35'),
  [I.CLAY_BALL]: (p) => p.disc(7.5, 8, 5, 5, '#a3a9b8').dust(0.05), [I.SNOWBALL]: (p) => p.disc(7.5, 8, 4.8, 4.8, '#f4fafc').dust(0.03),
  [I.PAPER_BOOK]: (p) => p.poly([2, 4, 11, 2, 14, 11, 5, 14], '#8a4a2c').line(5, 13, 13, 10.6, '#f0e8d2').line(5, 12, 13, 9.6, '#e0d6bc').line(4, 6, 10, 4.6, '#c08a4a'),
  [I.EGG]: (p) => p.each((x, y) => (((x - 7.5) / (y < 8 ? 3.6 : 4.3)) ** 2 + ((y - 8.4) / (y < 8 ? 5.8 : 4.6)) ** 2 <= 1 ? '#ecdcb6' : null)),
  [I.PIG_EGG]: egg('#f0a5a2', '#c7635f'), [I.COW_EGG]: egg('#4a3526', '#a5a5a5'), [I.SHEEP_EGG]: egg('#e9e9e9', '#f0b7b0'), [I.CHICKEN_EGG]: egg('#f0f0f0', '#d8322a'),
  [I.ZOMBIE_EGG]: egg('#2f9a94', '#5d8a4c'), [I.SKELETON_EGG]: egg('#c4c4c4', '#4a4a4a'), [I.CREEPER_EGG]: egg('#4fb344', '#101010'), [I.SPIDER_EGG]: egg('#3a322c', '#b01c1c'),
};
/** 블록이지만 평면 그림으로 보이는 것 → 그림 이름 */
const FLAT: Record<number, string> = { [B.TORCH]: 'torch', [B.LADDER]: 'ladder' };

/** 평면 아이템의 16x16 그림. 입체 블록이면 null */
export function flatIcon(id: number): Px | null {
  const it = ITEMS[id];
  if (it.block !== undefined) {
    const s = BLOCKS[id].shape;
    if (s === 'cross') return paintTile(BLOCKS[id].tex[0]);
    if (FLAT[id]) return paintTile(FLAT[id]);
    if (id === B.DOOR) {
      const p = new Px('door'), a = paintTile('door_top'), b = paintTile('door_bottom');
      return p.each((x, y) => (x > 3 && x < 12 ? (y < 8 ? a : b).get(((x - 4) * 2) | 0, (y % 8) * 2) : null));
    }
    if (id === B.BED) {
      const p = new Px('bed');
      return p.poly([1, 10, 6, 5, 15, 5, 15, 9, 11, 13, 1, 13], '#a92f2f').poly([1, 10, 3, 8, 11.6, 8, 9.6, 10.5, 1, 10.5], '#f2f0ea').rect(1, 12, 10, 1, '#9b7440').rect(1, 13, 1, 2, '#7a5a30').rect(9, 13, 1, 2, '#7a5a30').rect(14, 9, 1, 2, '#7a5a30').finish(0.4, 1.1, 0.8);
    }
    return null;
  }
  const p = new Px(it.key);
  if (it.tool) toolIcon(p, it.tool.kind, MAT[it.key.split('_')[0]]);
  else if (it.armor) armorIcon(p, it.armor.slot, MAT[it.key.split('_')[0]]);
  else DRAW[id](p);
  return p.finish(0.3, 1.15, 0.8);
}

const S = 64;
export const ICON = S;
export const ICON_COLS = 16;
/** 아이템 id → 그림판 칸. 비어 있지 않은 id만 차례로 채운다 */
export const ICON_SLOT = new Map(VISIBLE.map((id, i) => [id, i]));

/** 16픽셀 그림을 세 면에 비스듬히 입혀 입체 블록 그림을 만든다 */
function cubeIcon(g: CanvasRenderingContext2D, id: number, ox: number, oy: number, tile: (layer: number) => HTMLCanvasElement): void {
  const conn = id === B.FENCE ? 10 : 0;
  const meta = BLOCKS[id].shape === 'stairs' ? 3 : 2;
  const boxes = [...visualBoxes(id, meta, conn)].sort((a, b) => a[1] + a[0] + a[2] - b[1] - b[0] - b[2]);
  const X = (x: number, z: number): number => ox + 32 + ((x - z) * 28) / 16;
  const Y = (x: number, y: number, z: number): number => oy + 34 + ((x + z - 16) * 14) / 16 - ((y - 8) * 32) / 16;
  // 보이는 면은 위, 남쪽(+z, 왼쪽), 동쪽(+x, 오른쪽)
  const face = (t: HTMLCanvasElement, sx: number, sy: number, w: number, h: number, a: number[], b: number[], c: number[], dark: number): void => {
    g.save();
    g.setTransform((b[0] - a[0]) / w, (b[1] - a[1]) / w, (c[0] - a[0]) / h, (c[1] - a[1]) / h, a[0], a[1]);
    g.drawImage(t, sx, sy, w, h, 0, 0, w, h);
    if (dark) {
      g.fillStyle = `rgba(0,0,0,${dark})`;
      g.globalCompositeOperation = 'source-atop';
      g.fillRect(0, 0, w, h);
    }
    g.restore();
  };
  for (const [x0, y0, z0, x1, y1, z1] of boxes) {
    const side = tile(BLOCK_TILES[id * 4 + 2]), front = tile(BLOCK_TILES[id * 4 + 3]), top = tile(BLOCK_TILES[id * 4]);
    face(front, x0, 16 - y1, x1 - x0, y1 - y0, [X(x0, z1), Y(x0, y1, z1)], [X(x1, z1), Y(x1, y1, z1)], [X(x0, z1), Y(x0, y0, z1)], 0.2);
    face(side, 16 - z1, 16 - y1, z1 - z0, y1 - y0, [X(x1, z1), Y(x1, y1, z1)], [X(x1, z0), Y(x1, y1, z0)], [X(x1, z1), Y(x1, y0, z1)], 0.42);
    face(top, x0, z0, x1 - x0, z1 - z0, [X(x0, z0), Y(x0, y1, z0)], [X(x1, z0), Y(x1, y1, z0)], [X(x0, z1), Y(x0, y1, z1)], 0);
  }
}
export const toCanvas = (p: Px): HTMLCanvasElement => {
  const c = document.createElement('canvas');
  c.width = p.w;
  c.height = p.h;
  c.getContext('2d')!.putImageData(p.image(), 0, 0);
  return c;
};

export function buildIcons(tiles: Px[]): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = S * ICON_COLS;
  c.height = S * Math.ceil(VISIBLE.length / ICON_COLS);
  const g = c.getContext('2d')!;
  g.imageSmoothingEnabled = false;
  const cache = new Map<number, HTMLCanvasElement>();
  const tile = (l: number): HTMLCanvasElement => {
    if (!cache.has(l)) cache.set(l, toCanvas(tiles[l]));
    return cache.get(l)!;
  };
  for (const [id, i] of ICON_SLOT) {
    const x = (i % ICON_COLS) * S, y = Math.floor(i / ICON_COLS) * S, f = flatIcon(id);
    if (f) g.drawImage(toCanvas(f), x, y, S, S);
    else {
      // 면을 따로 그린 뒤 옮겨야 겹침 효과가 옆 칸에 번지지 않는다
      const t = document.createElement('canvas');
      t.width = t.height = S;
      const tg = t.getContext('2d')!;
      tg.imageSmoothingEnabled = false;
      cubeIcon(tg, id, 0, 0, tile);
      g.drawImage(t, x, y);
    }
  }
  return c;
}
export { mix };
