import { MAX_SCENES } from '../domain'

/** 한국어 내레이션 평균 속도(공백 제외 글자/초). 음성을 만들기 전 예상에만 쓴다. */
export const CHARS_PER_SEC = 6.5

export const countChars = (text: string) => [...text.replace(/\s/g, '')].length
export const estimateSec = (text: string) => countChars(text) / CHARS_PER_SEC

export function splitScript(text: string): string[] {
  const byLine = /[\r\n]/.test(text.trim())
  const parts = (byLine ? text.split(/\r?\n|\r/) : text.split(/(?<=[.!?…。！？]["'”’)\]]*)\s+/))
    .map(s => s.trim()).filter(Boolean)
  if (parts.length <= MAX_SCENES) return parts
  const rest = parts.slice(MAX_SCENES - 1).join(byLine ? '\n' : ' ')
  return [...parts.slice(0, MAX_SCENES - 1), rest]
}
