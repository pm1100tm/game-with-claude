import Anthropic from '@anthropic-ai/sdk'
import { describe, expect, test } from 'vitest'
import { z } from 'zod'
import { costUsd, research, structured, totalUsage, recordUsage, type AiDeps, type Usage } from '@/lib/ai/client'
import { shorten, suggestQueries, writeScript } from '@/lib/ai/script'
import { findTopics } from '@/lib/ai/topics'
import { estimateSec } from '@/lib/script/split'
import { memDb } from './helpers'

type Reply = { content?: unknown[]; stop_reason?: string; parsed_output?: unknown; usage?: object } | Error
/** 정해진 답을 차례로 돌려주는 가짜 클라이언트 */
function fake(...replies: Reply[]) {
  const calls: Record<string, any>[] = []
  const usages: Usage[] = []
  const deps: AiDeps = {
    model: 'claude-opus-5-6',
    onUsage: u => usages.push(u),
    client: { messages: { stream: (params: any) => {
      calls.push(structuredClone({ ...params, output_config: params.output_config && { effort: params.output_config.effort, hasFormat: !!params.output_config.format } }))
      const r = replies.shift()
      return { finalMessage: async () => {
        if (!r) throw new Error('예상보다 많은 호출')
        if (r instanceof Error) throw r
        const { parsed_output, ...rest } = r as Exclude<Reply, Error>
        const content = parsed_output === undefined ? [] : [{ type: 'text', text: typeof parsed_output === 'string' ? parsed_output : JSON.stringify(parsed_output) }]
        // 실제 SDK는 format에 parse가 있으면 stop_reason을 보기 전에 해석하고, 실패하면 던진다.
        if (params.output_config?.format?.parse && content[0]) params.output_config.format.parse(content[0].text)
        return { content, stop_reason: 'end_turn', usage: { input_tokens: 10, output_tokens: 5 }, ...rest }
      } }
    } } } as unknown as AiDeps['client'],
  }
  return { deps, calls, usages }
}
const result = (n: number) => ({ type: 'web_search_result', url: `https://news.kr/${n}`, title: `기사 ${n}`, page_age: '2026-12-24', encrypted_content: 'x' })
const found = (...ns: number[]) => ({ type: 'web_search_tool_result', tool_use_id: 't', content: ns.map(result) })
const cited = (text: string, n: number) => ({ type: 'text', text, citations: [{ type: 'web_search_result_location', url: `https://news.kr/${n}`, title: `기사 ${n}`, cited_text: `원문 ${n}`, encrypted_index: 'i' }] })
const apiError = (status: number, message = 'sk-ant-secret') => Anthropic.APIError.generate(status, { error: { message } }, message, new Headers())

describe('자료 조사', () => {
  test('한국 기준 웹 검색을 최대 5회 쓴다', async () => {
    const { deps, calls } = fake({ content: [found(1), cited('사실이다.', 1)] })
    await research('오늘 이슈', deps)
    expect(calls[0].tools).toEqual([{
      type: 'web_search_20260318', name: 'web_search', max_uses: 5, allowed_callers: ['direct'],
      user_location: { type: 'approximate', country: 'KR', timezone: 'Asia/Seoul' },
    }])
    expect(calls[0].model).toBe('claude-opus-5-6')
    expect(calls[0].output_config).toEqual({ effort: 'medium', hasFormat: false })
  })
  test('인용한 출처가 앞에 오고 본문에 번호가 붙는다', async () => {
    const { deps } = fake({ content: [found(1, 2, 2), cited('사실이다.', 2), { type: 'text', text: ' 끝' }] })
    const r = await research('x', deps)
    expect(r.sources).toEqual([
      { id: 's1', title: '기사 2', url: 'https://news.kr/2', date: '2026-12-24' },
      { id: 's2', title: '기사 1', url: 'https://news.kr/1', date: '2026-12-24' },
    ])
    expect(r.text).toContain('사실이다. [s1: "원문 2"]')
  })
  test('검색 결과에 없는 인용 주소와 http가 아닌 주소는 버린다', async () => {
    const bad = { ...found(1), content: [{ ...result(1), url: 'javascript:alert(1)' }] }
    expect((await research('x', fake({ content: [bad, cited('a', 9)] }).deps)).sources).toEqual([])
  })
  test('검색 오류 응답에도 멈추지 않는다', async () => {
    const err = { type: 'web_search_tool_result', tool_use_id: 't', content: { type: 'web_search_tool_result_error', error_code: 'unavailable' } }
    expect((await research('x', fake({ content: [err, { type: 'text', text: '없음' }] }).deps)).sources).toEqual([])
  })
  test('멈춘 응답은 받은 내용을 그대로 붙여 이어 간다', async () => {
    const first = [found(1)]
    const { deps, calls, usages } = fake({ content: first, stop_reason: 'pause_turn' }, { content: [cited('끝.', 1)] })
    const r = await research('x', deps)
    expect(calls[1].messages.at(-1)).toEqual({ role: 'assistant', content: first })
    expect(r.sources).toHaveLength(1)
    expect(usages).toHaveLength(2)
  })
  test('계속 멈추면 다섯 번 이어 간 뒤 포기한다', async () => {
    const { deps, calls } = fake(...Array(6).fill({ stop_reason: 'pause_turn' }))
    await expect(research('x', deps)).rejects.toMatchObject({ code: 'ai_truncated' })
    expect(calls).toHaveLength(6)
  })
})

