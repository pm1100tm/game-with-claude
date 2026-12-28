/** 실제 서비스에 가장 작은 요청을 한 번씩 보내 연결을 확인한다. 키 값은 출력하지 않는다.
 *  npm run smoke -- claude google pexels  (이름을 빼면 셋 다) */
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { GoogleAuth } from 'google-auth-library'
import { z } from 'zod'
import { aiDeps, structured } from '../src/lib/ai/client'
import { openDb } from '../src/lib/db'
import { probe } from '../src/lib/exec'
import { searchStock } from '../src/lib/media/pexels'
import { google, googleReady } from '../src/lib/voice/google'
import { VOICES } from '../src/lib/voice/voices'

const db = openDb(':memory:')
const checks: Record<string, () => Promise<string>> = {
  async claude() {
    if (!process.env.ANTHROPIC_API_KEY) return '건너뜀: ANTHROPIC_API_KEY가 없습니다'
    let usd: number | null = 0
    const deps = { ...aiDeps(db, null), onUsage: (u: { usd: number | null }) => { usd = u.usd } }
    await structured(z.object({ ok: z.boolean() }), '짧게 답한다.', 'ok를 true로 답하라.', deps)
    return `연결됨 (모델 ${deps.model}, 비용 ${usd === null ? '알 수 없음' : `약 $${(usd as number).toFixed(4)}`})`
  },
  async google() {
    if (!(await googleReady())) return '건너뜀: Google 로그인이 없습니다'
    const auth = new GoogleAuth({ scopes: 'https://www.googleapis.com/auth/cloud-platform' })
    const headers = new Headers(await auth.getRequestHeaders())
    if (process.env.GOOGLE_CLOUD_PROJECT) headers.set('x-goog-user-project', process.env.GOOGLE_CLOUD_PROJECT)
    const res = await fetch('https://texttospeech.googleapis.com/v1/voices?languageCode=ko-KR', {
      headers,
      signal: AbortSignal.timeout(30_000),
    })
    if (!res.ok) throw new Error(`목소리 목록을 받지 못했습니다(${res.status}). API 사용 설정과 GOOGLE_CLOUD_PROJECT를 확인하세요.`)
    const { voices = [] } = (await res.json()) as { voices?: { name: string }[] }
    const missing = VOICES.filter(v => !voices.some(x => x.name === `ko-KR-Chirp3-HD-${v.name}`)).map(v => v.name)
    if (missing.length) throw new Error(`한국어에 없는 목소리: ${missing.join(', ')}`)
    // 1초 남짓한 음성 하나를 시스템 임시 폴더에 둔다. 정리는 운영체제에 맡긴다.
    const wav = path.join(mkdtempSync(path.join(tmpdir(), 'smoke-')), 'a.wav')
    await google.synth('안녕하세요.', VOICES[0].name, wav)
    return `연결됨 (목소리 ${VOICES.length}개 확인, ${(await probe(wav)).durationSec.toFixed(1)}초 음성 생성)`
  },
  async pexels() {
    if (!process.env.PEXELS_API_KEY) return '건너뜀: PEXELS_API_KEY가 없습니다'
    const found = await searchStock(db, 'city')
    if (!found.length) throw new Error('받을 수 있는 세로 영상이 없습니다. 영상 주소가 pexels.com이 아닐 수 있습니다.')
    return `연결됨 ("city" 세로 영상 ${found.length}개, 파일 주소 ${[...new Set(found.map(f => new URL(f.fileUrl).hostname))].join(', ')})`
  },
}

const names = process.argv.slice(2)
const unknown = names.filter(n => !checks[n])
if (unknown.length) {
  console.error(`모르는 이름: ${unknown.join(', ')} (claude, google, pexels 중에서 고르세요)`)
  process.exit(1)
}
for (const n of names.length ? names : Object.keys(checks)) {
  try {
    console.log(`${n}: ${await checks[n]()}`)
  } catch (e) {
    process.exitCode = 1
    console.error(`${n}: 실패 - ${e instanceof Error ? e.message : '알 수 없는 오류'}`)
  }
}
