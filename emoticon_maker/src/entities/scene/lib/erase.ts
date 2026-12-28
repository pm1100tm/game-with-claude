import type { SceneObject, StrokePoint } from '@/shared/api';
import { apply, boxOf, intersects, invert, scaleOf } from '@/shared/lib';
import { worldBox } from './render';

/** 지우개 자국을 닿은 객체에 새긴다. 객체를 옮겨도 지운 모양이 따라간다. */
export function eraseObjects(objects: SceneObject[], points: StrokePoint[], size: number): SceneObject[] {
  const area = boxOf(points.map(([x, y]) => ({ x, y })), size / 2);
  return objects.map((o) => {
    if (!intersects(area, worldBox([o]))) return o;
    const inverse = invert(o.m);
    const local = points.map(([x, y, p]): StrokePoint => { const q = apply(inverse, { x, y }); return [q.x, q.y, p]; });
    return { ...o, erasures: [...(o.erasures ?? []), { points: local, size: size / (scaleOf(o.m) || 1) }] };
  });
}
