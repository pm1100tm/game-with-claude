import { describe, expect, test } from 'vitest'
import { captionCues, fitTiming } from '@/lib/timing'

const fit = (raw: number[], speed = 1) => fitTiming(raw, raw.map(s => Math.round(s * 6.5)), speed)
const ok = (raw: number[], speed = 1) => {
  const f = fit(raw, speed)
  if (!f.ok) throw new Error(`맞지 않음: ${f.reason}`)
  return f
}

describe('길이 맞춤', () => {
  test.each([[[15], 450], [[30], 900], [[10, 9.85], 600]])('경계 %j는 손대지 않는다', (raw, frames) => {
    expect(ok(raw)).toMatchObject({ speed: 1, pauseSec: 0.15, totalFrames: frames })
  })
  test('30초를 조금 넘으면 29.5초로 빨라진다', () => {
    const f = ok([30.01])
    expect(f.speed).toBeGreaterThan(1)
    expect(Math.abs(f.totalFrames - 885)).toBeLessThanOrEqual(1)
  })
  test('1.25배로도 넘치면 줄일 글자 수를 알려준다', () => {
    expect(fit([36.8]).ok).toBe(true)
    const f = fit([37])
    expect(f).toMatchObject({ ok: false, reason: 'too_long' })
    if (!f.ok) expect(f.chars).toBeGreaterThan(0)
  })
  test('0.9배로도 짧으면 늘릴 글자 수를 알려준다', () => {
    expect(ok([13.7]).speed).toBeGreaterThanOrEqual(0.9)
    const f = fit([13.4])
    expect(f).toMatchObject({ ok: false, reason: 'too_short' })
    if (!f.ok) expect(f.chars).toBeGreaterThan(0)
  })
  test('짧으면 속도 다음에 쉼을 늘린다', () => {
    const f = ok([3, 3, 2, 2, 2])
    expect(f.pauseSec).toBeGreaterThan(0.15)
    expect(f.pauseSec).toBeLessThanOrEqual(0.6)
  })
  test('안내한 만큼 줄이면 실제로 맞는다', () => {
    const f = fit([20, 25])
    if (f.ok) throw new Error('맞으면 안 됨')
    expect(fit([20, 25 - f.chars / 6.5]).ok).toBe(true)
  })
  test('장면이 없으면 too_short', () => { expect(fit([])).toMatchObject({ ok: false, reason: 'too_short' }) })
  test('어떤 입력이든 규칙을 지킨다', () => {
    let seed = 7
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
    for (let i = 0; i < 500; i++) {
      const raw = Array.from({ length: 1 + Math.floor(rnd() * 10) }, () => 0.4 + rnd() * 6)
      const f = fit(raw, 0.9 + rnd() * 0.35)
      if (!f.ok) { expect(f.chars).toBeGreaterThan(0); continue }
      expect(f.totalFrames).toBeGreaterThanOrEqual(450)
      expect(f.totalFrames).toBeLessThanOrEqual(900)
      expect(f.frames.reduce((a, b) => a + b, 0)).toBe(f.totalFrames)
      expect(f.speed).toBeGreaterThanOrEqual(0.9)
      expect(f.speed).toBeLessThanOrEqual(1.25)
    }
  })
})

describe('자막 시각', () => {
  const text = '오늘 아침 서울 지하철 2호선에서 신호 장애가 발생해 출근길 시민들이 큰 불편을 겪었습니다.'
  test('빈틈 없이 장면 끝까지 이어진다', () => {
    const cues = captionCues(text, 150, 160)
    expect(cues.length).toBeGreaterThan(1)
    expect(cues[0].startFrame).toBe(0)
    expect(cues.at(-1)!.endFrame).toBe(160)
    cues.slice(1).forEach((c, i) => expect(c.startFrame).toBe(cues[i].endFrame))
    cues.forEach(c => expect(c.endFrame).toBeGreaterThan(c.startFrame))
  })
  test('18자를 넘지 않고 단어 중간에서 자르지 않는다', () => {
    const cues = captionCues(text, 150, 150)
    cues.forEach(c => expect([...c.text].length).toBeLessThanOrEqual(18))
    expect(cues.map(c => c.text).join(' ')).toBe(text)
  })
  test('긴 한 단어만 예외로 자르고 이모지는 쪼개지 않는다', () => {
    const word = '가'.repeat(17) + '👨‍👩‍👧' + '나'.repeat(17)
    const cues = captionCues(word, 100, 100)
    expect(cues.map(c => c.text).join('')).toBe(word)
    expect(cues.some(c => c.text.includes('👨‍👩‍👧'))).toBe(true)
  })
  test('프레임보다 덩어리가 많아도 모든 글자가 남는다', () => {
    const cues = captionCues('가나다라 '.repeat(40).trim(), 5, 5)
    expect(cues.map(c => c.text).join(' ')).toBe('가나다라 '.repeat(40).trim())
    cues.forEach(c => expect(c.endFrame).toBeGreaterThan(c.startFrame))
  })
})
