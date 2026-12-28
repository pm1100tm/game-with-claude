import type { EmoticonItem, IconConfig } from '@/shared/api';
import { ICON_SPEC } from '@/shared/config';
import { createCanvas, renderFrame } from './render';

/** 이모티콘의 마지막 프레임을 잘라 아이콘을 만든다. */
export function renderIcon(item: Pick<EmoticonItem, 'doc' | 'width' | 'height'>, { zoom, dx, dy }: Omit<IconConfig, 'itemId'>, size: number = ICON_SPEC.size) {
  const { doc, width, height } = item;
  const scale = (size / Math.max(width, height)) * zoom;
  const source = renderFrame(doc.frames[doc.frames.length - 1], { width, height, scale, outline: doc.outline }).canvas;
  const ctx = createCanvas(size, size, true);
  ctx.drawImage(source, (size - source.width) / 2 + dx * source.width, (size - source.height) / 2 + dy * source.height);
  return ctx;
}
