import * as Phaser from 'phaser';
import { B, BLOCKS } from '../data/blocks';
import { ITEMS, maxStack, VISIBLE } from '../data/items';
import { RECIPES, SMELT_TIME, type Recipe } from '../data/recipes';
import type { Group, Menu } from '../game/container';
import { C, paintBox, SLOT, SlotView, T, UiScene } from '../ui/kit';
import type { Play } from './play';

const P = SLOT + 1, PW = P * 9 + 15;
const TITLE = { inventory: '가방', table: '작업대', furnace: '화로', chest: '상자' };
const BOOK_COLS = 6;
const NATURE = new Set<number>([B.GRASS, B.DIRT, B.STONE, B.SAND, B.GRAVEL, B.SNOW, B.SNOW_GRASS, B.ICE, B.CLAY, B.LOG, B.BIRCH_LOG, B.SPRUCE_LOG, B.LEAVES, B.BIRCH_LEAVES, B.SPRUCE_LEAVES, B.CACTUS, B.PUMPKIN, B.OBSIDIAN, B.COAL_ORE, B.IRON_ORE, B.GOLD_ORE, B.DIAMOND_ORE, B.SPAWNER, B.BEDROCK, B.SNOW_LAYER]);
const TABS: [string, (id: number) => boolean][] = [
  ['건축', (id) => ITEMS[id].block !== undefined && !NATURE.has(id) && BLOCKS[id].shape !== 'cross'],
  ['자연', (id) => NATURE.has(id) || (ITEMS[id].block !== undefined && BLOCKS[id].shape === 'cross')],
  ['장비', (id) => !!ITEMS[id].tool || !!ITEMS[id].armor || !!ITEMS[id].durability],
  ['재료', (id) => ITEMS[id].block === undefined && !ITEMS[id].tool && !ITEMS[id].armor && !ITEMS[id].durability],
];

/** 가방, 작업대, 화로, 상자, 크리에이티브 목록 */
export class Window extends UiScene {
  private play!: Play;
  private menu!: Menu;
  private slots: { v: SlotView; i: number }[] = [];
  private cursor!: SlotView;
  private tip!: Phaser.GameObjects.Container;
  private hover = -1;
  private tipKey = '';
  private lastClick = { i: -1, t: 0 };
  private onlyCan = false;
  private bookRow = 0;
  private tab = 0;
  private cells: { v: SlotView; r?: Recipe; id?: number }[] = [];
  private bookDirty = true;
  private bookSig = '';
  private hoverCell = -1;
  private flame: Phaser.GameObjects.Graphics | null = null;
  private armorT: Phaser.GameObjects.Text | null = null;

  constructor() { super('window'); }
  create(d: { play: Play; menu: Menu }): void {
    this.play = d.play;
    this.menu = d.menu;
    this.bookRow = 0;
    this.hover = this.hoverCell = -1;
    this.begin();
    this.input.keyboard!.on('keydown', (e: KeyboardEvent) => this.key(e));
    this.input.on('wheel', (_: unknown, __: unknown, ___: number, dy: number) => {
      this.bookRow = Math.max(0, this.bookRow + Math.sign(dy));
      this.bookDirty = true;
    });
  }
  private get creative(): boolean { return this.play.session.mode === 'creative' && this.menu.kind === 'inventory'; }
  private key(e: KeyboardEvent): void {
    // E를 누르고 있으면 열리자마자 닫히지 않게 반복 입력은 버린다
    if (e.repeat) return;
    if (e.code === 'KeyE' || e.code === 'Escape' || e.code === 'Tab') { this.play.closeWindow(); return; }
    if (/^Digit[1-9]$/.test(e.code)) {
      const h = Number(e.code[5]) - 1;
      if (this.hover >= 0) this.menu.swap(this.hover, h);
      else if (this.creative && this.hoverCell >= 0 && this.cells[this.hoverCell].id) {
        const id = this.cells[this.hoverCell].id!;
        this.menu.inv.slots[h] = { id, count: maxStack(id) };
      }
    } else if (e.code === 'KeyQ' && this.hover >= 0) {
      const r = this.menu.refs[this.hover], s = r.arr[r.i];
      if (s && r.group !== 'out' && !this.menu.cursor) {
        this.menu.click(this.hover, 0);
        this.play.session.toss({ ...s, count: 1 });
        this.menu.cursor = s.count > 1 ? { ...s, count: s.count - 1 } : null;
        if (this.menu.cursor) this.menu.click(this.hover, 0);
      }
    }
  }

