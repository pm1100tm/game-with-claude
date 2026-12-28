import { z } from 'zod'
import { appDb } from '@/lib/db'
import { categorySchema } from '@/lib/domain'
import { readJson, route } from '@/lib/http'
import { createProject, listProjects } from '@/lib/projects'

export const dynamic = 'force-dynamic'
export const GET = route(async () => Response.json(listProjects(appDb())))
export const POST = route(async req => {
  const input = z.object({ title: z.string().trim().min(1).max(200), category: categorySchema }).parse(await readJson(req))
  return Response.json(createProject(appDb(), input), { status: 201 })
})
