import { stockAllowed, type Project } from './domain'

/** 유튜브 설명란. AI 없이도 출처와 영상 제작자 표기가 들어간다. */
export function buildDescription(p: Project): string {
  const credits = new Set(p.scenes.flatMap(s =>
    stockAllowed(p.category) && s.background.kind === 'stock' && s.background.pick ? [`영상: ${s.background.pick.author} (Pexels) ${s.background.pick.pageUrl}`] : []))
  const parts = [
    p.meta.summary.trim(),
    p.sources.length ? ['출처', ...p.sources.map(s => `- ${s.title} ${s.url}`)].join('\n') : '',
    [...credits].join('\n'),
    p.meta.hashtags.map(h => `#${h.replace(/^#/, '')}`).join(' '),
  ]
  return parts.filter(Boolean).join('\n\n')
}
