import * as Phaser from 'phaser';
import { B } from '../data/blocks';
import { ITEMS } from '../data/items';
import { openGoal } from '../game/goals';
import { BIOME_NAMES } from '../world/generator';
import { C, paintBox, SLOT, SlotView, T, UiScene } from '../ui/kit';
import type { Play } from './play';

type Img = Phaser.GameObjects.Image;
type Txt = Phaser.GameObjects.Text;

export class Hud extends UiScene {
  private play!: Play;
  private slots: SlotView[] = [];
  private pick!: Phaser.GameObjects.Graphics;
  private hearts: Img[] = []; private foods: Img[] = []; private vests: Img[] = []; private airs: Img[] = [];
  private name!: Txt; private debugT!: Txt; private goalT!: Txt; private hintT!: Txt; private goalBox!: Phaser.GameObjects.Graphics;
  private hurt!: Phaser.GameObjects.Rectangle; private wet!: Phaser.GameObjects.Rectangle;
  private cross!: Phaser.GameObjects.Graphics; private click!: Txt;
  private hot!: Phaser.GameObjects.Container; private stats!: Phaser.GameObjects.Container;
  private veil: Phaser.GameObjects.Container | null = null; private bar: Phaser.GameObjects.Rectangle | null = null;
  private toasts: { t: Txt; life: number }[] = [];
  private nameT = 0; private lastHeld = -1; private lastSel = -1; private goalKey = '';
  private fpsT = 0;

  constructor() { super('hud'); }
  create(d: { play: Play }): void {
    this.play = d.play;
    this.begin();
  }

  protected build(): void {
    const { W, H } = this, cx = Math.floor(W / 2);
    this.toasts = [];
    this.goalKey = '';
    this.lastHeld = this.lastSel = -1;
    this.veil = this.bar = null;
    this.wet = this.add.rectangle(0, 0, W, H, 0x1a4aa0, 1).setOrigin(0).setVisible(false);
    this.hurt = this.add.rectangle(0, 0, W, H, 0xc01824, 1).setOrigin(0).setAlpha(0);
    this.cross = this.add.graphics();
    this.cross.fillStyle(C.ink, 0.55).fillRect(cx - 5, Math.floor(H / 2) - 1, 11, 3).fillRect(cx - 1, Math.floor(H / 2) - 5, 3, 11);
    this.cross.fillStyle(0xffffff, 0.95).fillRect(cx - 4, Math.floor(H / 2), 9, 1).fillRect(cx, Math.floor(H / 2) - 4, 1, 9);

    const pitch = SLOT + 1, x0 = cx - Math.floor((pitch * 9) / 2), y0 = H - SLOT - 5;
    this.hot = this.add.container(0, 0);
    const back = this.add.graphics({ x: x0 - 3, y: y0 - 3 });
    paintBox(back, pitch * 9 + 5, SLOT + 6, C.panel, true, 0.92);
    this.hot.add(back);
    this.slots = Array.from({ length: 9 }, (_, i) => {
      const s = new SlotView(this, x0 + i * pitch, y0);
      this.hot.add(s.root);
      return s;
    });
    this.pick = this.add.graphics();
    this.pick.lineStyle(1, C.honey).strokeRect(-0.5, -0.5, SLOT + 1, SLOT + 1);
    this.pick.lineStyle(1, C.ink).strokeRect(-1.5, -1.5, SLOT + 3, SLOT + 3);
    this.hot.add(this.pick);

    this.stats = this.add.container(0, 0);
    const row = (key: string, right: boolean, y: number): Img[] => Array.from({ length: 10 }, (_, i) => {
      const m = this.add.image(right ? x0 + pitch * 9 - 9 - i * 8 : x0 + i * 8, y, 'ui', key + '0').setOrigin(0);
      this.stats.add(m);
      return m;
    });
    this.hearts = row('heart', false, y0 - 14);
    this.foods = row('food', true, y0 - 14);
    this.vests = row('armor', false, y0 - 24);
    this.airs = row('heart', true, y0 - 24);
    this.airs.forEach((a) => a.setFrame('air'));

    this.name = this.label(cx, y0 - 34, '', { ox: 0.5, oy: 1, shadow: true }).setAlpha(0);
    this.click = this.label(cx, H / 2 + 16, '화면을 클릭하면 마우스가 고정됩니다', { ox: 0.5, shadow: true }).setVisible(false);
    this.goalBox = this.add.graphics({ x: 5, y: 5 });
    this.goalT = this.label(12, 9, '', { color: T.honey });
    this.hintT = this.label(12, 24, '', { size: 10, color: T.text });
    this.debugT = this.label(6, 6, '', { size: 10, shadow: true }).setVisible(false);
    if (!this.play.started) this.loading();
  }
  private loading(): void {
    const { W, H } = this;
    this.bar = this.add.rectangle(W / 2 - 79, H / 2 + 15, 0, 4, C.honey).setOrigin(0);
    this.veil = this.add.container(0, 0, [
      this.add.rectangle(0, 0, W, H, C.ink).setOrigin(0),
      this.label(W / 2, H / 2 - 12, this.play.rec.name, { ox: 0.5, big: 2, oy: 0.5 }),
      this.label(W / 2, H / 2 + 28, '땅을 만드는 중입니다', { ox: 0.5, color: T.dim }),
      this.box(W / 2 - 80, H / 2 + 14, 160, 6, C.slot, false), this.bar,
    ]);
  }

