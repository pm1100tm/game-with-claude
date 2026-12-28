import { createHash, randomUUID } from 'node:crypto'
import { existsSync } from 'node:fs'
import { rename, rm } from 'node:fs/promises'
import type { DatabaseSync } from 'node:sqlite'
import { dataPath } from '../db'
import { probe } from '../exec'
import { AppError } from '../http'
import { google, googleReady } from './google'
import { sayProvider } from './say'

export { VOICES } from './voices'

export type VoiceProvider = {
  id: 'google' | 'say'
  commercial: boolean
  synth(text: string, voice: string, outWav: string): Promise<void>
}
export type Clip = { path: string; durationSec: number }

export async function activeProvider(): Promise<VoiceProvider> {
  return (await googleReady()) ? google : sayProvider
}

export async function getClip(db: DatabaseSync, provider: VoiceProvider, voice: string, text: string): Promise<Clip> {
  if (!/[\p{L}\p{N}]/u.test(text)) throw new AppError(422, 'empty_speech', '읽을 글자가 없는 장면이 있습니다. 내레이션을 입력하세요.')
  const key = createHash('sha256').update(JSON.stringify([provider.id, voice, text])).digest('hex')
  const hit = db.prepare('SELECT path, duration FROM voice_cache WHERE key=?').get(key)
  if (hit && existsSync(hit.path as string)) return { path: hit.path as string, durationSec: hit.duration as number }

  const file = dataPath('voice', `${key}.wav`)
  const tmp = dataPath('voice', `${randomUUID()}.wav`)
  try {
    await provider.synth(text, voice, tmp)
    const { durationSec } = await probe(tmp)
    if (!(durationSec > 0)) throw new AppError(502, 'voice_failed', '음성이 비어 있습니다. 다시 시도하세요.')
    await rename(tmp, file)
    db.prepare('INSERT OR REPLACE INTO voice_cache VALUES(?,?,?)').run(key, file, durationSec)
    return { path: file, durationSec }
  } finally {
    await rm(tmp, { force: true })
  }
}
