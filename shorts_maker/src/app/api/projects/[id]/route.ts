import { sweepFiles } from '@/lib/cleanup'
import { appDb } from '@/lib/db'
import { projectSchema } from '@/lib/domain'
import { deleteJobFiles } from '@/lib/jobs'
import { AppError, readJson, route } from '@/lib/http'
import { deleteProject, getProject, requireProject, saveProject } from '@/lib/projects'

export const GET = route(async (_req, { id }) => Response.json(requireProject(appDb(), id)))
export const PUT = route(async (req, { id }) => {
  const next = projectSchema.parse(await readJson(req))
  if (next.id !== id) throw new AppError(400, 'invalid', '프로젝트 번호가 맞지 않습니다.')
  return Response.json(saveProject(appDb(), next))
})
export const DELETE = route(async (_req, { id }) => {
  const project = getProject(appDb(), id)
  await deleteJobFiles(appDb(), id)
  deleteProject(appDb(), id)
  await sweepFiles(appDb(), project ?? undefined)
  return new Response(null, { status: 204 })
})
