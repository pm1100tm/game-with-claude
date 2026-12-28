import { B } from '../data/blocks';

/** 모든 소리를 그 자리에서 합성한다. 음원 파일은 쓰지 않는다 */
interface NoiseOpt { f: number; q?: number; type?: BiquadFilterType; t: number; v: number; to?: number; at?: number; attack?: number }
interface ToneOpt { f: number; to?: number; t: number; v: number; type?: OscillatorType; at?: number; attack?: number; vib?: number; lp?: number }

const R = Math.random;
/** 재질별 발소리: 중심 주파수, 좁은 정도, 길이, 세기 */
const MATS: Record<string, [number, number, number, number]> = {
  stone: [1500, 1.2, 0.07, 0.5], wood: [420, 2.4, 0.09, 0.8], grass: [900, 0.6, 0.11, 0.42], sand: [2200, 0.5, 0.12, 0.3],
  gravel: [1100, 0.8, 0.13, 0.55], glass: [3800, 5, 0.06, 0.6], cloth: [380, 0.6, 0.1, 0.5], snow: [1700, 0.7, 0.13, 0.34],
};

class Synth {
  private ctx: AudioContext | null = null;
  private out!: GainNode; private music!: GainNode; private echo!: DelayNode;
  private noiseBuf!: AudioBuffer;
  private vol = 0.8; private mus = 0.5;
  private last = new Map<string, number>();
  private under = 0;
  private bed: { g: GainNode; f: BiquadFilterNode } | null = null;
  private noteT = 6; private phrase = 0;
  private dst: AudioNode | null = null;

