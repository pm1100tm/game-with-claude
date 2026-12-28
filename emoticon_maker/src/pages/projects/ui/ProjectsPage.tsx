import { Trash2 } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router';
import { useCreateProject, useDeleteProject, useProjects } from '@/entities/project';
import { FrameCanvas } from '@/entities/scene';
import type { ProjectSummary } from '@/shared/api';
import { EMOTICON_TYPES, KAKAO_LINKS, KAKAO_SPECS, type EmoticonType } from '@/shared/config';
import { cx, formatKB } from '@/shared/lib';
import { Button, Dialog, PegHoles, StatusScreen, TextField } from '@/shared/ui';
import { Logo } from '@/widgets/project-header';

function CreateForm({ onDone }: { onDone: () => void }) {
  const [type, setType] = useState<EmoticonType>('still');
  const [title, setTitle] = useState('');
  const create = useCreateProject();
  const navigate = useNavigate();
  const submit = (e: FormEvent) => {
    e.preventDefault();
    create.mutate({ type, title: title.trim() }, { onSuccess: (p) => { onDone(); navigate(`/projects/${p.id}`); } });
  };
  return (
    <form onSubmit={submit} className="space-y-5">
      <TextField label="이모티콘 이름" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={60} required autoFocus placeholder="예: 월요일이 싫은 감자" />
      <fieldset>
        <legend className="mb-1.5 text-sm font-semibold">유형</legend>
        <div className="space-y-1.5">
          {EMOTICON_TYPES.map((id) => {
            const spec = KAKAO_SPECS[id];
            return (
              <label key={id} className={cx('flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2.5 ring-inset', type === id ? 'bg-table ring-2 ring-pencil' : 'ring-1 ring-line hover:bg-table')}>
                <input type="radio" name="type" className="accent-pencil" checked={type === id} onChange={() => setType(id)} />
                <span className="flex-1 font-semibold">{spec.name}</span>
                <span className="text-xs text-ink-soft tabular-nums">{spec.count}개, {spec.sizes[0].width}×{spec.sizes[0].height}, {formatKB(spec.maxBytes)}</span>
              </label>
            );
          })}
        </div>
        <p className="mt-2 text-xs text-ink-soft">유형은 나중에 바꿀 수 없습니다. 처음이라면 멈춰있는 이모티콘이 만들기 쉽습니다.</p>
      </fieldset>
      <div className="flex justify-end gap-2">
        <Button onClick={onDone}>취소</Button>
        <Button type="submit" tone="primary" disabled={!title.trim() || create.isPending}>만들기</Button>
      </div>
    </form>
  );
}

function ProjectCard({ project }: { project: ProjectSummary }) {
  const remove = useDeleteProject();
  return (
    <li className="relative">
      <Link to={`/projects/${project.id}`} className="block rounded-md bg-paper px-5 pb-5 hover:ring-2 hover:ring-pencil">
        <PegHoles className="h-10 scale-75" />
        <div className="grid aspect-square grid-cols-2 border border-guide">
          {[0, 1, 2, 3].map((i) => {
            const s = project.samples[i];
            return (
              <div key={i} className={cx('grid min-w-0 place-items-center overflow-hidden', i % 2 === 0 && 'border-r border-guide/50', i < 2 && 'border-b border-guide/50')}>
                {s && <FrameCanvas doc={s.doc} width={s.width} height={s.height} size={104} />}
              </div>
            );
          })}
        </div>
        <h2 className="mt-4 truncate pr-9 text-lg font-bold">{project.title}</h2>
        <p className="text-sm text-ink-soft">{KAKAO_SPECS[project.type].name}</p>
        <p className="mt-2 text-sm tabular-nums"><b>{project.drawnCount}</b>/{project.totalCount}개 그림</p>
      </Link>
      <button type="button" aria-label={`${project.title} 삭제`} title="삭제" disabled={remove.isPending} className="absolute right-4 bottom-5 cursor-pointer rounded-lg p-2 text-ink-soft hover:bg-fix hover:text-white"
        onClick={() => { if (confirm(`"${project.title}"을(를) 삭제할까요? 그림 ${project.drawnCount}개가 함께 지워지고 되돌릴 수 없습니다.`)) remove.mutate(project.id); }}><Trash2 size={17} /></button>
    </li>
  );
}

export function ProjectsPage() {
  const { data: projects, error, refetch } = useProjects();
  const [creating, setCreating] = useState(false);
  return (
    <>
      <header className="flex items-center justify-between bg-paper px-5 py-3">
        <Logo />
        <Button tone="primary" onClick={() => setCreating(true)}>새 이모티콘</Button>
      </header>
      <main className="mx-auto max-w-6xl px-5 py-8">
        {error && !projects ? (
          <StatusScreen><p>{error.message}</p><Button onClick={() => refetch()}>다시 불러오기</Button></StatusScreen>
        ) : !projects ? <StatusScreen><p>불러오는 중</p></StatusScreen> : projects.length === 0 ? (
          <div className="mx-auto max-w-xl rounded-md bg-paper px-8 pb-10">
            <PegHoles className="h-14" />
            <div className="border border-guide px-6 py-10">
              <h1 className="font-[Jua] text-4xl leading-snug">첫 장을 펼쳐 보세요</h1>
              <p className="mt-3 leading-relaxed text-ink-soft">직접 그리거나 그림 파일을 가져와 이모티콘을 만들고, 카카오 규격에 맞는지 검사한 뒤 제출할 파일로 내보냅니다.</p>
              <Button tone="primary" className="mt-6 h-11 px-5 text-base" onClick={() => setCreating(true)}>새 이모티콘 만들기</Button>
            </div>
          </div>
        ) : (
          <>
            <h1 className="mb-5 text-2xl font-bold">내 이모티콘</h1>
            <ul className="grid grid-cols-[repeat(auto-fill,minmax(16rem,1fr))] gap-5">{projects.map((p) => <ProjectCard key={p.id} project={p} />)}</ul>
          </>
        )}
        <p className="mt-10 text-sm leading-relaxed text-ink-soft">
          카카오는 생성형 AI를 활용한 이모티콘의 입점을 제한합니다. 그림은 직접 그린 것만 사용하세요.{' '}
          <a className="font-semibold text-pencil underline" href={KAKAO_LINKS.rules} target="_blank" rel="noreferrer">카카오 운영 원칙 보기</a>
        </p>
      </main>
      <Dialog open={creating} title="새 이모티콘" onClose={() => setCreating(false)}><CreateForm onDone={() => setCreating(false)} /></Dialog>
    </>
  );
}
