import { getStroke } from 'perfect-freehand';
import type { EmoticonDoc, Frame, SceneObject, ShapeObject, StrokeObject, StrokePoint, TextObject } from '@/shared/api';
import { apply, boxOf, corners, type Box, type Point } from '@/shared/lib';
import { getImage } from './resources';

const LINE_HEIGHT = 1.15;
type Ctx = CanvasRenderingContext2D;

/** readable: 픽셀을 읽을 캔버스는 CPU에, 화면에만 쓸 캔버스는 GPU에 둔다. */
export function createCanvas(width: number, height: number, readable = false): Ctx {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(width));
  canvas.height = Math.max(1, Math.round(height));
  return canvas.getContext('2d', { willReadFrequently: readable })!;
}
let measure: Ctx | undefined;
const measureCtx = () => (measure ??= createCanvas(1, 1));

/* ── 경로 ─────────────────────────────── */

const strokePaths = new WeakMap<StrokePoint[], Map<string, Path2D>>();

export function strokePath(points: StrokePoint[], size: number, pressure: boolean): Path2D {
  const key = `${size}:${pressure}`;
  const cache = strokePaths.get(points) ?? new Map<string, Path2D>();
  strokePaths.set(points, cache);
  const cached = cache.get(key);
  if (cached) return cached;

  const path = new Path2D();
  const outline = getStroke(points, {
    size, thinning: pressure ? 0.55 : 0, smoothing: 0.5, streamline: 0.35,
    // 마우스와 손가락은 필압이 없어 속도로 흉내 낸다.
    simulatePressure: pressure && points.every((p) => p[2] === 0.5),
  });
  if (outline.length > 2) {
    outline.forEach(([x, y], i) => {
      const [nx, ny] = outline[(i + 1) % outline.length];
      if (i === 0) path.moveTo((x + nx) / 2, (y + ny) / 2);
      else path.quadraticCurveTo(x, y, (x + nx) / 2, (y + ny) / 2);
    });
    path.closePath();
  } else {
    path.arc(points[0][0], points[0][1], size / 2, 0, Math.PI * 2);
  }
  cache.set(key, path);
  return path;
}

function polygon(points: StrokePoint[]): Path2D {
  const path = new Path2D();
  points.forEach(([x, y], i) => (i ? path.lineTo(x, y) : path.moveTo(x, y)));
  path.closePath();
  return path;
}

function shapePath({ shape, w, h }: ShapeObject): Path2D {
  const p = new Path2D();
  const x = w / 2, y = h / 2;
  switch (shape) {
    case 'ellipse': p.ellipse(0, 0, x, y, 0, 0, Math.PI * 2); break;
    case 'rect': p.roundRect(-x, -y, w, h, Math.min(w, h) * 0.18); break;
    case 'triangle': p.moveTo(0, -y); p.lineTo(x, y); p.lineTo(-x, y); p.closePath(); break;
    case 'star':
      for (let i = 0; i < 10; i++) {
        const r = i % 2 ? 0.45 : 1;
        const a = (i * Math.PI) / 5 - Math.PI / 2;
        p.lineTo(Math.cos(a) * x * r, Math.sin(a) * y * r);
      }
      p.closePath(); break;
    case 'heart':
      p.moveTo(0, y);
      p.bezierCurveTo(-x * 1.5, -y * 0.1, -x * 0.9, -y * 1.35, 0, -y * 0.45);
      p.bezierCurveTo(x * 0.9, -y * 1.35, x * 1.5, -y * 0.1, 0, y);
      p.closePath(); break;
    case 'bubble': {
      const bottom = y - h * 0.18, r = Math.min(w, bottom + y) * 0.35;
      p.moveTo(-x + r, -y); p.lineTo(x - r, -y); p.quadraticCurveTo(x, -y, x, -y + r);
      p.lineTo(x, bottom - r); p.quadraticCurveTo(x, bottom, x - r, bottom);
      p.lineTo(-x * 0.1, bottom); p.lineTo(-x * 0.45, y); p.lineTo(-x * 0.4, bottom);
      p.lineTo(-x + r, bottom); p.quadraticCurveTo(-x, bottom, -x, bottom - r);
      p.lineTo(-x, -y + r); p.quadraticCurveTo(-x, -y, -x + r, -y); p.closePath(); break;
    }
    case 'line': p.moveTo(-x, 0); p.lineTo(x, 0); break;
  }
  return p;
}

const fontOf = (o: TextObject) => `${o.size}px "${o.font}"`;

/* ── 영역 ─────────────────────────────── */

export function localBox(o: SceneObject): Box {
  switch (o.kind) {
    case 'stroke': return boxOf(o.points.map(([x, y]) => ({ x, y })), o.size / 2);
    case 'shape': {
      const pad = o.stroke ? o.strokeWidth / 2 : 0;
      return { x: -o.w / 2 - pad, y: -o.h / 2 - pad, w: o.w + pad * 2, h: o.h + pad * 2 };
    }
    case 'image': return { x: -o.w / 2, y: -o.h / 2, w: o.w, h: o.h };
    case 'text': {
      const ctx = measureCtx();
      ctx.font = fontOf(o);
      const lines = o.text.split('\n');
      const pad = o.outline ? o.outlineWidth : 0;
      const w = Math.max(o.size * 0.3, ...lines.map((l) => ctx.measureText(l).width)) + pad * 2;
      const h = lines.length * o.size * LINE_HEIGHT + pad * 2;
      return { x: -w / 2, y: -h / 2, w, h };
    }
  }
}
export const worldCorners = (o: SceneObject): Point[] => corners(localBox(o)).map((p) => apply(o.m, p));
export const worldBox = (objects: SceneObject[]): Box => boxOf(objects.flatMap(worldCorners));

