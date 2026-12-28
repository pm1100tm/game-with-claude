import { assetUrl, type Frame } from '@/shared/api';

const images = new Map<string, HTMLImageElement>();
const pending = new Map<string, Promise<void>>();
const fonts = new Set<string>();

export const getImage = (assetId: string) => images.get(assetId);

function loadImage(assetId: string): Promise<void> {
  let job = pending.get(assetId);
  if (!job) {
    const img = new Image();
    img.src = assetUrl(assetId);
    job = img.decode().then(
      () => { images.set(assetId, img); },
      () => { pending.delete(assetId); throw new Error('이미지를 불러오지 못했습니다.'); },
    );
    pending.set(assetId, job);
  }
  return job;
}

const fontKey = (family: string, text: string) => `${family}\n${text}`;
const fontOf = (family: string) => `40px "${family}"`;

function missing(frames: Frame[]) {
  const assets = new Set<string>();
  const texts = new Map<string, { family: string; text: string }>();
  for (const frame of frames) {
    for (const o of frame.objects) {
      if (o.kind === 'image' && !images.has(o.assetId)) assets.add(o.assetId);
      if (o.kind === 'text' && !fonts.has(fontKey(o.font, o.text))) texts.set(fontKey(o.font, o.text), { family: o.font, text: o.text });
    }
  }
  return { assets, texts };
}

export const isReady = (frames: Frame[]) => {
  const { assets, texts } = missing(frames);
  return assets.size === 0 && texts.size === 0;
};

/** 그리기 전에 필요한 이미지와 글꼴 조각을 모두 불러온다. */
export async function loadResources(frames: Frame[]): Promise<void> {
  const { assets, texts } = missing(frames);
  await Promise.all([
    ...[...assets].map(loadImage),
    ...[...texts].map(async ([key, { family, text }]) => { await document.fonts.load(fontOf(family), text || ' '); fonts.add(key); }),
  ]);
}
