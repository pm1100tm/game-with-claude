import { createImage, floodMask } from '@/entities/scene';
import { assetUrl, uploadAsset, type ImageObject } from '@/shared/api';

const MAX_SIDE = 1080;

async function decode(source: Blob): Promise<ImageBitmap> {
  try {
    return await createImageBitmap(source);
  } catch {
    throw new Error('이미지를 읽지 못했습니다. PNG, JPG, WebP 파일인지 확인해 주세요.');
  }
}
function draw(bitmap: ImageBitmap, width: number, height: number) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(bitmap, 0, 0, width, height);
  return ctx;
}
const toPng = (canvas: HTMLCanvasElement) => new Promise<Blob>((resolve, reject) =>
  canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('이미지를 변환하지 못했습니다.'))), 'image/png'));

/** 파일을 저장하고 캔버스에 꽉 차는 크기의 이미지 객체로 만든다. */
export async function importImage(file: Blob, canvas: { width: number; height: number }): Promise<ImageObject> {
  const bitmap = await decode(file);
  const shrink = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const blob = shrink < 1 || !/^image\/(png|jpeg|webp)$/.test(file.type)
    ? await toPng(draw(bitmap, Math.round(bitmap.width * shrink), Math.round(bitmap.height * shrink)).canvas) : file;
  const fit = Math.min(canvas.width / bitmap.width, canvas.height / bitmap.height);
  return createImage({ x: canvas.width / 2, y: canvas.height / 2 }, { assetId: await uploadAsset(blob), w: bitmap.width * fit, h: bitmap.height * fit });
}

/** 파일 이름의 숫자 순서대로 정렬한다(2.png가 10.png보다 앞). */
export const sortFiles = (files: Iterable<File>) => [...files].sort((a, b) => a.name.localeCompare(b.name, 'ko', { numeric: true }));

/** 네 모서리에서 이어진 배경색을 투명하게 만든다. 그림 안쪽의 같은 색은 남는다. */
export async function removeBackground(assetId: string): Promise<string> {
  const bitmap = await decode(await (await fetch(assetUrl(assetId))).blob());
  const { width, height } = bitmap;
  const ctx = draw(bitmap, width, height);
  const image = ctx.getImageData(0, 0, width, height);
  const masks = [[0, 0], [width - 1, 0], [0, height - 1], [width - 1, height - 1]]
    .filter(([x, y]) => image.data[(y * width + x) * 4 + 3] > 10)
    .map(([x, y]) => floodMask(image.data, width, height, x, y, 32).data);
  if (!masks.length) throw new Error('이미 배경이 투명합니다.');
  for (let i = 0; i < width * height; i++) if (masks.some((m) => m[i])) image.data[i * 4 + 3] = 0;
  ctx.putImageData(image, 0, 0);
  return uploadAsset(await toPng(ctx.canvas));
}
