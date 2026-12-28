'use client'
import { useEffect, useMemo, useRef, useState, type RefObject } from 'react'
import { stockAllowed, type Project, type Scene } from '@/lib/domain'
import { frameHtml } from '@/lib/render/frame'
import { captionCues } from '@/lib/timing'

export function ScenePreview({ project, flush, scene, index, channelName }: { project: Project; flush: () => Promise<void>; scene: Scene; index: number; channelName: string }) {
  const mat = useRef<HTMLDivElement>(null)
  const [height, setHeight] = useState(560)
  const [cue, setCue] = useState(0)
  const [playing, setPlaying] = useState('')
  const [audioError, setAudioError] = useState('')
  const audio = useRef<HTMLAudioElement>(null)
  useEffect(() => {
    const el = mat.current
    if (!el) return
    const o = new ResizeObserver(() => setHeight(Math.max(320, Math.min(760, el.clientHeight - 110, ((el.clientWidth - 56) * 16) / 9))))
    o.observe(el)
    return () => o.disconnect()
  }, [])
  const cues = useMemo(() => captionCues(scene.text, 1000, 1000), [scene.text])
  const at = Math.min(cue, cues.length - 1)
  useEffect(() => { setCue(0); setPlaying(''); setAudioError(''); audio.current?.pause() }, [scene.id])
  useEffect(() => { setPlaying(''); setAudioError('') }, [scene.text, project.voice.name])

  const bg = scene.background
  const pick = bg.kind === 'stock' && stockAllowed(project.category) ? bg.pick : null
  const missing = bg.kind === 'stock' && !pick
  const html = useMemo(() => frameHtml({
    layer: bg.kind === 'graphic' ? 'graphic' : 'overlay', graphic: bg.kind === 'graphic' ? bg.graphic : undefined,
    caption: cues[at].text, emphasis: scene.emphasis, style: project.style, channelName: project.style.showChannel && channelName ? channelName : null,
    badge: pick && project.category !== 'humor' ? '자료화면' : null, watermark: false, tMs: 1000,
  }, '/fonts/PretendardVariable.woff2'), [bg, cues, at, scene.emphasis, project.style, project.category, channelName])

  return (
    <div className="mat mat-grid" ref={mat}>
      <div className="stage" style={{ height, width: (height * 9) / 16 }}>
        {pick && <video key={pick.id} src={pick.fileUrl} poster={pick.thumb} muted loop autoPlay playsInline />}
        {bg.kind === 'file' && <FileView id={bg.assetId} />}
        {missing && <p className="empty">{stockAllowed(project.category) ? '스톡 영상을 골라 주세요. 비워 두면 제목 그래픽으로 만듭니다.' : '그래픽이나 내 파일을 골라 주세요. 그대로 두면 제목 그래픽으로 만듭니다.'}</p>}
        {/* 스크립트 없이 스타일만 분리하는 용도. 글꼴을 읽으려면 같은 출처여야 한다. */}
        <iframe title={`${index + 1}번째 장면 화면`} sandbox="allow-same-origin" srcDoc={html} tabIndex={-1} style={{ transform: `scale(${height / 1920})` }} />
      </div>
      <div className="row bar">
        <button className="btn quiet" disabled={at === 0} onClick={() => setCue(at - 1)} aria-label="이전 자막">‹</button>
        <span>자막 {at + 1} / {cues.length}</span>
        <button className="btn quiet" disabled={at >= cues.length - 1} onClick={() => setCue(at + 1)} aria-label="다음 자막">›</button>
        <ListenButton flush={flush} projectId={project.id} sceneId={scene.id} playing={playing} setPlaying={setPlaying} setError={setAudioError} audio={audio} />
      </div>
      {audioError && <p className="note stop" role="alert" style={{ color: 'var(--ink)' }}>{audioError}</p>}
      <audio ref={audio} onEnded={() => setPlaying('')} />
    </div>
  )
}

function FileView({ id }: { id: string }) {
  const [image, setImage] = useState(false)
  useEffect(() => { setImage(false) }, [id])
  const src = `/api/assets/${id}`
  return image ? <img src={src} alt="" /> : <video key={id} src={src} muted loop autoPlay playsInline onError={() => setImage(true)} />
}

/** 음성은 누를 때만 만든다. 저장을 먼저 끝내야 고친 문장을 읽는다. */
function ListenButton({ flush, projectId, sceneId, playing, setPlaying, setError, audio }: {
  flush: () => Promise<void>; projectId: string; sceneId: string; playing: string; setPlaying: (s: string) => void; setError: (s: string) => void; audio: RefObject<HTMLAudioElement | null>
}) {
  const listen = async () => {
    const el = audio.current!
    if (playing) { el.pause(); setPlaying(''); return }
    setPlaying('loading'); setError('')
    try {
      await flush()
      const res = await fetch(`/api/projects/${projectId}/voice?scene=${encodeURIComponent(sceneId)}`)
      if (!res.ok) throw new Error((await res.json().catch(() => null))?.error?.message ?? '음성을 만들지 못했습니다.')
      if (el.src) URL.revokeObjectURL(el.src)
      el.src = URL.createObjectURL(await res.blob())
      await el.play()
      setPlaying('on')
    } catch (e) { setPlaying(''); setError(e instanceof Error ? e.message : '음성을 만들지 못했습니다.') }
  }
  return <button className="btn quiet" disabled={playing === 'loading'} onClick={() => void listen()}>{playing === 'loading' ? '음성 만드는 중' : playing ? '멈추기' : '음성 듣기'}</button>
}
