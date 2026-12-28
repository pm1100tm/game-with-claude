import { ChevronLeft, ChevronRight, Redo2, Undo2 } from 'lucide-react';
import { useCallback, useEffect, useLayoutEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { createFrame, fitDoc, useEditor, type Backdrop } from '@/entities/scene';
import { ImportButton, importImage, sortFiles } from '@/features/import-images';
import type { ProjectDetail } from '@/shared/api';
import { KAKAO_SPECS } from '@/shared/config';
import { cx } from '@/shared/lib';
import { buttonClass, IconButton, Segmented, StatusScreen, toast, toastError } from '@/shared/ui';
import { EditorCanvas } from '@/widgets/editor-canvas';
import { EditorPanel } from '@/widgets/editor-panel';
import { Timeline } from '@/widgets/editor-timeline';
import { ToolRail, useShortcuts } from '@/widgets/editor-tools';
import { ProjectLayout } from '@/widgets/project-header';
import { useAutosave } from '../model/use-autosave';

const STATUS = { saved: '저장됨', saving: '저장 중', error: '저장 실패, 다시 시도하는 중' };
const BACKDROPS: { value: Backdrop; label: string }[] = [{ value: 'checker', label: '투명' }, { value: 'white', label: '흰색' }, { value: 'chat', label: '채팅방' }, { value: 'dark', label: '다크' }];

function Editor({ project, itemId }: { project: ProjectDetail; itemId: string }) {
  const spec = KAKAO_SPECS[project.type];
  const index = project.items.findIndex((i) => i.id === itemId);
  const item = project.items[index];
  const { status, flush } = useAutosave(project.id);
  const [zoom, setZoom] = useState(1);
  const [playing, setPlaying] = useState(false);
  const navigate = useNavigate();
  const { itemId: opened, past, future, width, height, backdrop, undo, redo, setStyle } = useEditor();
  const togglePlay = useCallback(() => setPlaying((p) => !p && useEditor.getState().doc.frames.length > 1), []);
  useShortcuts({ togglePlay, enabled: opened === itemId });

  useLayoutEffect(() => {
    flush();
    useEditor.getState().open(item);
    setPlaying(false);
    // 저장 결과로 item이 갱신돼도 편집 중인 내용을 덮어쓰지 않도록 id가 바뀔 때만 연다.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [itemId]);
  // 재생 중에 그림을 고치면 편집 화면으로 돌아온다.
  useEffect(() => useEditor.subscribe((now, before) => { if (now.frameIndex !== before.frameIndex || now.tool !== before.tool) setPlaying(false); }), []);

  const go = (step: number) => { const next = project.items[index + step]; if (next) navigate(`/projects/${project.id}/items/${next.id}`); };
  const importFiles = async (files: File[]) => {
    try {
      const sorted = sortFiles(files).slice(0, spec.animated ? spec.maxFrames : files.length);
      const images = [];
      for (const file of sorted) images.push(await importImage(file, { width, height }));
      const editor = useEditor.getState();
      if (editor.itemId !== itemId) return;
      if (spec.animated && images.length > 1 && confirm(`그림 ${images.length}장을 프레임으로 넣을까요? 지금 프레임은 모두 바뀝니다.\n취소하면 현재 프레임에 겹쳐 넣습니다.`)) {
        editor.setFrames(images.map((image) => createFrame([image])));
        if (files.length > sorted.length) toast(`프레임은 ${spec.maxFrames}장까지라 뒤쪽 ${files.length - sorted.length}장은 넣지 않았습니다.`);
      } else editor.add(images, true);
    } catch (error) { toastError(error); }
  };

  return (
    <div className="flex min-h-dvh flex-col gap-px bg-line lg:h-dvh">
      <header className="flex flex-wrap items-center gap-2 bg-paper px-3 py-2">
        <Link to={`/projects/${project.id}`} className={buttonClass('ghost')}><ChevronLeft size={17} />{project.title}</Link>
        <div className="flex items-center">
          <IconButton label="이전 이모티콘" disabled={index === 0} onClick={() => go(-1)}><ChevronLeft size={18} /></IconButton>
          <span className="min-w-24 text-center text-sm font-bold tabular-nums">{index + 1}/{spec.count} {item.label}</span>
          <IconButton label="다음 이모티콘" disabled={index === project.items.length - 1} onClick={() => go(1)}><ChevronRight size={18} /></IconButton>
        </div>
        <span role="status" className={cx('text-xs', status === 'error' ? 'font-bold text-fix' : 'text-ink-soft')}>{STATUS[status]}</span>
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <IconButton label="실행 취소 (⌘Z)" disabled={!past.length} onClick={undo}><Undo2 size={18} /></IconButton>
          <IconButton label="다시 실행 (⇧⌘Z)" disabled={!future.length} onClick={redo}><Redo2 size={18} /></IconButton>
          {spec.sizes.length > 1 && (
            <Segmented label="캔버스 모양" value={`${width}x${height}`} options={spec.sizes.map((s) => ({ value: `${s.width}x${s.height}`, label: s.label }))}
              onChange={(v) => { const size = spec.sizes.find((s) => `${s.width}x${s.height}` === v)!; const e = useEditor.getState(); if (size.width !== width || size.height !== height) e.resize(size.width, size.height, fitDoc(e.doc, { width, height }, size)); }} />
          )}
          <Segmented label="배경 확인" value={backdrop} options={BACKDROPS} onChange={(v) => setStyle({ backdrop: v })} />
          <Segmented label="확대" value={String(zoom)} options={[1, 2, 4].map((z) => ({ value: String(z), label: `${z}배` }))} onChange={(z) => setZoom(Number(z))} />
          <ImportButton onFiles={importFiles}>이미지 넣기</ImportButton>
        </div>
      </header>
      <div className="flex min-h-0 flex-1 flex-col gap-px lg:flex-row">
        <ToolRail />
        <main className="flex min-h-[60vh] min-w-0 flex-1 flex-col gap-px lg:min-h-0">
          <div className="flex min-h-0 flex-1 bg-table"><EditorCanvas key={opened} zoom={zoom} playing={playing} /></div>
          {spec.animated && <Timeline maxFrames={spec.maxFrames} playing={playing} onTogglePlay={togglePlay} />}
        </main>
        <EditorPanel spec={spec} onPlay={() => setPlaying(true)} />
      </div>
    </div>
  );
}

export function EditorPage() {
  const { itemId = '' } = useParams();
  return (
    <ProjectLayout bare>
      {(project) => (project.items.some((i) => i.id === itemId)
        ? <Editor project={project} itemId={itemId} />
        : <StatusScreen><p>이모티콘을 찾을 수 없습니다.</p><Link to={`/projects/${project.id}`} className={buttonClass()}>그림 목록으로</Link></StatusScreen>)}
    </ProjectLayout>
  );
}
