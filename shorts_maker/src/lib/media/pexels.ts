import { randomUUID } from 'node:crypto'
import { createWriteStream, existsSync } from 'node:fs'
import { rename, rm } from 'node:fs/promises'
import { Readable } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import type { DatabaseSync } from 'node:sqlite'
import { dataPath } from '../db'
import type { StockPick } from '../domain'
import { probe } from '../exec'
import { AppError } from '../http'

type Deps = { fetch?: typeof fetch }
type ApiVideo = {
  id: number; url: string; image: string; duration: number; user: { name: string; url: string }
  video_files: { quality: string | null; file_type: string; width: number | null; height: number | null; link: string }[]
}
const DAY = 86_400_000

function toPick(v: ApiVideo): StockPick | null {
  const files = v.video_files
    .filter(f => f.file_type === 'video/mp4' && f.quality !== 'hls' && f.width && f.height && f.height > f.width && isPexels(f.link))
    .sort((a, b) => a.width! - b.width!)
  const best = files.find(f => f.width! >= 1080) ?? files.at(-1)
  if (!best) return null
  return { id: v.id, pageUrl: v.url, author: v.user.name, authorUrl: v.user.url, fileUrl: best.link, thumb: v.image, durationSec: v.duration }
}

export async function searchStock(db: DatabaseSync, query: string, deps: Deps = {}): Promise<(StockPick & { used: boolean })[]> {
  const q = query.trim().toLowerCase()
  if (!q) throw new AppError(400, 'invalid', '검색어를 입력하세요.')
  const cached = db.prepare('SELECT json FROM stock_cache WHERE key=? AND at>?').get(q, Date.now() - DAY)
  let picks: StockPick[]
  if (cached) picks = JSON.parse(cached.json as string)
  else {
    const key = process.env.PEXELS_API_KEY
    if (!key) throw new AppError(409, 'pexels_missing', 'Pexels 키가 없습니다. 그래픽이나 내 파일을 쓰거나 README를 보고 키를 넣으세요.')
    const params = new URLSearchParams({ query: q, orientation: 'portrait', per_page: '9' })
    if (/[가-힣]/.test(q)) params.set('locale', 'ko-KR')
    const res = await (deps.fetch ?? fetch)(`https://api.pexels.com/v1/videos/search?${params}`, {
      headers: { Authorization: key }, signal: AbortSignal.timeout(20_000),
    }).catch(() => { throw new AppError(502, 'pexels_failed', 'Pexels에 연결할 수 없습니다. 인터넷 연결을 확인하세요.') })
    if (res.status === 429) throw new AppError(502, 'pexels_limit', 'Pexels 사용 한도를 넘었습니다. 한 시간 뒤 다시 시도하거나 그래픽을 쓰세요.')
    if (res.status === 401 || res.status === 403) throw new AppError(502, 'pexels_auth', 'Pexels 키가 올바르지 않습니다.')
    if (!res.ok) throw new AppError(502, 'pexels_failed', `Pexels 검색에 실패했습니다(${res.status}).`)
    const { videos } = (await res.json()) as { videos: ApiVideo[] }
    picks = videos.map(toPick).filter(p => p !== null)
    db.prepare('INSERT OR REPLACE INTO stock_cache VALUES(?,?,?)').run(q, JSON.stringify(picks), Date.now())
  }
  const used = db.prepare('SELECT 1 FROM stock_used WHERE id=?')
  return picks.map(p => ({ ...p, used: !!used.get(p.id) }))
}

export function markStockUsed(db: DatabaseSync, ids: number[]): void {
  const st = db.prepare('INSERT OR IGNORE INTO stock_used VALUES(?)')
  for (const id of ids) st.run(id)
}

function isPexels(url: string): boolean {
  if (!URL.canParse(url)) return false
  const u = new URL(url)
  return u.protocol === 'https:' && (u.hostname === 'pexels.com' || u.hostname.endsWith('.pexels.com'))
}

export async function downloadStock(pick: StockPick, deps: Deps = {}, signal?: AbortSignal): Promise<string> {
  const file = dataPath('stock', `${pick.id}.mp4`)
  if (existsSync(file)) return file
  const refuse = () => new AppError(400, 'stock_url', 'Pexels가 아닌 주소의 영상은 받을 수 없습니다.')
  if (!isPexels(pick.fileUrl)) throw refuse()
  const timeout = AbortSignal.timeout(180_000)
  const res = await (deps.fetch ?? fetch)(pick.fileUrl, { signal: signal ? AbortSignal.any([signal, timeout]) : timeout })
  if (res.url && !isPexels(res.url)) throw refuse()
  if (!res.ok || !res.body) throw new AppError(502, 'stock_failed', `스톡 영상을 받지 못했습니다(${res.status}).`)
  const tmp = dataPath('stock', `${randomUUID()}.part`)
  try {
    await pipeline(Readable.fromWeb(res.body as never), createWriteStream(tmp))
    if (!(await probe(tmp)).hasVideo) throw new AppError(502, 'stock_failed', '받은 파일이 영상이 아닙니다.')
    await rename(tmp, file)
    return file
  } finally {
    await rm(tmp, { force: true })
  }
}
