import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { about, apply, invert, multiply, muxAnimatedWebp, rotate, scale, translate, withPngDpi } from '.';

const close = (a: { x: number; y: number }, x: number, y: number) => { expect(a.x).toBeCloseTo(x); expect(a.y).toBeCloseTo(y); };

describe('matrix', () => {
  it('오른쪽부터 적용한다', () => close(apply(multiply(translate(10, 0), scale(2)), { x: 3, y: 4 }), 16, 8));
  it('역행렬은 원래 점으로 돌린다', () => {
    const m = multiply(translate(5, 9), rotate(0.7), scale(2, 3));
    close(apply(multiply(invert(m), m), { x: 3, y: 4 }), 3, 4);
  });
  it('about은 기준점을 고정한다', () => close(apply(about({ x: 7, y: 8 }, rotate(1)), { x: 7, y: 8 }), 7, 8));
});

const has = (bin: string) => { try { execFileSync('which', [bin]); return true; } catch { return false; } };

describe.runIf(has('ffmpeg') && has('cwebp') && has('webpmux'))('실제 코덱으로 검증', () => {
  const dir = mkdtempSync(join(tmpdir(), 'conti-'));
  const png = (color: string) => {
    const out = join(dir, `${color}.png`);
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'lavfi', '-i', `color=${color}@0.5:s=36x36,format=rgba`, '-frames:v', '1', out]);
    return out;
  };
  it('묶은 WebP를 libwebp가 읽는다', () => {
    const frames = ['red', 'blue', 'green'].map((c, i) => {
      const out = join(dir, `${c}.webp`);
      execFileSync('cwebp', ['-quiet', ...(i === 1 ? ['-lossless'] : []), png(c), '-o', out]);
      return { data: new Uint8Array(readFileSync(out)), ms: 50 + i * 50 };
    });
    const file = join(dir, 'anim.webp');
    writeFileSync(file, muxAnimatedWebp({ width: 36, height: 36, loop: 4, frames }));
    const info = execFileSync('webpmux', ['-info', file]).toString();
    expect(info).toContain('Canvas size: 36 x 36');
    expect(info).toMatch(/Loop Count : 4/);
    expect(info).toContain('Number of frames: 3');
    expect(info).toMatch(/150/);
  });
  it('72dpi를 기록한 PNG가 유효하고 해상도 청크는 하나뿐이다', () => {
    const twice = withPngDpi(withPngDpi(new Uint8Array(readFileSync(png('red'))), 300));
    const file = join(dir, 'dpi.png');
    writeFileSync(file, twice);
    expect(Buffer.from(twice).toString('latin1').split('pHYs')).toHaveLength(2);
    execFileSync('ffmpeg', ['-v', 'error', '-err_detect', 'crccheck+explode', '-i', file, '-f', 'null', '-']);
    expect(execFileSync('sips', ['-g', 'dpiWidth', file]).toString()).toMatch(/72\.0/);
  });
});
