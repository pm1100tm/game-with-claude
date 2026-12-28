import { openDb } from '@/lib/db'
import type { Project, Scene } from '@/lib/domain'

export const memDb = () => openDb(':memory:')

let n = 0
export function scene(over: Partial<Scene> = {}): Scene {
  return {
    id: `s${++n}`, text: '오늘의 소식입니다.', origin: 'user',
    background: { kind: 'graphic', graphic: { layout: 'title', heading: '오늘의 소식' } },
    emphasis: [], sourceIds: [], ...over,
  }
}
export function withScenes(p: Project, scenes: Scene[]): Project {
  return { ...p, scenes }
}
