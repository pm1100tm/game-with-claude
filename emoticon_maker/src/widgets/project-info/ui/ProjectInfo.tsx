import { useEffect, useRef } from 'react';
import { useUpdateProject } from '@/entities/project';
import { FrameCanvas, isDrawn, renderIcon, useResources } from '@/entities/scene';
import type { EmoticonItem, IconConfig, ProjectDetail, UpdateProjectInput } from '@/shared/api';
import { ICON_SPEC, KAKAO_SPECS } from '@/shared/config';
import { cx } from '@/shared/lib';
import { Slider, TextField } from '@/shared/ui';

function IconPreview({ item, icon }: { item: EmoticonItem; icon: IconConfig }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const version = useResources(item.doc.frames);
  useEffect(() => {
    const target = ref.current!;
    target.width = target.height = ICON_SPEC.size * 2;
    target.getContext('2d')!.drawImage(renderIcon(item, icon, ICON_SPEC.size * 2).canvas, 0, 0);
  }, [item, icon, version]);
  return <canvas ref={ref} role="img" aria-label="아이콘 미리보기" className="backdrop-checker size-[78px] shrink-0 rounded-lg" />;
}

/** 그린 이모티콘 중에서 고르는 작은 목록 */
function Picker({ items, chosen, onPick, label }: { items: { item: EmoticonItem; number: number }[]; chosen: string[]; onPick: (id: string) => void; label: string }) {
  return (
    <div role="group" aria-label={label} className="flex max-h-32 flex-wrap gap-1.5 overflow-y-auto p-0.5">
      {items.map(({ item, number }) => (
        <button type="button" key={item.id} aria-pressed={chosen.includes(item.id)} aria-label={`${number}번 ${item.label}`} onClick={() => onPick(item.id)}
          className={cx('grid size-12 cursor-pointer place-items-center rounded-lg ring-inset', chosen.includes(item.id) ? 'bg-mark ring-2 ring-ink' : 'ring-1 ring-line hover:bg-table')}>
          <FrameCanvas doc={item.doc} width={item.width} height={item.height} size={42} />
        </button>
      ))}
    </div>
  );
}

export function ProjectInfo({ project }: { project: ProjectDetail }) {
  const spec = KAKAO_SPECS[project.type];
  const { mutate: save } = useUpdateProject(project.id);
  const drawn = project.items.map((item, i) => ({ item, number: i + 1 })).filter(({ item }) => isDrawn(item.doc));
  const { icon } = project;
  const source = icon && project.items.find((i) => i.id === icon.itemId);

  const field = (name: 'title' | 'series' | 'author' | 'description', label: string, extra: { maxLength: number; hint?: string; multiline?: boolean; placeholder?: string }) => (
    <TextField label={label} defaultValue={project[name]} {...extra} onBlur={(e) => {
      const value = e.target.value.trim();
      if (name === 'title' && !value) e.target.value = project.title;
      else if (value !== project[name]) save({ [name]: value } as UpdateProjectInput);
    }} />
  );
  const pickCover = (id: string) => {
    const valid = project.coverIds.filter((c) => c !== id && project.items.some((i) => i.id === c));
    save({ coverIds: project.coverIds.includes(id) ? valid : [...valid, id].slice(-spec.coverCount) });
  };

  return (
    <aside aria-label="제안 정보" className="w-full shrink-0 space-y-6 rounded-md bg-paper p-5 lg:w-80">
      <div className="space-y-3">
        <h2 className="text-lg font-bold">제안 정보</h2>
        {field('title', '이모티콘 이름', { maxLength: 60 })}
        {field('series', '시리즈명', { maxLength: 60 })}
        {field('author', '작가명', { maxLength: 40 })}
        {field('description', '설명', { maxLength: 1000, multiline: true, placeholder: '캐릭터와 이모티콘의 특징' })}
      </div>
      {drawn.length === 0 ? <p className="text-sm text-ink-soft">그림을 하나 이상 그리면 여기서 아이콘과 대표 이미지를 고를 수 있습니다.</p> : (
        <>
          <div className="space-y-3">
            <h3 className="font-bold">아이콘</h3>
            {icon && source && (
              <div className="flex gap-4">
                <IconPreview item={source} icon={icon} />
                {spec.separateIcon ? (
                  <div className="min-w-0 flex-1 space-y-1">
                    <Slider label="확대" value={icon.zoom} min={0.5} max={5} step={0.05} unit="배" onChange={(zoom) => save({ icon: { ...icon, zoom } })} />
                    <Slider label="가로 위치" value={icon.dx} min={-0.5} max={0.5} step={0.01} onChange={(dx) => save({ icon: { ...icon, dx } })} />
                    <Slider label="세로 위치" value={icon.dy} min={-0.5} max={0.5} step={0.01} onChange={(dy) => save({ icon: { ...icon, dy } })} />
                  </div>
                ) : <p className="text-xs text-ink-soft">미니 이모티콘은 고른 그림으로 카카오가 아이콘을 만듭니다.</p>}
              </div>
            )}
            <Picker label="아이콘으로 쓸 그림" items={drawn} chosen={icon ? [icon.itemId] : []} onPick={(itemId) => save({ icon: { itemId, zoom: 1, dx: 0, dy: 0 } })} />
          </div>
          <div className="space-y-3">
            <h3 className="font-bold">대표 이미지 <span className="font-normal text-ink-soft tabular-nums">{project.coverIds.length}/{spec.coverCount}</span></h3>
            <Picker label="대표 이미지" items={drawn} chosen={project.coverIds} onPick={pickCover} />
          </div>
        </>
      )}
    </aside>
  );
}