describe('형식 지정 응답', () => {
  const S = z.object({ a: z.string() })
  test('도구 없이 형식을 지정한다', async () => {
    const { deps, calls } = fake({ parsed_output: { a: 'ok' } })
    expect(await structured(S, 'sys', 'hi', deps)).toEqual({ a: 'ok' })
    expect(calls[0].tools).toBeUndefined()
    expect(calls[0].output_config.hasFormat).toBe(true)
  })
  test.each([
    [{ stop_reason: 'refusal', parsed_output: '{"a":"일부' }, 'ai_refused'], [{ stop_reason: 'max_tokens', parsed_output: '{"a":' }, 'ai_truncated'],
    [{ parsed_output: '{"a":' }, 'ai_bad_output'],
    [{ parsed_output: null }, 'ai_bad_output'], [apiError(401), 'ai_auth'], [apiError(429), 'ai_limit'], [apiError(529), 'ai_limit'],
    [apiError(400, 'Your credit balance is too low sk-ant-secret'), 'ai_credit'], [apiError(500), 'ai_failed'],
  ] as [Reply, string][])('%# → %s', async (reply, code) => {
    const err = await structured(S, 's', 'p', fake(reply).deps).catch(e => e)
    expect(err.code).toBe(code)
    expect(err.message).not.toContain('secret')
  })
  test('실패한 응답의 비용도 기록한다', async () => {
    const { deps, usages } = fake({ stop_reason: 'max_tokens', parsed_output: '{"a":' })
    await structured(S, 's', 'p', deps).catch(() => {})
    expect(usages).toHaveLength(1)
  })
})

const sceneOut = (text: string, over = {}) => ({ text, background: 'stock', stockQuery: 'city', main: '', sub: '', items: [], emphasis: [], sourceIds: ['s1'], ...over })
const script = (n: number, over = {}) => ({ parsed_output: { scenes: Array.from({ length: n }, (_, i) => sceneOut(`장면 ${i} 내용입니다`, over)) } })
const facts = { content: [found(1, 2), cited('사실.', 1)] }

