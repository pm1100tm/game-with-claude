import { Trash2 } from 'lucide-react';
import { useMemo, useState, type FormEvent } from 'react';
import { useCreatePart, useDeletePart, useParts } from '@/entities/part';
import { cloneObjects, FrameCanvas, useCurrentFrame, useEditor, worldBox } from '@/entities/scene';
import type { Part, SceneObject } from '@/shared/api';
import { centerOf, multiply, translate } from '@/shared/lib';
import { Button, toast } from '@/shared/ui';

/** 객체들을 (cx, cy)가 중심이 되도록 옮긴다. */
const centerAt = (objects: SceneObject[], x: number, y: number) => {
  const c = centerOf(worldBox(objects));
  return objects.map((o) => ({ ...o, m: multiply(translate(x - c.x, y - c.y), o.m) }));
};

function PartThumb({ part }: { part: Part }) {
  const view = useMemo(() => {
    const box = worldBox(part.objects);
    const side = Math.max(box.w, box.h, 1) + 8;
    return { side, doc: { outline: null, frames: [{ id: part.id, ms: 100, objects: centerAt(part.objects, side / 2, side / 2) }] } };
  }, [part]);
  return <FrameCanvas doc={view.doc} width={view.side} height={view.side} size={68} />;
}

/** 얼굴, 손, 소품처럼 자주 쓰는 그림을 저장해 다른 이모티콘에서 다시 쓴다. */
export function PartsPanel() {
  const { data: parts = [] } = useParts();
  const create = useCreatePart();
  const remove = useDeletePart();
  const [name, setName] = useState('');
  const selection = useEditor((s) => s.selection);
  const { width, height, add } = useEditor.getState();
  const frame = useCurrentFrame();
  const selected = frame.objects.filter((o) => selection.includes(o.id));

  const save = (e: FormEvent) => {
    e.preventDefault();
    if (selected.length) create.mutate({ name: name.trim() || `부품 ${parts.length + 1}`, objects: selected }, { onSuccess: () => { setName(''); toast('부품으로 저장했습니다.'); } });
  };

  return (
    <div className="space-y-3">
      <form onSubmit={save} className="flex gap-2">
        <input aria-label="부품 이름" value={name} onChange={(e) => setName(e.target.value)} maxLength={40} placeholder="예: 웃는 얼굴"
          className="h-9 min-w-0 flex-1 rounded-lg px-3 text-sm ring-1 ring-inset ring-line" />
        <Button type="submit" disabled={!selected.length || create.isPending}>저장</Button>
      </form>
      {parts.length === 0 || !selected.length ? (
        <p className="text-xs leading-relaxed text-ink-soft">{parts.length ? '부품을 누르면 그림에 추가됩니다. 저장하려면 먼저 그림을 고르세요.' : '얼굴이나 손을 그려 고른 뒤 저장하세요. 모든 이모티콘에서 다시 쓸 수 있습니다.'}</p>
      ) : null}
      <ul className="grid grid-cols-3 gap-2">
        {parts.map((part) => (
          <li key={part.id} className="group relative">
            <button type="button" title={`${part.name} 추가`} onClick={() => add(centerAt(cloneObjects(part.objects), width / 2, height / 2), true)}
              className="flex w-full cursor-pointer flex-col items-center rounded-lg p-1 ring-1 ring-inset ring-line hover:bg-table">
              <PartThumb part={part} />
              <span className="w-full truncate text-center text-xs">{part.name}</span>
            </button>
            <button type="button" aria-label={`${part.name} 삭제`} onClick={() => { if (confirm(`부품 "${part.name}"을 삭제할까요? 이미 그림에 넣은 것은 남습니다.`)) remove.mutate(part.id); }}
              className="absolute top-0.5 right-0.5 cursor-pointer rounded bg-paper p-1 text-fix opacity-0 group-hover:opacity-100 focus-visible:opacity-100"><Trash2 size={13} /></button>
          </li>
        ))}
      </ul>
    </div>
  );
}
