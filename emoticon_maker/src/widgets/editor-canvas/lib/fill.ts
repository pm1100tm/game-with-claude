import { createImage, dilate, floodMask, hitTest, renderFrame } from '@/entities/scene';
import { uploadAsset, type SceneObject } from '@/shared/api';
import type { Point } from '@/shared/lib';

const SCALE = 2;

/** 누른 곳에서 선으로 막힌 영역까지 색을 채우고, 바탕 그림 바로 위(선 아래)에 끼워 넣는다. */
export async function fillAt(objects: SceneObject[], p: Point, color: string, { width, height }: { width: number; height: number }): Promise<SceneObject[]> {
  const w = width * SCALE, h = height * SCALE;
  const { data } = renderFrame({ objects }, { width, height, scale: SCALE, readable: true }).getImageData(0, 0, w, h);
  const mask = floodMask(data, w, h, Math.floor(p.x * SCALE), Math.floor(p.y * SCALE));
  if (mask.touchesEdge) throw new Error('선이 열려 있어 배경까지 색이 샙니다. 선의 틈을 이은 뒤 다시 채우세요.');

  const area = dilate(mask.data, w, h, 3);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  const image = ctx.createImageData(w, h);
  const rgb = [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16));
  for (let i = 0; i < area.length; i++) if (area[i]) image.data.set([...rgb, 255], i * 4);
  ctx.putImageData(image, 0, 0);
  const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('색을 채우지 못했습니다.')))));

  const filled = createImage({ x: width / 2, y: height / 2 }, { assetId: await uploadAsset(blob), w: width, h: height, isFill: true });
  const below = hitTest(objects, p, 0);
  if (!below) return [filled, ...objects];
  const index = objects.indexOf(below);
  // 이미 채운 면을 다시 칠하면 겹치지 않고 교체한다.
  const replace = below.kind === 'image' && below.isFill;
  return objects.toSpliced(replace ? index : index + 1, replace ? 1 : 0, filled);
}
