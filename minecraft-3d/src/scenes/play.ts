import * as Phaser from 'phaser';
import { clamp } from '../core/const';
import { Audio } from '../audio/audio';
import { wrap } from '../entities/entity';
import { NO_INPUT, type Input } from '../entities/player';
import { Menu } from '../game/container';
import { Session } from '../game/session';
import { View } from '../render/view';
import type { SaveDB, WorldRecord } from '../save/db';
import { settings } from '../settings';
import { Pool } from '../world/pool';
import type { Hud } from './hud';

export interface PlayData { rec: WorldRecord; chunks: Map<number, Uint8Array>; db: SaveDB }
type Keys = Record<'W' | 'A' | 'S' | 'D' | 'SPACE' | 'SHIFT' | 'CTRL' | 'R', Phaser.Input.Keyboard.Key>;
const MAC = /Mac/.test(navigator.platform);
const SAVE_EVERY = 20;

/** 3D 세계와 입력. 그 위에 hud, window, pause 화면이 따로 얹힌다 */
export class Play extends Phaser.Scene {
  session!: Session;
  view!: View;
  rec!: WorldRecord;
  /** 창이나 메뉴가 열려 조작을 멈춘 상태 */
  modal: 'none' | 'window' | 'pause' | 'death' | 'sleep' = 'none';
  started = false;
  debug = false;
  hideHud = false;
  /** 마우스 잠금을 쓸 수 없는 환경이면 잠그지 않고 움직임만 읽는다 */
  private unlocked = false;
  private db!: SaveDB;
  private pool!: Pool;
  private keys!: Keys;
  private hits = { attack: false, use: false, pick: false, drop: false, fly: false };
  private held = { attack: false, use: false };
  private dYaw = 0; private dPitch = 0;
  private tapW = -9; private tapSpace = -9; private runLatch = false;
  private saveT = 0; private saving: Promise<void> | null = null;
  private wheel = 0;
  private menu: Menu | null = null;
  private ended = false;
  private quitting = false;

  constructor() { super('play'); }