  protected build(): void {
    const m = this.menu, side = m.kind === 'inventory' || m.kind === 'table';
    this.slots = [];
    this.cells = [];
    this.flame = this.armorT = null;
    this.tipKey = '';
    this.bookDirty = true;
    const boxRows = m.kind === 'chest' ? m.tile!.slots.length / 9 : 0;
    const top = m.kind === 'chest' ? 20 + boxRows * P + 6 : m.kind === 'inventory' ? 20 + 4 * P + 6 : 20 + 3 * P + 8;
    const ph = top + 4 * P + 13, bw = BOOK_COLS * P + 13, total = PW + (side ? bw + 4 : 0);
    const x0 = Math.floor((this.W - total) / 2), y0 = Math.max(2, Math.floor((this.H - ph) / 2)), x = x0 + (side ? bw + 4 : 0);
    const back = this.shade(0.55);
    back.on('pointerdown', (p: Phaser.Input.Pointer) => {
      const c = m.cursor;
      if (!c) return;
      const n = p.button === 2 ? 1 : c.count;
      this.play.session.toss({ ...c, count: n });
      m.cursor = c.count > n ? { ...c, count: c.count - n } : null;
    });
    this.box(x, y0, PW, ph).setInteractive(new Phaser.Geom.Rectangle(0, 0, PW, ph), Phaser.Geom.Rectangle.Contains);
    this.label(x + 8, y0 + 4, TITLE[m.kind]);
    this.button(x + PW - 17, y0 + 4, 13, 13, '×', () => this.play.closeWindow(), { size: 10 });
    const place = (group: Group, ox: number, oy: number, cols: number): void => {
      let k = 0;
      m.refs.forEach((r, i) => {
        if (r.group !== group) return;
        this.slot(i, x + ox + (k % cols) * P, y0 + oy + Math.floor(k / cols) * P);
        k++;
      });
    };
    place('main', 8, top, 9);
    place('hot', 8, top + 3 * P + 4, 9);
    if (m.kind === 'inventory') {
      place('armor', 8, 20, 1);
      this.armorT = this.label(x + 32, y0 + 22, '', { size: 10, color: T.dim });
      this.label(x + 32, y0 + 20 + 3 * P + 5, '시프트+클릭으로 바로 입기', { size: 10, color: T.dim }).setWordWrapWidth(80, true).setOrigin(0, 0.5);
      if (!this.creative) {
        place('grid', 90, 30, 2);
        place('out', 90 + 2 * P + 20, 30 + P / 2, 1);
        this.arrow(x + 90 + 2 * P + 4, y0 + 30 + P - 5);
      }
    }
    if (m.kind === 'table') {
      place('grid', 26, 20, 3);
      place('out', 26 + 3 * P + 34, 20 + P, 1);
      this.arrow(x + 26 + 3 * P + 10, y0 + 20 + P + 4);
    }
    if (m.kind === 'chest') place('box', 8, 20, 9);
    if (m.kind === 'furnace') {
      place('input', 52, 20, 1);
      place('fuel', 52, 20 + 2 * P, 1);
      place('result', 114, 20 + P, 1);
      this.flame = this.add.graphics({ x: x + 52, y: y0 + 20 + P });
    }
    if (side) this.creative ? this.palette(x0, y0, bw, ph) : this.book(x0, y0, bw, ph);
    this.cursor = new SlotView(this, 0, 0, false);
    this.cursor.root.setDepth(10);
    this.tip = this.add.container(0, 0).setDepth(20).setVisible(false);
  }
  private arrow(x: number, y: number): void {
    const g = this.add.graphics({ x, y });
    g.fillStyle(C.lite).fillRect(0, 3, 7, 3);
    for (let i = 0; i < 5; i++) g.fillRect(7 + i, i, 1, 9 - i * 2);
  }
  private slot(i: number, x: number, y: number): void {
    const v = new SlotView(this, x, y), m = this.menu;
    this.slots.push({ v, i });
    const glow = this.add.rectangle(x + 1, y + 1, SLOT - 2, SLOT - 2, 0xffffff, 0.16).setOrigin(0).setVisible(false);
    const z = this.add.zone(x - 0.5, y - 0.5, P, P).setOrigin(0).setInteractive();
    z.on('pointerover', (p: Phaser.Input.Pointer) => {
      this.hover = i;
      glow.setVisible(true);
      if (p.rightButtonDown() && m.cursor) m.dropOne(i);
    });
    z.on('pointerout', () => { if (this.hover === i) this.hover = -1; glow.setVisible(false); });
    z.on('pointerdown', (p: Phaser.Input.Pointer) => {
      if (p.button > 2 || p.button === 1) return;
      const shift = !!(p.event as MouseEvent).shiftKey, now = this.time.now;
      if (p.button === 0 && !shift && this.lastClick.i === i && m.refs[i].group !== 'out' && now - this.lastClick.t < 280 && m.cursor) m.collect();
      else m.click(i, p.button === 2 ? 1 : 0, shift);
      this.lastClick = { i, t: now };
    });
  }

