import { expect, it } from 'vitest';
import { createShape } from '@/entities/scene';
import { apply, multiply, rotate } from '@/shared/lib';
import { handlePoint, scaleBy, selectionOf, type Handle } from './transform';

it.each<[Handle, Handle]>([['se', 'nw'], ['e', 'w'], ['n', 's']])('기울어진 그림의 %s를 끌어도 %s는 고정된다', (handle, opposite) => {
  const o = createShape({ x: 100, y: 80 }, { shape: 'rect', w: 60, h: 30, fill: '#000000', stroke: null, strokeWidth: 0 });
  const tilted = { ...o, m: multiply(o.m, rotate(0.6)) };
  const s = selectionOf([tilted])!;
  const before = handlePoint(s, opposite);
  const c = apply(tilted.m, { x: 0, y: 0 });
  const h = handlePoint(s, handle);
  const target = { x: h.x + (h.x - c.x), y: h.y + (h.y - c.y) };
  const next = selectionOf([{ ...tilted, m: multiply(scaleBy(s, handle, target), tilted.m) }])!;
  const after = handlePoint(next, opposite);
  expect(after.x).toBeCloseTo(before.x);
  expect(after.y).toBeCloseTo(before.y);
  expect(handlePoint(next, handle).x).toBeCloseTo(target.x);
  expect(handlePoint(next, handle).y).toBeCloseTo(target.y);
});
