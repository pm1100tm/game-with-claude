import { z } from 'zod'
import { aiDeps } from '@/lib/ai/client'
import { shorten } from '@/lib/ai/script'
import { appDb } from '@/lib/db'
import { readJson, route } from '@/lib/http'

const body = z.object({
  projectId: z.string(), texts: z.array(z.string().min(1).max(20_000)).min(1).max(10), cutChars: z.number().int().min(1).max(20_000),
})
/** 줄인 문장을 제안만 한다. 적용은 사용자가 비교한 뒤 화면에서 저장한다. */
export const POST = route(async req => {
  const { projectId, texts, cutChars } = body.parse(await readJson(req))
  return Response.json({ texts: await shorten(texts, cutChars, aiDeps(appDb(), projectId)) })
})
