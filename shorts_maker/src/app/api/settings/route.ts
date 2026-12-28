import { z } from 'zod'
import { appDb } from '@/lib/db'
import { readJson, route } from '@/lib/http'
import { getChannelName, setChannelName } from '@/lib/settings'

export const dynamic = 'force-dynamic'
export const GET = route(async () => Response.json({ channelName: getChannelName(appDb()) }))
export const PUT = route(async req => {
  const { channelName } = z.object({ channelName: z.string().trim().max(30) }).parse(await readJson(req))
  setChannelName(appDb(), channelName)
  return Response.json({ channelName })
})