  // ---------- 제작법 책 ----------
  private frame(x: number, y: number, w: number, h: number): void {
    this.box(x, y, w, h).setInteractive(new Phaser.Geom.Rectangle(0, 0, w, h), Phaser.Geom.Rectangle.Contains);
  }
  private grid(x: number, y: number, rows: number, down: (c: Window['cells'][number], p: Phaser.Input.Pointer) => void): void {
    for (let k = 0; k < rows * BOOK_COLS; k++) {
      const cx = x + (k % BOOK_COLS) * P, cy = y + Math.floor(k / BOOK_COLS) * P, cell: Window['cells'][number] = { v: new SlotView(this, cx, cy) };
      const z = this.add.zone(cx - 0.5, cy - 0.5, P, P).setOrigin(0).setInteractive({ useHandCursor: true });
      z.on('pointerover', () => { this.hoverCell = k; });
      z.on('pointerout', () => { if (this.hoverCell === k) this.hoverCell = -1; });
      z.on('pointerdown', (p: Phaser.Input.Pointer) => down(cell, p));
      this.cells.push(cell);
    }
  }
  private book(x: number, y: number, w: number, h: number): void {
    this.frame(x, y, w, h);
    this.label(x + 7, y + 4, '제작법');
    const rows = Math.floor((h - 24 - 22) / P);
    this.grid(x + 7, y + 20, rows, (c, p) => {
      if (!c.r) return;
      if (!this.menu.fill(c.r)) {
        const big = c.r.w > this.menu.gw || c.r.h > this.menu.gw || c.r.cells.length > this.menu.gw ** 2;
        (this.scene.get('hud') as import('./hud').Hud).toast(big ? '작업대가 필요합니다' : '재료가 모자랍니다');
      } else if ((p.event as MouseEvent).shiftKey) while (this.menu.fill(c.r));
    });
    this.button(x + 6, y + h - 20, w - 12, 15, this.onlyCan ? '전체 보기' : '만들 수 있는 것만', () => { this.onlyCan = !this.onlyCan; this.bookRow = 0; this.rebuild(); }, { size: 10, on: this.onlyCan });
  }
  private palette(x: number, y: number, w: number, h: number): void {
    this.frame(x, y, w, h);
    const tw = Math.floor((w - 10) / TABS.length);
    TABS.forEach(([n], i) => this.button(x + 5 + i * tw, y + 4, tw - 1, 15, n, () => { this.tab = i; this.bookRow = 0; this.rebuild(); }, { size: 10, on: i === this.tab }));
    this.grid(x + 7, y + 23, Math.floor((h - 28) / P), (c, p) => {
      const m = this.menu;
      if (m.cursor) {
        // 같은 것을 다시 누르면 더하고, 다른 것을 들고 누르면 버린다
        if (c.id === m.cursor.id && m.cursor.count < maxStack(c.id)) m.cursor.count = p.button === 2 ? m.cursor.count + 1 : maxStack(c.id);
        else m.cursor = null;
      } else if (c.id) {
        const s = { id: c.id, count: p.button === 2 ? 1 : maxStack(c.id) };
        if ((p.event as MouseEvent).shiftKey) m.inv.add(s);
        else m.cursor = s;
      }
    });
  }
  private refreshBook(): void {
    if (!this.cells.length) return;
    const m = this.menu, rows = this.cells.length / BOOK_COLS;
    if (this.creative) {
      const list = VISIBLE.filter(TABS[this.tab][1]);
      this.bookRow = Math.min(this.bookRow, Math.max(0, Math.ceil(list.length / BOOK_COLS) - rows));
      this.cells.forEach((c, k) => {
        c.id = list[this.bookRow * BOOK_COLS + k];
        c.v.set(c.id ? { id: c.id, count: 1 } : null);
      });
      return;
    }
    const can = new Map(RECIPES.map((r) => [r, m.craftable(r)]));
    // 만들 수 있는 것을 앞으로. 그 안에서는 원래 순서를 지킨다
    const list = [...RECIPES.filter((r) => can.get(r)), ...(this.onlyCan ? [] : RECIPES.filter((r) => !can.get(r)))];
    this.bookRow = Math.min(this.bookRow, Math.max(0, Math.ceil(list.length / BOOK_COLS) - rows));
    this.cells.forEach((c, k) => {
      c.r = list[this.bookRow * BOOK_COLS + k];
      c.v.set(c.r ? c.r.out : null, c.r && !can.get(c.r) ? 0.3 : 1);
    });
  }

