import { z } from 'zod'
import { aiDeps } from '@/lib/ai/client'
import { suggestQueries } from '@/lib/ai/script'
import { appDb } from '@/lib/db'
import { readJson, route } from '@/lib/http'

const body = z.object({ projectId: z.string(), texts: z.array(z.string().min(1).max(20_000)).min(1).max(10) })
export const POST = route(async req => {
  const { projectId, texts } = body.parse(await readJson(req))
  return Response.json({ queries: await suggestQueries(texts, aiDeps(appDb(), projectId)) })
})
