'use client'
import type { ReactNode } from 'react'

/** 0~30초 눈금자. 어두운 구간이 쇼츠 길이로 쓸 수 있는 15~30초다. */
export function Ruler({ seconds, total, actual, selected, onSelect, children }: {
  seconds: number[]; total: number; actual: boolean; selected?: number; onSelect?: (i: number) => void; children?: ReactNode
}) {
  const scale = Math.max(30, Math.ceil(total))
  const pct = (s: number) => `${(s / scale) * 100}%`
  const fits = total >= 15 && total <= 30.001
  return (
    <footer className="ruler">
      <div className={`track ${total > 30.001 ? 'over' : ''}`}>
        <div className="zone" style={{ left: pct(15), width: pct(15) }} />
        <div className="blocks">
          {seconds.map((s, i) => (
            <button key={i} className="block" style={{ width: pct(s) }} aria-current={selected === i} aria-label={`${i + 1}번째 장면, ${s.toFixed(1)}초`} onClick={() => onSelect?.(i)}>{i + 1}</button>
          ))}
        </div>
        <div className="ticks" aria-hidden>
          {Array.from({ length: scale + 1 }, (_, s) => <i key={s} className={s % 5 ? '' : 'five'} style={{ left: pct(s) }} />)}
          {Array.from({ length: Math.floor(scale / 5) + 1 }, (_, k) => k * 5).map(s => <b key={s} className={s === scale ? 'end' : ''} style={{ left: pct(s) }}>{s}</b>)}
        </div>
      </div>
      <div className="sum">
        <div><strong data-testid="total">{total.toFixed(1)}초</strong> {actual ? `실제${fits ? ' ✓' : ''}` : '예상'}</div>
        {children}
      </div>
    </footer>
  )
}
