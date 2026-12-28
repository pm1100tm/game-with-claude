import { describe, expect, it } from 'vitest';
import { createDoc, createText } from '@/entities/scene';
import { inspectProject, readPixels, type EncodedFacts, type PixelFacts } from './inspect';

const ok: PixelFacts = { empty: false, opaqueCorners: false, touchesEdge: false, hash: 0 };
const make = (number: number, over: Partial<EncodedFacts> = {}): EncodedFacts =>
  ({ item: { id: `i${number}`, label: '', doc: createDoc() }, number, animated: false, bytes: 1000, reduced: false, frames: [{ ...ok, hash: number }], ...over });
const project = { type: 'animated' as const, author: 'a', series: 's', description: 'd', icon: null, coverIds: ['i1'] };
const run = (items: EncodedFacts[], stage: 'proposal' | 'final' = 'proposal', p = project) => inspectProject(p, items, 100, stage);
const moving = [1, 2, 3].map((n) => make(n, { animated: true }));

describe('inspectProject', () => {
  it('규격을 지키면 문제없음', () => expect(run([...moving, make(4)])).toEqual([]));
  it('제안은 3개만 움직여도 되지만 완성본은 전부 움직여야 한다', () => {
    expect(run([make(1)])[0].message).toContain('3개 이상');
    expect(run([...moving, make(4)], 'final')).toMatchObject([{ level: 'fix', number: 4 }]);
  });
  it('용량 한도는 딱 맞으면 통과, 1바이트라도 넘으면 실패', () => {
    expect(run([...moving, make(4, { bytes: 650 * 1024 })])).toEqual([]);
    expect(run([...moving, make(4, { bytes: 650 * 1024 + 1 })])).toHaveLength(1);
  });
  it('빈 칸은 비었다는 안내 하나만 보여 준다', () => {
    const blank = { ...ok, empty: true };
    expect(run([...moving, make(4, { frames: [blank] }), make(5, { frames: [blank] })]).map((i) => i.number)).toEqual([4, 5]);
  });
  it('마지막 프레임이 비면 썸네일이 없다', () => expect(run([...moving, make(4, { animated: true, frames: [ok, { ...ok, empty: true }] })])[0].message).toContain('마지막 프레임'));
  it('중복 그림을 찾는다', () => expect(run([...moving, make(4, { frames: [{ ...ok, hash: 2 }], })])[0].message).toContain('2번과 똑같은'));
  it('외곽선 없는 글자는 스티커 테두리가 있으면 괜찮다', () => {
    const doc = createDoc();
    doc.frames[0].objects.push(createText({ x: 0, y: 0 }, { text: '안녕', font: 'Jua', size: 20, color: '#000000', outline: null, outlineWidth: 0 }));
    const item = make(4); item.item.doc = doc;
    expect(run([...moving, item])[0].level).toBe('check');
    doc.outline = { color: '#ffffff', width: 6 };
    expect(run([...moving, item])).toEqual([]);
  });
});

it('readPixels: 투명, 불투명 배경, 가장자리를 구분한다', () => {
  const img = (fill: (x: number, y: number) => number) => {
    const data = new Uint8ClampedArray(5 * 5 * 4);
    for (let i = 0; i < 25; i++) data[i * 4 + 3] = fill(i % 5, Math.floor(i / 5));
    return { data, width: 5, height: 5 } as ImageData;
  };
  expect(readPixels(img(() => 0))).toMatchObject({ empty: true, opaqueCorners: false, touchesEdge: false });
  expect(readPixels(img(() => 255))).toMatchObject({ empty: false, opaqueCorners: true, touchesEdge: true });
  expect(readPixels(img((x, y) => (x === 2 && y === 2 ? 255 : 0)))).toMatchObject({ empty: false, touchesEdge: false });
});
