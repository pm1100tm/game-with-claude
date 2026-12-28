import { expect, test } from 'vitest'
import type { Style } from '@/lib/domain'
import { createProject } from '@/lib/projects'
import { ACCENTS, CAPTION_STYLES, suggestStyle } from '@/lib/style'
import { memDb } from './helpers'

const key = (s: Style) => `${s.caption}${s.accent}`
test('강조색 6종과 자막 스타일 4종', () => {
  expect(ACCENTS).toHaveLength(6)
  expect(CAPTION_STYLES).toHaveLength(4)
})
test('새 프로젝트는 최근 다섯 개와 겹치지 않는 스타일로 시작한다', () => {
  const db = memDb()
  const made: Style[] = []
  for (let i = 0; i < 30; i++) {
    const { style } = createProject(db, { title: `${i}`, category: 'issue' })
    expect(made.slice(-5).map(key)).not.toContain(key(style))
    made.push(style)
  }
  expect(new Set(made.map(key)).size).toBeGreaterThan(6)
})
test('기록이 없어도 고른다', () => { expect(suggestStyle([]).showChannel).toBe(true) })
