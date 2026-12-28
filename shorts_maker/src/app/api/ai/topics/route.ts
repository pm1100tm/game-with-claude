import { z } from 'zod'
import { aiDeps } from '@/lib/ai/client'
import { findTopics } from '@/lib/ai/topics'
import { appDb } from '@/lib/db'
import { categorySchema } from '@/lib/domain'
import { readJson, route } from '@/lib/http'

export const POST = route(async req => {
  const { projectId, category } = z.object({ projectId: z.string(), category: categorySchema }).parse(await readJson(req))
  return Response.json(await findTopics(category, aiDeps(appDb(), projectId)))
})
