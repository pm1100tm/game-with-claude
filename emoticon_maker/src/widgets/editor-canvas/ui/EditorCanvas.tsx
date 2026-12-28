import { useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import {
  AnimatedCanvas, createCanvas, createShape, createStroke, createText, drawObject, eraseObjects, hitTest, renderFrame, strokePath,
  useCurrentFrame, useEditor, useResources, withOutline, worldBox, type Backdrop,
} from '@/entities/scene';
import type { SceneObject, StrokePoint } from '@/shared/api';
import { boxOf, clamp, cx, intersects, multiply, uid, type Mat, type Point } from '@/shared/lib';
import { PegHoles, toastError } from '@/shared/ui';
import { fillAt } from '../lib/fill';
import { HANDLES, handlePoint, moveBy, outlineOf, rotateBy, rotatePoint, scaleBy, selectionOf, type Handle, type Selection } from '../lib/transform';

const BACKDROPS: Record<Backdrop, string> = { checker: 'backdrop-checker', white: 'bg-white', chat: 'bg-[#b5c9d8]', dark: 'bg-[#1b1c1f]' };

type Gesture =
  | { kind: 'draw'; points: StrokePoint[] }
  | { kind: 'erase'; points: StrokePoint[] }
  | { kind: 'shape'; from: Point; to: Point }
  | { kind: 'marquee'; from: Point; to: Point }
  | { kind: 'move'; from: Point; objects: SceneObject[]; selection: Selection; key: string }
  | { kind: 'rotate'; from: Point; objects: SceneObject[]; selection: Selection; key: string }
  | { kind: 'scale'; handle: Handle; objects: SceneObject[]; selection: Selection; key: string };

const SHAPE_DEFAULT = 0.35;

export function EditorCanvas({ zoom, playing }: { zoom: number; playing: boolean }) {
  const { width, height, doc, frameIndex, selection, tool, onionSkin, backdrop, brush, eraserSize, shapeStyle } = useEditor();
  const frame = useCurrentFrame();
  const stage = useRef<HTMLDivElement>(null);
  const board = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [room, setRoom] = useState({ w: 600, h: 600 });
  const [gesture, setGesture] = useState<Gesture | null>(null);
  const [guides, setGuides] = useState({ x: false, y: false });
  const [cursor, setCursor] = useState<Point | null>(null);
  const version = useResources(doc.frames);

  useLayoutEffect(() => {
    const observer = new ResizeObserver(([entry]) => setRoom({ w: entry.contentRect.width, h: entry.contentRect.height }));
    observer.observe(stage.current!);
    return () => observer.disconnect();
  }, []);
  const view = Math.max(0.3, Math.min((room.w - 96) / width, (room.h - 130) / height)) * zoom;

  const selected = frame.objects.filter((o) => selection.includes(o.id));
  const selectionBox = tool === 'select' && !playing ? selectionOf(selected) : null;

  const draft: SceneObject | null = gesture?.kind === 'draw' ? createStroke(gesture.points, brush)
    : gesture?.kind === 'shape' ? shapeFrom(gesture.from, gesture.to) : null;

  function shapeFrom(from: Point, to: Point) {
    const line = shapeStyle.shape === 'line';
    if (line) {
      const length = Math.max(1, Math.hypot(to.x - from.x, to.y - from.y));
      const o = createShape({ x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 }, { ...shapeStyle, stroke: shapeStyle.stroke ?? '#1d2b3a', strokeWidth: shapeStyle.strokeWidth || 4, w: length, h: 0 });
      const a = Math.atan2(to.y - from.y, to.x - from.x);
      return { ...o, m: multiply(o.m, [Math.cos(a), Math.sin(a), -Math.sin(a), Math.cos(a), 0, 0]) };
    }
    return createShape({ x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 }, { ...shapeStyle, w: Math.max(1, Math.abs(to.x - from.x)), h: Math.max(1, Math.abs(to.y - from.y)) });
  }

  // 펜이 움직일 때마다 다시 그리지 않도록 변하지 않는 그림은 따로 만들어 둔다.
  const scale = view * Math.min(2, window.devicePixelRatio || 1);
  const { outline } = doc;
  const previous = onionSkin && frameIndex > 0 ? doc.frames[frameIndex - 1] : null;
  // version은 글꼴과 이미지가 도착했을 때 다시 그리게 하는 값이다.
  const ghost = useMemo(() => previous && renderFrame(previous, { width, height, scale, outline }).canvas, [previous, width, height, scale, outline, version]);
  const still = useMemo(() => renderFrame(frame, { width, height, scale }).canvas, [frame, width, height, scale, version]);

  useEffect(() => {
    if (playing) return;
    const target = canvas.current!;
    target.width = still.width;
    target.height = still.height;
    const ctx = target.getContext('2d')!;
    if (ghost) {
      ctx.globalAlpha = 0.22;
      ctx.drawImage(ghost, 0, 0);
      ctx.globalAlpha = 1;
    }
    const content = createCanvas(still.width, still.height);
    content.drawImage(still, 0, 0);
    content.scale(scale, scale);
    if (draft) drawObject(content, draft);
    if (gesture?.kind === 'erase') {
      content.globalCompositeOperation = 'destination-out';
      content.fill(strokePath(gesture.points, eraserSize, false));
    }
    ctx.drawImage((outline ? withOutline(content, outline, scale) : content).canvas, 0, 0);
  });

  const locate = (e: { clientX: number; clientY: number }): Point => {
    const r = board.current!.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * width, y: ((e.clientY - r.top) / r.height) * height };
  };
  const near = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y) * view < 11;

  function onPointerDown(e: ReactPointerEvent) {
    if (e.button !== 0 || playing) return;
    const p = locate(e);
    const { select, setStyle, add, editObjects } = useEditor.getState();
    (document.activeElement as HTMLElement | null)?.blur?.();
    const pressure = e.pointerType === 'pen' ? e.pressure : 0.5;
    const inside = p.x >= 0 && p.y >= 0 && p.x < width && p.y < height;

    if (tool === 'fill') {
      if (inside) {
        const { itemId, fillColor } = useEditor.getState();
        fillAt(frame.objects, p, fillColor, { width, height }).then((objects) => {
          const now = useEditor.getState();
          // 저장하는 사이 그림이 바뀌었으면 옛 상태로 덮어쓰지 않는다.
          if (now.itemId === itemId && now.doc.frames[now.frameIndex] === frame) editObjects(() => objects);
        }, toastError);
      }
      return;
    }
    if (tool === 'text') {
      if (inside) add([createText(p, { ...useEditor.getState().textStyle, text: '글자' })], true);
      return;
    }
    e.currentTarget.setPointerCapture(e.pointerId);
    if (tool === 'pen' || tool === 'eraser') return setGesture({ kind: tool === 'pen' ? 'draw' : 'erase', points: [[p.x, p.y, pressure]] });
    if (tool === 'shape') return setGesture({ kind: 'shape', from: p, to: p });

    const key = `drag:${uid()}`;
    if (selectionBox) {
      if (near(p, rotatePoint(selectionBox, 26 / view))) return setGesture({ kind: 'rotate', from: p, objects: frame.objects, selection: selectionBox, key });
      const handle = HANDLES.filter((h) => selected.length === 1 || h.length === 2).find((h) => near(p, handlePoint(selectionBox, h)));
      if (handle) return setGesture({ kind: 'scale', handle, objects: frame.objects, selection: selectionBox, key });
    }
    const hit = hitTest(frame.objects, p, 4 / view);
    if (!hit) {
      if (!e.shiftKey) select([]);
      return setGesture({ kind: 'marquee', from: p, to: p });
    }
    const family = frame.objects.filter((o) => o.id === hit.id || (hit.groupId && o.groupId === hit.groupId)).map((o) => o.id);
    const already = selection.includes(hit.id);
    if (e.shiftKey) return select(already ? selection.filter((id) => !family.includes(id)) : [...selection, ...family]);
    const ids = already ? selection : family;
    if (!already) select(ids);
    setStyle({ tool: 'select' });
    const chosen = selectionOf(frame.objects.filter((o) => ids.includes(o.id)))!;
    setGesture({ kind: 'move', from: p, objects: frame.objects, selection: chosen, key });
  }

  function onPointerMove(e: ReactPointerEvent) {
    const p = locate(e);
    setCursor(p);
    if (!gesture) return;
    if (gesture.kind === 'draw' || gesture.kind === 'erase') {
      const native = e.nativeEvent;
      const events = native.getCoalescedEvents?.() ?? [];
      const added = (events.length ? events : [native]).map((ev): StrokePoint => {
        const q = locate(ev);
        return [q.x, q.y, ev.pointerType === 'pen' ? ev.pressure : 0.5];
      });
      return setGesture({ ...gesture, points: [...gesture.points, ...added].slice(0, 5000) });
    }
    if (gesture.kind === 'shape' && e.shiftKey && shapeStyle.shape !== 'line') {
      const side = Math.max(Math.abs(p.x - gesture.from.x), Math.abs(p.y - gesture.from.y));
      return setGesture({ ...gesture, to: { x: gesture.from.x + side * Math.sign(p.x - gesture.from.x || 1), y: gesture.from.y + side * Math.sign(p.y - gesture.from.y || 1) } });
    }
    if (gesture.kind === 'shape' || gesture.kind === 'marquee') return setGesture({ ...gesture, to: p });

    const ids = useEditor.getState().selection;
    let m: Mat;
    if (gesture.kind === 'move') {
      if (Math.hypot(p.x - gesture.from.x, p.y - gesture.from.y) * view < 3 && !guides.x && !guides.y) return;
      const moved = moveBy(gesture.objects.filter((o) => ids.includes(o.id)), p.x - gesture.from.x, p.y - gesture.from.y, { width, height }, e.altKey ? 0 : 5 / view);
      setGuides({ x: moved.snapX, y: moved.snapY });
      m = moved.m;
    } else m = gesture.kind === 'rotate' ? rotateBy(gesture.selection, gesture.from, p, e.shiftKey) : scaleBy(gesture.selection, gesture.handle, p);
    useEditor.getState().editObjects(() => gesture.objects.map((o) => (ids.includes(o.id) ? { ...o, m: multiply(m, o.m) } : o)), gesture.key);
  }

  function onPointerUp() {
    if (!gesture) return;
    const { add, editObjects, select } = useEditor.getState();
    if (gesture.kind === 'draw') add([createStroke(gesture.points, brush)]);
    if (gesture.kind === 'erase') editObjects((objects) => eraseObjects(objects, gesture.points, eraserSize));
    if (gesture.kind === 'shape') {
      const tiny = Math.hypot(gesture.to.x - gesture.from.x, gesture.to.y - gesture.from.y) * view < 5;
      const r = (Math.min(width, height) * SHAPE_DEFAULT) / 2;
      const { from } = gesture;
      add([tiny ? shapeFrom({ x: from.x - r, y: shapeStyle.shape === 'line' ? from.y : from.y - r }, { x: from.x + r, y: shapeStyle.shape === 'line' ? from.y : from.y + r }) : shapeFrom(from, gesture.to)], true);
    }
    if (gesture.kind === 'marquee') {
      const area = boxOf([gesture.from, gesture.to]);
      if (area.w * view > 4 || area.h * view > 4) {
        const hits = frame.objects.filter((o) => !o.hidden && intersects(area, worldBox([o])));
        const groups = new Set(hits.map((o) => o.groupId).filter(Boolean));
        select(frame.objects.filter((o) => hits.includes(o) || (o.groupId && groups.has(o.groupId))).map((o) => o.id));
      }
    }
    setGesture(null);
    setGuides({ x: false, y: false });
  }

  const px = 1 / view;
  const ring = cursor && !playing && (tool === 'pen' || tool === 'eraser') ? (tool === 'pen' ? brush.size : eraserSize) : 0;
  const rotateAt = selectionBox && rotatePoint(selectionBox, 26 * px);
  const topAt = selectionBox && handlePoint(selectionBox, 'n');

  return (
    <div ref={stage} className={cx('relative grid min-h-0 flex-1 touch-none place-items-center overflow-auto select-none', tool === 'select' ? 'cursor-default' : tool === 'text' ? 'cursor-text' : 'cursor-crosshair')}
      onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp} onPointerLeave={() => setCursor(null)}>
      <div className="rounded-md bg-paper px-5 pb-5">
        <PegHoles className="h-11" />
        <div ref={board} data-testid="artboard" className={cx('relative', BACKDROPS[backdrop])} style={{ width: width * view, height: height * view }}>
          {playing
            ? <AnimatedCanvas doc={doc} width={width} height={height} size={Math.max(width, height) * view} playing />
            : <canvas ref={canvas} className="absolute inset-0 size-full" />}
          <svg viewBox={`0 0 ${width} ${height}`} className="pointer-events-none absolute inset-0 size-full overflow-visible" fill="none">
            <rect x={0} y={0} width={width} height={height} className="stroke-guide" strokeWidth={1.5 * px} />
            {!playing && <rect x={width * 0.04} y={height * 0.04} width={width * 0.92} height={height * 0.92} className="stroke-guide" strokeWidth={px} strokeDasharray={`${5 * px} ${5 * px}`} opacity={0.8} />}
            {guides.x && <path d={`M${width / 2} 0V${height}`} className="stroke-pencil" strokeWidth={px} />}
            {guides.y && <path d={`M0 ${height / 2}H${width}`} className="stroke-pencil" strokeWidth={px} />}
            {gesture?.kind === 'marquee' && (() => {
              const b = boxOf([gesture.from, gesture.to]);
              return <rect x={b.x} y={b.y} width={b.w} height={b.h} className="fill-pencil/10 stroke-pencil" strokeWidth={px} />;
            })()}
            {selectionBox && (
              <g className="stroke-pencil" strokeWidth={1.5 * px}>
                <path d={`M${outlineOf(selectionBox).map((q) => `${q.x} ${q.y}`).join('L')}Z M${topAt!.x} ${topAt!.y}L${rotateAt!.x} ${rotateAt!.y}`} />
                {HANDLES.filter((h) => selected.length === 1 || h.length === 2).map((h) => {
                  const q = handlePoint(selectionBox, h);
                  return <circle key={h} cx={q.x} cy={q.y} r={(h.length === 2 ? 5 : 3.5) * px} className="fill-white" />;
                })}
                <circle cx={rotateAt!.x} cy={rotateAt!.y} r={5.5 * px} className="fill-mark" />
              </g>
            )}
            {ring > 0 && <circle cx={cursor!.x} cy={cursor!.y} r={clamp(ring / 2, 1, 200)} className="stroke-ink" strokeWidth={px} opacity={0.6} />}
          </svg>
        </div>
      </div>
    </div>
  );
}
