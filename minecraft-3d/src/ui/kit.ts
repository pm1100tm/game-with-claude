import * as Phaser from 'phaser';
import { Audio } from '../audio/audio';
import type { Slot } from '../game/inventory';
import { ITEMS } from '../data/items';
import { Px } from '../render/pixels';
import { toCanvas } from '../render/icons';

export const C = {
  ink: 0x10131a, panel: 0x272c3a, lite: 0x424b61, dark: 0x161922, slot: 0x1a1d28, hover: 0x39415a,
  honey: 0xffd35a, green: 0x4f9440, greenLite: 0x7cc45f, red: 0xb03a42, redLite: 0xe0656b,
};
export const T = { text: '#f4f1e6', dim: '#a3abbd', honey: '#ffd35a', red: '#ff8d8d', green: '#a5e08a' };

interface TextOpt { color?: string; size?: 10 | 12; big?: number; ox?: number; oy?: number; wrap?: number; shadow?: boolean; align?: 'left' | 'center' | 'right'; gap?: number }

/** 정수 배율로 확대한 화면. 좌표는 모두 확대 전 픽셀 단위로 쓴다 */
export abstract class UiScene extends Phaser.Scene {
  S = 2; W = 0; H = 0;
  protected abstract build(): void;

  protected begin(): void {
    const again = (): void => this.rebuild();
    this.scale.on('resize', again);
    this.events.once('shutdown', () => this.scale.off('resize', again));
    this.rebuild();
  }
  rebuild(): void {
    const { width, height } = this.scale;
    this.S = Math.max(1, Math.floor(Math.min(width / 430, height / 262)));
    this.W = Math.ceil(width / this.S);
    this.H = Math.ceil(height / this.S);
    this.cameras.main.setOrigin(0, 0).setZoom(this.S).setScroll(0, 0);
    this.tweens.killAll();
    // children.removeAll은 목록에서 빼기만 하고 없애지 않는다. 옛 버튼이 눌리지 않게 직접 없앤다
    for (const o of [...this.children.list]) o.destroy();
    this.build();
  }

  label(x: number, y: number, s: string, o: TextOpt = {}): Phaser.GameObjects.Text {
    const size = o.size ?? 12, big = o.big ?? 1;
    const t = this.add.text(Math.round(x), Math.round(y), s, {
      fontFamily: size === 10 ? 'Galmuri9' : 'Galmuri11', fontSize: `${size * big}px`, color: o.color ?? T.text, align: o.align ?? 'left',
      lineSpacing: o.gap ?? 3, wordWrap: o.wrap ? { width: o.wrap } : undefined, padding: { x: 1, y: 1 },
    });
    t.setResolution(this.S).setOrigin(o.ox ?? 0, o.oy ?? 0);
    if (o.shadow) t.setShadow(big, big, '#10131a', 0, false, true);
    return t;
  }
  /** 각진 판. lift가 거짓이면 움푹 들어간 모양 */
  box(x: number, y: number, w: number, h: number, fill = C.panel, lift = true, alpha = 1): Phaser.GameObjects.Graphics {
    const g = this.add.graphics({ x: Math.round(x), y: Math.round(y) });
    paintBox(g, w, h, fill, lift, alpha);
    return g;
  }
  shade(alpha: number, color = C.ink): Phaser.GameObjects.Rectangle {
    return this.add.rectangle(0, 0, this.W, this.H, color, alpha).setOrigin(0).setInteractive();
  }
  button(x: number, y: number, w: number, h: number, text: string, act: () => void, o: { kind?: 'plain' | 'go' | 'stop'; off?: boolean; on?: boolean; size?: 10 | 12 } = {}): Phaser.GameObjects.Container {
    const base = o.kind === 'go' ? C.green : o.kind === 'stop' ? C.red : o.on ? C.hover : C.panel;
    const lit = o.kind === 'go' ? C.greenLite : o.kind === 'stop' ? C.redLite : C.hover;
    const g = this.add.graphics(), t = this.label(w / 2, h / 2, text, { ox: 0.5, oy: 0.5, size: o.size, color: o.off ? '#6b7387' : o.on ? T.honey : T.text });
    const c = this.add.container(Math.round(x), Math.round(y), [g, t]);
    const draw = (f: number, lift = true): void => { g.clear(); paintBox(g, w, h, f, lift); };
    draw(base);
    if (o.off) return c.setAlpha(0.7);
    const z = this.add.zone(0, 0, w, h).setOrigin(0).setInteractive({ useHandCursor: true });
    c.add(z);
    let down = false;
    z.on('pointerover', () => draw(lit));
    z.on('pointerout', () => { down = false; draw(base); });
    z.on('pointerdown', () => { down = true; draw(lit, false); });
    z.on('pointerup', () => {
      if (!down) return;
      down = false;
      draw(lit);
      Audio.unlock();
      Audio.play('click', 0.7);
      act();
    });
    return c;
  }
  slider(x: number, y: number, w: number, name: string, v: number, min: number, max: number, step: number, show: (v: number) => string, set: (v: number) => void): void {
    this.label(x, y, name, { color: T.dim });
    const val = this.label(x + w, y, show(v), { ox: 1 });
    this.box(x, y + 17, w, 5, C.slot, false);
    const knob = this.add.graphics();
    paintBox(knob, 7, 11, C.honey, true);
    const at = (n: number): number => x + ((n - min) / (max - min)) * (w - 7);
    knob.setPosition(Math.round(at(v)), y + 14);
    const z = this.add.zone(x - 4, y + 11, w + 8, 17).setOrigin(0).setInteractive({ useHandCursor: true });
    const move = (p: Phaser.Input.Pointer): void => {
      if (!p.leftButtonDown()) return;
      const n = Phaser.Math.Clamp(Math.round((min + ((p.worldX - x - 3) / (w - 7)) * (max - min)) / step) * step, min, max);
      knob.x = Math.round(at(n));
      val.setText(show(n));
      set(n);
    };
    z.on('pointerdown', move);
    z.on('pointermove', move);
  }
}

