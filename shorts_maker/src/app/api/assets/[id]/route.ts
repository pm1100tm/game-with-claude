import { appDb } from '@/lib/db'
import { fileResponse } from '@/lib/files'
import { route } from '@/lib/http'
import { getAsset } from '@/lib/media/uploads'

export const GET = route(async (req, { id }) => {
  const a = getAsset(appDb(), id)
  return fileResponse(req, a.path, a.type)
})
