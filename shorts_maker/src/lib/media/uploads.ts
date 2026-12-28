import { randomUUID } from 'node:crypto'
import { createWriteStream } from 'node:fs'
import { rename, rm } from 'node:fs/promises'
import path from 'node:path'
import { Readable, Transform } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import type { DatabaseSync } from 'node:sqlite'
import { dataPath } from '../db'
import { probe } from '../exec'
import { AppError } from '../http'

export const MAX_UPLOAD = 200 * 1024 * 1024
export type Asset = { id: string; kind: 'image' | 'video'; path: string; name: string; type: string }

// 재생 목록처럼 다른 파일을 가리키는 형식은 열지 않는다.
const FORMATS = 'mov,mp4,m4a,3gp,3g2,mj2,png_pipe,jpeg_pipe,webp_pipe'
const IMAGE = { png: 'image/png', mjpeg: 'image/jpeg', webp: 'image/webp' } as Record<string, string>
const EXT = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'video/mp4': 'mp4', 'video/quicktime': 'mov' } as Record<string, string>

export async function saveUpload(db: DatabaseSync, body: ReadableStream<Uint8Array>, name: string): Promise<{ id: string; kind: Asset['kind'] }> {
  const id = randomUUID()
  const tmp = dataPath('uploads', `${id}.part`)
  let size = 0
  const limit = new Transform({
    transform(chunk, _enc, cb) {
      size += chunk.length
      cb(size > MAX_UPLOAD ? new AppError(413, 'too_big', '파일은 200MB까지 올릴 수 있습니다.') : null, chunk)
    },
  })
  try {
    await pipeline(Readable.fromWeb(body as never), limit, createWriteStream(tmp))
    const bad = () => new AppError(415, 'bad_file', 'JPG·PNG·WebP 이미지나 MP4·MOV 영상만 쓸 수 있습니다.')
    const p = await probe(tmp, FORMATS).catch(() => { throw bad() })
    const image = p.format.endsWith('_pipe') ? IMAGE[p.videoCodec ?? ''] : undefined
    const isVideo = p.format.startsWith('mov') && p.hasVideo && p.durationSec >= 0.1
    if (!image && !isVideo) throw bad()
    const type = image ?? (/\.mov$/i.test(name) ? 'video/quicktime' : 'video/mp4')
    const file = dataPath('uploads', `${id}.${EXT[type]}`)
    await rename(tmp, file)
    const kind = image ? 'image' : 'video'
    db.prepare('INSERT INTO assets VALUES(?,?,?,?,?)').run(id, kind, file, path.basename(name).slice(0, 200), new Date().toISOString())
    return { id, kind }
  } finally {
    await rm(tmp, { force: true })
  }
}

export function getAsset(db: DatabaseSync, id: string): Asset {
  const r = db.prepare('SELECT * FROM assets WHERE id=?').get(id)
  if (!r) throw new AppError(404, 'asset_missing', '올린 파일을 찾을 수 없습니다. 다시 올려 주세요.')
  const file = r.path as string
  const type = Object.keys(EXT).find(t => file.endsWith(`.${EXT[t]}`))!
  return { id, kind: r.kind as Asset['kind'], path: file, name: r.name as string, type }
}
