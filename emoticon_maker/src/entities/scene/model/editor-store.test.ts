import { beforeEach, describe, expect, it } from 'vitest';
import { createDoc, createShape } from '../lib/factory';
import { useEditor } from './editor-store';

const s = () => useEditor.getState();
const shape = () => createShape({ x: 0, y: 0 }, { shape: 'rect', w: 10, h: 10, fill: '#000000', stroke: null, strokeWidth: 0 });
const ids = () => s().doc.frames[s().frameIndex].objects.map((o) => o.id);
beforeEach(() => s().open({ id: 'x', width: 360, height: 360, doc: createDoc() }));

describe('실행 취소', () => {
  it('드래그 한 번은 되돌리기 한 번', () => {
    s().add([shape()], true);
    for (let i = 1; i <= 5; i++) s().editSelected((o) => ({ ...o, opacity: i / 10 }), 'drag:1');
    s().undo();
    expect(s().doc.frames[0].objects[0].opacity).toBe(1);
    s().redo();
    expect(s().doc.frames[0].objects[0].opacity).toBe(0.5);
    s().undo(); s().undo();
    expect(ids()).toEqual([]);
    expect(s().selection).toEqual([]);
  });
  it('프레임 추가를 되돌리면 현재 프레임 번호도 유효하다', () => {
    s().addFrame('copy');
    expect(s().frameIndex).toBe(1);
    s().undo();
    expect(s().frameIndex).toBe(0);
  });
});

describe('쌓는 순서', () => {
  it('앞으로/뒤로 한 칸씩, 끝에서는 그대로', () => {
    const [a, b, c] = [shape(), shape(), shape()];
    s().add([a, b, c]);
    s().select([a.id]);
    s().reorderSelected('forward'); expect(ids()).toEqual([b.id, a.id, c.id]);
    s().reorderSelected('front'); expect(ids()).toEqual([b.id, c.id, a.id]);
    s().reorderSelected('forward'); expect(ids()).toEqual([b.id, c.id, a.id]);
    s().reorderSelected('backward'); expect(ids()).toEqual([b.id, a.id, c.id]);
    s().reorderSelected('back'); expect(ids()).toEqual([a.id, b.id, c.id]);
  });
});

it('복제한 그룹은 원본과 다른 그룹이 된다', () => {
  s().add([shape(), shape()], true);
  s().group();
  s().duplicateSelected();
  const groups = s().doc.frames[0].objects.map((o) => o.groupId);
  expect(groups[0]).toBe(groups[1]);
  expect(groups[2]).toBe(groups[3]);
  expect(groups[0]).not.toBe(groups[2]);
});
