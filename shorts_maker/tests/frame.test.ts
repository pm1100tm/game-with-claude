import { mkdtempSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { chromium, type Browser, type Page } from 'playwright-core'
import { afterAll, beforeAll, describe, expect, test } from 'vitest'
import { run } from '@/lib/exec'
import type { Graphic, Style } from '@/lib/domain'
import { openPainter } from '@/lib/render/chrome'
import { frameHtml, type FrameInput } from '@/lib/render/frame'

const font = `data:font/woff2;base64,${readFileSync('public/fonts/PretendardVariable.woff2').toString('base64')}`
const base: FrameInput = {
  layer: 'overlay', caption: '출근길 지하철이 멈췄습니다', emphasis: [], channelName: null, badge: null,
  watermark: false, tMs: 400, style: { caption: 'bold', accent: '#ffd84d', showChannel: true },
}
const STYLES: Style['caption'][] = ['bold', 'box', 'outline', 'highlight']
const GRAPHICS: Graphic[] = [
  { layout: 'title', heading: '가'.repeat(200) },
  { layout: 'number', value: '1,234,567,890,123,456', label: '나'.repeat(200) },
  { layout: 'quote', quote: '다'.repeat(300), by: '라'.repeat(100) },
  { layout: 'list', items: Array(4).fill('마'.repeat(100)) },
]

let browser: Browser
let page: Page
beforeAll(async () => {
  browser = await chromium.launch({ channel: 'chrome' })
  page = await browser.newPage({ viewport: { width: 1080, height: 1920 } })
})
afterAll(() => browser?.close())
const show = async (input: FrameInput) => {
  await page.setContent(frameHtml(input, font))
  await page.evaluate(() => document.fonts.ready.then(() => {}))
}

test('같은 입력은 같은 화면을 만든다', () => {
  expect(frameHtml(base, 'f')).toBe(frameHtml({ ...base }, 'f'))
})
test('입력한 글자가 그대로 보인다', async () => {
  const caption = '<b>굵게</b> & "따옴표" \'홑\' 🎉 &amp;'
  await show({ ...base, caption, emphasis: ['&', '<b>'] })
  expect(await page.locator('.caption').textContent()).toBe(caption)
  expect(await page.locator('.caption b').count()).toBe(0)
})
test('강조 단어만 em으로 감싼다', async () => {
  await show({ ...base, caption: '3.5% 올랐고 3x5%는 아니다', emphasis: ['3.5%', ''] })
  expect(await page.locator('.caption em').allTextContents()).toEqual(['3.5%'])
})
test('색 값이 아니면 거절한다', () => {
  expect(() => frameHtml({ ...base, style: { ...base.style, accent: 'red;}</style><script>' } }, 'f')).toThrow()
})
test('미리보기 표시와 자료화면 표시', async () => {
  await show({ ...base, watermark: true, badge: '자료화면', channelName: '내 채널' })
  const text = await page.locator('body').innerText()
  expect(text).toContain('미리보기 · 업로드 금지')
  expect(text).toContain('자료화면')
  expect(text).toContain('내 채널')
  await show(base)
  expect(await page.locator('body').innerText()).not.toContain('미리보기')
})

describe.each(STYLES)('자막 스타일 %s', caption => {
  test.each([
    ['보통', '출근길 지하철이 멈췄습니다'], ['공백 없는 60자', '가'.repeat(60)],
    ['긴 주소', `https://example.com/${'a'.repeat(120)}`], ['넓은 글자', 'W'.repeat(60)],
  ])('%s 자막이 안전 영역 안에 있다', async (_n, text) => {
    for (const graphic of [undefined, GRAPHICS[0]]) {
      await show({ ...base, layer: graphic ? 'graphic' : 'overlay', graphic, caption: text, style: { ...base.style, caption } })
      const b = await page.locator('.caption').evaluate(el => {
        const r = document.createRange(); r.selectNodeContents(el)
        const a = el.getBoundingClientRect(); const c = r.getBoundingClientRect()
        return { left: Math.min(a.left, c.left), right: Math.max(a.right, c.right), top: Math.min(a.top, c.top), bottom: Math.max(a.bottom, c.bottom) }
      })
      expect(b.left).toBeGreaterThanOrEqual(0)
      expect(b.right).toBeLessThanOrEqual(918)
      expect(b.top).toBeGreaterThanOrEqual(230)
      expect(b.bottom).toBeLessThanOrEqual(1440)
    }
  })
})

test.each(GRAPHICS.map(g => [g.layout, g] as const))('가장 긴 내용의 %s 그래픽이 자막과 겹치지 않는다', async (_l, graphic) => {
  await show({ ...base, layer: 'graphic', graphic, caption: '가'.repeat(18) })
  const g = await page.locator('.graphic').evaluate(el => {
    const r = document.createRange(); r.selectNodeContents(el); return r.getBoundingClientRect().toJSON()
  })
  const c = (await page.locator('.caption').boundingBox())!
  expect(g.top).toBeGreaterThanOrEqual(230)
  expect(g.right).toBeLessThanOrEqual(1080)
  expect(g.bottom).toBeLessThanOrEqual(c.y)
})

test('그린 파일은 1080×1920이고 오버레이는 투명하다', async () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'frame-'))
  const painter = await openPainter()
  try {
    const alpha = async (f: string) => {
      const raw = path.join(dir, 'a.raw')
      await run('ffmpeg', ['-y', '-i', f, '-vf', 'format=rgba,crop=1:1:5:5', '-f', 'rawvideo', raw])
      return readFileSync(raw)[3]
    }
    await painter.paint(base, path.join(dir, 'o.png'))
    await painter.paint({ ...base, layer: 'graphic', graphic: { layout: 'title', heading: '제목' } }, path.join(dir, 'g.png'))
    expect(readFileSync(path.join(dir, 'o.png')).readUInt32BE(16)).toBe(1080)
    expect(readFileSync(path.join(dir, 'o.png')).readUInt32BE(20)).toBe(1920)
    expect(await alpha(path.join(dir, 'o.png'))).toBe(0)
    expect(await alpha(path.join(dir, 'g.png'))).toBe(255)
  } finally { await painter.close() }
})