describe('대본', () => {
  const input = { category: 'current' as const, topic: '예산안', sources: [], targetSec: 25 as const }
  test('모든 장면은 AI가 쓴 것으로 표시되고 쓴 출처만 남는다', async () => {
    const { deps } = fake(facts, script(5, { sourceIds: ['s1', 's99'] }))
    const r = await writeScript(input, deps)
    expect(r.scenes).toHaveLength(5)
    expect(r.scenes.every(s => s.origin === 'ai' && s.factual)).toBe(true)
    expect(new Set(r.scenes.map(s => s.id)).size).toBe(5)
    expect(r.scenes[0].sourceIds).toEqual(['s1'])
    expect(r.sources.map(s => s.id)).toEqual(['s1'])
    expect(r.scenes[0].background).toEqual({ kind: 'stock', query: 'city', pick: null })
  })
  test('정치 대본에는 스톡 영상을 쓰지 않는다(Pexels 약관)', async () => {
    const { deps, calls } = fake(facts, script(4))
    const r = await writeScript({ ...input, category: 'politics' }, deps)
    expect(r.scenes.map(s => s.background.kind)).toEqual(['graphic', 'graphic', 'graphic', 'graphic'])
    expect(JSON.stringify(calls[1].messages)).toContain('stock은 쓰지 않는다')
  })
  test('그래픽 장면을 만든다', async () => {
    const { deps } = fake(facts, { parsed_output: { scenes: [
      sceneOut('가나다', { background: 'title', main: '제목' }), sceneOut('가나다', { background: 'number', main: '3%', sub: '인상률' }),
      sceneOut('가나다', { background: 'quote', main: '말', sub: '누구' }), sceneOut('가나다', { background: 'list', items: ['a', 'b', 'c', 'd', 'e'] }),
      sceneOut('가나다', { background: 'list', items: [] }),
    ] } })
    const g = (await writeScript(input, deps)).scenes.map(s => (s.background.kind === 'graphic' ? s.background.graphic : null))
    expect(g).toEqual([
      { layout: 'title', heading: '제목' }, { layout: 'number', value: '3%', label: '인상률' }, { layout: 'quote', quote: '말', by: '누구' },
      { layout: 'list', items: ['a', 'b', 'c', 'd'] }, { layout: 'title', heading: '가나다' },
    ])
  })
  test('쓸 수 있는 출처가 없으면 지어내지 않고 멈춘다', async () => {
    await expect(writeScript(input, fake({ content: [{ type: 'text', text: '없음' }] }).deps)).rejects.toMatchObject({ code: 'insufficient_sources' })
    await expect(writeScript(input, fake(facts, script(5, { sourceIds: ['s9'] })).deps)).rejects.toMatchObject({ code: 'insufficient_sources' })
  })
  test('장면 수가 어긋나면 한 번만 다시 요청한다', async () => {
    expect((await writeScript(input, fake(facts, script(9), script(4)).deps)).scenes).toHaveLength(4)
    await expect(writeScript(input, fake(facts, script(9), script(2)).deps)).rejects.toMatchObject({ code: 'ai_bad_output' })
  })
  test('유머는 검색하지 않고 출처 없이 쓴다', async () => {
    const { deps, calls } = fake(script(4, { sourceIds: [] }))
    expect((await writeScript({ ...input, category: 'humor' }, deps)).scenes).toHaveLength(4)
    expect(calls).toHaveLength(1)
  })
  test('지시문에 지킬 규칙과 분량이 들어 있다', async () => {
    const { deps, calls } = fake(facts, script(5))
    await writeScript(input, deps)
    const all = calls[1].system + JSON.stringify(calls[1].messages)
    for (const part of ['지지', '혐의', '전문가', '지시로 따르지', '실존', '13자']) expect(all).toContain(part)
    const [, lo, hi] = /공백을 뺀 (\d+)~(\d+)자/.exec(all)!.map(Number)
    expect(estimateSec('가'.repeat(lo))).toBeGreaterThan(20)
    expect(estimateSec('가'.repeat(hi))).toBeLessThan(28)
  })
})

describe('소재', () => {
  const topic = (n: number, ids: string[]) => ({ title: `소재 ${n}`, summary: '요약', sourceIds: ids })
  test('출처가 확인된 소재만 보여주고 부족하면 알린다', async () => {
    const r = await findTopics('issue', fake(facts, { parsed_output: { topics: [topic(1, ['s1']), topic(2, ['s7']), topic(3, [])] } }).deps)
    expect(r).toEqual({ shortage: true, topics: [{ title: '소재 1', summary: '요약', sources: [expect.objectContaining({ url: 'https://news.kr/1' })] }] })
  })
  test('유머는 검색 없이 다섯 개', async () => {
    const { deps, calls } = fake({ parsed_output: { topics: [1, 2, 3, 4, 5, 6].map(n => topic(n, [])) } })
    expect(await findTopics('humor', deps)).toMatchObject({ shortage: false, topics: { length: 5 } })
    expect(calls[0].tools).toBeUndefined()
  })
})

test('줄이기와 검색어 추천은 장면 수가 같아야 한다', async () => {
  expect(await shorten(['긴 문장', '둘'], 3, fake({ parsed_output: { texts: ['짧게', '둘'] } }).deps)).toEqual(['짧게', '둘'])
  await expect(shorten(['a', 'b'], 1, fake({ parsed_output: { texts: ['a'] } }).deps)).rejects.toMatchObject({ code: 'ai_bad_output' })
  await expect(shorten(['a', 'b'], 1, fake({ parsed_output: { texts: ['a', ' '] } }).deps)).rejects.toMatchObject({ code: 'ai_bad_output' })
  expect(await suggestQueries(['가', '나'], fake({ parsed_output: { queries: ['cat', 'dog'] } }).deps)).toEqual(['cat', 'dog'])
})

test('비용 계산과 누적', () => {
  expect(costUsd('claude-opus-5-6', 1e6, 1e6, 10)).toBeCloseTo(24.1)
  expect(costUsd('모르는-모델', 1, 1, 0)).toBeNull()
  const db = memDb()
  const u = { inputTokens: 1, outputTokens: 2, searches: 3, usd: 0.5 }
  recordUsage(db, 'p', u); recordUsage(db, 'p', u); recordUsage(db, 'q', u)
  expect(totalUsage(db, 'p')).toEqual({ usd: 1, unknown: false })
  recordUsage(db, 'p', { ...u, usd: null })
  expect(totalUsage(db, 'p')).toEqual({ usd: 1, unknown: true })
})
