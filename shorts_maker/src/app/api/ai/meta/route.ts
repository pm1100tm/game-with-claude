import { z } from 'zod'
import { aiDeps } from '@/lib/ai/client'
import { writeMeta } from '@/lib/ai/meta'
import { appDb } from '@/lib/db'
import { AppError, readJson, route } from '@/lib/http'
import { requireProject } from '@/lib/projects'

export const POST = route(async req => {
  const { projectId } = z.object({ projectId: z.string() }).parse(await readJson(req))
  const p = requireProject(appDb(), projectId)
  if (!p.scenes.length) throw new AppError(422, 'no_scenes', '대본을 먼저 써 주세요.')
  return Response.json(await writeMeta(p, aiDeps(appDb(), projectId)))
})
