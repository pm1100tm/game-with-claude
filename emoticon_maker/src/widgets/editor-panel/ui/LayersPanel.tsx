import { ArrowDown, ArrowUp, Eye, EyeOff } from 'lucide-react';
import { useMemo } from 'react';
import { FrameCanvas, useCurrentFrame, useEditor } from '@/entities/scene';
import type { SceneObject } from '@/shared/api';
import { cx } from '@/shared/lib';
import { IconButton } from '@/shared/ui';

const nameOf = (o: SceneObject) => {
  switch (o.kind) {
    case 'text': return o.text.replace(/\n/g, ' ') || '글자';
    case 'stroke': return '펜 선';
    case 'shape': return '도형';
    case 'image': return o.isFill ? '채운 색' : '이미지';
  }
};

function LayerRow({ object, selected }: { object: SceneObject; selected: boolean }) {
  const { width, height, selection, select, setStyle, editObjects } = useEditor.getState();
  const doc = useMemo(() => ({ outline: null, frames: [{ id: object.id, ms: 100, objects: [{ ...object, hidden: false }] }] }), [object]);
  return (
    <li className={cx('flex items-center gap-2 rounded-lg pr-1', selected ? 'bg-mark' : 'hover:bg-table')}>
      <button type="button" aria-pressed={selected} className="flex min-w-0 flex-1 cursor-pointer items-center gap-2 p-1 text-left text-sm"
        onClick={(e) => { setStyle({ tool: 'select' }); select(e.shiftKey || e.metaKey ? (selected ? selection.filter((i) => i !== object.id) : [...selection, object.id]) : [object.id]); }}>
        <span className="backdrop-checker grid size-8 shrink-0 place-items-center rounded"><FrameCanvas doc={doc} width={width} height={height} size={32} /></span>
        <span className={cx('truncate', object.hidden && 'text-ink-soft line-through')}>{nameOf(object)}</span>
      </button>
      <IconButton label={object.hidden ? '보이기' : '숨기기'} className="size-7"
        onClick={() => editObjects((objects) => objects.map((o) => (o.id === object.id ? { ...o, hidden: !o.hidden } : o)))}>
        {object.hidden ? <EyeOff size={15} /> : <Eye size={15} />}
      </IconButton>
    </li>
  );
}

export function LayersPanel() {
  const frame = useCurrentFrame();
  const selection = useEditor((s) => s.selection);
  const reorder = useEditor((s) => s.reorderSelected);
  if (!frame.objects.length) return <p className="text-sm text-ink-soft">아직 그린 것이 없습니다.</p>;
  return (
    <>
      <div className="mb-1 flex justify-end">
        <IconButton label="한 칸 위로" disabled={!selection.length} onClick={() => reorder('forward')}><ArrowUp size={16} /></IconButton>
        <IconButton label="한 칸 아래로" disabled={!selection.length} onClick={() => reorder('backward')}><ArrowDown size={16} /></IconButton>
      </div>
      <ul className="max-h-64 space-y-0.5 overflow-y-auto">
        {frame.objects.toReversed().map((o) => <LayerRow key={o.id} object={o} selected={selection.includes(o.id)} />)}
      </ul>
    </>
  );
}
