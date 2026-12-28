'use client'
import { useState } from 'react'
import { MAX_SCENES, stockAllowed, type Background, type Project, type Scene } from '@/lib/domain'
import { useAction, type ProjectStore, type Status } from '@/lib/client/api'
import { applyStock, fillStock, newScene } from '@/lib/client/scenes'
import { BackgroundPicker } from './BackgroundPicker'
import { ScenePreview } from './ScenePreview'
import { StylePanel } from './StylePanel'

const trim = (w: string) => w.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}%]+$/gu, '')

export function EditorStep({ project, store, status, channelName, selected, onSelect }: {
  project: Project; store: ProjectStore; status: Status | null; channelName: string; selected: number; onSelect: (i: number) => void
}) {
  const act = useAction()
  const [notice, setNotice] = useState('')
  const stock = !!status?.pexels && stockAllowed(project.category)
  const scene = project.scenes[selected]
  const patch = (id: string, fn: (s: Scene) => Scene) => store.update(p => ({ ...p, scenes: p.scenes.map(s => (s.id === id ? fn(s) : s)) }))
  const setBackground = (id: string, background: Background) => patch(id, s => ({ ...s, background }))
  const move = (i: number, d: 1 | -1) => {
    store.update(p => { const s = [...p.scenes]; [s[i], s[i + d]] = [s[i + d], s[i]]; return { ...p, scenes: s } })
    if (selected === i) onSelect(i + d)
    else if (selected === i + d) onSelect(i)
  }
  const add = () => { store.update(p => ({ ...p, scenes: [...p.scenes, newScene('', stock)] })); onSelect(project.scenes.length) }
  const remove = () => {
    if (scene.text.trim() && !confirm(`${selected + 1}번째 장면을 지울까요?`)) return
    store.update(p => ({ ...p, scenes: p.scenes.filter(s => s.id !== scene.id) }))
    onSelect(Math.max(0, Math.min(selected, project.scenes.length - 2)))
  }
  const empty = project.scenes.filter(s => s.background.kind === 'stock' && !s.background.pick && s.background.query.trim()).length
  const words = scene ? [...new Set([...scene.text.split(/\s+/).map(trim).filter(Boolean), ...scene.emphasis])] : []
  const toggle = (w: string) => patch(scene.id, s => ({
    ...s, emphasis: s.emphasis.includes(w) ? s.emphasis.filter(x => x !== w) : [...s.emphasis, w].slice(-10),
  }))

  if (!scene) return <div className="page"><p>장면이 없습니다.</p><button className="btn main" style={{ justifySelf: 'start' }} onClick={add}>장면 추가</button></div>
  return (
    <div className="editor" style={{ height: '100%' }}>
      <div className="scenes stack">
        <ol>
          {project.scenes.map((s, i) => (
            <li key={s.id} className="scene">
              <button aria-current={i === selected} aria-label={`${i + 1}번째 장면: ${s.text || '비어 있음'}`} onClick={() => onSelect(i)}>
                <span className="t">{i + 1}. {s.text || '비어 있음'}</span>
                <span className="small muted">{s.background.kind === 'stock' ? (s.background.pick ? '스톡 영상' : '스톡 영상 고르기') : s.background.kind === 'graphic' ? '그래픽' : '내 파일'}</span>
              </button>
              <span className="mv">
                <button disabled={i === 0} aria-label={`${i + 1}번째 장면 위로`} onClick={() => move(i, -1)}>▲</button>
                <button disabled={i === project.scenes.length - 1} aria-label={`${i + 1}번째 장면 아래로`} onClick={() => move(i, 1)}>▼</button>
              </span>
            </li>
          ))}
        </ol>
        <button className="btn" disabled={project.scenes.length >= MAX_SCENES} onClick={add}>장면 추가</button>
        {stock && empty > 0 && (
          <button className="btn" disabled={!!act.busy} onClick={() => act.run('fill', async () => {
            const picks = await fillStock(project.scenes)
            store.update(p => applyStock(p, picks))
            setNotice(picks.size < empty ? `${empty - picks.size}개 장면은 맞는 영상을 찾지 못했습니다.` : '')
          })}>{act.busy ? '채우는 중' : `빈 배경 ${empty}개 채우기`}</button>
        )}
        {notice && <p className="note small" role="status">{notice}</p>}
        {act.error && <p className="note stop small" role="alert">{act.error}</p>}
      </div>
      <ScenePreview project={project} flush={store.flush} scene={scene} index={selected} channelName={channelName} />
      <div className="panel">
        <section>
          <div className="row between"><h3>{selected + 1}번째 장면</h3><button className="btn quiet small" onClick={remove}>장면 지우기</button></div>
          <label className="field">내레이션
            <textarea rows={3} value={scene.text} maxLength={2000} onChange={e => patch(scene.id, s => ({ ...s, text: e.target.value }))} />
          </label>
          {words.length > 0 && <>
            <span className="small muted">자막에서 강조할 단어를 누르세요</span>
            <div className="choices" role="group" aria-label="강조할 단어" style={{ maxHeight: 130, overflow: 'auto' }}>
              {words.map(w => <button key={w} className="choice word" aria-pressed={scene.emphasis.includes(w)} onClick={() => toggle(w)}>{w}</button>)}
            </div>
          </>}
        </section>
        <BackgroundPicker scene={scene} category={project.category} status={status} projectId={project.id} onChange={setBackground} />
        <StylePanel project={project} store={store} google={status?.google} />
      </div>
    </div>
  )
}
