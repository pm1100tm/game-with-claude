import type { ReactNode } from 'react';
import { useEditor } from '@/entities/scene';
import { MotionPanel } from '@/features/apply-motion';
import { PartsPanel } from '@/features/manage-parts';
import type { EmoticonSpec } from '@/shared/config';
import { ColorField, Slider, Toggle } from '@/shared/ui';
import { LayersPanel } from './LayersPanel';
import { StylePanel } from './StylePanel';

const TITLES = { select: '고른 그림', pen: '펜', eraser: '지우개', fill: '채우기', shape: '도형', text: '글자' };

function Section({ title, children, open = true }: { title: string; children: ReactNode; open?: boolean }) {
  return (
    <details open={open} className="border-b border-line px-4 py-3">
      <summary className="cursor-pointer text-sm font-bold">{title}</summary>
      <div className="pt-3">{children}</div>
    </details>
  );
}

function OutlinePanel() {
  const outline = useEditor((s) => s.doc.outline);
  const commit = useEditor((s) => s.commit);
  const set = (next: typeof outline) => commit((doc) => ({ ...doc, outline: next }), 'outline');
  return (
    <div className="space-y-3">
      <Toggle label="그림 전체를 테두리로 감싸기" checked={outline !== null} onChange={(on) => set(on ? { color: '#ffffff', width: 6 } : null)} />
      {outline ? (
        <>
          <Slider label="두께" value={outline.width} min={1} max={30} onChange={(width) => set({ ...outline, width })} />
          <ColorField label="테두리 색" value={outline.color} onChange={(color) => color && set({ ...outline, color })} />
        </>
      ) : <p className="text-xs text-ink-soft">흰 테두리를 두르면 어두운 채팅방에서도 그림이 잘 보입니다.</p>}
    </div>
  );
}

export function EditorPanel({ spec, onPlay }: { spec: EmoticonSpec; onPlay: () => void }) {
  const tool = useEditor((s) => s.tool);
  return (
    <aside aria-label="설정" className="w-full shrink-0 bg-paper lg:w-72 lg:overflow-y-auto">
      <Section title={TITLES[tool]}><StylePanel /></Section>
      {spec.animated && <Section title="움직임"><MotionPanel maxFrames={spec.maxFrames} onApplied={onPlay} /></Section>}
      <Section title="스티커 테두리"><OutlinePanel /></Section>
      <Section title="내 부품"><PartsPanel /></Section>
      <Section title="레이어"><LayersPanel /></Section>
    </aside>
  );
}
