import { localBox, worldBox } from '@/entities/scene';
import type { SceneObject } from '@/shared/api';
import { about, apply, centerOf, corners, identity, invert, multiply, rotate, scale, translate, type Box, type Mat, type Point } from '@/shared/lib';

/** 선택 상자. 하나만 고르면 그림의 기울기를 따라가고, 여럿이면 화면에 나란하다. */
export interface Selection { basis: Mat; box: Box }
export const HANDLES = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'] as const;
export type Handle = (typeof HANDLES)[number];

export function selectionOf(objects: SceneObject[]): Selection | null {
  if (!objects.length) return null;
  return objects.length === 1 ? { basis: objects[0].m, box: localBox(objects[0]) } : { basis: identity(), box: worldBox(objects) };
}
const factor = (h: Handle) => ({ x: h.includes('w') ? 0 : h.includes('e') ? 1 : 0.5, y: h.includes('n') ? 0 : h.includes('s') ? 1 : 0.5 });
const localPoint = ({ x, y, w, h }: Box, f: Point): Point => ({ x: x + w * f.x, y: y + h * f.y });

export const outlineOf = (s: Selection) => corners(s.box).map((p) => apply(s.basis, p));
export const handlePoint = (s: Selection, h: Handle) => apply(s.basis, localPoint(s.box, factor(h)));
/** 회전 손잡이는 위쪽 변에서 distance만큼 떨어진 곳 */
export function rotatePoint(s: Selection, distance: number): Point {
  const top = handlePoint(s, 'n');
  const c = apply(s.basis, centerOf(s.box));
  const length = Math.hypot(top.x - c.x, top.y - c.y) || 1;
  return { x: top.x + ((top.x - c.x) / length) * distance, y: top.y + ((top.y - c.y) / length) * distance };
}

/** 반대쪽 손잡이를 고정하고 크기를 바꾼다. 모서리는 비율 유지, 변은 한 방향만. */
export function scaleBy(s: Selection, handle: Handle, pointer: Point): Mat {
  const f = factor(handle);
  const from = localPoint(s.box, f);
  const anchor = localPoint(s.box, { x: 1 - f.x, y: 1 - f.y });
  const to = apply(invert(s.basis), pointer);
  const v = { x: from.x - anchor.x, y: from.y - anchor.y };
  const d = { x: to.x - anchor.x, y: to.y - anchor.y };
  const k = Math.max(0.03, (d.x * v.x + d.y * v.y) / (v.x ** 2 + v.y ** 2 || 1));
  const local = about(anchor, handle.length === 2 ? scale(k) : f.x === 0.5 ? scale(1, k) : scale(k, 1));
  return multiply(s.basis, local, invert(s.basis));
}
export function rotateBy(s: Selection, start: Point, pointer: Point, snap: boolean): Mat {
  const c = apply(s.basis, centerOf(s.box));
  let angle = Math.atan2(pointer.y - c.y, pointer.x - c.x) - Math.atan2(start.y - c.y, start.x - c.x);
  if (snap) angle = Math.round(angle / (Math.PI / 12)) * (Math.PI / 12);
  return about(c, rotate(angle));
}
/** 캔버스 가운데 근처에서는 가운데에 붙인다. */
export function moveBy(objects: SceneObject[], dx: number, dy: number, canvas: { width: number; height: number }, reach: number) {
  const c = centerOf(worldBox(objects));
  const gap = { x: canvas.width / 2 - (c.x + dx), y: canvas.height / 2 - (c.y + dy) };
  const snapX = Math.abs(gap.x) < reach, snapY = Math.abs(gap.y) < reach;
  return { m: translate(dx + (snapX ? gap.x : 0), dy + (snapY ? gap.y : 0)), snapX, snapY };
}
