import * as Phaser from 'phaser';
import { Audio } from '../audio/audio';
import { parseSeed } from '../core/rng';
import { NO_INPUT } from '../entities/player';
import { Session, type Mode } from '../game/session';
import { View } from '../render/view';
import { SaveDB, type WorldRecord } from '../save/db';
import { settings } from '../settings';
import { DAY } from '../core/const';
import { C, T, UiScene } from '../ui/kit';
import { Pool } from '../world/pool';
import { keysPage, settingsPage } from './menus';

type Page = 'main' | 'worlds' | 'new' | 'settings' | 'keys' | 'remove';
const db = new SaveDB();
const LEVELS: [string, string][] = [['평화로움', '몬스터가 나오지 않고 배도 고프지 않습니다'], ['보통', '밤과 동굴에 몬스터가 나옵니다'], ['어려움', '몬스터가 더 아프고, 굶으면 쓰러질 수 있습니다']];
const ago = (t: number): string => {
  const m = Math.floor((Date.now() - t) / 60000);
  return m < 1 ? '방금' : m < 60 ? `${m}분 전` : m < 1440 ? `${Math.floor(m / 60)}시간 전` : `${Math.floor(m / 1440)}일 전`;
};

/** 첫 화면. 뒤에서는 실제 게임 세계가 천천히 돈다 */
export class Title extends UiScene {
  private page: Page = 'main';
  private worlds: WorldRecord[] = [];
  private off = 0;
  private pick: WorldRecord | null = null;
  private form = { name: '', seed: '', mode: 'survival' as Mode, level: 1 };
  private fields: HTMLInputElement[] = [];
  private busy = false;
  private dbOk = true;
  constructor() { super('title'); }

  create(d: { at?: Page }): void {
    this.page = d.at ?? 'main';
    this.busy = false;
    this.input.keyboard!.clearCaptures();
    this.scene.launch('panorama');
    this.scene.sendToBack('panorama');
    this.begin();
    this.events.once('shutdown', () => { this.clearFields(); this.scene.stop('panorama'); });
    this.input.keyboard!.on('keydown-ESC', () => { if (this.page !== 'main') this.go('main'); });
    this.input.on('wheel', (_: unknown, __: unknown, ___: number, dy: number) => {
      if (this.page !== 'worlds') return;
      const n = Math.max(0, Math.min(this.worlds.length - this.fit, this.off + Math.sign(dy)));
      if (n !== this.off) { this.off = n; this.rebuild(); }
    });
    void this.refresh();
  }
  private async refresh(): Promise<void> {
    try { this.worlds = await db.list(); this.dbOk = true; } catch (e) { console.warn(e); this.worlds = []; this.dbOk = false; }
    if (this.scene.isActive()) this.rebuild();
  }
  private go(p: Page): void {
    this.page = p;
    if (p === 'new') this.form = { name: `새로운 땅 ${this.worlds.length + 1}`, seed: '', mode: 'survival', level: 1 };
    this.rebuild();
  }
  private clearFields(): void { for (const f of this.fields) f.remove(); this.fields = []; }
  private field(x: number, y: number, w: number, v: string, hint: string, max: number, set: (v: string) => void): void {
    this.box(x, y, w, 20, C.slot, false);
    const e = document.createElement('input'), k = this.S * (1 / (window.devicePixelRatio || 1));
    Object.assign(e, { className: 'field', value: v, placeholder: hint, maxLength: max, spellcheck: false, autocomplete: 'off' });
    Object.assign(e.style, { left: `${(x + 6) * k}px`, top: `${y * k}px`, width: `${(w - 12) * k}px`, height: `${20 * k}px`, fontSize: `${12 * k}px` });
    e.oninput = () => set(e.value);
    e.onkeydown = (ev) => {
      ev.stopPropagation();
      if (ev.key === 'Enter' && !ev.isComposing) void this.found();
      if (ev.key === 'Escape') this.go('main');
    };
    document.body.append(e);
    this.fields.push(e);
  }

