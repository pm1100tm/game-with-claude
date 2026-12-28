import { useEffect, useRef, useState } from 'react';
import type { EmoticonDoc, Frame } from '@/shared/api';
import { cx } from '@/shared/lib';
import { renderFrame } from '../lib/render';
import { isReady, loadResources } from '../lib/resources';

/** 이미지와 글꼴을 다 불러오면 값이 바뀌어 다시 그리게 한다. */
export function useResources(frames: Frame[]): number {
  const [version, setVersion] = useState(0);
  useEffect(() => {
    if (isReady(frames)) return;
    let alive = true;
    const refresh = () => { if (alive) setVersion((v) => v + 1); };
    loadResources(frames).then(refresh, refresh);
    return () => { alive = false; };
  }, [frames]);
  return version;
}

interface Props {
  doc: Pick<EmoticonDoc, 'frames' | 'outline'>;
  width: number;
  height: number;
  /** 생략하면 썸네일로 쓰이는 마지막 프레임 */
  frameIndex?: number;
  /** 긴 변의 표시 크기(px) */
  size: number;
  className?: string;
  label?: string;
}

export function FrameCanvas({ doc, width, height, frameIndex = doc.frames.length - 1, size, className, label }: Props) {
  const ref = useRef<HTMLCanvasElement>(null);
  const version = useResources(doc.frames);
  const frame = doc.frames[Math.min(frameIndex, doc.frames.length - 1)];
  const ratio = size / Math.max(width, height);

  useEffect(() => {
    const canvas = ref.current!;
    const scale = ratio * Math.min(2, window.devicePixelRatio || 1);
    const source = renderFrame(frame, { width, height, scale, outline: doc.outline }).canvas;
    canvas.width = source.width;
    canvas.height = source.height;
    canvas.getContext('2d')!.drawImage(source, 0, 0);
  }, [frame, doc.outline, width, height, ratio, version]);

  return (
    <canvas ref={ref} role={label ? 'img' : undefined} aria-label={label} aria-hidden={!label} className={cx('block', className)}
      style={{ width: width * ratio, height: height * ratio }} />
  );
}

/** 프레임별 시간에 맞춰 재생한다. loops를 주면 그만큼 돌고 마지막 프레임에서 멈춘다. */
export function useFrameLoop(frames: Pick<Frame, 'ms'>[], playing: boolean, loops = Infinity): number {
  const [index, setIndex] = useState(0);
  useEffect(() => {
    if (!playing || frames.length < 2) return;
    let i = 0, round = 0, timer = 0;
    setIndex(0);
    const next = () => {
      timer = window.setTimeout(() => {
        if (i === frames.length - 1 && ++round >= loops) return;
        i = (i + 1) % frames.length;
        setIndex(i);
        next();
      }, frames[i].ms);
    };
    next();
    return () => clearTimeout(timer);
  }, [frames, playing, loops]);
  return playing && frames.length > 1 ? Math.min(index, frames.length - 1) : frames.length - 1;
}

export function AnimatedCanvas({ playing, loops, ...props }: Omit<Props, 'frameIndex'> & { playing: boolean; loops?: number }) {
  return <FrameCanvas {...props} frameIndex={useFrameLoop(props.doc.frames, playing, loops)} />;
}
