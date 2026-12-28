import { expect, test } from 'vitest'
import { estimateSec, splitScript } from '@/lib/script/split'

const squash = (s: string) => s.replace(/\s/g, '')

test('줄바꿈이 있으면 줄 단위로 나눈다', () => {
  expect(splitScript('첫 줄. 이어서.\n\n둘째 줄')).toEqual(['첫 줄. 이어서.', '둘째 줄'])
  expect(splitScript('첫 줄\r\n둘째 줄')).toEqual(['첫 줄', '둘째 줄'])
})
test('줄바꿈이 없으면 문장 단위로 나눈다', () => {
  expect(splitScript('안녕하세요. 반갑습니다! 정말요?')).toEqual(['안녕하세요.', '반갑습니다!', '정말요?'])
})
test('소수점에서는 나누지 않는다', () => {
  expect(splitScript('물가가 3.5% 올랐습니다. 끝.')).toEqual(['물가가 3.5% 올랐습니다.', '끝.'])
})
test('빈 글은 장면이 없다', () => { expect(splitScript('  \n ')).toEqual([]) })
test('10개를 넘으면 나머지를 마지막 장면에 모은다', () => {
  const out = splitScript(Array.from({ length: 12 }, (_, i) => `${i + 1}째`).join('\n'))
  expect(out).toHaveLength(10)
  expect(out[9]).toBe('10째\n11째\n12째')
})
test('글자는 하나도 사라지지 않는다', () => {
  const src = '"정말?" 그가 물었다… 네! 3.5%요. <b>끝</b> 🎉 마침표 없는 꼬리'
  expect(squash(splitScript(src).join(''))).toBe(squash(src))
})
test('예상 길이는 공백을 빼고 센다', () => {
  expect(estimateSec('가'.repeat(65))).toBeCloseTo(10)
  expect(estimateSec('가 '.repeat(65))).toBeCloseTo(10)
})
