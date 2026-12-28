import { appDb } from '@/lib/db'
import { route } from '@/lib/http'
import { cancelJob, getJob, retryJob } from '@/lib/jobs'

export const GET = route(async (_req, { id }) => Response.json(getJob(appDb(), id)))
export const POST = route(async (_req, { id }) => Response.json(retryJob(appDb(), id), { status: 201 }))
export const DELETE = route(async (_req, { id }) => {
  cancelJob(appDb(), id)
  return Response.json(getJob(appDb(), id))
})
