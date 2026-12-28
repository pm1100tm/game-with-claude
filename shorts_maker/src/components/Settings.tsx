'use client'
import { useEffect, useState } from 'react'
import { api, useAction, type Status } from '@/lib/client/api'

export function Settings({ status }: { status: Status | null }) {
  const [name, setName] = useState('')
  const [saved, setSaved] = useState('')
  const act = useAction()
  useEffect(() => { api<{ channelName: string }>('/api/settings').then(s => { setName(s.channelName); setSaved(s.channelName) }, () => {}) }, [])
  const rows: [string, boolean | undefined, string][] = [
    ['Claude', status?.claude, '소재 찾기, 대본·제목 쓰기'],
    ['Google 음성', status?.google, '업로드용 영상의 목소리'],
    ['Pexels', status?.pexels, '스톡 영상'],
    ['Chrome', status?.chrome, '자막과 그래픽 그리기'],
    ['ffmpeg', status?.ffmpeg, '영상 합성'],
  ]
  return (
    <section className="stack">
      <h2>설정</h2>
      <form className="row" onSubmit={e => { e.preventDefault(); void act.run('save', async () => setSaved((await api<{ channelName: string }>('/api/settings', 'PUT', { channelName: name })).channelName)) }}>
        <label className="field grow">채널 이름
          <input type="text" value={name} maxLength={30} onChange={e => setName(e.target.value)} placeholder="영상 위쪽에 작게 표시합니다" />
        </label>
        <button className="btn" style={{ alignSelf: 'end' }} disabled={name.trim() === saved || !!act.busy}>저장</button>
      </form>
      {act.error && <p className="note stop" role="alert">{act.error}</p>}
      <ul className="links">
        {rows.map(([label, on, use]) => (
          <li key={label}><strong>{label}</strong>{on === undefined ? <span className="muted">확인 중</span> : <span className={on ? 'on' : 'off'}>{on ? '연결됨' : '없음'}</span>}<span className="muted">{use}</span></li>
        ))}
      </ul>
      {status?.googleProblem && <p className="note">{status.googleProblem}</p>}
      <p className="muted small">키는 프로젝트 폴더의 <code>.env.local</code> 파일에 넣고 프로그램을 다시 켜세요. 자세한 방법은 README.md에 있습니다.</p>
    </section>
  )
}
