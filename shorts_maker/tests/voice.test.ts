import { existsSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { beforeAll, expect, test, vi } from 'vitest'
import { probe, run } from '@/lib/exec'
import { getClip, VOICES, type VoiceProvider } from '@/lib/voice'
import { googleProvider } from '@/lib/voice/google'
import { sayProvider } from '@/lib/voice/say'
import { memDb } from './helpers'

const dir = mkdtempSync(path.join(tmpdir(), 'voice-'))
beforeAll(() => { process.env.DATA_DIR = dir })

const tone = path.join(dir, 'tone.wav')
beforeAll(() => run('ffmpeg', ['-y', '-f', 'lavfi', '-i', 'sine=d=1:r=24000', tone]))

const fake = (id: 'google' | 'say' = 'google') => {
  const synth = vi.fn(async (_t: string, _v: string, out: string) => {
    await run('ffmpeg', ['-y', '-i', tone, '-c', 'copy', out])
  })
  return { provider: { id, commercial: id === 'google', synth } satisfies VoiceProvider, synth }
}

test('Google 요청 형식', async () => {
  const wav = (await import('node:fs')).readFileSync(tone).toString('base64')
  const fetchMock = vi.fn<typeof fetch>(async () => Response.json({ audioContent: wav }))
  const g = googleProvider({ getToken: async () => ({ token: 'tok', projectId: 'proj' }), fetch: fetchMock })
  const out = path.join(dir, 'g.wav')
  await g.synth('안녕하세요', 'Kore', out)
  const [url, init] = fetchMock.mock.calls[0]
  expect(url).toBe('https://texttospeech.googleapis.com/v1/text:synthesize')
  expect(init!.method).toBe('POST')
  expect(JSON.parse(init!.body as string)).toEqual({
    input: { text: '안녕하세요' },
    voice: { languageCode: 'ko-KR', name: 'ko-KR-Chirp3-HD-Kore' },
    audioConfig: { audioEncoding: 'LINEAR16' },
  })
  expect(init!.headers).toMatchObject({ Authorization: 'Bearer tok', 'x-goog-user-project': 'proj' })
  expect((await probe(out)).durationSec).toBeCloseTo(1, 1)
  expect(g.commercial).toBe(true)
})

test.each([[401, 'google_auth'], [403, 'google_auth'], [429, 'google_quota'], [500, 'google_failed']])(
  'Google %i → %s, 토큰은 노출하지 않는다', async (status, code) => {
    const g = googleProvider({
      getToken: async () => ({ token: 'secret-tok' }),
      fetch: async () => new Response('secret-tok', { status }),
    })
    const err = await g.synth('a', 'Kore', path.join(dir, 'x.wav')).catch(e => e)
    expect(err).toMatchObject({ code })
    expect(err.message).not.toContain('secret-tok')
  })

test('같은 문장은 한 번만 만든다. 목소리나 제공자가 다르면 다시 만든다', async () => {
  const db = memDb()
  const a = fake()
  const first = await getClip(db, a.provider, 'Kore', '같은 문장')
  expect(await getClip(db, a.provider, 'Kore', '같은 문장')).toEqual(first)
  expect(a.synth).toHaveBeenCalledTimes(1)
  expect(first.durationSec).toBeCloseTo(1, 1)
  await getClip(db, a.provider, 'Puck', '같은 문장')
  expect(a.synth).toHaveBeenCalledTimes(2)
  const s = fake('say')
  await getClip(db, s.provider, 'Kore', '같은 문장')
  expect(s.synth).toHaveBeenCalledTimes(1)
})

test('캐시 파일이 지워졌으면 다시 만든다', async () => {
  const db = memDb()
  const a = fake()
  const c = await getClip(db, a.provider, 'Kore', '지워질 문장')
  ;(await import('node:fs')).rmSync(c.path)
  expect(existsSync((await getClip(db, a.provider, 'Kore', '지워질 문장')).path)).toBe(true)
  expect(a.synth).toHaveBeenCalledTimes(2)
})

test('실패한 음성은 캐시에 남지 않는다', async () => {
  const db = memDb()
  const bad: VoiceProvider = { id: 'google', commercial: true, synth: async (_t, _v, out) => { writeFileSync(out, 'x'); throw new Error('끊김') } }
  await expect(getClip(db, bad, 'Kore', '실패 문장')).rejects.toThrow('끊김')
  const a = fake()
  await getClip(db, a.provider, 'Kore', '실패 문장')
  expect(a.synth).toHaveBeenCalledTimes(1)
})

test.each(['...', '🎉', '  ', '!?'])('읽을 글자가 없는 문장 %j는 거절한다', async text => {
  const a = fake()
  await expect(getClip(memDb(), a.provider, 'Kore', text)).rejects.toMatchObject({ status: 422, code: 'empty_speech' })
  expect(a.synth).not.toHaveBeenCalled()
})

test('맥 음성은 -로 시작하는 문장도 읽고, 상업용이 아니다', async () => {
  const c = await getClip(memDb(), sayProvider, 'Kore', '-v 삼 퍼센트 하락')
  expect(c.durationSec).toBeGreaterThan(0.3)
  expect(sayProvider.commercial).toBe(false)
})

test('목소리는 여섯 개', () => { expect(VOICES.map(v => v.name)).toEqual(['Kore', 'Aoede', 'Leda', 'Puck', 'Charon', 'Orus']) })

test('실행 실패는 원인을 담는다', async () => {
  await expect(run('ffprobe', ['/없는/파일.mp4'])).rejects.toThrow(/No such file/)
})
