import { appDb } from '@/lib/db'
import { route } from '@/lib/http'
import { searchStock } from '@/lib/media/pexels'

export const GET = route(async req => Response.json(await searchStock(appDb(), new URL(req.url).searchParams.get('q') ?? '')))
