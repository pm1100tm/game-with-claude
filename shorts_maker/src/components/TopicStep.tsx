'use client'
import { CATEGORIES, CATEGORY_LABEL, type Project, type Source } from '@/lib/domain'
import { api, type useAction, type ProjectStore, type Status } from '@/lib/client/api'

export type TopicPick = { topic: string; sources: Source[] }
export type Topic = { title: string; summary: string; sources: Source[] }

export function SourceLinks({ sources }: { sources: Source[] }) {
  return (
    <ul className="small">
      {sources.map(s => (
        <li key={s.url}><a href={s.url} target="_blank" rel="noreferrer">{s.title || s.url}</a>{s.date && <span className="muted"> {s.date}</span>}</li>
      ))}
    </ul>
  )
}

export type TopicState = { found: { topics: Topic[]; shortage: boolean } | null; topic: string }

export function TopicStep({ state, setState, act, project, store, status, onPick, onManual }: {
  state: TopicState; setState: (s: Partial<TopicState>) => void; act: ReturnType<typeof useAction>
  project: Project; store: ProjectStore; status: Status | null; onPick: (t: TopicPick) => void; onManual: () => void
}) {
  const { found, topic } = state
  const noKey = status?.claude === false
  return (
    <div className="page">
      <div className="stack">
        <h1>무엇을 이야기할까요?</h1>
        <div className="choices" role="group" aria-label="카테고리">
          {CATEGORIES.map(c => (
            <button key={c} className="choice" aria-pressed={project.category === c} disabled={!!act.busy}
              onClick={() => {
                if (c === project.category) return
                if (project.scenes.length && !confirm('이미 쓴 대본이 있습니다. 이 쇼츠의 카테고리를 바꿀까요? 대본은 그대로 두고 화면 표시와 스톡 영상 사용 규칙이 달라집니다.')) return
                store.update(p => ({ ...p, category: c })); setState({ found: null })
              }}>{c === 'etc' ? '직접 입력' : CATEGORY_LABEL[c]}</button>
          ))}
        </div>
      </div>
      <div className="two">
        <section className="stack">
          <h2>AI로 시작</h2>
          <p className="muted">{project.category === 'humor' ? '공감할 만한 상황극 소재를 제안합니다.' : '웹을 검색해 출처가 있는 최근 소재를 찾습니다.'} 누를 때마다 Claude 사용료가 듭니다.</p>
          <button className="btn main" disabled={!!act.busy || noKey}
            onClick={() => act.run('find', async () => setState({ found: await api('/api/ai/topics', 'POST', { projectId: project.id, category: project.category }) }))}>소재 찾기</button>
          <form className="stack" onSubmit={e => { e.preventDefault(); if (topic.trim()) onPick({ topic: topic.trim(), sources: [] }) }}>
            <label className="field">정해 둔 주제가 있다면
              <input type="text" value={topic} maxLength={500} onChange={e => setState({ topic: e.target.value })} placeholder="예: 내년 최저임금, 무엇이 달라지나" />
            </label>
            <button className="btn" style={{ justifySelf: 'start' }} disabled={!topic.trim() || noKey}>이 주제로 대본 쓰기</button>
          </form>
          {noKey && <p className="note">Claude 키가 없어 AI를 쓸 수 없습니다. <code>.env.local</code>에 <code>ANTHROPIC_API_KEY</code>를 넣고 다시 켜세요. 대본은 직접 쓸 수 있습니다.</p>}
        </section>
        <section className="stack">
          <h2>직접 시작</h2>
          <p className="muted">써 둔 대본을 붙여 넣으면 장면으로 나눕니다. 문장은 한 글자도 바꾸지 않습니다.</p>
          <button className="btn main" style={{ justifySelf: 'start' }} onClick={onManual}>대본 직접 쓰기</button>
        </section>
      </div>
      {act.busy === 'find' && <p className="busy" role="status">소재를 찾고 있습니다. 1~2분 걸릴 수 있습니다.</p>}
      {act.error && <p className="note stop" role="alert">{act.error}</p>}
      {found && (
        <section className="stack">
          <h2>찾은 소재</h2>
          {found.shortage && <p className="note">{found.topics.length ? '출처를 확인할 수 있는 소재만 남겨 다섯 개보다 적습니다.' : '출처를 확인할 수 있는 소재를 찾지 못했습니다. 다시 찾거나 주제를 직접 적어 주세요.'}</p>}
          <ul className="topics">
            {found.topics.map(t => (
              <li key={t.title}>
                <div className="grow stack" style={{ gap: 6 }}><h3>{t.title}</h3><p>{t.summary}</p><SourceLinks sources={t.sources} /></div>
                <button className="btn" onClick={() => onPick({ topic: `${t.title}: ${t.summary}`.slice(0, 500), sources: t.sources })}>이 소재로 쓰기</button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}