  // ---------- 설명 ----------
  private showTip(): void {
    const s = this.hover >= 0 && !this.menu.cursor ? this.menu.get(this.hover) : null, cell = this.hoverCell >= 0 ? this.cells[this.hoverCell] : undefined;
    const beat = Math.floor(this.time.now / 1100);
    const key = s ? `s${s.id}:${s.dmg ?? 0}` : cell?.r ? `r${RECIPES.indexOf(cell.r)}:${beat}` : cell?.id && !this.menu.cursor ? `i${cell.id}` : '';
    if (key !== this.tipKey) {
      this.tipKey = key;
      this.tip.removeAll(true);
      if (!key) { this.tip.setVisible(false); return; }
      const id = s?.id ?? cell?.r?.out.id ?? cell!.id!, it = ITEMS[id], lines: string[] = [];
      if (it.durability) lines.push(`내구도 ${it.durability - (s?.dmg ?? 0)} / ${it.durability}`);
      if (it.tool) lines.push(`공격력 ${1 + it.tool.damage}`);
      if (it.armor) lines.push(`방어력 ${it.armor.points}`);
      if (it.food) lines.push(`배고픔 ${it.food.hunger} 회복`);
      const name = this.label(6, 4, it.name), sub = this.label(6, 18, lines.join('\n'), { size: 10, color: T.dim, gap: 2 });
      let w = Math.max(name.width, lines.length ? sub.width : 0) + 12, h = 20 + (lines.length ? sub.height : 0);
      const parts: Phaser.GameObjects.GameObject[] = [name, sub];
      if (cell?.r && !s) {
        const r = cell.r, cols = r.w || Math.min(3, r.cells.length), rows = Math.ceil(r.cells.length / cols);
        r.cells.forEach((c, i) => {
          const v = new SlotView(this, 6 + (i % cols) * P, h + 2 + Math.floor(i / cols) * P);
          v.set(c ? { id: c[beat % c.length], count: 1 } : null);
          parts.push(v.root);
        });
        // 나무 종류처럼 아무거나 되는 재료는 공통 이름(판자, 원목…)으로 적는다
        const call = (ids: number[]): string => (ids.length < 2 ? ITEMS[ids[0]].name : [...new Set(ids.map((k) => ITEMS[k].name.split(' ').pop()!))].join(' / '));
        const names = [...new Set(r.cells.filter((c) => c).map((c) => c![0]))].map((k) => { const same = r.cells.filter((c) => c?.[0] === k); return `${call(same[0]!)} ${same.length}`; }).join('\n');
        const need = this.label(12 + cols * P, h + 3, names, { size: 10, color: T.dim, gap: 2 });
        parts.push(need);
        w = Math.max(w, 18 + cols * P + need.width);
        h += Math.max(rows * P, need.height) + 6;
        if (cols > this.menu.gw || rows > this.menu.gw) {
          const t = this.label(6, h, '작업대에서 만들 수 있습니다', { size: 10, color: T.honey });
          parts.push(t);
          w = Math.max(w, t.width + 12);
          h += 14;
        }
      }
      const g = this.add.graphics();
      paintBox(g, w, h, C.dark, true, 0.97);
      this.tip.add([g, ...parts]).setSize(w, h).setVisible(true);
    }
    if (!key) return;
    const p = this.input.activePointer, x = p.worldX + 12, y = p.worldY + 4;
    this.tip.setPosition(Math.round(x + this.tip.width > this.W ? Math.max(2, p.worldX - this.tip.width - 6) : x), Math.round(Math.max(2, Math.min(y, this.H - this.tip.height - 2))));
  }

  update(): void {
    const m = this.menu, p = this.input.activePointer;
    if (m.tile && !this.play.session.hasTile(m.tile)) { this.play.closeWindow(); return; }
    for (const { v, i } of this.slots) v.set(m.get(i));
    this.cursor.set(m.cursor);
    this.cursor.root.setPosition(Math.round(p.worldX) - 9, Math.round(p.worldY) - 9);
    const sig = [...m.inv.slots, ...m.grid].map((s) => (s ? `${s.id}.${s.count}` : '')).join();
    if (sig !== this.bookSig) { this.bookSig = sig; this.bookDirty = true; }
    if (this.bookDirty) { this.bookDirty = false; this.refreshBook(); }
    this.armorT?.setText(m.inv.armorPoints ? `방어력 ${m.inv.armorPoints}` : '방어구 칸');
    const f = m.furnace;
    if (f && this.flame) {
      const g = this.flame.clear(), burn = f.burnMax ? f.burn / f.burnMax : 0, cook = f.cook / SMELT_TIME;
      g.fillStyle(C.slot).fillRect(5, 2, 8, 14);
      const h = Math.ceil(burn * 14);
      if (f.burn > 0) g.fillStyle(0xff8a2a).fillRect(5, 16 - h, 8, h).fillStyle(C.honey).fillRect(7, 16 - Math.ceil(h * 0.6), 4, Math.ceil(h * 0.6));
      g.fillStyle(C.slot).fillRect(26, 6, 28, 6);
      g.fillStyle(C.honey).fillRect(26, 6, Math.round(28 * Math.min(1, cook)), 6);
    }
    this.showTip();
  }
}
