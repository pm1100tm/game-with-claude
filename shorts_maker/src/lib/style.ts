import type { Style } from './domain'

export const ACCENTS = ['#ffd84d', '#ff6b57', '#4dd6a5', '#6aa8ff', '#ff8fc7', '#c4f04d']
export const CAPTION_STYLES: { id: Style['caption']; label: string }[] = [
  { id: 'bold', label: '굵은 글자' }, { id: 'box', label: '검은 상자' }, { id: 'outline', label: '색 글자' }, { id: 'highlight', label: '형광펜' },
]

/** 최근 영상과 겹치지 않는 자막 스타일·강조색 조합. recent는 최신순. */
export function suggestStyle(recent: Style[]): Style {
  const used = new Set(recent.slice(0, 5).map(s => s.caption + s.accent))
  const all = ACCENTS.flatMap((accent, i) => CAPTION_STYLES.map((_, j) => ({ caption: CAPTION_STYLES[(i + j) % 4].id, accent })))
  // 직전 영상과는 색과 스타일이 모두 다르면 가장 좋다.
  const fresh = all.filter(s => !used.has(s.caption + s.accent))
  const colors = new Set(recent.slice(0, 5).map(s => s.accent))
  const best = fresh.filter(s => !colors.has(s.accent) && s.caption !== recent[0]?.caption)
  const from = best.length ? best : fresh
  return { ...from[Math.floor(Math.random() * from.length)], showChannel: true }
}
