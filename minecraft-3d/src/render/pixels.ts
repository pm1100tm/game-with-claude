import { clamp } from '../core/const';
import { hash, mulberry, type Rng } from '../core/rng';

export type RGB = [number, number, number];
export const rgb = (h: string): RGB => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
type C = string | RGB;
const col = (c: C): RGB => (typeof c === 'string' ? rgb(c) : c);
export const mix = (a: C, b: C, t: number): RGB => {
  const x = col(a), y = col(b);
  return [x[0] + (y[0] - x[0]) * t, x[1] + (y[1] - x[1]) * t, x[2] + (y[2] - x[2]) * t];
};
export const shade = (c: C, k: number): RGB => {
  const x = col(c);
  return [clamp(x[0] * k, 0, 255), clamp(x[1] * k, 0, 255), clamp(x[2] * k, 0, 255)];
};
const strHash = (s: string): number => [...s].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) | 0, 7);

/** 작은 그림 한 장을 코드로 그리는 도구 */
export class Px {
  readonly d: Uint8ClampedArray;
  readonly r: Rng;
  private seed: number;
  constructor(name: string, readonly w = 16, readonly h = 16) {
    this.d = new Uint8ClampedArray(w * h * 4);
    this.seed = strHash(name);
    this.r = mulberry(this.seed);
  }
  set(x: number, y: number, c: C, a = 255): this {
    x = Math.floor(x); y = Math.floor(y);
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return this;
    const i = (y * this.w + x) * 4, k = col(c);
    this.d[i] = k[0]; this.d[i + 1] = k[1]; this.d[i + 2] = k[2]; this.d[i + 3] = a;
    return this;
  }
  get(x: number, y: number): RGB { const i = (y * this.w + x) * 4; return [this.d[i], this.d[i + 1], this.d[i + 2]]; }
  alpha(x: number, y: number): number { return x < 0 || y < 0 || x >= this.w || y >= this.h ? 0 : this.d[(y * this.w + x) * 4 + 3]; }
  each(f: (x: number, y: number) => C | null | void): this {
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) {
      const c = f(x, y);
      if (c) this.set(x, y, c);
    }
    return this;
  }
  /** 이어 붙여도 티가 안 나는 얼룩. 0..1 */
  blot(x: number, y: number, s: number, k = 0): number {
    const W = Math.max(1, Math.round(this.w / s)), H = Math.max(1, Math.round(this.h / s));
    const fx = (x / this.w) * W, fy = (y / this.h) * H, X = Math.floor(fx), Y = Math.floor(fy), u = fx - X, v = fy - Y;
    const g = (a: number, b: number): number => hash(this.seed + k, a % W, b % H) / 4294967296;
    return (g(X, Y) * (1 - u) + g(X + 1, Y) * u) * (1 - v) + (g(X, Y + 1) * (1 - u) + g(X + 1, Y + 1) * u) * v;
  }
  /** 바탕색에 얼룩과 잡티를 섞는다. amp는 밝기 차이, levels는 색 단계 수 */
  grain(c: C, amp = 0.16, s = 4, levels = 5): this {
    return this.each((x, y) => {
      const v = this.blot(x, y, s) * 0.55 + this.r() * 0.45;
      return shade(c, 1 + (Math.round(v * levels) / levels - 0.5) * 2 * amp);
    });
  }
  /** 이미 칠한 곳의 밝기만 흔든다 */
  dust(amp = 0.08): this {
    return this.each((x, y) => (this.alpha(x, y) ? shade(this.get(x, y), 1 + (this.r() - 0.5) * 2 * amp) : null));
  }
  rect(x: number, y: number, w: number, h: number, c: C): this {
    for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) this.set(i, j, c);
    return this;
  }
  line(x0: number, y0: number, x1: number, y1: number, c: C, t = 1): this {
    const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1) * 2;
    for (let i = 0; i <= n; i++) {
      const x = x0 + ((x1 - x0) * i) / n, y = y0 + ((y1 - y0) * i) / n;
      for (let a = 0; a < t; a++) for (let b = 0; b < t; b++) this.set(Math.round(x) + a, Math.round(y) + b, c);
    }
    return this;
  }
  disc(cx: number, cy: number, rx: number, ry: number, c: C): this {
    return this.each((x, y) => (((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1 ? c : null));
  }
  poly(pts: number[], c: C): this {
    return this.each((x, y) => {
      let inside = false;
      for (let i = 0, j = pts.length - 2; i < pts.length; j = i, i += 2) {
        const [ax, ay, bx, by] = [pts[i], pts[i + 1], pts[j], pts[j + 1]];
        if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) inside = !inside;
      }
      return inside ? c : null;
    });
  }
  /** 글자 그림. 마침표와 빈칸은 투명 */
  art(rows: string[], key: Record<string, C>, ox = 0, oy = 0): this {
    rows.forEach((r, y) => [...r].forEach((c, x) => { if (key[c]) this.set(ox + x, oy + y, key[c]); }));
    return this;
  }
  /** 왼쪽 위는 밝게, 오른쪽 아래는 어둡게 하고 어두운 테두리를 두른다 */
  finish(edge = 0.38, light = 1.22, dark = 0.78): this {
    const a0 = this.d.slice(), A = (x: number, y: number): boolean => x >= 0 && y >= 0 && x < this.w && y < this.h && a0[(y * this.w + x) * 4 + 3] > 0;
    const C0 = (x: number, y: number): RGB => { const i = (y * this.w + x) * 4; return [a0[i], a0[i + 1], a0[i + 2]]; };
    return this.each((x, y) => {
      if (A(x, y)) {
        if (!A(x - 1, y) || !A(x, y - 1)) return shade(C0(x, y), light);
        if (!A(x + 1, y) || !A(x, y + 1)) return shade(C0(x, y), dark);
        return null;
      }
      for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (A(x + i, y + j)) return shade(C0(x + i, y + j), edge);
      return null;
    });
  }
  copy(o: Px): this { this.d.set(o.d); return this; }
  image(): ImageData { return new ImageData(new Uint8ClampedArray(this.d), this.w, this.h); }
}