/* ── 그리기 ─────────────────────────────── */

function paint(ctx: Ctx, o: SceneObject) {
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  switch (o.kind) {
    case 'stroke': return paintStroke(ctx, o);
    case 'shape': {
      const path = shapePath(o);
      if (o.fill && o.shape !== 'line') { ctx.fillStyle = o.fill; ctx.fill(path); }
      if (o.stroke && o.strokeWidth) { ctx.strokeStyle = o.stroke; ctx.lineWidth = o.strokeWidth; ctx.stroke(path); }
      return;
    }
    case 'image': {
      const img = getImage(o.assetId);
      if (img) { ctx.imageSmoothingQuality = 'high'; ctx.drawImage(img, -o.w / 2, -o.h / 2, o.w, o.h); }
      return;
    }
    case 'text': {
      const lines = o.text.split('\n');
      const step = o.size * LINE_HEIGHT;
      ctx.font = fontOf(o);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const y = (i: number) => (i - (lines.length - 1) / 2) * step;
      if (o.outline && o.outlineWidth) {
        ctx.strokeStyle = o.outline;
        ctx.lineWidth = o.outlineWidth * 2;
        lines.forEach((l, i) => ctx.strokeText(l, 0, y(i)));
      }
      ctx.fillStyle = o.color;
      lines.forEach((l, i) => ctx.fillText(l, 0, y(i)));
    }
  }
}
function paintStroke(ctx: Ctx, o: StrokeObject) {
  if (o.fill && o.points.length > 2) { ctx.fillStyle = o.fill; ctx.fill(polygon(o.points)); }
  ctx.fillStyle = o.color;
  ctx.fill(strokePath(o.points, o.size, o.pressure));
}

/** 현재 ctx 변환 위에 객체 하나를 그린다. */
export function drawObject(ctx: Ctx, o: SceneObject) {
  if (o.hidden || o.opacity <= 0) return;
  if (o.opacity === 1 && !o.erasures?.length) {
    ctx.save();
    ctx.transform(...o.m);
    paint(ctx, o);
    ctx.restore();
    return;
  }
  // 지운 자국과 투명도는 객체 전체에 한 번만 적용돼야 하므로 따로 그려 합친다.
  const layer = createCanvas(ctx.canvas.width, ctx.canvas.height);
  layer.setTransform(ctx.getTransform());
  layer.transform(...o.m);
  layer.save();
  paint(layer, o);
  layer.restore();
  layer.globalCompositeOperation = 'destination-out';
  for (const e of o.erasures ?? []) layer.fill(strokePath(e.points, e.size, false));
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha *= o.opacity;
  ctx.drawImage(layer.canvas, 0, 0);
  ctx.restore();
}

export interface RenderOptions { width: number; height: number; scale?: number; outline?: EmoticonDoc['outline']; readable?: boolean }

/** 화면, 썸네일, 내보내기가 모두 이 함수를 쓴다. */
export function renderFrame(frame: Pick<Frame, 'objects'>, { width, height, scale = 1, outline, readable }: RenderOptions): Ctx {
  const ctx = createCanvas(width * scale, height * scale, readable);
  ctx.scale(scale, scale);
  for (const o of frame.objects) drawObject(ctx, o);
  return outline ? withOutline(ctx, outline, scale, readable) : ctx;
}

/** 다 그린 그림을 스티커 테두리로 감싼다. */
export function withOutline(ctx: Ctx, outline: NonNullable<EmoticonDoc['outline']>, scale: number, readable = false): Ctx {
  const out = createCanvas(ctx.canvas.width, ctx.canvas.height, readable);
  const steps = 40;
  for (let i = 0; i < steps; i++) {
    const a = (i / steps) * Math.PI * 2;
    out.drawImage(ctx.canvas, Math.cos(a) * outline.width * scale, Math.sin(a) * outline.width * scale);
  }
  out.globalCompositeOperation = 'source-in';
  out.fillStyle = outline.color;
  out.fillRect(0, 0, out.canvas.width, out.canvas.height);
  out.globalCompositeOperation = 'source-over';
  out.drawImage(ctx.canvas, 0, 0);
  return out;
}

/** 가장 위에 있는 객체를 찾는다. 실제로 그려진 픽셀로 판정하므로 지운 부분은 잡히지 않는다. */
export function hitTest(objects: SceneObject[], p: Point, tolerance = 3): SceneObject | null {
  const size = tolerance * 2 + 1;
  for (let i = objects.length - 1; i >= 0; i--) {
    const box = worldBox([objects[i]]);
    if (p.x < box.x - tolerance || p.y < box.y - tolerance || p.x > box.x + box.w + tolerance || p.y > box.y + box.h + tolerance) continue;
    const ctx = createCanvas(size, size, true);
    ctx.translate(tolerance - p.x, tolerance - p.y);
    drawObject(ctx, objects[i]);
    if (ctx.getImageData(0, 0, size, size).data.some((v, k) => k % 4 === 3 && v > 20)) return objects[i];
  }
  return null;
}