  private async found(): Promise<void> {
    if (this.busy) return;
    const f = this.form;
    const rec: WorldRecord = { id: crypto.randomUUID?.() ?? `${Date.now()}-${Math.random()}`, name: f.name.trim() || '이름 없는 땅', seed: parseSeed(f.seed), mode: f.mode, difficulty: f.level, created: Date.now(), played: Date.now(), save: null };
    this.start(rec, new Map());
  }
  private async open(r: WorldRecord): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    try { this.start(r, await db.chunks(r.id)); } catch (e) {
      console.warn(e);
      this.busy = false;
      this.label(this.W / 2, this.H - 30, '저장된 땅을 읽지 못했습니다', { ox: 0.5, color: T.red, shadow: true });
    }
  }
  private start(rec: WorldRecord, chunks: Map<number, Uint8Array>): void {
    this.busy = true;
    Audio.unlock();
    this.scene.start('play', { rec, chunks, db });
  }

  private get fit(): number { return Math.max(2, Math.floor((this.H - 128) / 37)); }
  protected build(): void {
    this.clearFields();
    const { W, H } = this, cx = Math.floor(W / 2);
    if (this.page === 'main') { this.main(cx); return; }
    this.shade(0.45);
    if (this.page === 'worlds') this.list(cx);
    else if (this.page === 'new') this.create_(cx);
    else if (this.page === 'remove') {
      const y = Math.floor(H / 2) - 48;
      this.box(cx - 130, y, 260, 92);
      this.label(cx, y + 12, `"${this.pick!.name}"을(를) 지울까요?`, { ox: 0.5 });
      this.label(cx, y + 30, '지우면 되돌릴 수 없습니다', { ox: 0.5, size: 10, color: T.red });
      this.button(cx - 118, y + 56, 114, 22, '취소', () => this.go('worlds'));
      this.button(cx + 4, y + 56, 114, 22, '지우기', () => { void db.remove(this.pick!.id).then(() => { this.off = 0; this.go('worlds'); return this.refresh(); }); }, { kind: 'stop' });
    } else {
      const w = 400, h = 186, x = cx - w / 2, y = Math.floor((H - h) / 2);
      this.box(x, y, w, h);
      this.label(cx, y + 8, this.page === 'keys' ? '조작법' : '설정', { ox: 0.5 });
      if (this.page === 'keys') keysPage(this, x + 14, y + 30);
      else settingsPage(this, x + 14, y + 28, w - 28, () => { Audio.unlock(); Audio.setVolume(settings.volume, settings.music); });
      this.button(cx - 60, y + h - 26, 120, 20, '돌아가기', () => this.go('main'));
    }
  }
  private main(cx: number): void {
    const { H } = this, y = Math.floor(H / 2) - 92;
    const back = this.add.graphics();
    back.fillStyle(C.ink, 0.35).fillRect(cx - 118, 0, 236, H);
    this.logo(cx, y + 26);
    this.label(cx, y + 62, '캐고, 만들고, 살아남으세요', { ox: 0.5, shadow: true });
    const last = this.worlds[0], b = y + 88;
    let k = 0;
    const add = (t: string, f: () => void, kind?: 'go'): void => { this.button(cx - 84, b + k++ * 26, 168, 22, t, f, { kind }); };
    if (last) add(`이어하기: ${last.name.length > 9 ? last.name.slice(0, 9) + '…' : last.name}`, () => void this.open(last), 'go');
    add('새로 시작', () => this.go('new'), last ? undefined : 'go');
    if (last) add('저장된 땅', () => this.go('worlds'));
    this.button(cx - 84, b + k * 26, 82, 22, '조작법', () => this.go('keys'));
    this.button(cx + 2, b + k * 26, 82, 22, '설정', () => this.go('settings'));
    if (!this.dbOk) this.label(cx, H - 18, '이 브라우저에서는 저장할 수 없습니다. 창을 닫으면 사라집니다', { ox: 0.5, size: 10, color: T.red, shadow: true });
  }
  /** 글자를 흙과 풀 색으로 칠한 제목 */
  private logo(cx: number, cy: number): void {
    const t = this.label(cx, cy, '블록나라', { ox: 0.5, oy: 0.5, big: 4 });
    t.setStroke('#10131a', 5);
    // 글자 캔버스는 이미 배율만큼 확대돼 있으므로 좌표는 확대 전 단위로 쓴다
    const g = t.context.createLinearGradient(0, 8, 0, 58), s = (a: number, c: string): void => g.addColorStop(a, c);
    s(0, '#a6ec76'); s(0.5, '#6dbb42'); s(0.54, '#4e8d30'); s(0.56, '#b07b50'); s(0.8, '#8a5a37'); s(1, '#6d4529');
    t.setFill(g);
  }
  private list(cx: number): void {
    const x = cx - 180, n = this.fit, h = 30 + n * 37 + 32, y = Math.max(4, Math.floor((this.H - h) / 2));
    this.box(x, y, 360, h);
    this.label(cx, y + 9, '저장된 땅', { ox: 0.5 });
    if (!this.worlds.length) this.label(cx, y + h / 2 - 8, this.dbOk ? '아직 만든 땅이 없습니다' : '저장 공간을 쓸 수 없습니다', { ox: 0.5, color: T.dim });
    this.worlds.slice(this.off, this.off + n).forEach((r, i) => {
      const ry = y + 28 + i * 37, day = Math.floor((r.save?.time ?? 0) / DAY) + 1;
      this.box(x + 10, ry, 340, 34, C.dark, false);
      this.label(x + 18, ry + 5, r.name);
      this.label(x + 18, ry + 19, `${r.mode === 'creative' ? '크리에이티브' : `서바이벌 · ${LEVELS[r.difficulty][0]}`} · ${day}일째 · ${ago(r.played)}`, { size: 10, color: T.dim });
      this.button(x + 246, ry + 6, 58, 22, '들어가기', () => void this.open(r), { kind: 'go' });
      this.button(x + 308, ry + 6, 36, 22, '삭제', () => { this.pick = r; this.go('remove'); }, { size: 10 });
    });
    if (this.worlds.length > n) this.label(x + 350, y + 10, `${this.off + 1}-${Math.min(this.worlds.length, this.off + n)} / ${this.worlds.length} · 휠로 넘기기`, { size: 10, ox: 1, color: T.dim });
    this.button(cx - 124, y + h - 27, 120, 20, '돌아가기', () => this.go('main'));
    this.button(cx + 4, y + h - 27, 120, 20, '새로 시작', () => this.go('new'));
  }
  private create_(cx: number): void {
    const f = this.form, x = cx - 150, y = Math.max(4, Math.floor((this.H - 222) / 2));
    this.box(x, y, 300, 222);
    this.label(cx, y + 9, '새로운 땅', { ox: 0.5 });
    this.label(x + 14, y + 30, '이름', { color: T.dim });
    this.field(x + 60, y + 27, 226, f.name, '땅의 이름', 20, (v) => { f.name = v; });
    this.label(x + 14, y + 55, '씨앗', { color: T.dim });
    this.field(x + 60, y + 52, 226, f.seed, '비워 두면 무작위', 30, (v) => { f.seed = v; });
    ([['survival', '서바이벌'], ['creative', '크리에이티브']] as const).forEach(([m, n], i) => this.button(x + 14 + i * 137, y + 80, 135, 22, n, () => { f.mode = m; this.rebuild(); }, { on: f.mode === m }));
    this.label(cx, y + 107, f.mode === 'survival' ? '재료를 모아 도구를 만들고 밤을 버팁니다' : '모든 블록을 마음껏 쓰고 하늘을 납니다', { ox: 0.5, size: 10, color: T.dim });
    LEVELS.forEach(([n], i) => this.button(x + 14 + i * 91, y + 126, 89, 22, n, () => { f.level = i; this.rebuild(); }, { on: f.level === i }));
    this.label(cx, y + 153, LEVELS[f.level][1], { ox: 0.5, size: 10, color: T.dim });
    this.button(x + 14, y + 186, 110, 24, '돌아가기', () => this.go('main'));
    this.button(x + 128, y + 186, 158, 24, '만들기', () => void this.found(), { kind: 'go' });
  }
}

