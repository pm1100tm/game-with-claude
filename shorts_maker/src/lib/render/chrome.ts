import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { chromium } from 'playwright-core'
import { AppError } from '../http'
import { frameBody, frameShell, type FrameInput } from './frame'

export type Painter = { paint(input: FrameInput, outPng: string): Promise<void>; close(): Promise<void> }

export async function openPainter(): Promise<Painter> {
  const font = await readFile(path.join(process.cwd(), 'public/fonts/PretendardVariable.woff2'))
  const browser = await chromium.launch({ channel: 'chrome' }).catch(() => {
    throw new AppError(500, 'chrome_missing', 'Google Chrome을 실행할 수 없습니다. Chrome이 설치되어 있는지 확인하세요.')
  })
  try {
    const page = await browser.newPage({ viewport: { width: 1080, height: 1920 } })
    await page.setContent(frameShell(`data:font/woff2;base64,${font.toString('base64')}`))
    await page.evaluate(() => document.fonts.load("900 40px 'Pretendard Shorts'", '가').then(() => {}))
    return {
      async paint(input, outPng) {
        await page.evaluate(html => { document.body.innerHTML = html }, frameBody(input))
        await page.screenshot({ path: outPng, omitBackground: true })
      },
      close: () => browser.close(),
    }
  } catch (e) {
    await browser.close()
    throw e
  }
}