  create(d: PlayData): void {
    this.rec = d.rec;
    this.db = d.db;
    this.modal = 'none';
    this.menu = null;
    this.started = this.ended = this.quitting = this.debug = this.hideHud = this.unlocked = this.runLatch = false;
    this.saveT = 0;
    this.hits = { attack: false, use: false, pick: false, drop: false, fly: false };
    this.held = { attack: false, use: false };
    this.pool = new Pool();
    const hud = (): Hud => this.scene.get('hud') as Hud;
    this.session = new Session({
      seed: d.rec.seed, mode: d.rec.mode, difficulty: d.rec.difficulty, runner: this.pool, save: d.rec.save, chunks: d.chunks,
      hooks: {
        sound: (n, x, y, z, v = 1) => this.sound3(n, x, y, z, v),
        burst: (id, x, y, z, n) => this.view.burst(id, x, y, z, n),
        open: (m) => this.openWindow(m),
        toast: (t) => hud().toast(t),
        died: (cause) => this.died(cause),
        goal: (t) => { hud().goal(t); Audio.play('goal', 0.7); },
        sleep: () => this.sleep(),
      },
    });
    this.view = new View(this, this.session, this.pool);
    this.applySettings();
    this.scene.launch('hud', { play: this });
    this.keys = this.input.keyboard!.addKeys('W,A,S,D,SPACE,SHIFT,CTRL,R') as Keys;
    this.input.keyboard!.addCapture('SPACE,SHIFT,CTRL,TAB,UP,DOWN,F3');
    this.input.keyboard!.on('keydown', (e: KeyboardEvent) => this.key(e));
    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => this.down(p));
    this.input.on('pointerup', (p: Phaser.Input.Pointer) => {
      if (p.button === 0) this.held.attack = false;
      if (p.button === 2) this.held.use = false;
    });
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => this.look(p));
    this.input.on('wheel', (_: unknown, __: unknown, ___: number, dy: number) => this.scroll(dy));
    const lock = (): void => {
      if (document.pointerLockElement) { this.unlocked = false; return; }
      this.release();
      if (this.modal === 'none' && this.started && !this.unlocked) this.pause();
    };
    const hide = (): void => {
      if (document.visibilityState !== 'hidden') return;
      if (this.modal === 'window') this.closeWindow(false), (this.modal = 'none');
      if (this.modal === 'none' && this.started) this.pause();
      else void this.save();
    };
    const blur = (): void => this.release();
    const leave = (e: BeforeUnloadEvent): void => {
      if (this.modal === 'window') this.closeWindow();
      void this.save();
      // Ctrl+W 같은 실수로 닫히지 않게 플레이 중에는 한 번 묻는다
      if (this.modal === 'none' && this.started) e.preventDefault();
    };
    const size = (): void => this.view.resize(this.scale.width, this.scale.height);
    document.addEventListener('pointerlockchange', lock);
    document.addEventListener('visibilitychange', hide);
    window.addEventListener('blur', blur);
    window.addEventListener('beforeunload', leave);
    this.scale.on('resize', size);
    this.events.once('shutdown', () => {
      document.removeEventListener('pointerlockchange', lock);
      document.removeEventListener('visibilitychange', hide);
      window.removeEventListener('blur', blur);
      window.removeEventListener('beforeunload', leave);
      this.scale.off('resize', size);
      this.pool.destroy();
      Audio.quiet();
    });
  }

  applySettings(): void {
    this.session.viewRadius = settings.radius;
    this.view.fov = settings.fov;
    this.view.bobbing = settings.bob;
    this.view.cloudsOn = settings.clouds;
    this.view.quality = settings.quality;
    this.view.resize(this.scale.width, this.scale.height);
    Audio.setVolume(settings.volume, settings.music);
  }

  // ---------- 입력 ----------
  private release(): void {
    this.held.attack = this.held.use = false;
    this.runLatch = false;
    this.input.keyboard?.resetKeys();
  }
  get canPlay(): boolean { return this.started && this.modal === 'none'; }
  /** 마우스를 게임에 묶는다. 막힌 환경이면 묶지 않고 진행한다 */
  grab(): void {
    const c = this.game.canvas;
    if (document.pointerLockElement === c) return;
    const fail = (): void => {
      // Esc로 막 풀린 직후에는 브라우저가 잠깐 거절한다. 잠시 뒤 한 번 더 해본다
      window.setTimeout(() => {
        if (this.ended || this.modal !== 'none' || document.pointerLockElement) return;
        Promise.resolve(c.requestPointerLock() as unknown as Promise<void>).catch(() => { this.unlocked = true; });
      }, 1300);
      this.unlocked = true;
    };
    try { Promise.resolve(c.requestPointerLock() as unknown as Promise<void>).catch(fail); } catch { fail(); }
  }
  private look(p: Phaser.Input.Pointer): void {
    if (!this.canPlay || !(document.pointerLockElement || this.unlocked)) return;
    // 창을 오갈 때 브라우저가 가끔 보내는 터무니없는 값은 버린다
    if (Math.abs(p.movementX) > 600 || Math.abs(p.movementY) > 600) return;
    const k = 0.0022 * settings.sens;
    this.dYaw -= p.movementX * k;
    this.dPitch -= p.movementY * k;
  }
  private down(p: Phaser.Input.Pointer): void {
    Audio.unlock();
    if (!this.canPlay) return;
    if (!document.pointerLockElement) {
      const first = !this.unlocked;
      this.grab();
      if (first) return;
    }
    if (p.button === 0) this.held.attack = this.hits.attack = true;
    if (p.button === 2) this.held.use = this.hits.use = true;
    if (p.button === 1) this.hits.pick = true;
  }
  private scroll(dy: number): void {
    if (!this.canPlay) return;
    this.wheel += dy;
    if (Math.abs(this.wheel) < 30) return;
    const inv = this.session.player.inv;
    inv.sel = (inv.sel + (this.wheel > 0 ? 1 : 8)) % 9;
    this.wheel = 0;
  }
  private key(e: KeyboardEvent): void {
    if (e.code === 'F3' || e.code === 'Backquote') { if (!e.repeat) this.debug = !this.debug; return; }
    if (!this.canPlay || e.repeat || e.metaKey) return;
    const inv = this.session.player.inv, now = this.time.now;
    if (/^Digit[1-9]$/.test(e.code)) inv.sel = Number(e.code[5]) - 1;
    else if (e.code === 'KeyE' || e.code === 'Tab') this.openWindow(new Menu('inventory', inv));
    else if (e.code === 'KeyQ') this.hits.drop = true;
    else if (e.code === 'KeyP' || e.code === 'Escape') this.pause();
    else if (e.code === 'F1' || e.code === 'KeyH') this.hideHud = !this.hideHud;
    else if (e.code === 'KeyW') {
      if (now - this.tapW < 280) this.runLatch = true;
      this.tapW = now;
    } else if (e.code === 'Space') {
      if (now - this.tapSpace < 280) { this.hits.fly = true; this.tapSpace = -9; } else this.tapSpace = now;
    }
  }
  private readInput(): Input {
    const k = this.keys, h = this.hits;
    if (!this.canPlay) return NO_INPUT;
    if (!k.W.isDown) this.runLatch = false;
    const i: Input = {
      fwd: (k.W.isDown ? 1 : 0) - (k.S.isDown ? 1 : 0), side: (k.D.isDown ? 1 : 0) - (k.A.isDown ? 1 : 0),
      jump: k.SPACE.isDown, sneak: k.SHIFT.isDown, sprint: this.runLatch || k.R.isDown || (MAC && k.CTRL.isDown),
      attack: this.held.attack, use: this.held.use, attackHit: h.attack, useHit: h.use, pick: h.pick, drop: h.drop, fly: h.fly,
    };
    h.attack = h.use = h.pick = h.drop = h.fly = false;
    return i;
  }

  // ---------- 화면 전환 ----------
  private enter(m: Play['modal']): void {
    this.modal = m;
    this.session.interact.reset();
    this.release();
    if (document.pointerLockElement) document.exitPointerLock();
  }
  openWindow(menu: Menu): void {
    if (this.modal !== 'none' || this.session.player.dead) return;
    this.enter('window');
    this.menu = menu;
    menu.onCraft = () => Audio.play('pop', 0.5);
    this.scene.launch('window', { play: this, menu });
  }
  /** 창을 닫는다. 격자와 손에 남은 물건은 가방으로, 자리가 없으면 바닥으로 */
  closeWindow(resume = true): void {
    const m = this.menu;
    if (!m) return;
    this.menu = null;
    const p = this.session.player;
    for (const s of p.dead ? [...m.close(), ...p.inv.empty()] : m.close()) this.session.toss(s);
    this.scene.stop('window');
    if (m.kind === 'chest') Audio.play('chest', 0.6);
    if (resume) this.resumePlay();
  }
  pause(): void {
    if (this.modal !== 'none') return;
    this.enter('pause');
    void this.save();
    this.scene.launch('pause', { play: this });
  }
  /** 창이 닫혔을 때 부른다 */
  resumePlay(): void {
    this.modal = 'none';
    this.release();
    this.grab();
  }
  private died(cause: string): void {
    // 창을 연 채로 죽었으면 창부터 닫는다. 창에 있던 물건도 바닥에 떨어진다
    this.closeWindow(false);
    if (this.modal === 'pause') this.scene.stop('pause');
    this.modal = 'none';
    this.enter('death');
    Audio.play('die', 0.8);
    this.scene.launch('death', { play: this, cause });
  }
  private sleep(): void {
    if (this.modal !== 'none') return;
    this.enter('sleep');
    this.scene.launch('sleep', { play: this });
  }
  async quit(): Promise<void> {
    if (this.ended || this.quitting) return;
    this.quitting = true;
    const ok = await this.save(true);
    this.quitting = false;
    if (!ok && !window.confirm('저장하지 못했습니다. 저장하지 않고 나갈까요?')) return;
    this.ended = true;
    for (const s of ['hud', 'window', 'pause', 'death', 'sleep']) this.scene.stop(s);
    this.scene.start('title', { at: 'worlds' });
  }

  // ---------- 저장 ----------
  /** 한 번에 하나씩만 쓴다. 성공하면 true */
  async save(force = false): Promise<boolean> {
    if (!this.started) return true;
    if (this.saving) {
      await this.saving;
      if (!force) return true;
    }
    this.saveT = 0;
    const s = this.session, chunks = s.stream.changes();
    this.rec = { ...this.rec, mode: s.mode, difficulty: s.difficulty, played: Date.now(), save: s.serialize() };
    let ok = true;
    this.saving = this.db.put(this.rec, chunks).catch((e: unknown) => {
      ok = false;
      s.stream.retry(chunks.keys());
      console.warn('저장 실패', e);
      (this.scene.get('hud') as Hud).toast('저장하지 못했습니다. 브라우저 저장 공간을 확인하세요');
    });
    await this.saving;
    this.saving = null;
    return ok;
  }

  private sound3(name: string, x?: number, y?: number, z?: number, vol = 1): void {
    if (x === undefined) { Audio.play(name, vol); return; }
    const p = this.session.player, dx = x - p.x, dy = y! - p.eye, dz = z! - p.z, d = Math.hypot(dx, dy, dz);
    const far = name === 'explode' ? 60 : 20;
    if (d > far) return;
    const right = (dx * Math.cos(p.yaw) - dz * Math.sin(p.yaw)) / Math.max(1, d);
    Audio.play(name, vol * (1 - d / far) ** 1.5, clamp(right * 0.8, -0.8, 0.8));
  }

  update(_: number, ms: number): void {
    const dt = Math.min(ms / 1000, 0.25), s = this.session, p = s.player;
    if (!this.started) {
      s.update(dt, NO_INPUT);
      this.view.update(dt, 0, 0);
      if (s.ready && this.view.near(p.x, p.z)) {
        this.started = true;
        if (!document.pointerLockElement) this.grab();
      }
      return;
    }
    const dy = this.dYaw, dp = this.dPitch;
    this.dYaw = this.dPitch = 0;
    if (this.canPlay) {
      p.yaw = wrap(p.yaw + dy);
      p.pitch = clamp(p.pitch + dp, -1.55, 1.55);
    }
    if (this.modal !== 'pause') s.update(dt, this.readInput());
    this.view.update(this.modal === 'pause' ? 0 : dt, dy, dp);
    Audio.ambience(dt, p.headIn, s.daylight, p.y);
    // 창이 열려 있으면 손과 제작 격자에 든 물건이 빠지므로 닫힌 뒤에 저장한다
    if ((this.saveT += dt) > SAVE_EVERY && this.modal !== 'window') void this.save();
  }
}
