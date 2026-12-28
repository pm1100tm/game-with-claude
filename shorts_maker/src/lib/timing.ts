export const FPS = 30
export const MIN_SPEED = 0.9
export const MAX_SPEED = 1.25
const PAUSE = 0.15
const MAX_PAUSE = 0.6
const MIN = 15
const MAX = 30
const TARGET_LONG = 29.5
const TARGET_SHORT = 15.2
const EPS = 1e-9

export type Fit =
  | { ok: true; speed: number; pauseSec: number; frames: number[]; totalFrames: number }
  | { ok: false; reason: 'too_long' | 'too_short'; chars: number }

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))

export function fitTiming(rawSec: number[], charCounts: number[], userSpeed: number): Fit {
  const gaps = Math.max(0, rawSec.length - 1)
  const S = rawSec.reduce((a, b) => a + b, 0)
  const charsPerRawSec = S > 0 ? charCounts.reduce((a, b) => a + b, 0) / S : 6.5
  const total = (speed: number, pause: number) => S / speed + pause * gaps
  let speed = clamp(userSpeed, MIN_SPEED, MAX_SPEED)
  let pause = PAUSE

  if (total(speed, pause) > MAX + EPS) {
    speed = S / (TARGET_LONG - pause * gaps)
    if (speed > MAX_SPEED + EPS) {
      const over = total(MAX_SPEED, pause) - TARGET_LONG
      return { ok: false, reason: 'too_long', chars: Math.max(1, Math.ceil(over * MAX_SPEED * charsPerRawSec)) }
    }
  } else if (total(speed, pause) < MIN - EPS) {
    speed = clamp(S / (TARGET_SHORT - pause * gaps), MIN_SPEED, speed)
    if (total(speed, pause) < MIN && gaps > 0) {
      pause = Math.min(MAX_PAUSE, (TARGET_SHORT - S / speed) / gaps)
    }
    if (total(speed, pause) < MIN - EPS) {
      const lack = TARGET_SHORT - total(MIN_SPEED, MAX_PAUSE)
      return { ok: false, reason: 'too_short', chars: Math.max(1, Math.ceil(lack * MIN_SPEED * charsPerRawSec)) }
    }
  }

  // 누적 시각을 반올림해 장면마다 오차가 쌓이지 않게 한다.
  const frames: number[] = []
  let at = 0
  let prev = 0
  rawSec.forEach((sec, i) => {
    at += sec / speed + (i < gaps ? pause : 0)
    const edge = Math.round(at * FPS)
    frames.push(edge - prev)
    prev = edge
  })
  return { ok: true, speed, pauseSec: pause, frames, totalFrames: prev }
}

export type Cue = { text: string; startFrame: number; endFrame: number }
const CUE_CHARS = 18
const segmenter = new Intl.Segmenter('ko', { granularity: 'grapheme' })
const graphemes = (s: string) => Array.from(segmenter.segment(s), x => x.segment)

function chunk(text: string): string[] {
  const out: string[] = []
  let cur = ''
  let len = 0
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const g = graphemes(word)
    if (len > 0 && len + 1 + g.length <= CUE_CHARS) {
      cur += ` ${word}`
      len += 1 + g.length
      continue
    }
    if (cur) out.push(cur)
    let rest = g
    while (rest.length > CUE_CHARS) {
      out.push(rest.slice(0, CUE_CHARS).join(''))
      rest = rest.slice(CUE_CHARS)
    }
    cur = rest.join('')
    len = rest.length
  }
  if (cur) out.push(cur)
  return out
}

/** 장면 음성 길이를 글자 수 비율로 나눈다. 마지막 자막은 뒤 쉼까지 남는다. */
export function captionCues(text: string, speechFrames: number, sceneFrames: number): Cue[] {
  let chunks = chunk(text)
  if (!chunks.length) return [{ text: '', startFrame: 0, endFrame: sceneFrames }]
  if (chunks.length > sceneFrames) {
    chunks = [...chunks.slice(0, sceneFrames - 1), chunks.slice(sceneFrames - 1).join(' ')]
  }
  const weights = chunks.map(c => graphemes(c.replace(/\s/g, '')).length)
  const sum = weights.reduce((a, b) => a + b, 0)
  const span = Math.min(speechFrames, sceneFrames)
  let acc = 0
  let start = 0
  return chunks.map((c, i) => {
    acc += weights[i]
    const left = chunks.length - 1 - i
    const end = left === 0 ? sceneFrames : clamp(Math.round((acc / sum) * span), start + 1, sceneFrames - left)
    const cue = { text: c, startFrame: start, endFrame: end }
    start = end
    return cue
  })
}
