import { z } from 'zod'
import { appDb } from '@/lib/db'
import { readJson, route } from '@/lib/http'
import { listJobs, startRender } from '@/lib/jobs'

export const GET = route(async (_req, { id }) => Response.json(listJobs(appDb(), id)))
export const POST = route(async (req, { id }) => {
  const { kind } = z.object({ kind: z.enum(['preview', 'export']) }).parse(await readJson(req))
  return Response.json(await startRender(appDb(), id, kind), { status: 201 })
})
