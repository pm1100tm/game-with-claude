import type { Background, Project, Scene, StockPick } from '../domain'
import { api } from './api'

export const titleGraphic = (text: string): Background =>
  ({ kind: 'graphic', graphic: { layout: 'title', heading: [...text.trim()].slice(0, 40).join('') || '제목' } })

export function newScene(text: string, stock: boolean): Scene {
  return {
    id: crypto.randomUUID(), text, origin: 'user', emphasis: [], sourceIds: [],
    background: stock ? { kind: 'stock', query: '', pick: null } : titleGraphic(text),
  }
}

export type Found = StockPick & { used: boolean }
export const findStock = (q: string) => api<Found[]>(`/api/stock?q=${encodeURIComponent(q)}`)

/** 검색어가 있고 영상이 비어 있는 장면을 채운다. 이미 쓴 영상과 겹치지 않는 것을 먼저 고른다. */
export async function fillStock(scenes: Scene[]): Promise<Map<string, StockPick>> {
  const taken = new Set(scenes.flatMap(s => (s.background.kind === 'stock' && s.background.pick ? [s.background.pick.id] : [])))
  const out = new Map<string, StockPick>()
  for (const s of scenes) {
    if (s.background.kind !== 'stock' || s.background.pick || !s.background.query.trim()) continue
    const found = (await findStock(s.background.query)).filter(f => !taken.has(f.id))
    const best = found.find(f => !f.used) ?? found[0]
    if (!best) continue
    const { used: _used, ...pick } = best
    taken.add(pick.id)
    out.set(s.id, pick)
  }
  return out
}
export const applyStock = (p: Project, picks: Map<string, StockPick>): Project => ({
  ...p, scenes: p.scenes.map(s => (s.background.kind === 'stock' && !s.background.pick && picks.has(s.id)
    ? { ...s, background: { ...s.background, pick: picks.get(s.id)! } } : s)),
})

export const voiceKey = (p: Project) => JSON.stringify([p.voice, p.scenes.map(s => s.text)])
