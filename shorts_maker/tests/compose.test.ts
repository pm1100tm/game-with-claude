import { mkdtempSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { beforeAll, expect, test } from 'vitest'
import { probe, run } from '@/lib/exec'
import { composeFinal, composeScene, verifyOutput } from '@/lib/render/compose'

const dir = mkdtempSync(path.join(tmpdir(), 'compose-'))
const f = (n: string) => path.join(dir, n)
const lavfi = (src: string, out: string, ...extra: string[]) => run('ffmpeg', ['-y', '-f', 'lavfi', '-i', src, ...extra, f(out)])

/** n번째 프레임의 (x,y) 색 */
async function pixel(file: string, frame: number, x = 540, y = 960): Promise<number[]> {
  const raw = f('px.raw')
  await run('ffmpeg', ['-y', '-i', file, '-vf', `select=eq(n\\,${frame}),format=rgb24,crop=1:1:${x}:${y}`, '-frames:v', '1', '-f', 'rawvideo', raw])
  return [...readFileSync(raw)]
}
const isRed = ([r, , b]: number[]) => r > 180 && b < 90
const isBlue = ([r, , b]: number[]) => b > 180 && r < 90

beforeAll(async () => {
  await lavfi('testsrc2=s=1280x720:r=25:d=2', 'wide.mp4', '-f', 'lavfi', '-i', 'sine=f=3000:d=2', '-pix_fmt', 'yuv420p')
  await lavfi('sine=f=440:r=24000:d=2', 'voice.wav')
  await lavfi('anullsrc=r=24000:cl=mono', 'silent.wav', '-t', '2')
  await lavfi('testsrc2=s=900x900', 'photo.png', '-frames:v', '1')
  await lavfi('color=red:s=1080x1920', 'red.png', '-frames:v', '1')
  await lavfi('color=blue:s=1080x1920', 'blue.png', '-frames:v', '1')
  await lavfi('color=black@0:s=1080x1920,format=rgba', 'clear.png', '-frames:v', '1')
})

test('짧은 가로 영상도 장면 길이만큼 화면을 채운다', async () => {
  await composeScene({ frames: 150, wav: f('voice.wav'), speed: 1, base: { kind: 'video', path: f('wide.mp4') }, overlays: [{ png: f('clear.png'), frames: 150 }] }, f('a.mkv'))
  const p = await probe(f('a.mkv'))
  expect(p).toMatchObject({ width: 1080, height: 1920, fps: 30, hasAudio: true })
  expect(p.durationSec).toBeCloseTo(5, 1)
  for (const y of [5, 1914]) expect((await pixel(f('a.mkv'), 120, 540, y)).reduce((a, b) => a + b)).toBeGreaterThan(30)
})

test('정지 이미지는 천천히 확대된다', async () => {
  await composeScene({ frames: 60, wav: f('voice.wav'), speed: 1, base: { kind: 'image', path: f('photo.png') }, overlays: [{ png: f('clear.png'), frames: 60 }] }, f('z.mkv'))
  await run('ffmpeg', ['-y', '-i', f('z.mkv'), '-vf', 'select=eq(n\\,0)+eq(n\\,59),scale=54:96,format=gray', '-fps_mode', 'passthrough', '-f', 'rawvideo', f('z.raw')])
  const raw = readFileSync(f('z.raw'))
  const half = raw.length / 2
  let diff = 0
  for (let i = 0; i < half; i++) diff += Math.abs(raw[i] - raw[i + half])
  expect(diff / half).toBeGreaterThan(2)
})

test('자막 화면은 정확한 프레임에서 바뀐다', async () => {
  await composeScene({ frames: 60, wav: f('voice.wav'), speed: 1, base: { kind: 'none' }, overlays: [{ png: f('red.png'), frames: 30 }, { png: f('blue.png'), frames: 30 }] }, f('c.mkv'))
  expect(isRed(await pixel(f('c.mkv'), 29))).toBe(true)
  expect(isBlue(await pixel(f('c.mkv'), 30))).toBe(true)
})

test('원본 영상의 소리는 섞이지 않는다', async () => {
  await composeScene({ frames: 60, wav: f('silent.wav'), speed: 1, base: { kind: 'video', path: f('wide.mp4') }, overlays: [{ png: f('clear.png'), frames: 60 }] }, f('m.mkv'))
  await run('ffmpeg', ['-y', '-i', f('m.mkv'), '-vn', '-f', 's16le', f('m.raw')])
  expect(readFileSync(f('m.raw')).every(b => b === 0)).toBe(true)
})

async function finalOf(frames: number[], out: string) {
  const parts: string[] = []
  for (const [i, n] of frames.entries()) {
    const mp4 = f(`${out}-${i}.mkv`)
    await composeScene({ frames: n, wav: f('voice.wav'), speed: 1.1, base: { kind: 'none' }, overlays: [{ png: f(i % 2 ? 'blue.png' : 'red.png'), frames: n }] }, mp4)
    parts.push(mp4)
  }
  await composeFinal(parts, frames.reduce((a, b) => a + b), f(out))
}

test.each([[[200, 250], 450], [[450, 450], 900]])('%j프레임을 이어 붙이면 규격에 맞는다', async (frames, total) => {
  await finalOf(frames, `ok${total}.mp4`)
  await verifyOutput(f(`ok${total}.mp4`))
  const p = await probe(f(`ok${total}.mp4`))
  expect(p).toMatchObject({ frames: total, videoCodec: 'h264', audioCodec: 'aac', width: 1080, height: 1920, fps: 30 })
  expect(p.durationSec).toBeGreaterThanOrEqual(15)
  expect(p.durationSec).toBeLessThanOrEqual(30)
  expect(isRed(await pixel(f(`ok${total}.mp4`), frames[0] - 1))).toBe(true)
  expect(isBlue(await pixel(f(`ok${total}.mp4`), frames[0]))).toBe(true)
})

test('마지막 음량은 -14 LUFS 근처다', async () => {
  const json = await new Promise<string>((res, rej) => import('node:child_process').then(({ execFile }) =>
    execFile('ffmpeg', ['-hide_banner', '-i', f('ok450.mp4'), '-af', 'loudnorm=print_format=json', '-f', 'null', '-'], (e, _o, err) => (e ? rej(e) : res(err)))))
  expect(Math.abs(Number(/"input_i" : "(-?[\d.]+)"/.exec(json)![1]) + 14)).toBeLessThan(2.5)
})

test.each([440, 910])('%i프레임은 거절한다', async n => {
  await finalOf([n], `bad${n}.mp4`)
  await expect(verifyOutput(f(`bad${n}.mp4`))).rejects.toMatchObject({ code: 'bad_output' })
})

test('중단하면 바로 멈춘다', async () => {
  const c = new AbortController()
  const job = composeScene({ frames: 900, wav: f('voice.wav'), speed: 1, base: { kind: 'video', path: f('wide.mp4') }, overlays: [{ png: f('clear.png'), frames: 900 }] }, f('x.mkv'), c.signal)
  setTimeout(() => c.abort(), 200)
  await expect(job).rejects.toMatchObject({ name: 'AbortError' })
})

test('강조색이 HD 색 기준(bt709)으로 정확히 남는다', async () => {
  await lavfi('color=0xffd84d:s=1080x1920,format=rgba', 'yellow.png', '-frames:v', '1')
  for (const base of [{ kind: 'none' as const }, { kind: 'video' as const, path: f('wide.mp4') }]) {
    await composeScene({ frames: 450, wav: f('voice.wav'), speed: 1, base, overlays: [{ png: f('yellow.png'), frames: 450 }] }, f('y.mkv'))
    await composeFinal([f('y.mkv')], 450, f('y.mp4'))
    expect(await run('ffprobe', ['-show_entries', 'stream=color_space', '-select_streams', 'v', '-of', 'csv=p=0', f('y.mp4')])).toContain('bt709')
    const px = await pixel(f('y.mp4'), 10)
    ;[0xff, 0xd8, 0x4d].forEach((v, i) => expect(Math.abs(px[i] - v)).toBeLessThan(10))
  }
})
