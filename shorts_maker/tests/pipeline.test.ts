import { existsSync, mkdtempSync, readdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { beforeAll, beforeEach, describe, expect, test, vi } from 'vitest'
import type { DatabaseSync } from 'node:sqlite'
import { appDb } from '@/lib/db'
import type { Project, Scene } from '@/lib/domain'
import { cancelJob, enqueue, getJob, recoverJobs, retryJob, startRender, waitForIdle } from '@/lib/jobs'
import { createProject, getProject, saveProject } from '@/lib/projects'
import { verifyOutput } from '@/lib/render/compose'
import { measureProject, renderProject, type RenderDeps } from '@/lib/render/pipeline'
import type { FrameInput } from '@/lib/render/frame'
import type { VoiceProvider } from '@/lib/voice'
import { POST as renderRoute } from '@/app/api/projects/[id]/render/route'
import { GET as fileRoute } from '@/app/api/jobs/[id]/file/route'
import { memDb, scene } from './helpers'

const dir = mkdtempSync(path.join(tmpdir(), 'pipe-'))
beforeAll(() => { process.env.DATA_DIR = dir; process.env.GOOGLE_TTS_DISABLED = '1' })

const LONG = '오늘 아침 출근길 지하철이 멈추면서 많은 시민들이 큰 불편을 겪었습니다.'
const four = (): Scene[] => [
  scene({ text: LONG, background: { kind: 'graphic', graphic: { layout: 'title', heading: '지하철이 멈췄다' } } }),
  scene({ text: LONG, background: { kind: 'graphic', graphic: { layout: 'number', value: '40분', label: '평균 지연 시간' } }, emphasis: ['지하철'] }),
  scene({ text: LONG, background: { kind: 'graphic', graphic: { layout: 'quote', quote: '깊이 사과드립니다', by: '입장문' } } }),
  scene({ text: LONG, background: { kind: 'graphic', graphic: { layout: 'list', items: ['신호 장애', '40분 지연'] } } }),
]
let db: DatabaseSync
beforeEach(() => { db = memDb() })
const project = (scenes: Scene[] = four(), over: Partial<Project> = {}, d = db) =>
  saveProject(d, { ...createProject(d, { title: 't', category: 'current' }), scenes, ...over })

/** 그림과 음성을 빠르게 대신하는 가짜. 합성은 실제로 한다. */
function fakes(opts: { onPaint?: (f: FrameInput) => void; synth?: VoiceProvider['synth'] } = {}): RenderDeps {
  return {
    provider: async () => ({
      id: 'google', commercial: true,
      synth: opts.synth ?? (async (_t, _v, out) => {
        const { run } = await import('@/lib/exec')
        await run('ffmpeg', ['-y', '-f', 'lavfi', '-i', 'sine=d=4:r=24000', out])
      }),
    }),
    openPainter: async () => {
      const { run } = await import('@/lib/exec')
      const blank = path.join(mkdtempSync(path.join(tmpdir(), 'blank-')), 'b.png')
      await run('ffmpeg', ['-y', '-f', 'lavfi', '-i', 'color=gray:s=1080x1920,format=rgba', '-frames:v', '1', blank])
      const { copyFile } = await import('node:fs/promises')
      return { paint: async (f, out) => { opts.onPaint?.(f); await copyFile(blank, out) }, close: async () => {} }
    },
  }
}

test('키 없이 직접 쓴 대본으로 미리보기가 완성된다', async () => {
  const p = project()
  const m = await measureProject(db, p)
  expect(m.provider).toBe('say')
  expect(m.fit.ok).toBe(true)
  const seen: number[] = []
  const out = await renderProject(db, { project: p, channelName: '하루이슈' }, 'preview', { id: 'keyless', onProgress: x => seen.push(x) })
  await verifyOutput(out.file)
  expect(seen.at(-1)).toBe(1)
  expect(seen).toEqual([...seen].sort((a, b) => a - b))
  if (process.env.KEEP_VIDEO) (await import('node:fs')).copyFileSync(out.file, process.env.KEEP_VIDEO)
}, 180_000)

test('미리보기에는 늘 워터마크, 업로드용에는 없다', async () => {
  for (const kind of ['preview', 'export'] as const) {
    const marks = new Set<boolean>()
    await renderProject(db, { project: project(), channelName: null }, kind, { id: kind, deps: fakes({ onPaint: f => marks.add(f.watermark) }) })
    expect([...marks]).toEqual([kind === 'preview'])
  }
})

describe('시작 조건', () => {
  test('Google 음성이 없으면 업로드용을 만들지 않는다', async () => {
    await expect(startRender(db, project().id, 'export')).rejects.toMatchObject({ status: 409, code: 'commercial_voice_required' })
  })
  test('사실 확인 전에는 서버도 업로드용을 거절한다', async () => {
    const p = project([scene({ text: LONG, origin: 'ai' })], {}, appDb())
    const res = await renderRoute(new Request(`http://localhost:3000/api/projects/${p.id}/render`, {
      method: 'POST', headers: { host: 'localhost:3000' }, body: '{"kind":"export"}',
    }), { params: Promise.resolve({ id: p.id }) })
    expect(res.status).toBe(409)
    expect((await res.json()).error.code).toBe('fact_check_required')
  })
  test('너무 길면 작업을 만들지 않고 줄일 글자 수를 준다', async () => {
    const synth: VoiceProvider['synth'] = async (_t, _v, out) => {
      const { run } = await import('@/lib/exec')
      await run('ffmpeg', ['-y', '-f', 'lavfi', '-i', 'sine=d=12:r=24000', out])
    }
    const err = await startRender(db, project().id, 'preview', fakes({ synth })).catch(e => e)
    expect(err).toMatchObject({ status: 422, code: 'too_long' })
    expect(err.extra.chars).toBeGreaterThan(0)
    expect(db.prepare('SELECT count(*) AS n FROM jobs').get()!.n).toBe(0)
  })
  test('장면이 없으면 거절한다', async () => {
    await expect(startRender(db, project([]).id, 'preview')).rejects.toMatchObject({ status: 422, code: 'no_scenes' })
  })
})

test('만드는 도중 고쳐도 시작할 때의 내용으로 완성된다', async () => {
  const p = project()
  const captions: string[] = []
  const job = enqueue(db, p, 'preview', fakes({ onPaint: f => captions.push(f.caption) }))
  saveProject(db, { ...p, scenes: p.scenes.map(s => ({ ...s, text: '완전히 다른 문장입니다 길게 길게' })) })
  await waitForIdle(db)
  expect(getJob(db, job.id)).toMatchObject({ status: 'done', progress: 1 })
  expect([...new Set(captions)].join(' ')).toContain('오늘 아침 출근길')
  expect(captions.join('')).not.toContain('완전히 다른')
  expect(getProject(db, p.id)!.scenes[0].text).toContain('완전히 다른')
})

test('작업은 차례로 실행하고 취소하면 임시 파일이 없다', async () => {
  let release = () => {}
  const gate = new Promise<void>(r => { release = r })
  const started = vi.fn()
  const slow = fakes({ onPaint: () => started() })
  const blocking: RenderDeps = { ...slow, openPainter: async () => { await gate; return slow.openPainter!() } }
  const a = enqueue(db, project(), 'preview', blocking)
  const b = enqueue(db, project(), 'preview', slow)
  await vi.waitFor(() => expect(getJob(db, a.id).status).toBe('running'))
  expect(getJob(db, b.id).status).toBe('queued')
  expect(started).not.toHaveBeenCalled()
  cancelJob(db, b.id)
  cancelJob(db, a.id)
  release()
  await waitForIdle(db)
  expect(getJob(db, a.id).status).toBe('cancelled')
  expect(getJob(db, b.id).status).toBe('cancelled')
  expect(existsSync(path.join(dir, 'work')) ? readdirSync(path.join(dir, 'work')) : []).toEqual([])
})

test('장면 재료가 잘못되면 어느 장면인지 남는다', async () => {
  const p = project()
  const synth: VoiceProvider['synth'] = async () => { throw new Error('고장') }
  const job = enqueue(db, p, 'preview', fakes({ synth }))
  await waitForIdle(db)
  expect(getJob(db, job.id)).toMatchObject({ status: 'failed', sceneId: p.scenes[0].id })
  expect(getJob(db, job.id).error).toBeTruthy()
})

test('중단된 작업은 표시되고 다시 시도할 수 있다', async () => {
  const job = enqueue(db, project(), 'preview', fakes())
  await waitForIdle(db)
  db.prepare("UPDATE jobs SET status='running' WHERE id=?").run(job.id)
  recoverJobs(db)
  expect(getJob(db, job.id).status).toBe('interrupted')
  const again = retryJob(db, job.id, fakes())
  await waitForIdle(db)
  expect(getJob(db, again.id).status).toBe('done')
})

test('완성 파일은 구간 요청을 지원한다', async () => {
  const p = project(four(), {}, appDb())
  const job = enqueue(appDb(), p, 'preview', fakes())
  await waitForIdle(appDb())
  const get = (range?: string) => fileRoute(new Request(`http://localhost:3000/api/jobs/${job.id}/file`, {
    headers: { host: 'localhost:3000', ...(range ? { range } : {}) },
  }), { params: Promise.resolve({ id: job.id }) })
  const full = await get()
  expect(full.headers.get('content-type')).toBe('video/mp4')
  const size = Number(full.headers.get('content-length'))
  await full.body?.cancel()
  const part = await get('bytes=0-99')
  expect(part.status).toBe(206)
  expect(part.headers.get('content-range')).toBe(`bytes 0-99/${size}`)
  expect((await part.arrayBuffer()).byteLength).toBe(100)
  expect((await get(`bytes=${size}-`)).status).toBe(416)
})

test('정치 영상은 골라 둔 스톡 영상도 쓰지 않고 그래픽으로 바꾼다', async () => {
  const scenes = four()
  scenes[1] = { ...scenes[1], background: { kind: 'stock', query: 'q', pick: { id: 1, pageUrl: 'https://www.pexels.com/video/1/', author: 'a', authorUrl: 'https://www.pexels.com/@a', fileUrl: 'https://videos.pexels.com/a.mp4', thumb: 'https://images.pexels.com/a.jpg', durationSec: 3 } } }
  const fetchMock = vi.fn<typeof fetch>()
  const r = await renderProject(db, { project: project(scenes, { category: 'politics' }), channelName: null }, 'preview', { id: 'pol', deps: { ...fakes(), fetch: fetchMock } })
  expect(fetchMock).not.toHaveBeenCalled()
  expect(r.warnings).toEqual([expect.stringContaining('2번째 장면: 정치')])
})
