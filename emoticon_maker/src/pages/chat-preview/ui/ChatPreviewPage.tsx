import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { AnimatedCanvas, FrameCanvas, isDrawn } from '@/entities/scene';
import type { EmoticonItem, ProjectDetail } from '@/shared/api';
import { KAKAO_SPECS, LOOP_COUNT } from '@/shared/config';
import { cx } from '@/shared/lib';
import { Button, buttonClass, Segmented, StatusScreen } from '@/shared/ui';
import { ProjectLayout } from '@/widgets/project-header';

interface Message { id: number; mine: boolean; items: EmoticonItem[] }
const MINI_MAX = 12;

/** 실제 앱과 비슷한 비율로 어림한 표시 크기 */
const displaySize = (project: ProjectDetail, count: number) => {
  if (project.type === 'big') return 200;
  if (project.type === 'still' || project.type === 'animated') return 130;
  return count === 1 ? 84 : count <= 6 ? 44 : 26;
};

function Chat({ project }: { project: ProjectDetail }) {
  const drawn = project.items.filter((i) => isDrawn(i.doc));
  const mini = project.type.endsWith('mini');
  const [dark, setDark] = useState(false);
  const [mine, setMine] = useState(true);
  const [draft, setDraft] = useState<EmoticonItem[]>([]);
  const [messages, setMessages] = useState<Message[]>(() => (drawn[0] ? [{ id: 0, mine: false, items: [drawn[0]] }] : []));
  const nextId = useRef(1);
  const log = useRef<HTMLDivElement>(null);
  useEffect(() => { log.current?.scrollTo({ top: log.current.scrollHeight }); }, [messages]);

  if (!drawn.length) {
    return <StatusScreen><p>아직 그린 이모티콘이 없습니다. 하나만 그려도 채팅방에서 볼 수 있습니다.</p><Link to={`/projects/${project.id}`} className={buttonClass('primary')}>그림 그리러 가기</Link></StatusScreen>;
  }
  const send = (items: EmoticonItem[]) => {
    if (!items.length) return;
    setMessages((m) => [...m, { id: nextId.current++, mine, items }].slice(-30));
    setDraft([]);
  };
  return (
    <main className="mx-auto flex max-w-4xl flex-col items-center gap-8 p-6 lg:flex-row lg:items-start lg:justify-center">
      <div className="w-full max-w-[23rem] overflow-hidden rounded-[2rem] border-8 border-ink bg-paper">
        <div ref={log} aria-live="polite" className={cx('h-[24rem] space-y-4 overflow-y-auto p-4', dark ? 'bg-[#1b1c1f] text-white/70' : 'bg-[#b5c9d8] text-ink/70')}>
          <p className={cx('w-fit max-w-[70%] rounded-2xl px-3 py-2 text-sm', dark ? 'bg-[#2d2e32] text-white' : 'bg-white text-ink')}>오늘 저녁에 시간 돼?</p>
          <p className={cx('ml-auto w-fit max-w-[70%] rounded-2xl px-3 py-2 text-sm', 'bg-mark text-ink')}>응! 어디서 볼까</p>
          {messages.map((m) => {
            const size = displaySize(project, m.items.length);
            return (
              <div key={m.id} className={cx('flex w-fit max-w-[85%] flex-wrap gap-1', m.mine && 'ml-auto', m.items.length > 6 && 'rounded-2xl p-2', m.items.length > 6 && (m.mine ? 'bg-mark' : dark ? 'bg-[#2d2e32]' : 'bg-white'))}>
                {m.items.map((item, i) => <AnimatedCanvas key={i} doc={item.doc} width={item.width} height={item.height} size={size} playing loops={LOOP_COUNT} label={item.label || '이모티콘'} />)}
              </div>
            );
          })}
        </div>
        {mini && (
          <div className="flex min-h-12 items-center gap-1 border-b border-line px-3 py-1.5">
            <div className="flex flex-1 flex-wrap gap-0.5">{draft.length ? draft.map((d, i) => <FrameCanvas key={i} doc={d.doc} width={d.width} height={d.height} size={24} />) : <span className="text-sm text-ink-soft">아래에서 골라 이어 붙이세요</span>}</div>
            <Button tone="primary" disabled={!draft.length} onClick={() => send(draft)}>보내기</Button>
          </div>
        )}
        <ul className={cx('grid h-56 content-start gap-1 overflow-y-auto p-3', mini ? 'grid-cols-6' : 'grid-cols-4')}>
          {drawn.map((item) => (
            <li key={item.id}>
              <button type="button" aria-label={`${item.label || '이모티콘'} ${mini ? '고르기' : '보내기'}`} onClick={() => (mini ? setDraft((d) => [...d, item].slice(0, MINI_MAX)) : send([item]))}
                className="grid aspect-square w-full cursor-pointer place-items-center rounded-lg hover:bg-table">
                <FrameCanvas doc={item.doc} width={item.width} height={item.height} size={mini ? 40 : 66} />
              </button>
            </li>
          ))}
        </ul>
      </div>
      <div className="w-full max-w-72 space-y-5">
        <h1 className="text-xl font-bold">채팅방에서 확인하기</h1>
        <Segmented label="화면 모드" value={dark ? 'dark' : 'light'} options={[{ value: 'light', label: '밝은 화면' }, { value: 'dark', label: '다크모드' }]} onChange={(v) => setDark(v === 'dark')} />
        <Segmented label="보내는 사람" value={mine ? 'me' : 'you'} options={[{ value: 'me', label: '내가 보냄' }, { value: 'you', label: '상대가 보냄' }]} onChange={(v) => setMine(v === 'me')} />
        <ul className="list-disc space-y-2 pl-5 text-sm leading-relaxed">
          <li>작은 크기에서도 표정과 글자가 읽히나요?</li>
          <li>다크모드에서 선과 글자가 묻히지 않나요?</li>
          {KAKAO_SPECS[project.type].animated && <li>{LOOP_COUNT}번 반복하고 멈춘 마지막 장면이 표현을 잘 보여 주나요?</li>}
        </ul>
        <p className="text-xs text-ink-soft">표시 크기는 어림값입니다. 정확한 크기는 카카오 이모티콘 뷰어에서 확인하세요.</p>
      </div>
    </main>
  );
}

export function ChatPreviewPage() {
  return <ProjectLayout>{(project) => <Chat key={project.id} project={project} />}</ProjectLayout>;
}
