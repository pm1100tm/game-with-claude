import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { beforeAll, expect, test } from 'vitest'
import { GET } from '@/app/api/status/route'
import { GET as getSettings, PUT } from '@/app/api/settings/route'

const ctx = { params: Promise.resolve({}) }
const req = (method = 'GET', body?: object) => new Request('http://localhost:3000/x', { method, headers: { host: 'localhost:3000' }, body: body && JSON.stringify(body) })
beforeAll(() => {
  process.env.DATA_DIR = mkdtempSync(path.join(tmpdir(), 'status-'))
  process.env.GOOGLE_TTS_DISABLED = '1'
  process.env.ANTHROPIC_API_KEY = 'sk-ant-test-secret'
  process.env.PEXELS_API_KEY = ''
})
test('연결 여부만 알려주고 키는 내보내지 않는다', async () => {
  const text = await (await GET(req(), ctx)).text()
  expect(text).not.toContain('secret')
  expect(JSON.parse(text)).toMatchObject({ claude: true, google: false, pexels: false, ffmpeg: true, chrome: true, model: 'claude-opus-5-6' })
})
test('채널 이름을 저장한다', async () => {
  expect(await (await getSettings(req(), ctx)).json()).toEqual({ channelName: '' })
  await PUT(req('PUT', { channelName: ' 하루이슈 ' }), ctx)
  expect(await (await getSettings(req(), ctx)).json()).toEqual({ channelName: '하루이슈' })
})
