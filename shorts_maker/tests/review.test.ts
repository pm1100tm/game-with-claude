/** 최종 검토에서 찾은 문제의 재발 방지 테스트 */
import { existsSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { beforeAll, beforeEach, describe, expect, test, vi } from 'vitest'
import type { DatabaseSync } from 'node:sqlite'
import { sweepFiles } from '@/lib/cleanup'
import { dataPath } from '@/lib/db'
import { canExport, needsFactCheck, type Project } from '@/lib/domain'
import { searchStock } from '@/lib/media/pexels'
import { createProject, deleteProject, requireProject, saveProject } from '@/lib/projects'
import { measureProject } from '@/lib/render/pipeline'
import { splitScript } from '@/lib/script/split'
import { checkGoogle } from '@/lib/voice/google'
import { memDb, scene } from './helpers'

let db: DatabaseSync
beforeAll(() => { process.env.DATA_DIR = mkdtempSync(path.join(tmpdir(), 'review-')); process.env.PEXELS_API_KEY = 'k' })
beforeEach(() => { db = memDb() })
const make = (over: Partial<Project> = {}) => saveProject(db, { ...createProject(db, { title: 't', category: 'current' }), ...over })

describe('사실 확인은 카테고리를 바꿔도 풀리지 않는다', () => {
  test('사실을 다룬 AI 대본은 유머로 바꿔도 확인이 필요하다', () => {
    const p = make({ scenes: [scene({ origin: 'ai', factual: true })] })
    const moved = saveProject(db, { ...p, category: 'humor' })
    expect(needsFactCheck(moved)).toBe(true)
    expect(canExport(moved)).toBe(false)
  })
  test('저장할 때 표시를 지워도 되살아난다', () => {
    const p = make({ scenes: [scene({ origin: 'ai', factual: true })] })
    const { factual: _, ...bare } = p.scenes[0]
    expect(saveProject(db, { ...p, category: 'humor', scenes: [bare] }).scenes[0].factual).toBe(true)
  })
  test('유머로 쓴 대본은 확인하지 않는다', () => {
    expect(needsFactCheck(make({ category: 'humor', scenes: [scene({ origin: 'ai' })] }))).toBe(false)
  })
})

describe('Google 준비 상태', () => {
  const token = async () => ({ token: 'tok', projectId: 'proj' })
  test('목소리 목록까지 받아야 준비된 것으로 본다', async () => {
    const fetchMock = vi.fn<typeof fetch>(async () => Response.json({ voices: [] }))
    expect(await checkGoogle({ getToken: token, fetch: fetchMock })).toEqual({ ready: true, problem: null })
    expect(fetchMock.mock.calls[0][0]).toBe('https://texttospeech.googleapis.com/v1/voices?languageCode=ko-KR')
    expect(fetchMock.mock.calls[0][1]!.headers).toEqual({ Authorization: 'Bearer tok', 'x-goog-user-project': 'proj' })
  })
  test('로그인만 되고 API가 꺼져 있으면 준비되지 않았다고 이유를 알린다', async () => {
    const r = await checkGoogle({ getToken: token, fetch: async () => new Response('tok', { status: 403 }) })
    expect(r.ready).toBe(false)
    expect(r.problem).toContain('403')
    expect(r.problem).not.toContain('tok')
  })
  test('로그인이 없으면 문제가 아니라 미연결이다', async () => {
    expect(await checkGoogle({ getToken: async () => { throw new Error('none') }, fetch })).toEqual({ ready: false, problem: null })
  })
})

test('내려받을 수 없는 주소의 스톡 영상은 후보로 보여주지 않는다', async () => {
  const v = (id: number, link: string) => ({
    id, url: `https://www.pexels.com/video/${id}/`, image: 'https://images.pexels.com/t.jpg', duration: 9, user: { name: 'a', url: 'https://www.pexels.com/@a' },
    video_files: [{ quality: 'hd', file_type: 'video/mp4', width: 1080, height: 1920, link }],
  })
  const fetchMock: typeof fetch = async () => Response.json({ videos: [v(1, 'https://player.example.com/a.mp4'), v(2, 'https://videos.pexels.com/b.mp4')] })
  expect((await searchStock(db, 'x', { fetch: fetchMock })).map(p => p.id)).toEqual([2])
})

describe('긴 대본', () => {
  test('긴 글을 나눈 장면도 저장된다', () => {
    const lines = Array.from({ length: 60 }, () => '가'.repeat(200)).join('\n')
    const scenes = splitScript(lines).map(text => scene({ text }))
    expect(() => make({ scenes })).not.toThrow()
  })
  test('한참 넘치면 음성을 만들지 않고 줄일 글자 수를 알려준다', async () => {
    const synth = vi.fn()
    const p = make({ scenes: [scene({ text: '가'.repeat(5000) })] })
    const m = await measureProject(db, p, { provider: async () => ({ id: 'google', commercial: true, synth }) })
    expect(synth).not.toHaveBeenCalled()
    expect(m.fit).toMatchObject({ ok: false, reason: 'too_long' })
    expect(m.fit.ok ? 0 : m.fit.chars).toBeGreaterThan(4700)
  })
})

describe('파일 정리', () => {
  const asset = (id: string, daysAgo: number) => {
    const file = dataPath('uploads', `${id}.png`)
    writeFileSync(file, 'x')
    db.prepare('INSERT INTO assets VALUES(?,?,?,?,?)').run(id, 'image', file, 'n', new Date(Date.now() - daysAgo * 86_400_000).toISOString())
    return file
  }
  const job = (id: string, projectId: string, kind: string, p: Project, at: number) => {
    const file = dataPath('out', `${id}.mp4`)
    writeFileSync(file, 'x')
    db.prepare("INSERT INTO jobs(id, project_id, kind, status, snapshot, output, created_at) VALUES(?,?,?,'done',?,?,?)")
      .run(id, projectId, kind, JSON.stringify({ project: p, channelName: null }), file, new Date(at).toISOString())
    return file
  }
  const uses = (assetId: string) => scene({ background: { kind: 'file', assetId } })

  test('아무도 쓰지 않는 지난 파일만 지운다', async () => {
    const used = asset('used', 9), old = asset('old', 9), fresh = asset('fresh', 0)
    make({ scenes: [uses('used')] })
    await sweepFiles(db)
    expect([used, old, fresh].map(f => existsSync(f))).toEqual([true, false, true])
    expect(db.prepare('SELECT id FROM assets ORDER BY id').all().map(r => r.id)).toEqual(['fresh', 'used'])
  })
  test('프로젝트를 지우면 그 파일은 바로, 다른 프로젝트가 함께 쓰는 파일은 남긴다', async () => {
    const mine = asset('mine', 0), shared = asset('shared', 0)
    const a = make({ scenes: [uses('mine'), uses('shared')] })
    make({ scenes: [uses('shared')] })
    deleteProject(db, a.id)
    await sweepFiles(db, a)
    expect([mine, shared].map(f => existsSync(f))).toEqual([false, true])
  })
  test('미리보기는 프로젝트마다 최근 3개만, 업로드용은 모두 남긴다', async () => {
    const p = make()
    const previews = [1, 2, 3, 4, 5].map(i => job(`p${i}`, p.id, 'preview', p, i * 1000))
    const exported = job('e1', p.id, 'export', p, 500)
    await sweepFiles(db)
    expect(previews.map(f => existsSync(f))).toEqual([false, false, true, true, true])
    expect(existsSync(exported)).toBe(true)
    expect(requireProject(db, p.id).id).toBe(p.id)
  })
  test('쓰지 않는 스톡 파일은 지우고 쓰는 것은 남긴다', async () => {
    const keep = dataPath('stock', '11.mp4'), drop = dataPath('stock', '1.mp4')
    writeFileSync(keep, 'x'); writeFileSync(drop, 'x')
    make({ scenes: [scene({ background: { kind: 'stock', query: 'q', pick: {
      id: 11, pageUrl: 'https://www.pexels.com/video/11/', author: 'a', authorUrl: 'https://www.pexels.com/@a',
      fileUrl: 'https://videos.pexels.com/11.mp4', thumb: 'https://images.pexels.com/t.jpg', durationSec: 1 } } })] })
    await sweepFiles(db)
    expect([keep, drop].map(f => existsSync(f))).toEqual([true, false])
  })
})
