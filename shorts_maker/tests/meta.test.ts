import { expect, test } from 'vitest'
import type { AiDeps } from '@/lib/ai/client'
import { writeMeta } from '@/lib/ai/meta'
import type { Project, StockPick } from '@/lib/domain'
import { buildDescription } from '@/lib/meta'
import { createProject } from '@/lib/projects'
import { memDb, scene } from './helpers'

const pick = (id: number, author: string): StockPick => ({
  id, pageUrl: `https://www.pexels.com/video/${id}/`, author, authorUrl: 'https://www.pexels.com/@a',
  fileUrl: 'https://videos.pexels.com/a.mp4', thumb: 'https://images.pexels.com/a.jpg', durationSec: 3,
})
const stock = (p: StockPick | null) => scene({ background: { kind: 'stock', query: 'q', pick: p } })
const base = (): Project => createProject(memDb(), { title: 't', category: 'current' })
const deps = (parsed_output: unknown) => ({
  model: 'claude-opus-5-6',
  client: { messages: { stream: () => ({ finalMessage: async () => ({ content: [{ type: 'text', text: JSON.stringify(parsed_output) }], stop_reason: 'end_turn', usage: { input_tokens: 1, output_tokens: 1 } }) }) } },
}) as unknown as AiDeps

test('설명은 요약, 출처, 영상 제작자, 해시태그 순서다', () => {
  const p: Project = {
    ...base(), meta: { titles: [], summary: '한 줄 요약', hashtags: ['지하철', '#출근길'] },
    sources: [{ id: 's1', title: '기사', url: 'https://news.kr/1', date: null }],
    scenes: [stock(pick(1, '홍길동')), stock(pick(1, '홍길동')), stock(pick(2, 'Kim')), stock(null), scene()],
  }
  expect(buildDescription(p)).toBe([
    '한 줄 요약', '',
    '출처', '- 기사 https://news.kr/1', '',
    '영상: 홍길동 (Pexels) https://www.pexels.com/video/1/', '영상: Kim (Pexels) https://www.pexels.com/video/2/', '',
    '#지하철 #출근길',
  ].join('\n'))
})
test('정치 영상에는 쓰지 않은 스톡 제작자를 적지 않는다', () => {
  expect(buildDescription({ ...base(), category: 'politics', scenes: [stock(pick(1, 'a'))] })).toBe('')
})
test('비어 있는 항목은 제목도 나오지 않는다', () => {
  expect(buildDescription(base())).toBe('')
  expect(buildDescription({ ...base(), scenes: [stock(pick(1, 'a'))] })).toBe('영상: a (Pexels) https://www.pexels.com/video/1/')
})
test('유튜브가 받지 않는 글자를 정리한다', async () => {
  const m = await writeMeta({ ...base(), scenes: [scene()] }, deps({
    titles: ['<속보> ' + '가'.repeat(200), 'b', 'c', 'd'], summary: '요약 <b>', hashtags: ['#지하철', '출근 길', '', '지하철'],
  }))
  expect(m.titles).toHaveLength(3)
  expect([...m.titles[0]].length).toBeLessThanOrEqual(100)
  expect(m.titles[0]).toMatch(/^속보 가/)
  expect(m.summary).toBe('요약 b')
  expect(m.hashtags).toEqual(['지하철', '출근길'])
})
test('제목이 하나도 없으면 오류다', async () => {
  await expect(writeMeta({ ...base(), scenes: [scene()] }, deps({ titles: [' '], summary: '', hashtags: [] }))).rejects.toMatchObject({ code: 'ai_bad_output' })
})
