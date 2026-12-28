import { z } from 'zod'
import { CATEGORY_LABEL, type Category, type Source } from '../domain'
import { research, sourceBlock, structured, today, type AiDeps } from './client'

export type Topic = { title: string; summary: string; sources: Source[] }
const schema = z.object({ topics: z.array(z.object({ title: z.string(), summary: z.string(), sourceIds: z.array(z.string()) })) })
const WANT = 5

export async function findTopics(category: Category, deps: AiDeps): Promise<{ topics: Topic[]; shortage: boolean }> {
  const system = `당신은 한국 유튜브 쇼츠 기획자다. 15~30초 안에 설명할 수 있고 첫 문장이 궁금증을 부르는 소재를 고른다. title은 25자 이내, summary는 한 문장이다. 특정 정당이나 후보를 편드는 소재, 실존 인물을 조롱하는 소재는 고르지 않는다.`
  if (category === 'humor') {
    const { topics } = await structured(schema, system,
      `오늘은 ${today()}이다. 한국인이 공감할 일상 상황극·말장난·공감 유머 소재 ${WANT}개를 서로 다르게 제안하라. 실존 인물은 쓰지 않는다. sourceIds는 빈 배열로 둔다.`, deps)
    const out = topics.slice(0, WANT).map(t => ({ title: t.title, summary: t.summary, sources: [] }))
    return { topics: out, shortage: out.length < WANT }
  }
  const what = category === 'etc' ? '한국에서 화제인 흥미로운 소식' : `한국의 ${CATEGORY_LABEL[category]} 소식`
  const found = await research(`오늘은 ${today()}이다. 최근 이틀 안에 보도된 ${what} 중 관심이 큰 서로 다른 사안 ${WANT + 1}개를 찾아, 각각 무슨 일인지 두세 문장으로 정리하라.`, deps)
  if (!found.sources.length) return { topics: [], shortage: true }
  const { topics } = await structured(schema, system,
    `${sourceBlock(found)}\n\n위 자료에 있는 사안만으로 소재 ${WANT}개를 만들어라. 각 소재의 sourceIds에는 근거가 된 자료 번호(s1 형식)를 적는다. 근거가 부족하면 개수를 줄인다.`, deps)
  const out = topics
    .map(t => ({ title: t.title, summary: t.summary, sources: found.sources.filter(s => t.sourceIds.includes(s.id)) }))
    .filter(t => t.sources.length > 0).slice(0, WANT)
  return { topics: out, shortage: out.length < WANT }
}
