import { expect, test, vi } from 'vitest'
import { AppError, route } from '@/lib/http'

const ok = route(async () => Response.json({ ok: true }))
const call = (h: typeof ok, headers: Record<string, string>, method = 'GET') =>
  h(new Request('http://127.0.0.1:3000/api/x', { method, headers }), { params: Promise.resolve({}) })

test('외부 Host는 403', async () => {
  expect((await call(ok, { host: 'evil.com' })).status).toBe(403)
  expect((await call(ok, { host: '127.0.0.1.evil.com' })).status).toBe(403)
})
test('다른 출처의 요청은 403', async () => {
  expect((await call(ok, { host: '127.0.0.1:3000', origin: 'http://evil.com' }, 'POST')).status).toBe(403)
  expect((await call(ok, { host: '127.0.0.1:3000', 'sec-fetch-site': 'cross-site' })).status).toBe(403)
})
test('Origin 없는 GET과 같은 출처 POST는 통과', async () => {
  expect((await call(ok, { host: '127.0.0.1:3000' })).status).toBe(200)
  expect((await call(ok, { host: 'localhost:3000', origin: 'http://localhost:3000' }, 'POST')).status).toBe(200)
})
test('AppError는 코드와 문구를, 다른 오류는 내용 없이 500을 준다', async () => {
  const a = await call(route(async () => { throw new AppError(422, 'bad', '안내', { chars: 3 }) }), { host: 'localhost:3000' })
  expect(a.status).toBe(422)
  expect(await a.json()).toEqual({ error: { code: 'bad', message: '안내', chars: 3 } })
  const log = vi.spyOn(console, 'error').mockImplementation(() => {})
  const b = await call(route(async () => { throw new Error('sk-secret') }), { host: 'localhost:3000' })
  expect(b.status).toBe(500)
  expect(await b.text()).not.toContain('sk-secret')
  log.mockRestore()
})
