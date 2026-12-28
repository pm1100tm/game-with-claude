import type { ReactNode } from 'react';
import { Link, NavLink, useParams } from 'react-router';
import { useProject } from '@/entities/project';
import type { ProjectDetail } from '@/shared/api';
import { KAKAO_SPECS } from '@/shared/config';
import { cx } from '@/shared/lib';
import { buttonClass, StatusScreen } from '@/shared/ui';

export function Logo() {
  return <Link to="/" className="font-[Jua] text-2xl leading-none text-ink" aria-label="콘티, 이모티콘 목록으로">콘티</Link>;
}

function ProjectHeader({ project }: { project: ProjectDetail }) {
  const tabs = [{ to: `/projects/${project.id}`, label: '그림' }, { to: `/projects/${project.id}/preview`, label: '채팅방 미리보기' }, { to: `/projects/${project.id}/submit`, label: '검사와 내보내기' }];
  return (
    <header className="flex flex-wrap items-center gap-x-6 gap-y-2 bg-paper px-5 py-3">
      <Logo />
      <div className="min-w-0">
        <p className="truncate font-bold">{project.title}</p>
        <p className="text-xs text-ink-soft">{KAKAO_SPECS[project.type].name}</p>
      </div>
      <nav aria-label="작업 단계" className="ml-auto flex">
        {tabs.map((t) => (
          <NavLink key={t.to} to={t.to} end className={({ isActive }) => cx('rounded-lg px-3 py-2 text-sm font-semibold', isActive ? 'bg-ink text-white' : 'text-ink-soft hover:text-ink')}>{t.label}</NavLink>
        ))}
      </nav>
    </header>
  );
}

/** 프로젝트를 불러와 공통 머리말과 함께 보여 준다. */
export function ProjectLayout({ children, bare }: { children: (project: ProjectDetail) => ReactNode; bare?: boolean }) {
  const { projectId = '' } = useParams();
  const { data: project, error, refetch } = useProject(projectId);
  if (error && !project) {
    return (
      <StatusScreen>
        <p>{error.message}</p>
        <div className="flex gap-2">
          <button type="button" className={buttonClass('primary')} onClick={() => refetch()}>다시 불러오기</button>
          <Link to="/" className={buttonClass()}>이모티콘 목록으로</Link>
        </div>
      </StatusScreen>
    );
  }
  if (!project) return <StatusScreen><p>불러오는 중</p></StatusScreen>;
  return <>{!bare && <ProjectHeader project={project} />}{children(project)}</>;
}
