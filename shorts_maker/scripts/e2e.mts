/** 키 없이 실제 화면으로 쇼츠 한 편을 끝까지 만든다. npm run build 뒤에 실행한다. */
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { chromium } from 'playwright-core'
import { verifyOutput } from '../src/lib/render/compose'

const PORT = 3177
const URL_ = `http://127.0.0.1:${PORT}`
const dir = mkdtempSync(path.join(tmpdir(), 'shorts-e2e-'))
const shots = process.env.SHOTS
const server = spawn(process.execPath, ['node_modules/next/dist/bin/next', 'start', '-H', '127.0.0.1', '-p', String(PORT)], {
  env: { ...process.env, DATA_DIR: dir, GOOGLE_TTS_DISABLED: '1', ANTHROPIC_API_KEY: '', PEXELS_API_KEY: '' }, stdio: ['ignore', 'pipe', 'pipe'],
})
let log = ''
server.stdout.on('data', d => { log += d }); server.stderr.on('data', d => { log += d })
const browser = await chromium.launch({ channel: 'chrome' })
const step = (s: string) => console.log(`  ${s}`)
try {
  for (let i = 0; ; i++) {
    if (await fetch(URL_).then(r => r.ok, () => false)) break
    if (i > 60) throw new Error(`서버가 켜지지 않음\n${log}`)
    await new Promise(r => setTimeout(r, 250))
  }
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true })
  const page = await ctx.newPage()
  page.setDefaultTimeout(15_000)
  const problems: string[] = []
  page.on('console', m => { if (m.type() === 'error') problems.push(m.text()) })
  page.on('response', r => { if (r.status() >= 400) problems.push(`${r.status()} ${r.url()}`) })
  page.on('pageerror', e => problems.push(String(e)))
  const shot = (n: string) => (shots ? page.screenshot({ path: path.join(shots, `${n}.png`) }) : undefined)
  const button = (name: string | RegExp) => page.getByRole('button', { name })
  const saved = () => page.getByText('저장됨', { exact: true }).waitFor()

  await page.goto(URL_)
  await button('유머').click()
  await page.getByLabel('이름', { exact: true }).fill('월요일 출근')
  await page.getByText('Pexels').waitFor()
  await shot('home')
  await button('새 쇼츠 만들기').click()
  await page.getByText('Claude 키가 없어').waitFor()
  assert(await button('소재 찾기').isDisabled())
  await shot('topic')
  await button('대본 직접 쓰기').click()
  const lines = ['월요일 아침, 알람이 울립니다.', '분명히 방금 눈을 감았는데 벌써 일곱 시입니다.', '지하철에는 저와 똑같은 표정의 사람들이 가득합니다.',
    '회사에 도착하자마자 금요일까지 며칠 남았는지 세어 봅니다.', '아직 나흘이나 남았습니다. 그래도 <커피> & 빵은 있습니다!']
  await page.getByRole('textbox', { name: '대본' }).fill(lines.join('\n'))
  await button(/1\. 소재/).click()
  await button(/2\. 대본/).click()
  assert.equal(await page.getByRole('textbox', { name: '대본' }).inputValue(), lines.join('\n'), '단계를 오가면 쓰던 대본이 사라짐')
  await button('장면으로 나누기').click()
  assert.equal(await page.locator('.lines li').count(), 5)
  await shot('script')
  step('직접 쓴 대본을 장면 5개로 나눔')

  // 대본이 있으면 카테고리를 묻고 바꾼다(대화상자는 자동으로 취소된다).
  await button(/1\. 소재/).click()
  await button('시사').click()
  assert.equal(await button('유머').getAttribute('aria-pressed'), 'true', '확인 없이 카테고리가 바뀜')
  await button(/2\. 대본/).click()
  await button('장면 꾸미기').click()
  await button(/^1번째 장면 아래로/).click()
  await button('그래픽').click()
  await page.getByLabel('그래픽 모양').selectOption('number')
  await page.getByLabel('숫자', { exact: true }).fill('7시')
  await page.getByLabel('숫자 설명').fill('벌써 일어날 시간')
  await page.getByRole('group', { name: '강조할 단어' }).getByRole('button', { name: '알람이' }).click()
  await saved()
  await page.reload()
  await button(/^2번째 장면:/).click()
  assert.equal(await page.getByLabel('내레이션').inputValue(), lines[0])
  assert.equal(await page.getByLabel('숫자', { exact: true }).inputValue(), '7시')
  const frame = page.frameLocator('.stage iframe')
  assert.equal(await frame.locator('.g-value').textContent(), '7시')
  assert.equal(await frame.locator('.caption em').first().textContent(), '알람이')
  step('순서·그래픽·강조가 새로고침 뒤에도 유지됨')

  await page.getByText('예상', { exact: false }).first().waitFor()
  await button('실제 길이 재기').click()
  await page.getByText('업로드용에서 달라질 수 있음').waitFor({ timeout: 60_000 })
  assert.match(await page.locator('.sum').innerText(), /실제 ✓/)
  await shot('edit')
  await page.setViewportSize({ width: 1024, height: 768 })
  assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), '1024px에서 가로로 넘침')
  await page.waitForTimeout(300)
  const listen = (await button('음성 듣기').boundingBox())!, ruler = (await page.locator('.ruler').boundingBox())!
  assert(listen.y + listen.height <= ruler.y, `음성 듣기 버튼이 눈금자에 가려짐 ${listen.y} ${ruler.y}`)
  await shot('edit-1024')
  await page.setViewportSize({ width: 1440, height: 900 })
  step('실제 길이를 재고 범위 안임을 표시')

  await button(/4\. 완성/).click()
  assert(await button('업로드용 만들기').isDisabled())
  await page.getByText('Google 음성을 연결해야').waitFor()
  await button('미리보기 만들기').click()
  await page.locator('video').waitFor({ timeout: 240_000 })
  await page.waitForFunction(() => (document.querySelector('video')?.readyState ?? 0) >= 2)
  const duration = await page.locator('video').evaluate(v => (v as HTMLVideoElement).duration)
  assert(duration >= 15 && duration <= 30, `길이 ${duration}`)
  // 재생 전 첫 화면에 실제 그림이 보여야 한다.
  await page.waitForTimeout(500)
  await shot('export')
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('link', { name: '내려받기' }).click()])
  assert.equal(dl.suggestedFilename(), '월요일 출근 (미리보기).mp4')
  const file = path.join(dir, 'dl.mp4')
  await dl.saveAs(file)
  await verifyOutput(file)
  step(`미리보기 완성, ${duration.toFixed(1)}초`)

  await button(/3\. 장면/).click()
  await button(/^3번째 장면:/).click()
  const long = '아주 긴 이야기를 계속해서 이어 가겠습니다. '.repeat(12).trim()
  await page.getByLabel('내레이션').fill(long)
  await button('실제 길이 재기').click()
  await page.getByText(/약 \d+자를 줄여/).waitFor({ timeout: 90_000 })
  assert.equal(await page.getByLabel('내레이션').inputValue(), long)
  step('너무 긴 대본은 고치지 않고 줄일 글자 수를 안내')

  // AI가 실패해도 비용을 낸 소재 목록과 고른 소재가 남아야 한다. AI 응답은 가짜다.
  const ai = await ctx.newPage()
  ai.setDefaultTimeout(15_000)
  await ai.route('**/api/status', r => r.fulfill({ json: { claude: true, google: false, googleProblem: null, pexels: false, chrome: true, ffmpeg: true, model: 'm' } }))
  const topic = (n: number) => ({ title: `소재 ${n}`, summary: '요약', sources: [{ id: 's1', title: '기사', url: 'https://news.kr/1', date: null }] })
  await ai.route('**/api/ai/topics', r => r.fulfill({ json: { topics: [topic(1), topic(2)], shortage: true } }))
  await ai.route('**/api/ai/script', r => r.fulfill({ status: 502, json: { error: { code: 'ai_limit', message: '바쁩니다' } } }))
  await ai.goto(URL_)
  await ai.getByRole('button', { name: '새 쇼츠 만들기' }).click()
  await ai.getByRole('button', { name: '소재 찾기' }).click()
  await ai.getByRole('button', { name: '이 소재로 쓰기' }).first().click()
  await ai.getByText('바쁩니다').waitFor()
  await ai.getByRole('button', { name: '같은 소재로 다시 쓰기' }).waitFor()
  await ai.getByRole('button', { name: /1\. 소재/ }).click()
  await ai.getByText('소재 2').waitFor()
  await ai.getByLabel('프로젝트 이름').fill('')
  await ai.getByText('저장됨', { exact: true }).waitFor()
  await ai.goto(URL_)
  await ai.getByRole('link', { name: '제목 없음' }).click()
  await ai.getByLabel('프로젝트 이름').waitFor()
  step('AI가 실패해도 찾은 소재가 남고, 제목을 비워도 다시 열림')

  assert.deepEqual(problems, [])
  console.log('통과')
} catch (e) {
  console.error(log.slice(-2000))
  throw e
} finally {
  await browser.close()
  server.kill()
  rmSync(dir, { recursive: true, force: true })
}