/** 첫 화면 뒤의 풍경 */
export class Panorama extends Phaser.Scene {
  private s!: Session;
  private v!: View;
  private placed = false;
  private veil!: Phaser.GameObjects.Rectangle;
  constructor() { super('panorama'); }
  create(): void {
    const pool = new Pool();
    this.placed = false;
    this.s = new Session({ seed: 20261225, mode: 'creative', difficulty: 0, runner: pool });
    this.s.viewRadius = 7;
    this.v = new View(this, this.s, pool);
    this.v.fov = 70;
    this.v.showHand = false;
    this.v.quality = Math.min(1, settings.quality);
    const size = (): void => this.v.resize(this.scale.width, this.scale.height);
    size();
    this.scale.on('resize', size);
    this.veil = this.add.rectangle(0, 0, 8000, 8000, C.ink).setOrigin(0);
    this.events.once('shutdown', () => { this.scale.off('resize', size); pool.destroy(); });
  }
  update(_: number, ms: number): void {
    const p = this.s.player, dt = Math.min(0.1, ms / 1000);
    this.s.time = DAY * 0.09;
    if (this.placed) {
      if (this.veil.alpha > 0) this.veil.alpha -= dt * 1.2;
      p.flying = true;
      p.vx = p.vy = p.vz = 0;
      p.yaw += dt * 0.035;
      p.pitch = -0.16;
    }
    this.s.update(dt, NO_INPUT);
    if (!this.placed && this.s.ready && this.v.near(p.x, p.z)) {
      p.teleport(p.x, p.y + 13, p.z);
      p.flying = this.placed = true;
    }
    this.v.update(dt, 0, 0);
  }
}