  /** 브라우저는 사용자가 누르기 전에는 소리를 막는다. 첫 클릭 때 부른다 */
  unlock(): void {
    if (!this.ctx) {
      try { this.ctx = new AudioContext(); } catch { return; }
      const c = this.ctx, comp = c.createDynamicsCompressor();
      comp.connect(c.destination);
      this.out = c.createGain();
      this.out.connect(comp);
      this.music = c.createGain();
      this.echo = c.createDelay(1);
      this.echo.delayTime.value = 0.42;
      const fb = c.createGain(), lp = c.createBiquadFilter();
      fb.gain.value = 0.42;
      lp.frequency.value = 1500;
      this.music.connect(comp);
      this.echo.connect(lp).connect(fb).connect(this.echo);
      lp.connect(this.music);
      this.noiseBuf = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
      const d = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = R() * 2 - 1;
      this.setVolume(this.vol, this.mus);
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
  }
  setVolume(v: number, m: number): void {
    this.vol = v;
    this.mus = m;
    if (!this.ctx) return;
    this.out.gain.value = v;
    this.music.gain.value = m * 0.55;
  }

  private noise(o: NoiseOpt): void {
    const c = this.ctx!, t = c.currentTime + (o.at ?? 0), s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.noiseBuf;
    s.loop = true;
    f.type = o.type ?? 'bandpass';
    f.frequency.setValueAtTime(o.f, t);
    if (o.to) f.frequency.exponentialRampToValueAtTime(o.to, t + o.t);
    f.Q.value = o.q ?? 0.8;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, o.v), t + (o.attack ?? 0.004));
    g.gain.exponentialRampToValueAtTime(0.0001, t + o.t);
    s.connect(f).connect(g).connect(this.dst!);
    s.start(t, R() * 1.5);
    s.stop(t + o.t + 0.02);
  }
  private tone(o: ToneOpt): void {
    const c = this.ctx!, t = c.currentTime + (o.at ?? 0), s = c.createOscillator(), g = c.createGain();
    s.type = o.type ?? 'sine';
    s.frequency.setValueAtTime(o.f, t);
    if (o.to) s.frequency.exponentialRampToValueAtTime(o.to, t + o.t);
    if (o.vib) {
      const l = c.createOscillator(), lg = c.createGain();
      l.frequency.value = o.vib;
      lg.gain.value = o.f * 0.12;
      l.connect(lg).connect(s.frequency);
      l.start(t);
      l.stop(t + o.t);
    }
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, o.v), t + (o.attack ?? 0.006));
    g.gain.exponentialRampToValueAtTime(0.0001, t + o.t);
    let n: AudioNode = s;
    if (o.lp) {
      const f = c.createBiquadFilter();
      f.frequency.value = o.lp;
      n = s.connect(f);
    }
    n.connect(g).connect(this.dst!);
    s.start(t);
    s.stop(t + o.t + 0.02);
  }

  play(name: string, vol = 1, pan = 0): void {
    const c = this.ctx;
    if (!c || c.state !== 'running' || vol < 0.01) return;
    // 같은 소리가 한순간에 겹쳐 커지는 것을 막는다
    if (c.currentTime - (this.last.get(name) ?? -1) < 0.035) return;
    this.last.set(name, c.currentTime);
    const g = c.createGain(), p = c.createStereoPanner();
    g.gain.value = vol * (this.under ? 0.5 : 1);
    p.pan.value = pan;
    g.connect(p).connect(this.out);
    this.dst = g;
    const [a, b] = name.split('_');
    if (MATS[b] && (a === 'step' || a === 'dig' || a === 'break' || a === 'place')) this.material(a, b);
    else if (a === 'say' || a === 'hurt' && b || a === 'die' && b) this.voice(a, b);
    else this.effect(name);
    window.setTimeout(() => p.disconnect(), 4000);
  }
  private material(kind: string, m: string): void {
    // 좁고 낮은 소리일수록 잡음이 많이 걸러져 작아지므로 그만큼 키운다
    const [f, q, t, base] = MATS[m], j = 0.85 + R() * 0.3, v = (base * 105) / Math.sqrt(f / q);
    if (kind === 'step') this.noise({ f: f * j * 0.8, q, t: t * 1.1, v: v * 0.24 });
    if (kind === 'dig') this.noise({ f: f * j, q, t, v: v * 0.6 });
    if (kind === 'place') { this.noise({ f: f * j * 0.7, q, t: t * 1.4, v }); this.tone({ f: 130 * j, to: 70, t: 0.09, v: 0.25 }); }
    if (kind === 'break') {
      for (let k = 0; k < 4; k++) this.noise({ f: f * (0.6 + R() * 0.7), q, t: t * 1.5, v: v * (0.9 - k * 0.17), at: k * 0.035 });
      if (m === 'glass') for (let k = 0; k < 5; k++) this.tone({ f: 2200 + R() * 3200, t: 0.16, v: 0.12, type: 'triangle', at: R() * 0.12 });
      else this.tone({ f: 150 * j, to: 60, t: 0.13, v: 0.3 });
    }
  }
  private voice(a: string, mob: string): void {
    const j = 0.9 + R() * 0.2, k = a === 'hurt' ? 1.3 : a === 'die' ? 0.8 : 1, t = a === 'die' ? 1.5 : 1;
    switch (mob) {
      case 'pig': for (let i = 0; i < 2; i++) this.tone({ f: 190 * j * k, to: 120 * k, t: 0.16 * t, v: 0.35, type: 'sawtooth', at: i * 0.19, lp: 900, vib: 34 }); break;
      case 'cow': this.tone({ f: 118 * j * k, to: 92 * k, t: 0.95 * t, v: 0.4, type: 'sawtooth', lp: 480, attack: 0.12, vib: 5 }); break;
      case 'sheep': this.tone({ f: 330 * j * k, to: 270 * k, t: 0.6 * t, v: 0.28, type: 'sawtooth', lp: 1300, attack: 0.04, vib: 11 }); break;
      case 'chicken': for (let i = 0; i < 3; i++) this.tone({ f: 720 * j * k, to: 480 * k, t: 0.07 * t, v: 0.2, type: 'square', at: i * 0.12, lp: 2200 }); break;
      case 'zombie': this.tone({ f: 88 * j * k, to: 58 * k, t: 0.9 * t, v: 0.42, type: 'sawtooth', lp: 420, attack: 0.1, vib: 7 }); this.noise({ f: 340, q: 2, t: 0.8 * t, v: 0.18, attack: 0.1 }); break;
      case 'skeleton': for (let i = 0; i < 5; i++) this.noise({ f: 1500 + R() * 1300, q: 9, t: 0.05, v: 0.9, at: i * 0.06 + R() * 0.03 }); break;
      case 'creeper': this.noise({ f: 2600, q: 0.8, t: 0.4 * t, v: 0.3, attack: 0.05 }); break;
      case 'spider': this.noise({ f: 3100, q: 3, t: 0.35 * t, v: 0.4, to: 1900, attack: 0.03 }); this.tone({ f: 260 * k, to: 180, t: 0.3, v: 0.08, type: 'square', vib: 28, lp: 1200 }); break;
    }
  }
  private effect(n: string): void {
    const j = 0.92 + R() * 0.16;
    switch (n) {
      case 'hurt': this.tone({ f: 240 * j, to: 120, t: 0.2, v: 0.5, type: 'sawtooth', lp: 900 }); this.noise({ f: 500, t: 0.12, v: 0.4 }); break;
      case 'fall': this.noise({ f: 200, q: 1, t: 0.2, v: 1 }); this.tone({ f: 110, to: 45, t: 0.18, v: 0.7 }); break;
      case 'die': this.tone({ f: 220, to: 55, t: 1.2, v: 0.4, type: 'sawtooth', lp: 700 }); break;
      case 'pop': this.tone({ f: 520 * j, to: 1100 * j, t: 0.07, v: 0.22 }); break;
      case 'fizz': this.noise({ f: 4200, type: 'highpass', t: 0.5, v: 0.22, attack: 0.02 }); break;
      case 'explode': this.noise({ f: 900, to: 50, type: 'lowpass', t: 1.7, v: 1.6 }); this.tone({ f: 85, to: 24, t: 1.1, v: 1.2 }); this.noise({ f: 2600, to: 300, t: 0.35, v: 0.6 }); break;
      case 'fuse': this.noise({ f: 5200, type: 'highpass', t: 1.3, v: 0.24, attack: 0.2 }); break;
      case 'bow': this.tone({ f: 190, to: 95, t: 0.16, v: 0.4, type: 'triangle' }); this.noise({ f: 1800, to: 700, t: 0.18, v: 0.3 }); break;
      case 'arrow_hit': this.noise({ f: 700, q: 3, t: 0.07, v: 0.9 }); this.tone({ f: 260, to: 190, t: 0.13, v: 0.2, type: 'triangle', vib: 30 }); break;
      case 'swing': this.noise({ f: 700, to: 1900, t: 0.13, v: 0.2, attack: 0.04 }); break;
      case 'eat': this.noise({ f: 1300 * j, q: 1.2, t: 0.08, v: 0.7 }); this.noise({ f: 700 * j, q: 1.2, t: 0.07, v: 0.5, at: 0.07 }); break;
      case 'burp': this.tone({ f: 130, to: 85, t: 0.28, v: 0.3, type: 'sawtooth', lp: 500, vib: 26 }); break;
      case 'equip': this.noise({ f: 2400, q: 2, t: 0.08, v: 0.5 }); this.noise({ f: 1500, q: 2, t: 0.09, v: 0.5, at: 0.07 }); break;
      case 'shear': this.noise({ f: 4200, q: 2, t: 0.06, v: 0.6 }); this.noise({ f: 3200, q: 2, t: 0.07, v: 0.6, at: 0.11 }); break;
      case 'chest': case 'door': this.tone({ f: 170 * j, to: 240, t: 0.18, v: 0.16, type: 'sawtooth', lp: 900 }); this.noise({ f: 330, q: 1.5, t: 0.1, v: 1, at: 0.13 }); break;
      case 'splash': this.noise({ f: 1100, to: 420, q: 0.6, t: 0.42, v: 0.55, attack: 0.02 }); break;
      case 'break_tool': this.noise({ f: 1900, q: 1.5, t: 0.16, v: 0.9 }); this.tone({ f: 640, to: 180, t: 0.2, v: 0.25, type: 'square', lp: 1800 }); break;
      case 'click': this.tone({ f: 620, to: 420, t: 0.045, v: 0.2, type: 'triangle' }); break;
      case 'goal': [523, 659, 784, 1047].forEach((f, i) => this.tone({ f, t: 0.5, v: 0.16, type: 'triangle', at: i * 0.09 })); break;
      case 'splash_out': this.noise({ f: 1500, t: 0.2, v: 0.3 }); break;
    }
  }

  /** 물속 울림과 바람, 드문드문 이어지는 잔잔한 음악 */
  ambience(dt: number, head: number, daylight: number, y: number): void {
    const c = this.ctx;
    if (!c || c.state !== 'running') return;
    if (!this.bed) {
      const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
      s.buffer = this.noiseBuf;
      s.loop = true;
      f.type = 'lowpass';
      g.gain.value = 0;
      s.connect(f).connect(g).connect(this.out);
      s.start();
      this.bed = { g, f };
    }
    this.under = head === B.WATER ? 1 : 0;
    const cave = y < 40 ? 1 : 0;
    this.bed.g.gain.setTargetAtTime(this.under ? 0.22 : cave ? 0.035 : 0.012, c.currentTime, 0.3);
    this.bed.f.frequency.setTargetAtTime(this.under ? 260 : cave ? 160 : 420, c.currentTime, 0.3);
    if ((this.noteT -= dt) > 0 || this.mus <= 0) return;
    this.chord(daylight, cave > 0);
  }
  /** 판에서 나갈 때 물속 울림을 거둔다 */
  quiet(): void {
    this.under = 0;
    if (this.ctx && this.bed) this.bed.g.gain.setTargetAtTime(0, this.ctx.currentTime, 0.2);
  }
  private chord(daylight: number, cave: boolean): void {
    const dark = cave || daylight < 0.45;
    const roots = dark ? [146.8, 130.8, 174.6, 110] : [196, 261.6, 220, 174.6], scale = dark ? [0, 3, 5, 7, 10, 12, 15] : [0, 4, 7, 9, 12, 14, 16];
    const root = roots[this.phrase++ % 4], n = 3 + Math.floor(R() * 4);
    this.dst = this.music;
    this.tone({ f: root / 2, t: 5.5, v: 0.1, attack: 1.4 });
    for (let i = 0; i < n; i++) this.note(root * 2 ** (scale[Math.floor(R() * scale.length)] / 12), 0.3 + i * (0.42 + (R() < 0.3 ? 0.42 : 0)), 0.05 + R() * 0.05);
    // 네 마디를 연주하고 한참 쉰다
    this.noteT = this.phrase % 4 === 0 ? 40 + R() * 50 : 4.6;
  }
  private note(f: number, at: number, v: number): void {
    const c = this.ctx!, g = c.createGain();
    g.connect(this.music);
    g.connect(this.echo);
    this.dst = g;
    this.tone({ f, t: 2.8, v, at, attack: 0.012, type: 'triangle', lp: 1800 });
    this.tone({ f: f * 2, t: 1.4, v: v * 0.35, at, attack: 0.008 });
    window.setTimeout(() => g.disconnect(), 9000);
  }
}
export const Audio = new Synth();
