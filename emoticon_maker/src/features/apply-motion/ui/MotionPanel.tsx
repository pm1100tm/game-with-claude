import { useState } from 'react';
import { useCurrentFrame, useEditor } from '@/entities/scene';
import { cx } from '@/shared/lib';
import { Button, Slider } from '@/shared/ui';
import { buildMotion, MOTIONS } from '../lib/motions';

/** 현재 프레임을 바탕으로 움직이는 프레임을 만든다. */
export function MotionPanel({ maxFrames, onApplied }: { maxFrames: number; onApplied: () => void }) {
  const [motion, setMotion] = useState(MOTIONS[0]);
  const [count, setCount] = useState(MOTIONS[0].frames);
  const [strength, setStrength] = useState(1);
  const frame = useCurrentFrame();
  const selection = useEditor((s) => s.selection);
  const frameTotal = useEditor((s) => s.doc.frames.length);

  const run = () => {
    useEditor.getState().setFrames(buildMotion(frame.objects, selection, motion, { count, strength, ms: frame.ms }));
    onApplied();
  };
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-1.5">
        {MOTIONS.map((m) => (
          <button type="button" key={m.id} aria-pressed={m === motion} title={m.hint} onClick={() => { setMotion(m); setCount(Math.min(m.frames, maxFrames)); }}
            className={cx('h-9 cursor-pointer rounded-lg text-sm font-medium ring-1 ring-inset', m === motion ? 'bg-ink text-white ring-ink' : 'ring-line hover:bg-table')}>{m.name}</button>
        ))}
      </div>
      <p className="text-xs text-ink-soft">{motion.hint}</p>
      <Slider label="프레임 수" value={count} min={3} max={maxFrames} onChange={setCount} />
      <Slider label="세기" value={strength} min={0.3} max={2.5} step={0.1} unit="배" onChange={setStrength} />
      <Button tone="primary" className="w-full" disabled={!frame.objects.length} onClick={run}>
        {selection.length ? '고른 그림에 움직임 주기' : '전체에 움직임 주기'}
      </Button>
      {frameTotal > 1 && <p className="text-xs leading-relaxed text-ink-soft">지금 보이는 프레임을 바탕으로 프레임 {frameTotal}개를 새로 바꿉니다. 실행 취소로 되돌릴 수 있습니다.</p>}
    </div>
  );
}
