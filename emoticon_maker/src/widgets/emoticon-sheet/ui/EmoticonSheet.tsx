import { ClipboardPaste, Copy, Eraser } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { create } from 'zustand';
import { useReorderItems, useUpdateItem } from '@/entities/project';
import { AnimatedCanvas, cloneDoc, createDoc, createFrame, fitDoc, isDrawn } from '@/entities/scene';
import { ImportButton, importImage, sortFiles } from '@/features/import-images';
import type { EmoticonItem, ProjectDetail } from '@/shared/api';
import { KAKAO_SPECS } from '@/shared/config';
import { cx } from '@/shared/lib';
import { Button, IconButton, PegHoles, toast, toastError } from '@/shared/ui';
import { PHRASES } from '../config/phrases';

/** 다른 프로젝트로 옮겨 붙일 수 있게 화면 밖에 둔다. */
const useCopied = create<{ item: EmoticonItem | null }>(() => ({ item: null }));

interface SlotProps {
  item: EmoticonItem;
  number: number;
  maxFrames: number;
  dragging: boolean;
  onDragStart: () => void;
  onDrop: () => void;
  onSave: (patch: Partial<Pick<EmoticonItem, 'label' | 'doc'>>) => void;
}

function Slot({ item, number, maxFrames, dragging, onDragStart, onDrop, onSave }: SlotProps) {
  const [hover, setHover] = useState(false);
  const [over, setOver] = useState(false);
  const copied = useCopied((s) => s.item);
  const drawn = isDrawn(item.doc);
  const paste = () => {
    if (!copied) return;
    if (drawn && !confirm(`${number}번 그림을 복사한 그림으로 바꿀까요?`)) return;
    const doc = cloneDoc(fitDoc(copied.doc, copied, item));
    // 프레임 한도가 더 작은 유형에 붙이면 썸네일이 되는 뒤쪽 프레임을 남긴다.
    onSave({ doc: { ...doc, frames: doc.frames.slice(-maxFrames) } });
  };
  return (
    <li onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={() => { setOver(false); onDrop(); }}
      onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)} className={cx('group relative', dragging && 'opacity-40')}>
      <Link to={`items/${item.id}`} draggable onDragStart={onDragStart} aria-label={`${number}번 ${item.label || '이름 없음'} ${drawn ? '편집' : '그리기'}`}
        className={cx('relative grid aspect-square place-items-center overflow-hidden rounded-xl', over ? 'outline-3 outline-pencil' : drawn ? 'ring-1 ring-line hover:ring-2 hover:ring-pencil' : 'border-[1.5px] border-dashed border-guide hover:border-solid hover:border-pencil')}>
        <span className="absolute top-1.5 left-2 text-xs text-ink-soft tabular-nums">{number}</span>
        {drawn
          ? <AnimatedCanvas doc={item.doc} width={item.width} height={item.height} size={112} playing={hover} className="pointer-events-none" />
          : <span className="text-sm text-pencil opacity-0 group-focus-within:opacity-100 group-hover:opacity-100">그리기</span>}
        {item.doc.frames.length > 1 && <span className="absolute right-1.5 bottom-1.5 rounded bg-ink px-1.5 py-0.5 text-[11px] text-white tabular-nums">{item.doc.frames.length}장</span>}
      </Link>
      <input key={item.label} defaultValue={item.label} maxLength={40} aria-label={`${number}번 표현`} placeholder="표현"
        onBlur={(e) => { if (e.target.value !== item.label) onSave({ label: e.target.value }); }} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }}
        className="mt-1 w-full rounded px-1 py-0.5 text-center text-sm placeholder:text-ink-soft/50 hover:bg-table" />
      <div className="absolute top-0.5 right-0.5 flex rounded-lg bg-paper opacity-0 group-focus-within:opacity-100 group-hover:opacity-100">
        {drawn && <IconButton label={`${number}번 복사`} className="size-7" onClick={() => { useCopied.setState({ item }); toast(`${number}번을 복사했습니다. 다른 칸에 붙여 넣어 표정만 바꿔 보세요.`); }}><Copy size={14} /></IconButton>}
        {copied && <IconButton label={`${number}번에 붙여넣기`} className="size-7" onClick={paste}><ClipboardPaste size={14} /></IconButton>}
        {drawn && <IconButton label={`${number}번 비우기`} className="size-7" onClick={() => { if (confirm(`${number}번 그림을 비울까요? 되돌릴 수 없습니다.`)) onSave({ doc: createDoc() }); }}><Eraser size={14} /></IconButton>}
      </div>
    </li>
  );
}

export function EmoticonSheet({ project }: { project: ProjectDetail }) {
  const spec = KAKAO_SPECS[project.type];
  const update = useUpdateItem(project.id);
  const reorder = useReorderItems(project.id);
  const [dragged, setDragged] = useState<number | null>(null);
  const [importing, setImporting] = useState(false);
  const drawn = project.items.filter((i) => isDrawn(i.doc)).length;

  const importAll = async (files: File[]) => {
    const empty = project.items.filter((i) => !isDrawn(i.doc));
    if (!empty.length) return toast('빈 칸이 없습니다. 바꿀 칸을 먼저 비우세요.', 'error');
    setImporting(true);
    let count = 0;
    try {
      for (const [i, file] of sortFiles(files).slice(0, empty.length).entries()) {
        const item = empty[i];
        const image = await importImage(file, item);
        update.mutate({ id: item.id, doc: { ...item.doc, frames: [createFrame([image])] } });
        count++;
      }
      toast(files.length > empty.length ? `빈 칸 ${count}개를 채웠습니다. 나머지 ${files.length - count}개는 자리가 없어 넣지 않았습니다.` : `그림 ${count}개를 가져왔습니다.`);
    } catch (error) { toastError(error); } finally { setImporting(false); }
  };
  const suggest = () => {
    const used = new Set(project.items.map((i) => i.label));
    const pool = PHRASES.filter((p) => !used.has(p));
    project.items.filter((i) => !i.label).forEach((item, k) => { if (pool[k]) update.mutate({ id: item.id, label: pool[k] }); });
  };
  const drop = (to: number) => {
    if (dragged !== null && dragged !== to) {
      const ids = project.items.map((i) => i.id);
      ids.splice(to, 0, ...ids.splice(dragged, 1));
      reorder.mutate(ids);
    }
    setDragged(null);
  };

  return (
    <section className="min-w-0 flex-1 rounded-md bg-paper px-6 pb-8">
      <PegHoles className="h-14" />
      <div className="mb-5 flex flex-wrap items-center gap-2">
        <h1 className="mr-auto text-lg font-bold tabular-nums">{drawn}/{spec.count}개 그림</h1>
        <Button onClick={suggest} disabled={project.items.every((i) => i.label)}>자주 쓰는 표현 채우기</Button>
        <ImportButton onFiles={importAll} disabled={importing}>{importing ? '가져오는 중' : '그림 파일 가져오기'}</ImportButton>
      </div>
      <ol className="grid grid-cols-[repeat(auto-fill,minmax(8rem,1fr))] gap-x-4 gap-y-3" onDragEnd={() => setDragged(null)}>
        {project.items.map((item, i) => (
          <Slot key={item.id} item={item} number={i + 1} maxFrames={spec.maxFrames} dragging={dragged === i} onDragStart={() => setDragged(i)} onDrop={() => drop(i)} onSave={(patch) => update.mutate({ id: item.id, ...patch })} />
        ))}
      </ol>
    </section>
  );
}
