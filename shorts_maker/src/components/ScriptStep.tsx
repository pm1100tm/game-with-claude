'use client'
import { useEffect, useRef, useState } from 'react'
import { canExport, MAX_SCENES, narrationHash, needsFactCheck, stockAllowed, type Project, type Scene, type Source } from '@/lib/domain'
import { api, type useAction, type ProjectStore, type Status } from '@/lib/client/api'
import { applyStock, fillStock, newScene } from '@/lib/client/scenes'
import { estimateSec, splitScript } from '@/lib/script/split'
import type { TopicPick } from './TopicStep'

export type Pick = TopicPick & { started: boolean }
export function ScriptStep({ draft, setDraft, act, project, store, status, pick, setPick, onNext }: {
  draft: string; setDraft: (s: string) => void; act: ReturnType<typeof useAction>
  project: Project; store: ProjectStore; status: Status | null; pick: Pick | null; setPick: (p: Pick | null) => void; onNext: () => void
}) {
  const [rewriting, setRewriting] = useState(false)
  const [notice, setNotice] = useState('')
  const started = useRef<Pick | null>(null)
  const { run } = act
  const stock = !!status?.pexels && stockAllowed(project.category)

  const write = (t: TopicPick) => run('write', async () => {
    if (store.project!.scenes.length && !confirm('지금 대본을 지우고 새로 쓸까요?')) return
    setNotice('')
    const before = JSON.stringify(project.scenes.map(s => s.text))
    await store.flush()
    const out = await api<{ scenes: Scene[]; sources: Source[] }>('/api/ai/script', 'POST',
      { projectId: project.id, category: project.category, topic: t.topic, sources: t.sources, targetSec: project.targetSec })
    let applied = true
    store.update(p => {
      // 쓰는 동안 다른 단계에서 대본을 고쳤다면 말없이 덮지 않는다.
      if (JSON.stringify(p.scenes.map(s => s.text)) !== before && !confirm('AI 대본이 도착했습니다. 그사이 고친 대본을 지우고 AI 대본으로 바꿀까요?')) { applied = false; return p }
      return { ...p, scenes: out.scenes, sources: out.sources, factCheck: null, meta: { titles: [], summary: '', hashtags: [] } }
    })
    if (!applied) return
    setPick(null)
    setRewriting(false)
    if (stock) {
      try {
        const picks = await fillStock(out.scenes)
        store.update(p => applyStock(p, picks))
      } catch (e) { setNotice(`대본은 완성됐지만 스톡 영상을 고르지 못했습니다. ${e instanceof Error ? e.message : ''}`) }
    }
  })
  // 소재 단계에서 고른 주제로 한 번만 자동 실행한다.
  useEffect(() => {
    if (pick && !pick.started && started.current !== pick) { started.current = pick; setPick({ ...pick, started: true }); void write(pick) }
  })

  const split = () => {
    if (project.scenes.length && !confirm('지금 장면을 지우고 새 대본으로 나눌까요?')) return
    store.update(p => ({ ...p, scenes: splitScript(draft).map(t => newScene(t, stock)), sources: [], factCheck: null, meta: { titles: [], summary: '', hashtags: [] } }))
    setDraft(''); setRewriting(false)
  }
  const setText = (id: string, text: string) => store.update(p => ({ ...p, scenes: p.scenes.map(s => (s.id === id ? { ...s, text } : s)) }))
  const writing = !project.scenes.length || rewriting
  const parts = splitScript(draft)

  if (act.busy === 'write') {
    return <div className="page"><h1>대본을 쓰고 있습니다</h1><p className="busy" role="status">{project.category === 'humor' ? '상황을 짜고 있습니다.' : '자료를 찾아 확인하고 있습니다. 1~3분 걸릴 수 있습니다.'}</p></div>
  }
  return (
    <div className="page">
      <div className="row between wrap">
        <h1>{writing ? '대본을 써 주세요' : '대본을 다듬어 주세요'}</h1>
        <div className="row" role="group" aria-label="목표 길이"><span className="muted">목표</span>
          <div className="choices">{([15, 20, 25, 30] as const).map(s => (
            <button key={s} className="choice" aria-pressed={project.targetSec === s} onClick={() => store.update(p => ({ ...p, targetSec: s }))}>{s}초</button>
          ))}</div>
        </div>
      </div>
      {act.error && <p className="note stop row between" role="alert">{act.error}{pick && <button className="btn" onClick={() => void write(pick)}>같은 소재로 다시 쓰기</button>}</p>}
      {notice && <p className="note" role="status">{notice}</p>}

      {writing ? (
        <section className="stack">
          <label className="field">대본
            <textarea rows={9} value={draft} maxLength={15000} onChange={e => setDraft(e.target.value)} placeholder={'한 줄이 한 장면이 됩니다.\n줄을 나누지 않으면 문장마다 장면을 나눕니다.'} />
          </label>
          <div className="row between wrap">
            <span className="muted">{draft.trim() ? `장면 ${parts.length}개, 읽는 데 약 ${estimateSec(draft).toFixed(0)}초` : `${project.targetSec}초에는 공백을 빼고 약 ${Math.round(project.targetSec * 6.3)}자가 알맞습니다.`}</span>
            <div className="row">
              {rewriting && <button className="btn" onClick={() => setRewriting(false)}>취소</button>}
              <button className="btn main" disabled={!parts.length} onClick={split}>장면으로 나누기</button>
            </div>
          </div>
        </section>
      ) : (
        <>
          <ol className="lines">
            {project.scenes.map((s, i) => (
              <li key={s.id}>
                <span className="n">{i + 1}</span>
                <div className="stack" style={{ gap: 4 }}>
                  <textarea rows={2} aria-label={`${i + 1}번째 장면 내레이션`} value={s.text} maxLength={2000} onChange={e => setText(s.id, e.target.value)} />
                  <span className="small muted">
                    {s.origin === 'ai' ? 'AI가 쓴 문장' : '직접 쓴 문장'}
                    {s.sourceIds.length > 0 && `, 출처 ${s.sourceIds.map(id => project.sources.findIndex(x => x.id === id) + 1).filter(Boolean).join(', ')}번`}
                    {s.origin === 'ai' && project.category !== 'humor' && !s.sourceIds.length && ', 연결된 출처 없음'}
                  </span>
                </div>
                <div className="sec muted">{estimateSec(s.text).toFixed(1)}초
                  <button className="btn quiet small" aria-label={`${i + 1}번째 장면 지우기`} onClick={() => store.update(p => ({ ...p, scenes: p.scenes.filter(x => x.id !== s.id) }))}>지우기</button>
                </div>
              </li>
            ))}
          </ol>
          <div className="row wrap">
            <button className="btn" disabled={project.scenes.length >= MAX_SCENES} onClick={() => store.update(p => ({ ...p, scenes: [...p.scenes, newScene('', stock)] }))}>장면 추가</button>
            <button className="btn quiet" onClick={() => setRewriting(true)}>대본 새로 쓰기</button>
          </div>
          <Sources project={project} store={store} />
          {needsFactCheck(project) ? (
            <section className="check-card">
              <label className="check">
                <input type="checkbox" checked={canExport(project)} onChange={e => store.update(p => ({ ...p, factCheck: e.target.checked ? narrationHash(p) : null }))} />
                <span><strong>출처를 열어 보고 사실을 확인했습니다</strong><br /><span className="muted">확인해야 업로드용 영상을 만들 수 있습니다. 대본이나 출처를 고치면 다시 확인합니다.</span></span>
              </label>
            </section>
          ) : project.category !== 'humor' && <p className="note">직접 쓴 대본입니다. 올리기 전에 사실과 출처를 확인하세요.</p>}
          <button className="btn main big" style={{ justifySelf: 'end' }} onClick={onNext}>장면 꾸미기</button>
        </>
      )}
    </div>
  )
}