export function paintBox(g: Phaser.GameObjects.Graphics, w: number, h: number, fill: number, lift = true, alpha = 1): void {
  const c = Phaser.Display.Color.IntegerToColor(fill), hi = c.clone().lighten(16).color, lo = c.clone().darken(14).color;
  g.fillStyle(C.ink, alpha).fillRect(0, 0, w, h);
  g.fillStyle(fill, alpha).fillRect(1, 1, w - 2, h - 2);
  g.fillStyle(lift ? hi : lo, alpha).fillRect(1, 1, w - 2, 1).fillRect(1, 1, 1, h - 2);
  g.fillStyle(lift ? lo : hi, alpha).fillRect(1, h - 2, w - 2, 1).fillRect(w - 2, 1, 1, h - 2);
}

export const SLOT = 18;
/** 아이템 한 칸의 그림: 아이콘, 개수, 닳은 정도 */
export class SlotView {
  readonly root: Phaser.GameObjects.Container;
  private icon: Phaser.GameObjects.Image;
  private count: Phaser.GameObjects.Text;
  private bar: Phaser.GameObjects.Graphics;
  private seen = '';
  constructor(ui: UiScene, x: number, y: number, bg = true, lift = false) {
    const g = ui.add.graphics();
    if (bg) paintBox(g, SLOT, SLOT, C.slot, lift);
    this.icon = ui.add.image(1, 1, 'icons').setOrigin(0).setDisplaySize(16, 16).setVisible(false);
    this.bar = ui.add.graphics();
    this.count = ui.label(SLOT + 1, SLOT + 2, '', { size: 10, ox: 1, oy: 1, shadow: true });
    this.root = ui.add.container(Math.round(x), Math.round(y), [g, this.icon, this.bar, this.count]);
  }
  set(s: Slot, alpha = 1): void {
    const k = s ? `${s.id}:${s.count}:${s.dmg ?? 0}:${alpha}` : '';
    if (k === this.seen) return;
    this.seen = k;
    this.icon.setVisible(!!s);
    this.count.setText(s && s.count > 1 ? String(s.count) : '');
    this.bar.clear();
    if (!s) return;
    this.icon.setFrame('i' + s.id).setDisplaySize(16, 16).setAlpha(alpha);
    const max = ITEMS[s.id].durability;
    if (max && s.dmg) {
      const r = Math.max(0, 1 - s.dmg / max);
      this.bar.fillStyle(0x000000).fillRect(2, 15, 14, 2);
      this.bar.fillStyle(Phaser.Display.Color.HSVToRGB(r * 0.33, 0.85, 0.95).color as number).fillRect(2, 15, Math.max(1, Math.round(14 * r)), 1);
    }
  }
}

/** 하트, 음식, 방어구, 공기방울 같은 작은 그림 */
export function buildUiTexture(tm: Phaser.Textures.TextureManager): void {
  if (tm.exists('ui')) return;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 32;
  const g = c.getContext('2d')!, frames: [string, number][] = [];
  const HEART = ['.kk.kk.', 'kabkbbk', 'kbbbbbk', 'kbbbbck', '.kbbck.', '..kck..', '...k...'];
  const MEAT = ['...kkk.', '..kabbk', '..kbbbk', '..kbbck', '.kwkkk.', 'kwk....', 'kk.....'];
  const VEST = ['kk...kk', 'kakkkbk', 'kabbbck', '.kbbck.', '.kbbck.', '.kbbck.', '.kkkkk.'];
  const BUB = ['..kkk..', '.kbbbk.', 'kbaabbk', 'kbabbbk', 'kbbbbbk', '.kbbbk.', '..kkk..'];
  const K = '#10131a';
  const put = (name: string, rows: string[], key: Record<string, string>, half?: Record<string, string>): void => {
    const p = new Px(name, 9, 9);
    p.art(rows, key, 1, 1);
    if (half) for (let y = 0; y < 7; y++) for (let x = 4; x < 7; x++) if (half[rows[y][x]]) p.set(x + 1, y + 1, half[rows[y][x]]);
    g.drawImage(toCanvas(p), frames.length * 9, 0);
    frames.push([name, frames.length * 9]);
  };
  const off = { k: K, a: '#3a4052', b: '#2f3444', c: '#282c3a', w: '#3a4052' };
  const sets: [string, string[], Record<string, string>][] = [
    ['heart', HEART, { k: K, a: '#ffb3b3', b: '#e8404a', c: '#a8242f' }],
    ['food', MEAT, { k: K, a: '#eab377', b: '#c47a3c', c: '#8f5226', w: '#f1e7d2' }],
    ['armor', VEST, { k: K, a: '#ffffff', b: '#c9d2de', c: '#8f9bad' }],
  ];
  for (const [n, rows, key] of sets) {
    put(n + '2', rows, key);
    put(n + '1', rows, key, off);
    put(n + '0', rows, off);
  }
  put('air', BUB, { k: '#1d4f9a', a: '#ffffff', b: '#8cc6ff' });
  const t = tm.addCanvas('ui', c)!;
  for (const [n, x] of frames) t.add(n, 0, x, 0, 9, 9);
}
