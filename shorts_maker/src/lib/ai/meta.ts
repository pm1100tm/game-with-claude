import { z } from 'zod'
import { CATEGORY_LABEL, type Meta, type Project } from '../domain'
import { AppError } from '../http'
import { structured, type AiDeps } from './client'

const schema = z.object({ titles: z.array(z.string()), summary: z.string(), hashtags: z.array(z.string()) })
const clean = (s: string, n: number) => [...s.replace(/[<>]/g, '').replace(/\s+/g, ' ').trim()].slice(0, n).join('').trim()

export async function writeMeta(p: Project, deps: AiDeps): Promise<Meta> {
  const out = await structured(schema,
    '유튜브 쇼츠의 제목과 설명을 쓴다. 대본에 있는 내용만 쓴다. 사실을 과장하거나 결론을 속이는 낚시 제목, 특정 정당·후보 편들기, 실존 인물 조롱은 쓰지 않는다.',
    `카테고리: ${CATEGORY_LABEL[p.category]}\n대본:\n${p.scenes.map(s => s.text).join('\n')}\n\ntitles: 서로 다른 제목 3개, 각 40자 이내. summary: 설명란 첫 줄에 쓸 1~2문장. hashtags: 띄어쓰기와 # 없이 3~5개.`, deps)
  const titles = out.titles.map(t => clean(t, 100)).filter(Boolean).slice(0, 3)
  if (!titles.length) throw new AppError(502, 'ai_bad_output', '제목을 만들지 못했습니다. 다시 시도하세요.')
  const hashtags = [...new Set(out.hashtags.map(h => h.replace(/[#\s<>,]/g, '')).filter(Boolean))].map(h => h.slice(0, 50)).slice(0, 10)
  return { titles, summary: clean(out.summary, 500), hashtags }
}
