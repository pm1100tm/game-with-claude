'use client'
import { useEffect, useRef } from 'react'
import type { Project } from '@/lib/domain'

export function ShortenDialog({ project, texts, onApply, onClose }: { project: Project; texts: string[]; onApply: () => void; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => { ref.current?.showModal() }, [])
  return (
    <dialog ref={ref} onClose={onClose} aria-labelledby="shorten-title">
      <div className="stack">
        <h2 id="shorten-title">줄인 문장을 확인하세요</h2>
        <div className="diff"><strong>지금</strong><strong>줄인 문장</strong>
          {project.scenes.map((s, i) => [<p key={`a${s.id}`}>{s.text}</p>, <p key={`b${s.id}`} className={texts[i] !== s.text ? 'new' : 'muted'}>{texts[i]}</p>])}
        </div>
        {project.category !== 'humor' && <p className="note">바뀐 장면은 AI가 쓴 문장으로 표시되고, 사실 확인을 다시 해야 합니다.</p>}
        <div className="row" style={{ justifyContent: 'end' }}><button className="btn" onClick={() => ref.current?.close()}>그대로 두기</button><button className="btn main" onClick={onApply}>줄인 문장 쓰기</button></div>
      </div>
    </dialog>
  )
}
