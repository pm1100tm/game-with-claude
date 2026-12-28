import { z } from 'zod'
import { aiDeps } from '@/lib/ai/client'
import { writeScript } from '@/lib/ai/script'
import { appDb } from '@/lib/db'
import { categorySchema, sourceSchema, targetSchema } from '@/lib/domain'
import { readJson, route } from '@/lib/http'

const body = z.object({
  projectId: z.string(), category: categorySchema, topic: z.string().trim().min(1).max(500),
  sources: z.array(sourceSchema).max(30), targetSec: targetSchema,
})
export const POST = route(async req => {
  const { projectId, ...input } = body.parse(await readJson(req))
  return Response.json(await writeScript(input, aiDeps(appDb(), projectId)))
})
