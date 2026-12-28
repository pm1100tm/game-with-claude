'use client'
import { useEffect, useState } from 'react'
import { stockAllowed, type Background, type Category, type Graphic, type Scene } from '@/lib/domain'
import { api, useAction, type Status } from '@/lib/client/api'
import { findStock, titleGraphic, type Found } from '@/lib/client/scenes'

const LAYOUTS: { id: Graphic['layout']; label: string }[] = [
  { id: 'title', label: '제목' }, { id: 'number', label: '큰 숫자' }, { id: 'quote', label: '인용' }, { id: 'list', label: '목록' },
]
const blank = (layout: Graphic['layout'], text: string): Graphic => {
  const head = [...text].slice(0, 40).join('')
  switch (layout) {
    case 'title': return { layout, heading: head }
    case 'number': return { layout, value: /\d[\d.,]*\s?[%가-힣]?/.exec(text)?.[0].trim() ?? '1', label: head }
    case 'quote': return { layout, quote: head, by: '' }
    case 'list': return { layout, items: ['첫째', '둘째'] }
  }
}

export function BackgroundPicker({ scene, category, status, projectId, onChange }: { scene: Scene; category: Category; status: Status | null; projectId: string; onChange: (sceneId: string, b: Background) => void }) {
  const bg = scene.background
  const set = (b: Background) => onChange(scene.id, b)
  return (
    <section>
      <h3>배경</h3>
      <div className="choices">
        <button className="choice" aria-pressed={bg.kind === 'stock'} disabled={!stockAllowed(category)} onClick={() => bg.kind !== 'stock' && set({ kind: 'stock', query: '', pick: null })}>스톡 영상</button>
        <button className="choice" aria-pressed={bg.kind === 'graphic'} onClick={() => bg.kind !== 'graphic' && set(titleGraphic(scene.text))}>그래픽</button>
        <Upload sceneId={scene.id} active={bg.kind === 'file'} onChange={onChange} />
      </div>
      {!stockAllowed(category) && <p className="small muted">Pexels 약관이 정치적 맥락의 사용을 금지해 정치 영상에는 스톡 영상을 쓰지 않습니다.</p>}
      {['issue', 'current', 'etc'].includes(category) && bg.kind === 'stock' && <p className="small muted">정당·정치인·정치적 주장을 다루는 영상이라면 스톡 영상 대신 그래픽을 쓰세요. Pexels 약관이 금지합니다.</p>}
      {bg.kind === 'stock' && stockAllowed(category) && <Stock key={scene.id} scene={scene} bg={bg} status={status} projectId={projectId} onChange={onChange} />}
      {bg.kind === 'graphic' && <GraphicForm g={bg.graphic} text={scene.text} onChange={graphic => set({ kind: 'graphic', graphic })} />}
      {bg.kind === 'file' && <p className="muted small">올린 파일을 쓰고 있습니다. 화면을 채우도록 가운데를 기준으로 잘립니다.</p>}
    </section>
  )
}

function Upload({ sceneId, active, onChange }: { sceneId: string; active: boolean; onChange: (sceneId: string, b: Background) => void }) {
  const act = useAction()
  const send = (f: File) => act.run('up', async () => {
    if (f.size > 200 * 1024 * 1024) throw new Error('파일은 200MB까지 올릴 수 있습니다.')
    const a = await api<{ id: string }>(`/api/assets?name=${encodeURIComponent(f.name)}`, 'POST', f)
    onChange(sceneId, { kind: 'file', assetId: a.id })
  })
  return (
    <>
      <label className="choice" aria-pressed={active} style={active ? { background: 'var(--ink)', color: '#fff' } : undefined}>
        {act.busy ? '올리는 중' : '내 파일'}
        <input type="file" hidden disabled={!!act.busy} accept="image/jpeg,image/png,image/webp,video/mp4,video/quicktime"
          onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void send(f) }} />
      </label>
      {act.error && <p className="note stop small" role="alert">{act.error}</p>}
    </>
  )
}

