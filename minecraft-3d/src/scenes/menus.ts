import { Audio } from '../audio/audio';
import { MOBS, type MobType } from '../entities/mobs';
import { saveSettings, settings, type Settings } from '../settings';
import { T, UiScene } from '../ui/kit';
import type { Play } from './play';

export const KEYS: [string, string][] = [
  ['W A S D', '걷기'], ['W 두 번 / R', '달리기'], ['Space', '점프 · 헤엄 · 오르기'], ['Shift', '살금살금 (안 떨어짐)'],
  ['왼쪽 버튼', '캐기 · 때리기'], ['오른쪽 버튼', '놓기 · 쓰기 · 먹기 · 활'], ['가운데 버튼', '보고 있는 블록 고르기'],
  ['1~9 / 휠', '손에 들 것 고르기'], ['E', '가방과 제작'], ['Q', '하나 버리기'], ['Space 두 번', '날기 (크리에이티브)'], ['Esc / P', '멈춤'], ['H', '화면 표시 숨기기'], ['F3 / `', '자세한 정보'],
];

/** 조작법 표. 차지한 높이를 돌려준다 */
export function keysPage(ui: UiScene, x: number, y: number): number {
  const half = Math.ceil(KEYS.length / 2);
  KEYS.forEach(([k, v], i) => {
    const cx = x + (i >= half ? 196 : 0), cy = y + (i % half) * 17;
    ui.label(cx, cy, k, { size: 10, color: T.honey });
    ui.label(cx + 62, cy, v, { size: 10 });
  });
  return half * 17;
}
export function settingsPage(ui: UiScene, x: number, y: number, w: number, changed: () => void): void {
  const col = Math.floor((w - 16) / 2), x2 = x + col + 16;
  const put = <K extends keyof Settings>(k: K, v: Settings[K]): void => { settings[k] = v; saveSettings(); changed(); };
  const pct = (v: number): string => `${Math.round(v * 100)}%`;
  ui.slider(x, y, col, '시야 거리', settings.radius, 4, 14, 1, (v) => `${v}청크`, (v) => put('radius', v));
  ui.slider(x2, y, col, '시야각', settings.fov, 55, 100, 1, (v) => `${v}°`, (v) => put('fov', v));
  ui.slider(x, y + 34, col, '마우스 감도', settings.sens, 0.2, 3, 0.05, pct, (v) => put('sens', v));
  ui.slider(x2, y + 34, col, '3D 해상도', settings.quality, 0.4, 1, 0.05, pct, (v) => put('quality', v));
  ui.slider(x, y + 68, col, '효과음', settings.volume, 0, 1, 0.05, pct, (v) => put('volume', v));
  ui.slider(x2, y + 68, col, '음악', settings.music, 0, 1, 0.05, pct, (v) => put('music', v));
  const flip = (k: 'bob' | 'clouds', bx: number, name: string): void => { ui.button(bx, y + 104, col, 18, `${name}  ${settings[k] ? '켬' : '끔'}`, () => { put(k, !settings[k]); ui.rebuild(); }, { on: settings[k] }); };
  flip('bob', x, '걸을 때 흔들림');
  flip('clouds', x2, '구름');
}

export class Pause extends UiScene {
  private play!: Play;
  private page: 'main' | 'settings' | 'keys' = 'main';
  constructor() { super('pause'); }
  create(d: { play: Play }): void {
    this.play = d.play;
    this.page = 'main';
    this.begin();
    this.input.keyboard!.on('keydown', (e: KeyboardEvent) => {
      if (e.repeat || (e.code !== 'Escape' && e.code !== 'KeyP')) return;
      if (this.page === 'main') this.resume();
      else this.go('main');
    });
  }
  private go(p: Pause['page']): void { this.page = p; this.rebuild(); }
  private resume(): void {
    this.scene.stop();
    this.play.resumePlay();
  }
  protected build(): void {
    const { W, H, play } = this, s = play.session, cx = Math.floor(W / 2);
    this.shade(0.62);
    if (this.page === 'main') {
      const y = Math.floor(H / 2) - 78;
      this.box(cx - 90, y, 180, 156);
      this.label(cx, y + 9, play.rec.name, { ox: 0.5 });
      this.label(cx, y + 24, `${s.dayCount}일째 · ${s.mode === 'creative' ? '크리에이티브' : '서바이벌'}`, { ox: 0.5, size: 10, color: T.dim });
      this.button(cx - 78, y + 42, 156, 22, '계속하기', () => this.resume(), { kind: 'go' });
      this.button(cx - 78, y + 68, 156, 22, '설정', () => this.go('settings'));
      this.button(cx - 78, y + 94, 156, 22, '조작법', () => this.go('keys'));
      this.button(cx - 78, y + 122, 156, 22, '저장하고 나가기', () => void play.quit());
      return;
    }
    const w = 400, h = 186, x = cx - w / 2, y = Math.floor((H - h) / 2);
    this.box(x, y, w, h);
    this.label(cx, y + 8, this.page === 'keys' ? '조작법' : '설정', { ox: 0.5 });
    if (this.page === 'keys') keysPage(this, x + 14, y + 30);
    else settingsPage(this, x + 14, y + 28, w - 28, () => play.applySettings());
    this.button(cx - 60, y + h - 26, 120, 20, '돌아가기', () => this.go('main'));
  }
}

