import { existsSync, mkdtempSync, readdirSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { beforeAll, beforeEach, describe, expect, test, vi } from 'vitest'
import type { DatabaseSync } from 'node:sqlite'
import { run } from '@/lib/exec'
import { downloadStock, markStockUsed, searchStock } from '@/lib/media/pexels'
import { MAX_UPLOAD, saveUpload } from '@/lib/media/uploads'
import { composeScene } from '@/lib/render/compose'
import { resolveBase } from '@/lib/render/pipeline'
import type { StockPick } from '@/lib/domain'
import { memDb, scene } from './helpers'

const dir = mkdtempSync(path.join(tmpdir(), 'media-'))
const f = (n: string) => path.join(dir, n)
let db: DatabaseSync
beforeAll(async () => {
  process.env.DATA_DIR = dir
  await run('ffmpeg', ['-y', '-f', 'lavfi', '-i', 'testsrc2=s=1080x1920:r=30:d=1', '-pix_fmt', 'yuv420p', f('v.mp4')])
})
beforeEach(() => { db = memDb(); process.env.PEXELS_API_KEY = 'px-key' })

const file = (width: number, height: number, link: string, extra = {}) => ({ id: width, quality: 'hd', file_type: 'video/mp4', width, height, link, ...extra })
const video = (id: number, files: object[]) => ({
  id, url: `https://www.pexels.com/video/${id}/`, image: 'https://images.pexels.com/t.jpg', duration: 9,
  user: { name: '홍길동', url: 'https://www.pexels.com/@hong' }, video_files: files,
})
const V = 'https://videos.pexels.com/'
const api = (videos: object[]) => vi.fn<typeof fetch>(async () => Response.json({ videos }))
const pick = (over: Partial<StockPick> = {}): StockPick => ({
  id: 5, pageUrl: 'https://www.pexels.com/video/5/', author: 'a', authorUrl: 'https://www.pexels.com/@a',
  fileUrl: `${V}5.mp4`, thumb: 'https://images.pexels.com/t.jpg', durationSec: 1, ...over,
})

describe('스톡 검색', () => {
  test('세로 영상을 찾고 한글이면 한국어로 검색한다', async () => {
    const fetchMock = api([])
    await searchStock(db, '서울 지하철', { fetch: fetchMock })
    const [url, init] = fetchMock.mock.calls[0]
    const u = new URL(url as string)
    expect(u.origin + u.pathname).toBe('https://api.pexels.com/v1/videos/search')
    expect(Object.fromEntries(u.searchParams)).toEqual({ query: '서울 지하철', orientation: 'portrait', per_page: '9', locale: 'ko-KR' })
    expect(init!.headers).toEqual({ Authorization: 'px-key' })
    await searchStock(db, 'subway', { fetch: fetchMock })
    expect(fetchMock.mock.calls[1][0]).not.toContain('locale')
  })
  test('너비 1080 이상에서 가장 작은 mp4, 없으면 가장 큰 것', async () => {
    const out = await searchStock(db, 'x', { fetch: api([
      video(1, [file(2160, 3840, `${V}4k.mp4`), file(1080, 1920, `${V}hd.mp4`), file(540, 960, `${V}sd.mp4`)]),
      video(2, [file(540, 960, `${V}s.mp4`), file(720, 1280, `${V}m.mp4`), file(1080, 1920, `${V}x.m3u8`, { quality: 'hls' })]),
      video(3, []),
    ]) })
    expect(out.map(v => v.fileUrl)).toEqual([`${V}hd.mp4`, `${V}m.mp4`])
    expect(out[0]).toMatchObject({ id: 1, author: '홍길동', durationSec: 9, used: false })
  })
  test('같은 검색은 하루 동안 다시 요청하지 않고, 사용한 영상을 표시한다', async () => {
    const fetchMock = api([video(1, [file(1080, 1920, `${V}a.mp4`)])])
    await searchStock(db, 'cat', { fetch: fetchMock })
    markStockUsed(db, [1])
    expect((await searchStock(db, ' Cat ', { fetch: fetchMock }))[0].used).toBe(true)
    expect(fetchMock).toHaveBeenCalledTimes(1)
    db.exec('UPDATE stock_cache SET at = at - 86400001')
    await searchStock(db, 'cat', { fetch: fetchMock })
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })
  test.each([[429, 'pexels_limit'], [401, 'pexels_auth'], [500, 'pexels_failed']])('%i → %s', async (status, code) => {
    await expect(searchStock(db, 'x', { fetch: async () => new Response('', { status }) })).rejects.toMatchObject({ code })
  })
  test('키가 없으면 알려준다', async () => {
    delete process.env.PEXELS_API_KEY
    await expect(searchStock(db, 'x')).rejects.toMatchObject({ code: 'pexels_missing' })
  })
})

describe('스톡 내려받기', () => {
  test.each(['http://videos.pexels.com/a.mp4', 'https://evil.com/a.mp4', 'https://pexels.com.evil.com/a.mp4', 'https://127.0.0.1/a'])(
    '%s 는 거절한다', async fileUrl => {
      const fetchMock = vi.fn<typeof fetch>()
      await expect(downloadStock(pick({ id: 77, fileUrl }), { fetch: fetchMock })).rejects.toMatchObject({ code: 'stock_url' })
      expect(fetchMock).not.toHaveBeenCalled()
    })
  test('받은 파일은 다시 받지 않는다', async () => {
    const fetchMock = vi.fn<typeof fetch>(async () => new Response(readFileSync(f('v.mp4'))))
    const a = await downloadStock(pick({ id: 8 }), { fetch: fetchMock })
    expect(await downloadStock(pick({ id: 8 }), { fetch: fetchMock })).toBe(a)
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })
  test('영상이 아니거나 실패하면 그래픽으로 바꾸고 이유를 남긴다', async () => {
    const s = (p: StockPick | null) => scene({ text: '오늘의 소식', background: { kind: 'stock', query: 'x', pick: p } })
    const none = await resolveBase(db, s(null))
    expect(none).toMatchObject({ base: { kind: 'none' }, graphic: { layout: 'title', heading: '오늘의 소식' } })
    expect(none.warning).toBeTruthy()
    const bad = await resolveBase(db, s(pick({ id: 9 })), { fetch: async () => new Response('not a video') })
    expect(bad.graphic).not.toBeNull()
    expect(bad.warning).toBeTruthy()
    const ok = await resolveBase(db, s(pick({ id: 10 })), { fetch: async () => new Response(readFileSync(f('v.mp4'))) })
    expect(ok).toMatchObject({ base: { kind: 'video' }, graphic: null, warning: null })
  })
})

describe('내 파일', () => {
  const body = (b: Uint8Array) => new Blob([b as BlobPart]).stream()
  const uploads = () => (existsSync(f('uploads')) ? readdirSync(f('uploads')) : [])
  test('200MB를 넘으면 받는 중에 멈추고 지운다', async () => {
    const before = uploads().length
    let sent = 0
    const big = new ReadableStream<Uint8Array>({ pull(c) { sent += 8 << 20; c.enqueue(new Uint8Array(8 << 20)) } })
    await expect(saveUpload(db, big, 'big.mp4')).rejects.toMatchObject({ status: 413 })
    expect(sent).toBeLessThan(MAX_UPLOAD + (64 << 20))
    expect(uploads()).toHaveLength(before)
  })
  test('확장자만 영상인 파일은 거절한다', async () => {
    const before = uploads().length
    for (const text of ['그냥 글', '#EXTM3U\n#EXTINF:1,\n/etc/hosts\n', "ffconcat version 1.0\nfile '/etc/hosts'\n"]) {
      await expect(saveUpload(db, body(Buffer.from(text)), 'a.mp4')).rejects.toMatchObject({ status: 415 })
    }
    expect(uploads()).toHaveLength(before)
  })
  test('이름에 경로가 있어도 정해진 폴더에만 저장한다', async () => {
    const a = await saveUpload(db, body(readFileSync(f('v.mp4'))), '../../x.mp4')
    expect(a.kind).toBe('video')
    const r = await resolveBase(db, scene({ background: { kind: 'file', assetId: a.id } }))
    if (r.base.kind !== 'video') throw new Error('영상이어야 함')
    expect(path.dirname(r.base.path)).toBe(f('uploads'))
  })
  test('이미지도 받는다', async () => {
    await run('ffmpeg', ['-y', '-i', f('v.mp4'), '-frames:v', '1', f('p.jpg')])
    expect((await saveUpload(db, body(readFileSync(f('p.jpg'))), 'p.jpg')).kind).toBe('image')
  })
  test('없는 파일을 쓰는 장면은 오류다', async () => {
    await expect(resolveBase(db, scene({ background: { kind: 'file', assetId: '없음' } }))).rejects.toMatchObject({ code: 'asset_missing' })
  })
  test('회전 정보가 있는 휴대폰 영상은 똑바로 선다', async () => {
    // 화면에서는 위가 빨강, 아래가 파랑인 세로 영상을 옆으로 눕혀 저장하고 회전 정보를 붙인다.
    await run('ffmpeg', ['-y', '-f', 'lavfi', '-i', 'color=red:s=1080x960:r=30:d=1', '-f', 'lavfi', '-i', 'color=blue:s=1080x960:r=30:d=1',
      '-filter_complex', '[0][1]vstack,transpose=cclock', '-pix_fmt', 'yuv420p', f('side.mov')])
    await run('ffmpeg', ['-y', '-display_rotation', '-90', '-i', f('side.mov'), '-c', 'copy', f('phone.mov')])
    const a = await saveUpload(db, body(readFileSync(f('phone.mov'))), 'IMG_0001.MOV')
    const { base } = await resolveBase(db, scene({ background: { kind: 'file', assetId: a.id } }))
    await run('ffmpeg', ['-y', '-f', 'lavfi', '-i', 'color=black@0:s=1080x1920,format=rgba', '-frames:v', '1', f('clear.png')])
    await run('ffmpeg', ['-y', '-f', 'lavfi', '-i', 'sine=d=1', f('s.wav')])
    await composeScene({ frames: 45, wav: f('s.wav'), speed: 1, base, overlays: [{ png: f('clear.png'), frames: 45 }] }, f('r.mkv'))
    const px = async (y: number) => {
      await run('ffmpeg', ['-y', '-i', f('r.mkv'), '-vf', `format=rgb24,crop=1:1:540:${y}`, '-frames:v', '1', '-f', 'rawvideo', f('r.raw')])
      return [...readFileSync(f('r.raw'))]
    }
    expect((await px(100))[0]).toBeGreaterThan(200)
    expect((await px(1800))[2]).toBeGreaterThan(200)
  })
})