  toast(text: string): void {
    for (const o of this.toasts) o.t.y -= 15;
    this.toasts.push({ t: this.label(this.W / 2, this.H - 74, text, { ox: 0.5, shadow: true }), life: 3.2 });
  }
  goal(title: string): void {
    const t = this.label(30, 7, '목표 달성', { size: 10, color: T.honey }), n = this.label(30, 18, title), w = Math.max(110, n.width + 42);
    const g = this.box(0, 0, w, 36);
    const star = this.add.graphics();
    star.fillStyle(C.honey).fillRect(14, 11, 4, 14).fillRect(9, 16, 14, 4).fillStyle(0xfff3c4).fillRect(14, 14, 4, 8);
    const c = this.add.container(this.W - w - 6, -40, [g, star, t, n]);
    this.tweens.chain({ targets: c, tweens: [{ y: 6, duration: 320, ease: 'Back.out' }, { y: -44, delay: 3200, duration: 260, onComplete: () => c.destroy() }] });
  }

  update(_: number, ms: number): void {
    const pl = this.play, s = pl.session, p = s.player, dt = ms / 1000;
    if (this.veil) {
      if (this.bar) this.bar.width = 158 * Math.min(1, (pl.view.stats.chunks + s.world.chunks.size * 0.5) / 22);
      if (!pl.started) return;
      const l = this.veil;
      this.veil = this.bar = null;
      this.tweens.add({ targets: l, alpha: 0, duration: 450, onComplete: () => l.destroy() });
    }
    const show = !pl.hideHud && !p.dead, live = s.mode === 'survival';
    this.hot.setVisible(show);
    this.stats.setVisible(show && live);
    this.cross.setVisible(show && pl.modal === 'none');
    this.click.setText(s.ready ? '화면을 클릭하면 마우스가 고정됩니다' : '땅을 불러오는 중입니다').setVisible(pl.canPlay && (!s.ready || !document.pointerLockElement));
    p.inv.slots.slice(0, 9).forEach((v, i) => this.slots[i].set(v));
    if (this.lastSel !== p.inv.sel || this.lastHeld !== p.inv.heldId) {
      this.lastSel = p.inv.sel;
      this.lastHeld = p.inv.heldId;
      this.pick.setPosition(this.slots[p.inv.sel].root.x, this.slots[p.inv.sel].root.y);
      this.name.setText(this.lastHeld ? ITEMS[this.lastHeld].name : '');
      this.nameT = 2;
    }
    this.nameT -= dt;
    this.name.setAlpha(show ? Math.min(1, Math.max(0, this.nameT * 2)) : 0);

    const fill = (a: Img[], key: string, v: number): void => a.forEach((m, i) => m.setFrame(key + (v >= i * 2 + 2 ? 2 : v >= i * 2 + 1 ? 1 : 0)));
    const hp = Math.ceil(p.health), armor = p.inv.armorPoints;
    fill(this.hearts, 'heart', hp);
    fill(this.foods, 'food', Math.ceil(p.food));
    fill(this.vests, 'armor', armor);
    const y = this.H - SLOT - 5 - 14;
    this.hearts.forEach((m, i) => { m.y = y + (hp <= 6 && Math.sin(this.time.now / 70 + i * 2) > 0.5 ? -1 : 0); });
    this.vests.forEach((m) => m.setVisible(armor > 0));
    const air = p.air < 15 ? Math.ceil((p.air / 15) * 10) : 0;
    this.airs.forEach((m, i) => m.setVisible(p.headIn === B.WATER || p.air < 15 ? i < air : false));

    const low = live && p.health <= 5 && !p.dead ? 0.07 + Math.sin(this.time.now / 260) * 0.04 : 0;
    this.hurt.setAlpha(Math.max(p.hurtT * 0.55, low, p.onFire > 0 ? 0.16 : 0));
    this.wet.setVisible(p.headIn === B.WATER || p.headIn === B.LAVA).setFillStyle(p.headIn === B.LAVA ? 0xe05a10 : 0x1a4aa0, p.headIn === B.LAVA ? 0.62 : 0.16);

    this.toasts = this.toasts.filter((o) => {
      o.life -= dt;
      o.t.setAlpha(Math.min(1, o.life * 2));
      if (o.life > 0) return true;
      o.t.destroy();
      return false;
    });
    const g = live && show && !pl.debug ? openGoal(s.goals, s.difficulty) : undefined, key = g?.id ?? '-';
    if (key !== this.goalKey) {
      this.goalKey = key;
      this.goalBox.clear();
      this.goalT.setText(g ? g.title : '');
      this.hintT.setText(g ? g.hint : '');
      if (g) paintBox(this.goalBox, Math.max(this.goalT.width, this.hintT.width) + 14, 36, C.panel, true, 0.82);
    }
    this.debugT.setVisible(pl.debug);
    if (pl.debug && (this.fpsT -= dt) <= 0) {
      this.fpsT = 0.25;
      const st = pl.view.stats, c = s.world.at(p.x, p.z), h = Math.floor((s.day * 24 + 6) % 24), m = Math.floor(((s.day * 24) % 1) * 60);
      const X = Math.floor(p.x), Y = Math.floor(p.y), Z = Math.floor(p.z);
      this.debugT.setText([
        `${Math.round(this.game.loop.actualFps)} FPS   그리기 ${st.calls}번   면 ${(st.quads / 1000).toFixed(0)}천   청크 ${st.chunks}`,
        `좌표 ${p.x.toFixed(1)} / ${p.y.toFixed(1)} / ${p.z.toFixed(1)}   청크 ${X >> 4}, ${Z >> 4}`,
        `${c ? BIOME_NAMES[c.biome[((Z & 15) << 4) | (X & 15)]] : ''}   빛 하늘 ${s.world.light(X, Y, Z) >> 4} 블록 ${s.world.light(X, Y, Z) & 15}`,
        `${s.dayCount}일째 ${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}   생물 ${s.mobs.length}   씨앗 ${s.world.seed}`,
      ].join('\n'));
    }
  }
}
