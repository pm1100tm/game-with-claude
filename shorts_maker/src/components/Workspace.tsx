'use client'
import Link from 'next/link'
import { useEffect, useState } from 'react'
import { api, useAction, useProject, type Status } from '@/lib/client/api'
import { voiceKey } from '@/lib/client/scenes'
import { estimateSec } from '@/lib/script/split'
import type { Fit } from '@/lib/timing'
import { EditorStep } from './EditorStep'
import { ExportStep } from './ExportStep'
import { Ruler } from './Ruler'
import { ScriptStep, type Pick } from './ScriptStep'
import { ShortenDialog } from './ShortenDialog'
import { Stepper, type Step } from './Stepper'
import { TopicStep, type TopicState } from './TopicStep'

const SAVE = { saved: '저장됨', saving: '저장 중', error: '저장 안 됨', conflict: '저장 멈춤' }

type Measured = { key: string; provider: 'google' | 'say'; scenes: number[]; fit: Fit }

export function Workspace({ id }: { id: string }) {
  const store = useProject(id)
  const { project } = store
  const [status, setStatus] = useState<Status | null>(null)
  const [chosen, setStep] = useState<Step | null>(null)
  const [pick, setPick] = useState<Pick | null>(null)
  const [draft, setDraft] = useState('')
  const [topics, setTopics] = useState<TopicState>({ found: null, topic: '' })
  const topicAct = useAction()
  const writeAct = useAction()
  // 저장되지 않는 초안이 있으면 창을 닫기 전에 묻는다.
  useEffect(() => {
    if (!draft.trim()) return
    const warn = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [draft])
  const step = chosen ?? (project?.scenes.length ? 'edit' : 'topic')
  const [channelName, setChannelName] = useState('')
  const [selected, setSelected] = useState(0)
  const [measured, setMeasured] = useState<Measured | null>(null)
  const [shorter, setShorter] = useState<{ key: string; texts: string[] } | null>(null)
  const act = useAction()
  useEffect(() => {
    api<Status>('/api/status').then(setStatus, () => {})
    api<{ channelName: string }>('/api/settings').then(s => setChannelName(s.channelName), () => {})
  }, [])
  // 처음 연 단계에 머물러야 대본을 만든 순간 화면이 넘어가지 않는다.
  const loaded = !!project
  useEffect(() => { if (loaded) setStep(s => s ?? step) }, [loaded, step])

  if (!project) {
    return <div className="page">{store.error ? <><p className="note stop" role="alert">{store.error}</p><Link href="/">목록으로</Link></> : <p className="busy">불러오는 중</p>}</div>
  }
  const key = voiceKey(project)
  const real = measured?.key === key ? measured : null
  const speed = project.voice.speed
  const seconds = real ? (real.fit.ok ? real.fit.frames.map(f => f / 30) : real.scenes.map(x => x / speed)) : project.scenes.map(x => estimateSec(x.text) / speed)
  const gaps = 0.15 * Math.max(0, seconds.length - 1)
  const total = seconds.reduce((a, b) => a + b, 0) + (real?.fit.ok ? 0 : gaps)
  const at = Math.min(selected, Math.max(0, project.scenes.length - 1))

  const measure = () => act.run('measure', async () => {
    await store.flush()
    const m = await api<Omit<Measured, 'key'>>(`/api/projects/${id}/voice`, 'POST')
    setMeasured({ ...m, key })
  })
  const shorten = (cutChars: number) => act.run('shorten', async () => {
    const { texts } = await api<{ texts: string[] }>('/api/ai/shorten', 'POST', { projectId: id, texts: project.scenes.map(x => x.text), cutChars })
    setShorter({ key, texts })
  })
  const applyShorter = () => {
    store.update(p => ({ ...p, scenes: p.scenes.map((x, i) => (shorter!.texts[i] !== x.text ? { ...x, text: shorter!.texts[i], origin: 'ai' as const } : x)) }))
    setShorter(null)
  }
  return (
    <div className="shell">
      <header className="top">
        <Link href="/" className="btn quiet">목록</Link>
        <input className="title" type="text" aria-label="프로젝트 이름" value={project.title} maxLength={200} onChange={e => store.update(p => ({ ...p, title: e.target.value }))} />
        <Stepper step={step} onStep={setStep} hasScenes={project.scenes.length > 0} />
        <span className={`save small ${store.save === 'saved' || store.save === 'saving' ? 'muted' : 'off'}`} role="status">{SAVE[store.save]}</span>
      </header>
      <div className="work">
        {store.save === 'conflict' && <p className="note stop row between" role="alert">{store.error}<button className="btn" onClick={() => void store.reload()}>새로 불러오기</button></p>}
        {store.save === 'error' && <p className="note stop row between" role="alert">{store.error}<button className="btn" onClick={() => void store.flush().catch(() => {})}>다시 저장</button></p>}
        {step === 'topic' && <TopicStep state={topics} setState={s => setTopics(t => ({ ...t, ...s }))} act={topicAct} project={project} store={store} status={status} onManual={() => setStep('script')} onPick={t => { setPick({ ...t, started: false }); setStep('script') }} />}
        {step === 'script' && <ScriptStep draft={draft} setDraft={setDraft} act={writeAct} project={project} store={store} status={status} pick={pick} setPick={setPick} onNext={() => setStep('edit')} />}
        {step === 'edit' && <EditorStep project={project} store={store} status={status} channelName={channelName} selected={at} onSelect={setSelected} />}
        {step === 'export' && <ExportStep project={project} store={store} status={status} onScript={() => setStep('script')}
          onScene={sid => { setSelected(Math.max(0, project.scenes.findIndex(x => x.id === sid))); setStep('edit') }} />}
      </div>
      {(step === 'script' || step === 'edit') && project.scenes.length > 0 && (
        <Ruler seconds={seconds} total={total} actual={!!real} selected={step === 'edit' ? at : undefined} onSelect={i => { setSelected(i); setStep('edit') }}>
          {!real && <button className="btn" disabled={!!act.busy} onClick={() => void measure()}>{act.busy === 'measure' ? '재는 중' : '실제 길이 재기'}</button>}
          {real?.provider === 'say' && <p className="small">업로드용에서 달라질 수 있음</p>}
          {real?.fit.ok && Math.abs(real.fit.speed - speed) > 0.005 && <p className="small">길이를 맞추려고 {real.fit.speed.toFixed(2)}배로 읽습니다</p>}
          {real && !real.fit.ok && <p className="small">약 {real.fit.chars}자를 {real.fit.reason === 'too_long' ? '줄여' : '늘려'} 주세요</p>}
          {real && !real.fit.ok && real.fit.reason === 'too_long' && status?.claude && <button className="btn" disabled={!!act.busy} onClick={() => !real.fit.ok && void shorten(real.fit.chars)}>{act.busy === 'shorten' ? '줄이는 중' : 'AI로 줄이기'}</button>}
          {shorter && shorter.key !== key && <p className="small">줄이는 동안 대본이 바뀌어 제안을 쓰지 않았습니다</p>}
          {act.error && <p className="small" role="alert">{act.error}</p>}
        </Ruler>
      )}
      {shorter?.key === key && <ShortenDialog project={project} texts={shorter.texts} onApply={applyShorter} onClose={() => setShorter(null)} />}
    </div>
  )
}
