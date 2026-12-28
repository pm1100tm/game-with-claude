import { describe, expect, it } from 'vitest';
import { dilate, floodMask } from './flood-fill';

/** #은 검은 선, .은 투명 */
const grid = (rows: string[]) => new Uint8ClampedArray(rows.flatMap((r) => [...r].flatMap((c) => (c === '#' ? [0, 0, 0, 255] : [0, 0, 0, 0]))));
const sum = (m: Uint8Array) => m.reduce((a, b) => a + b, 0);

describe('floodMask', () => {
  const closed = ['.....', '.###.', '.#.#.', '.###.', '.....'];
  it('닫힌 선 안쪽만 채운다', () => {
    const m = floodMask(grid(closed), 5, 5, 2, 2);
    expect(sum(m.data)).toBe(1);
    expect(m.touchesEdge).toBe(false);
  });
  it('선이 열려 있으면 배경으로 샌 것을 알린다', () => {
    expect(floodMask(grid(['.....', '.#.#.', '.#.#.', '.###.', '.....']), 5, 5, 2, 2).touchesEdge).toBe(true);
  });
  it('줄 끝에서 다음 줄로 넘어가지 않는다', () => {
    expect(sum(floodMask(grid(['.#', '#.']), 2, 2, 0, 0).data)).toBe(1);
  });
  it('넓힌 면은 좌우로 감기지 않는다', () => {
    const one = new Uint8Array(9); one[3] = 1;
    expect([...dilate(one, 3, 3, 1)]).toEqual([1, 0, 0, 1, 1, 0, 1, 0, 0]);
  });
});
