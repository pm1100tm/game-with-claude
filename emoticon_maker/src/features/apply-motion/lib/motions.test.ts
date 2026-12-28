import { describe, expect, it } from 'vitest';
import { createShape, createStroke } from '@/entities/scene';
import { buildMotion, MOTIONS } from './motions';

const box = createShape({ x: 100, y: 100 }, { shape: 'rect', w: 50, h: 50, fill: '#000000', stroke: null, strokeWidth: 0 });
const line = createStroke([[0, 0, 0.5], [10, 10, 0.5], [20, 5, 0.5]], { size: 4, color: '#000000', pressure: false, fill: null });
const options = { count: 8, strength: 1, ms: 100 };

describe.each(MOTIONS)('$name', (motion) => {
  const frames = buildMotion([box, line], [], motion, options);
  it('마지막 프레임은 원본 자세다(썸네일)', () => {
    const last = frames.at(-1)!.objects;
    [box, line].forEach((o, k) => {
      last[k].m.forEach((v, i) => expect(v).toBeCloseTo(o.m[i], 6));
      expect(last[k].opacity).toBe(1);
    });
    expect(last[1]).toMatchObject({ points: line.points });
  });
  it('중간 프레임은 실제로 움직인다', () => expect(JSON.stringify(frames[2].objects)).not.toBe(JSON.stringify([box, line])));
  it('고르지 않은 객체는 그대로 둔다', () => {
    buildMotion([box, line], [line.id], motion, options).forEach((f) => expect(f.objects[0]).toBe(box));
  });
});
