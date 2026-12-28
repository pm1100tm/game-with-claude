import { totalUsage } from '@/lib/ai/client'
import { appDb } from '@/lib/db'
import { route } from '@/lib/http'

export const GET = route(async (_req, { id }) => Response.json(totalUsage(appDb(), id)))