function Sources({ project, store }: { project: Project; store: ProjectStore }) {
  const [url, setUrl] = useState('')
  const [title, setTitle] = useState('')
  const [bad, setBad] = useState('')
  const add = () => {
    const u = url.trim()
    if (!/^https?:\/\//i.test(u) || !URL.canParse(u)) { setBad('http:// 또는 https://로 시작하는 주소를 넣으세요.'); return }
    setBad('')
    store.update(p => ({ ...p, sources: [...p.sources, { id: crypto.randomUUID(), title: title.trim() || new URL(u).hostname, url: u, date: null }] }))
    setUrl(''); setTitle('')
  }
  return (
    <section className="stack">
      <h2>출처</h2>
      {project.sources.length > 0 && (
        <ol className="stack" style={{ gap: 6 }}>
          {project.sources.map((s, i) => (
            <li key={s.id} className="row"><span className="muted">{i + 1}</span>
              <span className="grow"><a href={s.url} target="_blank" rel="noreferrer">{s.title}</a>{s.date && <span className="muted small"> {s.date}</span>}</span>
              <button className="btn quiet small" aria-label={`출처 ${s.title} 지우기`} onClick={() => store.update(p => ({ ...p, sources: p.sources.filter(x => x.id !== s.id) }))}>지우기</button>
            </li>
          ))}
        </ol>
      )}
      <form className="row wrap" onSubmit={e => { e.preventDefault(); add() }}>
        <input type="text" className="grow" aria-label="출처 주소" value={url} onChange={e => setUrl(e.target.value)} placeholder="https://" />
        <input type="text" className="grow" aria-label="출처 제목" value={title} maxLength={300} onChange={e => setTitle(e.target.value)} placeholder="기사 제목" />
        <button className="btn" disabled={!url.trim() || project.sources.length >= 50}>출처 추가</button>
      </form>
      {bad && <p className="note stop" role="alert">{bad}</p>}
    </section>
  )
}
