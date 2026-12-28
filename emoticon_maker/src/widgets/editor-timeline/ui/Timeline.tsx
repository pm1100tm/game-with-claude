import { CopyPlus, Layers2, Pause, Play, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { FrameCanvas, useEditor } from '@/entities/scene';
import { FRAME_MS } from '@/shared/config';
import { cx } from '@/shared/lib';
import { Button, IconButton } from '@/shared/ui';

export function Timeline({ maxFrames, playing, onTogglePlay }: { maxFrames: number; playing: boolean; onTogglePlay: () => void }) {
  const { doc, width, height, frameIndex, onionSkin, clipboard, goToFrame, addFrame, removeFrame, moveFrame, setFrameMs, setStyle, paste } = useEditor();
  const [dragged, setDragged] = useState<number | null>(null);
  const current = doc.frames[frameIndex];
  const total = doc.frames.reduce((sum, f) => sum + f.ms, 0);
  const full = doc.frames.length >= maxFrames;

  return (
    <section aria-label="프레임" className="bg-paper px-4 py-3">
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <Button tone="primary" disabled={doc.frames.length < 2} icon={playing ? <Pause size={16} /> : <Play size={16} />} onClick={onTogglePlay}>{playing ? '멈추기' : '재생'}</Button>
        <span className="text-sm text-ink-soft tabular-nums">{doc.frames.length}/{maxFrames}프레임, {(total / 1000).toFixed(2)}초</span>
        <label className="ml-auto flex items-center gap-2 text-sm">
          이 프레임 시간
          <input type="number" min={FRAME_MS.min / 1000} max={FRAME_MS.max / 1000} step={0.05} value={current.ms / 1000}
            onChange={(e) => { const ms = Math.round(Number(e.target.value) * 1000); if (ms >= FRAME_MS.min && ms <= FRAME_MS.max) setFrameMs(frameIndex, ms); }}
            className="h-9 w-20 rounded-lg px-2 tabular-nums ring-1 ring-inset ring-line" />초
        </label>
        <Button onClick={() => setFrameMs('all', current.ms)} disabled={doc.frames.length < 2}>모든 프레임에 적용</Button>
        <IconButton label="이전 프레임 비쳐 보기" active={onionSkin} onClick={() => setStyle({ onionSkin: !onionSkin })}><Layers2 size={17} /></IconButton>
        {clipboard.length > 0 && doc.frames.length > 1 && <Button onClick={() => paste(true)}>복사한 그림을 모든 프레임에</Button>}
      </div>
      <ol className="flex items-start gap-2 overflow-x-auto pb-1">
        {doc.frames.map((f, i) => {
          const last = i === doc.frames.length - 1;
          return (
            <li key={f.id} draggable onDragStart={() => setDragged(i)} onDragOver={(e) => e.preventDefault()} onDragEnd={() => setDragged(null)}
              onDrop={() => { if (dragged !== null) moveFrame(dragged, i); setDragged(null); }} className={cx('shrink-0 text-center', dragged === i && 'opacity-40')}>
              <button type="button" aria-label={`${i + 1}번 프레임`} aria-current={i === frameIndex} onClick={() => goToFrame(i)}
                className={cx('backdrop-checker grid size-16 cursor-pointer place-items-center rounded-md ring-inset', i === frameIndex ? 'outline-3 -outline-offset-1 outline-pencil' : 'ring-1 ring-line')}>
                <FrameCanvas doc={doc} frameIndex={i} width={width} height={height} size={60} />
              </button>
              <span className="text-xs text-ink-soft tabular-nums">{last && !playing ? '썸네일' : `${f.ms / 1000}초`}</span>
            </li>
          );
        })}
        <li className="flex shrink-0 items-center gap-1 self-start pt-3.5">
          <IconButton label="현재 프레임 복사해 추가" disabled={full} onClick={() => addFrame('copy')}><CopyPlus size={18} /></IconButton>
          <IconButton label="빈 프레임 추가" disabled={full} onClick={() => addFrame('blank')}><Plus size={18} /></IconButton>
          <IconButton label="현재 프레임 삭제" disabled={doc.frames.length < 2} onClick={() => removeFrame(frameIndex)}><Trash2 size={17} /></IconButton>
        </li>
      </ol>
    </section>
  );
}
