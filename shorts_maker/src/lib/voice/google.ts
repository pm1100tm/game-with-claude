import { writeFile } from 'node:fs/promises'
import { GoogleAuth } from 'google-auth-library'
import { AppError } from '../http'
import type { VoiceProvider } from './index'

type Deps = { getToken: () => Promise<{ token: string; projectId?: string }>; fetch: typeof fetch }

export function googleProvider(deps: Deps): VoiceProvider {
  return {
    id: 'google',
    commercial: true,
    async synth(text, voice, outWav) {
      const { token, projectId } = await deps.getToken()
      const res = await deps.fetch('https://texttospeech.googleapis.com/v1/text:synthesize', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
          ...(projectId ? { 'x-goog-user-project': projectId } : {}),
        },
        body: JSON.stringify({
          input: { text },
          voice: { languageCode: 'ko-KR', name: `ko-KR-Chirp3-HD-${voice}` },
          audioConfig: { audioEncoding: 'LINEAR16' },
        }),
        signal: AbortSignal.timeout(60_000),
      })
      if (res.status === 401 || res.status === 403) {
        throw new AppError(502, 'google_auth', 'Google 음성에 연결할 수 없습니다. 로그인 상태와 Text-to-Speech API 사용 설정을 확인하세요.')
      }
      if (res.status === 429) throw new AppError(502, 'google_quota', 'Google 음성 사용 한도를 넘었습니다. 잠시 뒤 다시 시도하세요.')
      if (!res.ok) throw new AppError(502, 'google_failed', `Google 음성을 만들지 못했습니다(${res.status}).`)
      const { audioContent } = (await res.json()) as { audioContent?: string }
      if (!audioContent) throw new AppError(502, 'google_failed', 'Google이 빈 음성을 보냈습니다.')
      await writeFile(outWav, Buffer.from(audioContent, 'base64'))
    },
  }
}

let auth: GoogleAuth | undefined
async function getToken() {
  auth ??= new GoogleAuth({ scopes: 'https://www.googleapis.com/auth/cloud-platform' })
  try {
    // gcloud의 set-quota-project로 정한 프로젝트도 이 헤더에 들어 있다.
    const h = new Headers(await auth.getRequestHeaders())
    const token = h.get('authorization')?.replace(/^Bearer /i, '')
    if (!token) throw new Error('no token')
    return { token, projectId: process.env.GOOGLE_CLOUD_PROJECT || h.get('x-goog-user-project') || undefined }
  } catch {
    auth = undefined
    throw new AppError(502, 'google_auth', 'Google에 로그인되어 있지 않습니다. README의 음성 설정을 확인하세요.')
  }
}

export type GoogleStatus = { ready: boolean; problem: string | null }
/** 로그인만으로는 API 설정과 결제를 알 수 없어 목소리 목록(무료)을 실제로 받아 본다. */
export async function checkGoogle(deps: Deps = live): Promise<GoogleStatus> {
  let login
  try { login = await deps.getToken() } catch { return { ready: false, problem: null } }
  try {
    const res = await deps.fetch('https://texttospeech.googleapis.com/v1/voices?languageCode=ko-KR', {
      headers: { Authorization: `Bearer ${login.token}`, ...(login.projectId ? { 'x-goog-user-project': login.projectId } : {}) },
      signal: AbortSignal.timeout(8000),
    })
    if (!res.ok) return { ready: false, problem: `Google에 로그인했지만 음성을 쓸 수 없습니다(${res.status}). Text-to-Speech API, 결제, GOOGLE_CLOUD_PROJECT 설정을 확인하세요.` }
    return { ready: true, problem: null }
  } catch { return { ready: false, problem: 'Google 음성 서버에 연결할 수 없습니다. 인터넷 연결을 확인하세요.' } }
}

/** 네트워크가 끊겨도 화면이 멈추지 않도록 짧게만 기다리고 결과를 잠시 기억한다. */
let cached: { at: number; value: Promise<GoogleStatus> } | undefined
export function googleStatus(): Promise<GoogleStatus> {
  if (process.env.GOOGLE_TTS_DISABLED === '1') return Promise.resolve({ ready: false, problem: null })
  if (!cached || Date.now() - cached.at > 60_000) {
    const slow = new Promise<GoogleStatus>(r => setTimeout(r, 10_000, { ready: false, problem: null }).unref())
    cached = { at: Date.now(), value: Promise.race([checkGoogle(), slow]) }
  }
  return cached.value
}
export const googleReady = async () => (await googleStatus()).ready

const live: Deps = { getToken, fetch: (...a) => fetch(...a) }
export const google = googleProvider(live)