function Stock({ scene, bg, status, projectId, onChange }: {
  scene: Scene; bg: Extract<Background, { kind: 'stock' }>; status: Status | null; projectId: string; onChange: (sceneId: string, b: Background) => void
}) {
  const [found, setFound] = useState<Found[] | null>(null)
  const act = useAction()
  const { run } = act
  const search = (q: string) => run('search', async () => setFound(await findStock(q)))
  const suggest = () => run('suggest', async () => {
    const { queries } = await api<{ queries: string[] }>('/api/ai/queries', 'POST', { projectId, texts: [scene.text] })
    onChange(scene.id, { ...bg, query: queries[0] })
    setFound(await findStock(queries[0]))
  })
  const ready = !!status?.pexels
  // 검색어가 있는 장면을 열면 후보를 바로 보여준다(같은 검색은 하루 동안 저장된 결과를 쓴다).
  useEffect(() => { if (ready && bg.query.trim()) void run('search', async () => setFound(await findStock(bg.query))) }, [ready]) // eslint-disable-line
  if (status && !ready) return <p className="note small">Pexels 키가 없어 스톡 영상을 찾을 수 없습니다. 그래픽이나 내 파일을 쓰세요.</p>
  return (
    <>
      <form className="row" onSubmit={e => { e.preventDefault(); if (bg.query.trim()) void search(bg.query) }}>
        <input type="text" aria-label="스톡 검색어" value={bg.query} maxLength={200} onChange={e => onChange(scene.id, { ...bg, query: e.target.value })} placeholder="예: subway crowd" />
        <button className="btn" disabled={!bg.query.trim() || !!act.busy}>찾기</button>
      </form>
      {status?.claude && scene.text.trim() && <button className="btn quiet small" style={{ justifySelf: 'start' }} disabled={!!act.busy} onClick={() => void suggest()}>{act.busy === 'suggest' ? '추천하는 중' : '검색어 추천'}</button>}
      {act.busy === 'search' && <p className="busy small">찾는 중</p>}
      {act.error && <p className="note stop small" role="alert">{act.error}</p>}
      {found?.length === 0 && <p className="muted small">맞는 세로 영상이 없습니다. 영어로 더 넓은 낱말을 넣어 보세요.</p>}
      {!!found?.length && (
        <div className="thumbs">
          {found.map(({ used, ...pick }) => (
            <button key={pick.id} className="thumb" aria-pressed={bg.pick?.id === pick.id} aria-label={`${pick.author}의 영상, ${pick.durationSec}초${used ? ', 사용함' : ''}`} onClick={() => onChange(scene.id, { ...bg, pick })}>
              <img src={pick.thumb} alt="" loading="lazy" />{used && <span>사용함</span>}
            </button>
          ))}
        </div>
      )}
      <p className="small muted">
        {bg.pick && <>영상: <a href={bg.pick.pageUrl} target="_blank" rel="noreferrer">{bg.pick.author}</a>, </>}
        <a href="https://www.pexels.com" target="_blank" rel="noreferrer">Pexels 제공</a>
      </p>
    </>
  )
}

function GraphicForm({ g, text, onChange }: { g: Graphic; text: string; onChange: (g: Graphic) => void }) {
  return (
    <>
      <label className="field">그래픽 모양
        <select value={g.layout} onChange={e => onChange(blank(e.target.value as Graphic['layout'], text))}>
          {LAYOUTS.map(l => <option key={l.id} value={l.id}>{l.label}</option>)}
        </select>
      </label>
      {g.layout === 'title' && <label className="field">제목<textarea rows={2} maxLength={200} value={g.heading} onChange={e => onChange({ ...g, heading: e.target.value })} /></label>}
      {g.layout === 'number' && <>
        <label className="field">숫자<input type="text" maxLength={40} value={g.value} onChange={e => onChange({ ...g, value: e.target.value })} /></label>
        <label className="field">숫자 설명<input type="text" maxLength={200} value={g.label} onChange={e => onChange({ ...g, label: e.target.value })} /></label>
      </>}
      {g.layout === 'quote' && <>
        <label className="field">인용문<textarea rows={3} maxLength={300} value={g.quote} onChange={e => onChange({ ...g, quote: e.target.value })} /></label>
        <label className="field">말한 사람<input type="text" maxLength={100} value={g.by} onChange={e => onChange({ ...g, by: e.target.value })} /></label>
      </>}
      {g.layout === 'list' && <>
        {g.items.map((item, i) => (
          <div key={i} className="row">
            <input type="text" aria-label={`${i + 1}번째 항목`} maxLength={100} value={item} onChange={e => onChange({ ...g, items: g.items.map((x, j) => (j === i ? e.target.value : x)) })} />
            <button className="btn quiet small" disabled={g.items.length === 1} onClick={() => onChange({ ...g, items: g.items.filter((_, j) => j !== i) })}>지우기</button>
          </div>
        ))}
        {g.items.length < 4 && <button className="btn" style={{ justifySelf: 'start' }} onClick={() => onChange({ ...g, items: [...g.items, ''] })}>항목 추가</button>}
      </>}
    </>
  )
}
