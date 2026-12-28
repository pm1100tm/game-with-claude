'use client'
import type { Project } from '@/lib/domain'
import type { ProjectStore } from '@/lib/client/api'
import { ACCENTS, CAPTION_STYLES } from '@/lib/style'
import { VOICES } from '@/lib/voice/voices'

const NAMES = ['노랑', '주홍', '초록', '파랑', '분홍', '연두']
export function StylePanel({ project, store, google }: { project: Project; store: ProjectStore; google?: boolean }) {
  const { style, voice } = project
  const setStyle = (s: Partial<Project['style']>) => store.update(p => ({ ...p, style: { ...p.style, ...s } }))
  const setVoice = (v: Partial<Project['voice']>) => store.update(p => ({ ...p, voice: { ...p.voice, ...v } }))
  return (
    <section>
      <h3>영상 전체</h3>
      <div className="choices" role="group" aria-label="자막 스타일">
        {CAPTION_STYLES.map(c => <button key={c.id} className="choice" aria-pressed={style.caption === c.id} onClick={() => setStyle({ caption: c.id })}>{c.label}</button>)}
      </div>
      <div className="choices" role="group" aria-label="강조색">
        {ACCENTS.map((a, i) => <button key={a} className="swatch" style={{ background: a }} aria-pressed={style.accent === a} aria-label={NAMES[i]} onClick={() => setStyle({ accent: a })} />)}
      </div>
      <label className="check"><input type="checkbox" checked={style.showChannel} onChange={e => setStyle({ showChannel: e.target.checked })} />채널 이름 표시</label>
      <label className="field">목소리
        <select value={voice.name} disabled={google === false} onChange={e => setVoice({ name: e.target.value })}>
          {VOICES.map(v => <option key={v.name} value={v.name}>{v.label}</option>)}
        </select>
      </label>
      {google === false && <p className="note small">Google 음성이 없어 맥 내장 목소리로 들려줍니다. 미리보기에만 쓸 수 있습니다.</p>}
      <label className="field">말하기 속도 {voice.speed.toFixed(2)}배
        <input type="range" min={0.9} max={1.25} step={0.05} value={voice.speed} onChange={e => setVoice({ speed: Math.round(Number(e.target.value) * 100) / 100 })} />
      </label>
    </section>
  )
}
