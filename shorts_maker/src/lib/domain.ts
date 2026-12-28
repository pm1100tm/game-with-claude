import { z } from 'zod'

// 브라우저와 서버가 함께 쓴다. node 모듈을 import하지 않는다.

export const CATEGORIES = ['issue', 'current', 'politics', 'humor', 'sports', 'etc'] as const
export const CATEGORY_LABEL: Record<Category, string> = {
  issue: '오늘의 이슈', current: '시사', politics: '정치', humor: '유머', sports: '스포츠', etc: '기타',
}
export const MAX_SCENES = 10
export const MIN_SEC = 15
export const MAX_SEC = 30

const httpUrl = z.string().max(2000).refine(u => /^https?:\/\//i.test(u) && URL.canParse(u), 'http(s) 주소만 쓸 수 있습니다')

export const sourceSchema = z.object({
  id: z.string().min(1), title: z.string().max(500), url: httpUrl, date: z.string().nullable(),
})
export const stockPickSchema = z.object({
  id: z.number().int(), pageUrl: httpUrl, author: z.string(), authorUrl: httpUrl,
  fileUrl: httpUrl, thumb: httpUrl, durationSec: z.number(),
})
export const graphicSchema = z.discriminatedUnion('layout', [
  z.object({ layout: z.literal('title'), heading: z.string().max(200) }),
  z.object({ layout: z.literal('number'), value: z.string().max(40), label: z.string().max(200) }),
  z.object({ layout: z.literal('quote'), quote: z.string().max(300), by: z.string().max(100) }),
  z.object({ layout: z.literal('list'), items: z.array(z.string().max(100)).min(1).max(4) }),
])
export const backgroundSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('stock'), query: z.string().max(200), pick: stockPickSchema.nullable() }),
  z.object({ kind: z.literal('graphic'), graphic: graphicSchema }),
  z.object({ kind: z.literal('file'), assetId: z.string().min(1) }),
])
export const sceneSchema = z.object({
  id: z.string().min(1), text: z.string().max(20_000), origin: z.enum(['ai', 'user']),
  factual: z.boolean().optional(), // 조사한 사실로 쓴 AI 문장. 카테고리를 바꿔도 사실 확인이 남는다.
  background: backgroundSchema, emphasis: z.array(z.string().max(100)).max(10), sourceIds: z.array(z.string()),
})
export const styleSchema = z.object({
  caption: z.enum(['bold', 'box', 'outline', 'highlight']),
  accent: z.string().regex(/^#[0-9a-fA-F]{6}$/), showChannel: z.boolean(),
})
export const metaSchema = z.object({
  titles: z.array(z.string().max(200)).max(5), summary: z.string().max(2000), hashtags: z.array(z.string().max(60)).max(15),
})
export const categorySchema = z.enum(CATEGORIES)
export const targetSchema = z.union([z.literal(15), z.literal(20), z.literal(25), z.literal(30)])
export const projectSchema = z.object({
  id: z.string().min(1), revision: z.number().int(), title: z.string().max(200),
  category: categorySchema, targetSec: targetSchema,
  scenes: z.array(sceneSchema).max(MAX_SCENES), sources: z.array(sourceSchema).max(50), style: styleSchema,
  voice: z.object({ name: z.string().regex(/^[A-Za-z]+$/), speed: z.number().min(0.9).max(1.25) }),
  factCheck: z.string().nullable(), meta: metaSchema, createdAt: z.string(), updatedAt: z.string(),
})

export type Category = z.infer<typeof categorySchema>
export type Source = z.infer<typeof sourceSchema>
export type StockPick = z.infer<typeof stockPickSchema>
export type Graphic = z.infer<typeof graphicSchema>
export type Background = z.infer<typeof backgroundSchema>
export type Scene = z.infer<typeof sceneSchema>
export type Style = z.infer<typeof styleSchema>
export type Meta = z.infer<typeof metaSchema>
export type Project = z.infer<typeof projectSchema>

/** 사실 확인 당시의 내레이션과 출처. 하나라도 달라지면 확인이 풀린다. */
export function narrationHash(p: Project): string {
  return JSON.stringify([p.scenes.map(s => s.text), p.sources.map(s => [s.title, s.url])])
}
/** Pexels 약관은 정치적 맥락의 사용을 금지한다(5조, 2026-10-20판). */
export const stockAllowed = (c: Category) => c !== 'politics'

export function needsFactCheck(p: Project): boolean {
  return p.scenes.some(s => s.origin === 'ai' && (p.category !== 'humor' || s.factual))
}
export function canExport(p: Project): boolean {
  return !needsFactCheck(p) || p.factCheck === narrationHash(p)
}