const CAUSE: Record<string, string> = {
  fall: '높은 곳에서 떨어졌습니다', drown: '숨이 막혀 물에 빠졌습니다', lava: '용암에 빠졌습니다', fire: '불에 탔습니다', cactus: '선인장에 찔렸습니다',
  wall: '벽 속에 갇혔습니다', hunger: '굶주렸습니다', void: '세상 밖으로 떨어졌습니다', arrow: '화살에 맞았습니다', explosion: '폭발에 휘말렸습니다',
};
export class Death extends UiScene {
  private play!: Play;
  private cause = '';
  constructor() { super('death'); }
  create(d: { play: Play; cause: string }): void {
    this.play = d.play;
    this.cause = d.cause.startsWith('mob:') ? `${MOBS[d.cause.slice(4) as MobType].name}에게 당했습니다` : CAUSE[d.cause] ?? '';
    this.begin();
  }
  protected build(): void {
    const { W, H, play } = this, cx = Math.floor(W / 2), y = Math.floor(H / 2) - 62;
    this.shade(0.5, 0x5a0d14);
    this.label(cx, y, '쓰러졌습니다', { ox: 0.5, big: 2, shadow: true });
    this.label(cx, y + 32, this.cause, { ox: 0.5, shadow: true });
    this.label(cx, y + 50, `${play.session.dayCount}일을 버텼습니다. 가진 물건은 쓰러진 자리에 5분 동안 남습니다`, { ox: 0.5, size: 10, color: '#f0c9c9', shadow: true });
    this.button(cx - 80, y + 74, 160, 22, '다시 일어나기', () => {
      play.session.respawn();
      this.scene.stop();
      play.resumePlay();
    }, { kind: 'go' });
    this.button(cx - 80, y + 100, 160, 22, '저장하고 나가기', () => void play.quit());
  }
}

export class Sleep extends UiScene {
  private play!: Play;
  /** 이미 아침이 됐는가. 도중에 창 크기가 바뀌어 다시 그려도 하루를 또 건너뛰지 않는다 */
  private woke = false;
  constructor() { super('sleep'); }
  create(d: { play: Play }): void {
    this.play = d.play;
    this.woke = false;
    this.begin();
  }
  protected build(): void {
    const s = this.play.session, v = this.shade(1), t = this.label(this.W / 2, this.H / 2, '잠드는 중…', { ox: 0.5, oy: 0.5 });
    const rise = (): void => {
      t.setText(`${s.dayCount}일째 아침`);
      this.tweens.add({ targets: [v, t], alpha: 0, delay: 900, duration: 700, onComplete: () => {
        this.scene.stop();
        if (this.play.modal === 'sleep') this.play.resumePlay();
      } });
    };
    if (this.woke) { rise(); return; }
    this.tweens.add({ targets: [v.setAlpha(0), t.setAlpha(0)], alpha: 1, duration: 1100, onComplete: () => {
      // 잠드는 사이에 쓰러졌으면 그만둔다
      if (this.play.modal !== 'sleep') { this.scene.stop(); return; }
      s.wake();
      this.woke = true;
      Audio.play('goal', 0.35);
      void this.play.save();
      rise();
    } });
  }
}
