import UPNG from 'upng-js';
import { isDrawn, loadResources, renderFrame, renderIcon } from '@/entities/scene';
import type { EmoticonItem, IconConfig } from '@/shared/api';
import { ICON_SPEC, LOOP_COUNT, type EmoticonSpec } from '@/shared/config';
import { muxAnimatedWebp, withPngDpi } from '@/shared/lib';
import { readPixels, type EncodedFacts } from './inspect';

type Bytes = Uint8Array<ArrayBuffer>;

export interface EncodedItem extends EncodedFacts {
  item: EmoticonItem;
  /** 제출 파일: 한 장이면 PNG, 움직이면 WebP */
  file: Bytes;
  extension: 'png' | 'webp';
  /** 카카오 WebP Animator에 넣을 프레임별 PNG */
  framePngs: Bytes[];
}

const toBlob = (canvas: HTMLCanvasElement, type: string, quality?: number) => new Promise<Blob>((resolve, reject) =>
  canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('그림을 파일로 바꾸지 못했습니다.'))), type, quality));
const bytesOf = async (blob: Blob): Promise<Bytes> => new Uint8Array(await blob.arrayBuffer());

/** 한도를 넘으면 256색으로 줄여 다시 만든다. */
async function encodePng(ctx: CanvasRenderingContext2D, maxBytes = Infinity) {
  const { width, height } = ctx.canvas;
  const png = withPngDpi(await bytesOf(await toBlob(ctx.canvas, 'image/png')));
  if (png.length <= maxBytes) return { png, reduced: false };
  const small = withPngDpi(new Uint8Array(UPNG.encode([ctx.getImageData(0, 0, width, height).data.buffer as ArrayBuffer], width, height, 256)));
  return small.length < png.length ? { png: small, reduced: true } : { png, reduced: false };
}

async function encodeWebpFrame(canvas: HTMLCanvasElement, quality: number): Promise<Bytes> {
  const blob = await toBlob(canvas, 'image/webp', quality);
  if (blob.type !== 'image/webp') throw new Error('이 브라우저는 WebP를 만들 수 없습니다. Chrome이나 Edge에서 열어 주세요.');
  return bytesOf(blob);
}

// 문서는 불변이므로 그림이 바뀌지 않은 칸은 다시 인코딩하지 않는다.
const cache = new WeakMap<EmoticonItem['doc'], { width: number; result: Omit<EncodedItem, 'item' | 'number'> }>();

export async function encodeItem(item: EmoticonItem, number: number, spec: EmoticonSpec): Promise<EncodedItem> {
  const { doc, width, height } = item;
  const cached = cache.get(doc);
  if (cached?.width === width) return { ...cached.result, item, number };

  await loadResources(doc.frames);
  const animated = doc.frames.length > 1 && isDrawn(doc);
  const frames = [], framePngs = [], webps = [];
  let reduced = false;
  for (const frame of doc.frames) {
    const ctx = renderFrame(frame, { width, height, outline: doc.outline, readable: true });
    frames.push(readPixels(ctx.getImageData(0, 0, width, height)));
    const encoded = await encodePng(ctx, animated ? undefined : spec.maxBytes);
    framePngs.push(encoded.png);
    reduced ||= encoded.reduced;
    if (animated) webps.push({ data: await encodeWebpFrame(ctx.canvas, spec.webpQuality), ms: frame.ms });
  }
  const file = animated ? muxAnimatedWebp({ width, height, loop: LOOP_COUNT, frames: webps }) : framePngs[0];
  const result = { file, extension: animated ? 'webp' as const : 'png' as const, framePngs, animated, bytes: file.length, reduced, frames };
  cache.set(doc, { width, result });
  return { ...result, item, number };
}

export async function encodeIcon(item: EmoticonItem, icon: IconConfig): Promise<Bytes> {
  await loadResources(item.doc.frames);
  return (await encodePng(renderIcon(item, icon), ICON_SPEC.maxBytes)).png;
}
