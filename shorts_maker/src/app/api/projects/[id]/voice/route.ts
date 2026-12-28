import { appDb } from '@/lib/db'
import { fileResponse } from '@/lib/files'
import { AppError, route } from '@/lib/http'
import { requireProject } from '@/lib/projects'
import { measureProject } from '@/lib/render/pipeline'
import { activeProvider, getClip } from '@/lib/voice'

/** 모든 장면의 음성을 만들고 실제 길이를 잰다. */
export const POST = route(async (_req, { id }) => {
  const { provider, scenes, fit } = await measureProject(appDb(), requireProject(appDb(), id))
  return Response.json({ provider, scenes, fit })
})

/** 장면 하나의 음성을 들려준다. */
export const GET = route(async (req, { id }) => {
  const p = requireProject(appDb(), id)
  const s = p.scenes.find(x => x.id === new URL(req.url).searchParams.get('scene'))
  if (!s) throw new AppError(404, 'not_found', '장면을 찾을 수 없습니다.')
  const clip = await getClip(appDb(), await activeProvider(), p.voice.name, s.text)
  return fileResponse(req, clip.path, 'audio/wav')
})
