import { appDb } from '@/lib/db'
import { AppError, route } from '@/lib/http'
import { saveUpload } from '@/lib/media/uploads'

export const POST = route(async req => {
  if (!req.body) throw new AppError(400, 'invalid', '파일이 비어 있습니다.')
  return Response.json(await saveUpload(appDb(), req.body, new URL(req.url).searchParams.get('name') ?? 'file'), { status: 201 })
})
