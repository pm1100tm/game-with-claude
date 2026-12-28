import { createReadStream } from 'node:fs'
import { stat } from 'node:fs/promises'
import { Readable } from 'node:stream'
import { AppError } from './http'

/** 파일을 보낸다. 영상 탐색에 필요한 단일 구간 요청(Range)을 지원한다. */
export async function fileResponse(req: Request, file: string, type: string, downloadName?: string): Promise<Response> {
  const info = await stat(file).catch(() => null)
  if (!info) throw new AppError(404, 'not_found', '파일을 찾을 수 없습니다.')
  const { size } = info
  const headers: Record<string, string> = {
    'Content-Type': type, 'Accept-Ranges': 'bytes', 'Cache-Control': 'private, no-cache', 'X-Content-Type-Options': 'nosniff',
    ...(downloadName ? { 'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(downloadName)}` } : {}),
  }
  const m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.get('range') ?? '')
  let start = 0
  let end = size - 1
  const partial = !!m && (m[1] !== '' || m[2] !== '')
  if (partial) {
    if (m[1] === '') start = Math.max(0, size - Number(m[2]))
    else {
      start = Number(m[1])
      if (m[2] !== '') end = Math.min(end, Number(m[2]))
    }
    if (start > end) return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${size}` } })
    headers['Content-Range'] = `bytes ${start}-${end}/${size}`
  }
  headers['Content-Length'] = String(end - start + 1)
  const body = Readable.toWeb(createReadStream(file, { start, end })) as ReadableStream
  return new Response(body, { status: partial ? 206 : 200, headers })
}
