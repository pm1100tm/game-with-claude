import { Download } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { FrameCanvas } from '@/entities/scene';
import { buildZip, safeFileName, usePackage, type Issue, type Stage } from '@/features/export-package';
import type { ProjectDetail } from '@/shared/api';
import { KAKAO_LINKS, KAKAO_SPECS } from '@/shared/config';
import { cx, downloadBlob, formatKB } from '@/shared/lib';
import { Button, Segmented, StatusScreen, toast, toastError } from '@/shared/ui';
import { ProjectLayout } from '@/widgets/project-header';

function IssueList({ project, issues }: { project: ProjectDetail; issues: Issue[] }) {
  // 같은 문제는 한 줄로 모으고 번호만 나열한다.
  const groups = Map.groupBy(issues, (i) => i.message);
  return (
    <ul className="divide-y divide-line">
      {[...groups].map(([message, list]) => (
        <li key={message} className="py-3">
          <p className="text-sm leading-relaxed">{message}</p>
          {list[0].itemId && (
            <p className="mt-1.5 flex flex-wrap gap-1">
              {list.map((i) => (
                <Link key={i.itemId} to={`/projects/${project.id}/items/${i.itemId}`} aria-label={`${i.number}번 고치기`}
                  className={cx('grid h-7 min-w-8 place-items-center rounded px-1.5 text-sm font-bold tabular-nums ring-1 ring-inset hover:bg-ink hover:text-white', i.level === 'fix' ? 'text-fix ring-fix' : 'text-ink ring-line')}>{i.number}</Link>
              ))}
            </p>
          )}
        </li>
      ))}
    </ul>
  );
}

function Submit({ project }: { project: ProjectDetail }) {
  const spec = KAKAO_SPECS[project.type];
  const [stage, setStage] = useState<Stage>('proposal');
  const [zipping, setZipping] = useState(false);
  const { state, issues } = usePackage(project, stage);
  const fixes = issues.filter((i) => i.level === 'fix');
  const checks = issues.filter((i) => i.level === 'check');

  if (state.status === 'error') return <StatusScreen><p>{state.message}</p></StatusScreen>;
  if (state.status === 'working') {
    return (
      <StatusScreen>
        <p className="tabular-nums">제출할 파일을 만들어 검사하는 중입니다. {state.done}/{spec.count}</p>
        <progress value={state.done} max={spec.count} aria-label="검사 진행" className="w-64 accent-pencil" />
      </StatusScreen>
    );
  }
  const { encoded, icon } = state.result;
  const drawn = encoded.filter((e) => e.frames.some((f) => !f.empty));
  const download = async () => {
    setZipping(true);
    try {
      downloadBlob(await buildZip(project, encoded, icon), `${safeFileName(project.title)}.zip`);
      toast('ZIP 파일로 내보냈습니다.');
    } catch (error) { toastError(error); } finally { setZipping(false); }
  };

  return (
    <main className="mx-auto grid max-w-6xl items-start gap-5 p-5 lg:grid-cols-[24rem_1fr]">
      <section className="rounded-md bg-paper p-6">
        <h1 className={cx('text-2xl font-bold', fixes.length > 0 && 'text-fix')}>{fixes.length ? `고칠 곳이 ${fixes.length}건 있습니다` : '규격을 모두 지켰습니다'}</h1>
        {spec.animated && (
          <div className="mt-4"><Segmented label="제출 단계" value={stage} onChange={setStage} options={[{ value: 'proposal', label: '처음 제안' }, { value: 'final', label: '승인 후 완성본' }]} /></div>
        )}
        <Button tone={fixes.length ? 'plain' : 'primary'} className="mt-4 h-11 w-full text-base" icon={<Download size={18} />} disabled={zipping || !drawn.length} onClick={download}>
          {zipping ? '내보내는 중' : fixes.length ? '지금 상태로 내보내기' : 'ZIP 파일로 내보내기'}
        </Button>
        {fixes.length > 0 && <div className="mt-6"><h2 className="font-bold text-fix">꼭 고치기</h2><IssueList project={project} issues={fixes} /></div>}
        {checks.length > 0 && <div className="mt-6"><h2 className="font-bold">확인해 보기</h2><IssueList project={project} issues={checks} /></div>}
        <div className="mt-6 border-t border-line pt-5">
          <h2 className="font-bold">내보낸 다음</h2>
          <ol className="mt-2 list-decimal space-y-2 pl-5 text-sm leading-relaxed">
            {spec.animated && <li><a className="font-semibold text-pencil underline" href={KAKAO_LINKS.webpAnimator} target="_blank" rel="noreferrer">카카오 WebP Animator</a>에 "프레임" 폴더의 PNG를 넣어 제출용 WebP로 저장합니다. 카카오는 이 도구로 만든 파일만 쓰도록 안내합니다.</li>}
            <li><a className="font-semibold text-pencil underline" href={KAKAO_LINKS.studio} target="_blank" rel="noreferrer">카카오 이모티콘 스튜디오</a>에 로그인해 {spec.name} 제안을 만듭니다.</li>
            <li>이미지를 번호순으로 올리고, "제출정보.txt"의 내용을 옮겨 적어 제출합니다.</li>
          </ol>
          <p className="mt-3 text-xs leading-relaxed text-ink-soft">심사는 보통 2~4주 걸립니다. 규격을 지켜도 심사 결과는 카카오가 정합니다.</p>
        </div>
      </section>
      <section className="rounded-md bg-paper p-6">
        <h2 className="mb-4 font-bold">제출 파일 <span className="font-normal text-ink-soft">1개당 최대 {formatKB(spec.maxBytes)}</span></h2>
        {drawn.length === 0 ? <p className="text-sm text-ink-soft">아직 그린 이모티콘이 없습니다.</p> : (
          <ul className="grid grid-cols-[repeat(auto-fill,minmax(7rem,1fr))] gap-4">
            {drawn.map((e) => (
              <li key={e.item.id} className="text-center">
                <Link to={`/projects/${project.id}/items/${e.item.id}`} className="backdrop-checker grid aspect-square place-items-center rounded-lg hover:ring-2 hover:ring-pencil" aria-label={`${e.number}번 편집`}>
                  <FrameCanvas doc={e.item.doc} width={e.item.width} height={e.item.height} size={100} />
                </Link>
                <p className="mt-1 text-sm tabular-nums">{String(e.number).padStart(2, '0')}.{e.extension}</p>
                <div className="mt-1 h-1 overflow-hidden rounded-full bg-table"><i className={cx('block h-full', e.bytes > spec.maxBytes ? 'bg-fix' : 'bg-pencil')} style={{ width: `${Math.min(100, (e.bytes / spec.maxBytes) * 100)}%` }} /></div>
                <p className={cx('text-xs tabular-nums', e.bytes > spec.maxBytes ? 'font-bold text-fix' : 'text-ink-soft')}>{formatKB(e.bytes)}</p>
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}

export function SubmitPage() {
  return <ProjectLayout>{(project) => <Submit key={project.id} project={project} />}</ProjectLayout>;
}
