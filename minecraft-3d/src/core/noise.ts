import { mulberry } from './rng';

/** 시드가 있는 그래디언트(펄린) 노이즈. 결과는 대략 -1..1 */
export class Noise {
  private p = new Uint8Array(512);

  constructor(seed: number) {
    const r = mulberry(seed);
    const s = Array.from({ length: 256 }, (_, i) => i);
    for (let i = 255; i > 0; i--) {
      const j = Math.floor(r() * (i + 1));
      [s[i], s[j]] = [s[j], s[i]];
    }
    for (let i = 0; i < 512; i++) this.p[i] = s[i & 255];
  }

  n2(x: number, y: number): number {
    const p = this.p;
    const xi = Math.floor(x), yi = Math.floor(y);
    const xf = x - xi, yf = y - yi;
    const X = xi & 255, Y = yi & 255;
    const u = xf * xf * xf * (xf * (xf * 6 - 15) + 10);
    const v = yf * yf * yf * (yf * (yf * 6 - 15) + 10);
    const a = p[X] + Y, b = p[X + 1] + Y;
    const x1 = g2(p[a], xf, yf), x2 = g2(p[b], xf - 1, yf);
    const x3 = g2(p[a + 1], xf, yf - 1), x4 = g2(p[b + 1], xf - 1, yf - 1);
    const l = x1 + u * (x2 - x1), m = x3 + u * (x4 - x3);
    return (l + v * (m - l)) * 1.4;
  }

  n3(x: number, y: number, z: number): number {
    const p = this.p;
    const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
    const xf = x - xi, yf = y - yi, zf = z - zi;
    const X = xi & 255, Y = yi & 255, Z = zi & 255;
    const u = xf * xf * xf * (xf * (xf * 6 - 15) + 10);
    const v = yf * yf * yf * (yf * (yf * 6 - 15) + 10);
    const w = zf * zf * zf * (zf * (zf * 6 - 15) + 10);
    const A = p[X] + Y, AA = p[A] + Z, AB = p[A + 1] + Z;
    const D = p[X + 1] + Y, DA = p[D] + Z, DB = p[D + 1] + Z;
    const k = (a: number, b: number, t: number) => a + t * (b - a);
    return k(
      k(k(g3(p[AA], xf, yf, zf), g3(p[DA], xf - 1, yf, zf), u),
        k(g3(p[AB], xf, yf - 1, zf), g3(p[DB], xf - 1, yf - 1, zf), u), v),
      k(k(g3(p[AA + 1], xf, yf, zf - 1), g3(p[DA + 1], xf - 1, yf, zf - 1), u),
        k(g3(p[AB + 1], xf, yf - 1, zf - 1), g3(p[DB + 1], xf - 1, yf - 1, zf - 1), u), v),
      w);
  }

  fbm(x: number, y: number, oct: number): number {
    let s = 0, a = 1, f = 1, t = 0;
    for (let i = 0; i < oct; i++) {
      s += a * this.n2(x * f + i * 31.7, y * f - i * 17.3);
      t += a;
      a *= 0.5;
      f *= 2;
    }
    return s / t;
  }
}

const S = Math.SQRT1_2;
function g2(h: number, x: number, y: number): number {
  switch (h & 7) {
    case 0: return x;
    case 1: return -x;
    case 2: return y;
    case 3: return -y;
    case 4: return (x + y) * S;
    case 5: return (x - y) * S;
    case 6: return (-x + y) * S;
    default: return (-x - y) * S;
  }
}
function g3(h: number, x: number, y: number, z: number): number {
  const c = h & 15;
  const u = c < 8 ? x : y;
  const v = c < 4 ? y : c === 12 || c === 14 ? x : z;
  return ((c & 1) === 0 ? u : -u) + ((c & 2) === 0 ? v : -v);
}
