import { appDb } from '@/lib/db'
import { fileResponse } from '@/lib/files'
import { AppError, route } from '@/lib/http'
import { getJob } from '@/lib/jobs'
import { getProject } from '@/lib/projects'

export const GET = route(async (req, { id }) => {
  const job = getJob(appDb(), id)
  if (!job.output) throw new AppError(404, 'not_found', '아직 완성되지 않았습니다.')
  const download = new URL(req.url).searchParams.has('download')
  const title = getProject(appDb(), job.projectId)?.title ?? '쇼츠'
  return fileResponse(req, job.output, 'video/mp4', download ? `${title}${job.kind === 'preview' ? ' (미리보기)' : ''}.mp4` : undefined)
})
