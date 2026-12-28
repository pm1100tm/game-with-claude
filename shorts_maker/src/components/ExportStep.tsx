'use client'
import { useCallback, useEffect, useState } from 'react'
import { canExport, type Meta, type Project } from '@/lib/domain'
import { api, useAction, type ProjectStore, type Status } from '@/lib/client/api'
import type { Job } from '@/lib/jobs'
import { buildDescription } from '@/lib/meta'

const STATE = { queued: '차례를 기다리는 중', running: '만드는 중', done: '완성', failed: '실패', cancelled: '취소함', interrupted: '중단됨' }

export function ExportStep({ project, store, status, onScript, onScene }: {
  project: Project; store: ProjectStore; status: Status | null; onScript: () => void; onScene: (id: string) => void
}) {
  const [jobs, setJobs] = useState<Job[]>([])
  const [usage, setUsage] = useState<{ usd: number; unknown: boolean } | null>(null)
  const [shown, setShown] = useState<string | null>(null)
  const [copied, setCopied] = useState('')
  const act = useAction()
  const { id } = project
  const load = useCallback(async () => setJobs(await api<Job[]>(`/api/projects/${id}/render`)), [id])
  const loadUsage = useCallback(() => api<{ usd: number; unknown: boolean }>(`/api/projects/${id}/usage`).then(setUsage, () => {}), [id])
  const active = jobs.find(j => j.status === 'running' || j.status === 'queued')
  useEffect(() => { load().catch(() => {}); void loadUsage() }, [load, loadUsage])
  useEffect(() => {
    if (!active) return
    const t = setInterval(() => { load().catch(() => {}) }, 1000)
    return () => clearInterval(t)
  }, [active, load])

  const done = jobs.filter(j => j.status === 'done')
  const current = done.find(j => j.id === shown) ?? done[0]
  const last = jobs[0]
  const checked = canExport(project)
  const start = (kind: Job['kind']) => act.run(kind, async () => {
    await store.flush()
    await api(`/api/projects/${id}/render`, 'POST', { kind })
    setShown(null)
    await load()
  })
  const description = buildDescription(project)
  const copy = (name: string, text: string) => navigator.clipboard.writeText(text).then(() => { setCopied(name); setTimeout(() => setCopied(''), 2000) }, () => act.setError('복사하지 못했습니다. 글을 직접 선택해 복사하세요.'))
  const setMeta = (m: Partial<Meta>) => store.update(p => ({ ...p, meta: { ...p.meta, ...m } }))
  const file = current && `/api/jobs/${current.id}/file`

  return (
    <div className="page">
      <h1>영상 만들기</h1>
      <div className="export">
        <div className="stack">
          {file ? <video key={file} src={file} controls playsInline preload="metadata" /> : <div className="no-video mat-grid"><span style={{ background: 'var(--mat)', padding: 8 }}>완성한 영상이<br />여기에 나옵니다</span></div>}
          {current && <div className="row between"><strong>{current.kind === 'preview' ? '미리보기 영상' : '업로드용 영상'}</strong><a className="btn" href={`${file}?download`} download>내려받기</a></div>}
          {current?.warnings.map(w => <p key={w} className="note small">{w}</p>)}
          {done.length > 1 && <label className="field">만든 영상
            <select value={current?.id} onChange={e => setShown(e.target.value)}>{done.map(j => <option key={j.id} value={j.id}>{new Date(j.createdAt).toLocaleString('ko-KR', { dateStyle: 'short', timeStyle: 'short' })} {j.kind === 'preview' ? '미리보기' : '업로드용'}</option>)}</select>
          </label>}
        </div>
        <div className="stack" style={{ gap: 30 }}>
          <section className="stack">
            <div className="row wrap">
              <button className="btn main big" disabled={!!active || !!act.busy} onClick={() => void start('preview')}>미리보기 만들기</button>
              <button className="btn main big" disabled={!!active || !!act.busy || !checked || !status?.google} onClick={() => void start('export')}>업로드용 만들기</button>
            </div>
            {status?.google === false && <p className="note">{status.googleProblem && <>{status.googleProblem}<br /></>}Google 음성을 연결해야 업로드용 영상을 만들 수 있습니다. 맥 내장 음성은 개인적인 용도로만 쓸 수 있기 때문입니다. 연결 방법은 README.md에 있습니다.</p>}
            {!checked && <p className="note">AI가 쓴 문장이 있어 사실 확인이 필요합니다. <button className="btn" onClick={onScript}>출처 확인하러 가기</button></p>}
            {act.busy && <p className="busy" role="status">음성을 준비하고 길이를 재고 있습니다.</p>}
            {act.error && <p className="note stop" role="alert">{act.error}</p>}
            {active && (
              <div className="stack" style={{ gap: 8 }}>
                <div className="row between"><span role="status">{STATE[active.status]} {Math.round(active.progress * 100)}%</span><button className="btn" onClick={() => act.run('', async () => { await api(`/api/jobs/${active.id}`, 'DELETE'); await load() })}>취소</button></div>
                <div className="meter"><div style={{ width: `${active.progress * 100}%` }} /></div>
              </div>
            )}
            {!active && last && ['failed', 'interrupted', 'cancelled'].includes(last.status) && (
              <div className={`note row between wrap ${last.status === 'failed' ? 'stop' : ''}`}>
                <span className="grow">{last.error ?? (last.status === 'interrupted' ? '프로그램이 꺼져 중단됐습니다.' : '만들기를 취소했습니다.')}</span>
                {last.sceneId && <button className="btn" onClick={() => onScene(last.sceneId!)}>장면 보기</button>}
                <button className="btn" onClick={() => act.run('', async () => { await api(`/api/jobs/${last.id}`, 'POST'); await load() })}>그때 내용으로 다시 만들기</button>
              </div>
            )}
          </section>
          <section className="stack">
            <div className="row between"><h2>제목과 설명</h2>
              <button className="btn" disabled={!status?.claude || !!act.busy} onClick={() => act.run('meta', async () => {
                await store.flush()
                const m = await api<Meta>('/api/ai/meta', 'POST', { projectId: id })
                store.update(p => ({ ...p, meta: m })); await loadUsage()
              })}>AI로 쓰기</button>
            </div>
            {project.meta.titles.map((t, i) => (
              <div key={i} className="row"><input type="text" aria-label={`제목 후보 ${i + 1}`} value={t} maxLength={100} onChange={e => setMeta({ titles: project.meta.titles.map((x, j) => (j === i ? e.target.value : x)) })} /><button className="btn" onClick={() => copy(`t${i}`, t)}>{copied === `t${i}` ? '복사됨' : '복사'}</button></div>
            ))}
            {project.meta.titles.length < 3 && <button className="btn quiet" style={{ justifySelf: 'start' }} onClick={() => setMeta({ titles: [...project.meta.titles, project.title] })}>제목 직접 추가</button>}
            <label className="field">요약<textarea rows={2} maxLength={1000} value={project.meta.summary} onChange={e => setMeta({ summary: e.target.value })} /></label>
            <Hashtags value={project.meta.hashtags} onChange={hashtags => setMeta({ hashtags })} />
            <label className="field">설명란에 붙여 넣을 글 (출처와 영상 제작자 포함)<textarea rows={8} readOnly value={description} /></label>
            <button className="btn" style={{ justifySelf: 'start' }} disabled={!description} onClick={() => copy('d', description)}>{copied === 'd' ? '복사됨' : '설명 복사'}</button>
          </section>
          <section className="stack">
            <h2>올리기 전에</h2>
            <ul style={{ listStyle: 'disc', paddingLeft: 20 }}>
              <li>영상의 수치와 발언이 출처와 같은지 마지막으로 확인하세요.</li>
              <li>유튜브 업로드 화면의 AI·합성 콘텐츠 표시 항목을 읽고, 해당하면 표시하세요.</li>
            </ul>
            {usage && (usage.usd > 0 || usage.unknown) && <p className="muted small">이 쇼츠에 쓴 Claude 예상 비용은 ${usage.usd.toFixed(2)}입니다.{usage.unknown && ' 가격을 모르는 모델 사용분은 빠져 있습니다.'}</p>}
          </section>
        </div>
      </div>
    </div>
  )
}

function Hashtags({ value, onChange }: { value: string[]; onChange: (v: string[]) => void }) {
  const [text, setText] = useState(value.join(' '))
  const joined = value.join(' ')
  const parse = (t: string) => [...new Set(t.split(/[\s,#]+/).filter(Boolean))].map(h => h.slice(0, 50)).slice(0, 15)
  useEffect(() => { setText(t => (parse(t).join(' ') === joined ? t : joined)) }, [joined])
  return <label className="field">해시태그<input type="text" value={text} onChange={e => { setText(e.target.value); onChange(parse(e.target.value)) }} placeholder="띄어쓰기로 나눕니다" /></label>
}
