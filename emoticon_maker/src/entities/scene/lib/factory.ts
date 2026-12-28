import type { EmoticonDoc, Frame, ImageObject, SceneObject, ShapeObject, StrokeObject, StrokePoint, TextObject } from '@/shared/api';
import { boxOf, centerOf, multiply, translate, uid, type Mat, type Point } from '@/shared/lib';
import { FRAME_MS } from '@/shared/config';

export const createFrame = (objects: SceneObject[] = [], ms: number = FRAME_MS.default): Frame => ({ id: uid(), ms, objects });
export const createDoc = (): EmoticonDoc => ({ version: 1, outline: null, frames: [createFrame()] });
export const isDrawn = (doc: EmoticonDoc) => doc.frames.some((f) => f.objects.length > 0);

const at = (p: Point): Mat => translate(p.x, p.y);
const round = (n: number) => Math.round(n * 100) / 100;

/** 캔버스 좌표의 점들을 중심 기준 로컬 좌표로 바꿔 획을 만든다. */
export function createStroke(points: StrokePoint[], style: Pick<StrokeObject, 'size' | 'color' | 'pressure' | 'fill'>): StrokeObject {
  const c = centerOf(boxOf(points.map(([x, y]) => ({ x, y }))));
  return { id: uid(), kind: 'stroke', m: at(c), opacity: 1, points: points.map(([x, y, p]) => [round(x - c.x), round(y - c.y), round(p)]), ...style };
}
export const createShape = (center: Point, style: Pick<ShapeObject, 'shape' | 'w' | 'h' | 'fill' | 'stroke' | 'strokeWidth'>): ShapeObject =>
  ({ id: uid(), kind: 'shape', m: at(center), opacity: 1, ...style });
export const createText = (center: Point, style: Pick<TextObject, 'text' | 'font' | 'size' | 'color' | 'outline' | 'outlineWidth'>): TextObject =>
  ({ id: uid(), kind: 'text', m: at(center), opacity: 1, ...style });
export const createImage = (center: Point, style: Pick<ImageObject, 'assetId' | 'w' | 'h' | 'isFill'>): ImageObject =>
  ({ id: uid(), kind: 'image', m: at(center), opacity: 1, ...style });

/** 새 id로 복제한다. 그룹 관계는 유지한다. */
export function cloneObjects(objects: SceneObject[], offset = 0): SceneObject[] {
  const groups = new Map<string, string>();
  return objects.map((o) => {
    if (o.groupId && !groups.has(o.groupId)) groups.set(o.groupId, uid());
    return { ...o, id: uid(), m: multiply(translate(offset, offset), o.m), ...(o.groupId && { groupId: groups.get(o.groupId) }) };
  });
}
export const cloneDoc = (doc: EmoticonDoc): EmoticonDoc => ({ ...doc, frames: doc.frames.map((f) => ({ ...f, id: uid() })) });

/** 그림을 다른 크기의 캔버스에 맞춰 옮긴다. */
export function fitDoc(doc: EmoticonDoc, from: { width: number; height: number }, to: { width: number; height: number }): EmoticonDoc {
  if (from.width === to.width && from.height === to.height) return doc;
  const k = Math.min(to.width / from.width, to.height / from.height);
  const move: Mat = [k, 0, 0, k, (to.width - from.width * k) / 2, (to.height - from.height * k) / 2];
  return { ...doc, frames: doc.frames.map((f) => ({ ...f, objects: f.objects.map((o) => ({ ...o, m: multiply(move, o.m) })) })) };
}
