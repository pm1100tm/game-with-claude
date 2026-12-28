import { existsSync, mkdirSync } from 'node:fs'
import { rm, statfs } from 'node:fs/promises'
import path from 'node:path'
import type { DatabaseSync } from 'node:sqlite'
import { dataDir, dataPath } from '../db'
import { stockAllowed, type Graphic, type Project, type Scene } from '../domain'
import { AppError } from '../http'
import { downloadStock } from '../media/pexels'
import { getAsset } from '../media/uploads'
import { CHARS_PER_SEC, countChars, estimateSec } from '../script/split'
import { captionCues, fitTiming, FPS, type Fit } from '../timing'
import { activeProvider, getClip, type Clip, type VoiceProvider } from '../voice'
import { openPainter, type Painter } from './chrome'
import { composeFinal, composeScene, verifyOutput, type SceneInput } from './compose'
import type { FrameInput } from './frame'

export type RenderKind = 'preview' | 'export'
export type RenderDeps = { provider?: () => Promise<VoiceProvider>; openPainter?: () => Promise<Painter>; fetch?: typeof fetch }
export type Snapshot = { project: Project; channelName: string | null }
export type RenderOptions = { id: string; signal?: AbortSignal; onProgress?: (p: number) => void; deps?: RenderDeps }

const ENTER_FRAMES = 12
const HOPELESS_CHARS = 600

async function forScene<T>(p: Project, s: Scene, fn: () => Promise<T>): Promise<T> {
  try {
    return await fn()
  } catch (e) {
    if (e instanceof Error && e.name === 'AbortError') throw e
    if (!(e instanceof AppError)) console.error(e)
    const [status, code, message] = e instanceof AppError ? [e.status, e.code, e.message]
      : [500, 'scene_failed', '이 장면을 처리하지 못했습니다.']
    throw new AppError(status, code, `${p.scenes.indexOf(s) + 1}번째 장면: ${message}`, { sceneId: s.id })
  }
}

export async function measureProject(db: DatabaseSync, p: Project, deps: RenderDeps = {}, signal?: AbortSignal) {
  const provider = await (deps.provider ?? activeProvider)()
  const clips: Clip[] = []
  // 어떤 속도로도 맞출 수 없는 길이면 요금이 드는 음성을 만들지 않고 바로 알려준다.
  const chars = p.scenes.reduce((n, s) => n + countChars(s.text), 0)
  if (chars > HOPELESS_CHARS) {
    const fit: Fit = { ok: false, reason: 'too_long', chars: chars - Math.round(29.5 * CHARS_PER_SEC * p.voice.speed) }
    return { provider: provider.id, commercial: provider.commercial, scenes: p.scenes.map(s => estimateSec(s.text)), clips, fit }
  }
  for (const s of p.scenes) {
    signal?.throwIfAborted()
    clips.push(await forScene(p, s, () => getClip(db, provider, p.voice.name, s.text)))
  }
  const fit: Fit = fitTiming(clips.map(c => c.durationSec), p.scenes.map(s => countChars(s.text)), p.voice.speed)
  return { provider: provider.id, commercial: provider.commercial, scenes: clips.map(c => c.durationSec), clips, fit }
}

export function requireFit(fit: Fit): Extract<Fit, { ok: true }> {
  if (fit.ok) return fit
  throw new AppError(422, fit.reason, fit.reason === 'too_long'
    ? `30초를 넘습니다. 약 ${fit.chars}자를 줄여 주세요.` : `15초보다 짧습니다. 약 ${fit.chars}자를 늘려 주세요.`, { chars: fit.chars })
}

export type ResolvedBase = { base: SceneInput['base']; graphic: Graphic | null; warning: string | null }
export async function resolveBase(db: DatabaseSync, s: Scene, deps: Pick<RenderDeps, 'fetch'> & { stock?: boolean } = {}, signal?: AbortSignal): Promise<ResolvedBase> {
  const bg = s.background
  if (bg.kind === 'graphic') return { base: { kind: 'none' }, graphic: bg.graphic, warning: null }
  if (bg.kind === 'file') {
    const a = getAsset(db, bg.assetId)
    if (!existsSync(a.path)) throw new AppError(404, 'asset_missing', '올린 파일이 지워졌습니다. 다시 올려 주세요.')
    return { base: { kind: a.kind, path: a.path }, graphic: null, warning: null }
  }
  const fallback = (warning: string): ResolvedBase =>
    ({ base: { kind: 'none' }, graphic: { layout: 'title', heading: [...s.text].slice(0, 40).join('') }, warning })
  if (deps.stock === false) return fallback('정치 영상에는 Pexels 영상을 쓸 수 없어 그래픽으로 바꿨습니다.')
  if (!bg.pick) return fallback('스톡 영상을 고르지 않아 그래픽으로 바꿨습니다.')
  try {
    return { base: { kind: 'video', path: await downloadStock(bg.pick, deps, signal) }, graphic: null, warning: null }
  } catch (e) {
    signal?.throwIfAborted()
    return fallback(`${e instanceof AppError ? e.message : '스톡 영상을 받지 못했습니다.'} 그래픽으로 바꿨습니다.`)
  }
}

export async function renderProject(db: DatabaseSync, snap: Snapshot, kind: RenderKind, o: RenderOptions): Promise<{ file: string; warnings: string[] }> {
  const { project: p, channelName } = snap
  const { signal } = o
  let last = 0
  const progress = (v: number) => { if (v > last) o.onProgress?.(last = v) }
  const disk = await statfs(path.dirname(dataPath('out', 'x')))
  if (disk.bavail * disk.bsize < 1024 ** 3) throw new AppError(507, 'disk_full', '저장 공간이 1GB보다 적게 남아 영상을 만들 수 없습니다.')

  const work = path.join(dataDir(), 'work', o.id)
  const file = dataPath('out', `${o.id}.mp4`)
  mkdirSync(work, { recursive: true })
  let painter: Painter | undefined
  let finished = false
  try {
    const m = await measureProject(db, p, o.deps, signal)
    if (kind === 'export' && !m.commercial) throw new AppError(409, 'commercial_voice_required', '업로드용 영상에는 Google 음성 연결이 필요합니다.')
    const fit = requireFit(m.fit)
    progress(0.1)
    painter = await (o.deps?.openPainter ?? openPainter)()
    const warnings: string[] = []
    const parts: string[] = []
    for (const [i, s] of p.scenes.entries()) {
      await forScene(p, s, async () => {
        const { base, graphic, warning } = await resolveBase(db, s, { ...o.deps, stock: stockAllowed(p.category) }, signal)
        if (warning) warnings.push(`${i + 1}번째 장면: ${warning}`)
        const speechFrames = Math.round((m.clips[i].durationSec / fit.speed) * FPS)
        const overlays: SceneInput['overlays'] = []
        for (const [c, cue] of captionCues(s.text, speechFrames, fit.frames[i]).entries()) {
          const len = cue.endFrame - cue.startFrame
          // 영상의 첫 화면은 목록에서 대표 이미지가 되므로 움직임 없이 완성된 상태로 시작한다.
          const animated = i === 0 && c === 0 ? 1 : Math.min(ENTER_FRAMES, len)
          for (let k = 0; k < animated; k++) {
            signal?.throwIfAborted()
            const png = path.join(work, `${i}-${c}-${k}.png`)
            const done = i === 0 && c === 0
            const input: FrameInput = {
              layer: graphic ? 'graphic' : 'overlay', graphic: graphic ?? undefined, caption: cue.text, emphasis: s.emphasis,
              style: p.style, channelName: p.style.showChannel && channelName ? channelName : null,
              badge: s.background.kind === 'stock' && base.kind === 'video' && p.category !== 'humor' ? '자료화면' : null,
              watermark: kind === 'preview',
              tMs: done ? 1000 : ((k + 1) / ENTER_FRAMES) * 400,
              sceneMs: done || i === 0 ? 1000 : ((cue.startFrame + k + 1) / FPS) * 1000,
            }
            await painter!.paint(input, png)
            overlays.push({ png, frames: k === animated - 1 ? len - k : 1 })
          }
        }
        const part = path.join(work, `${i}.mkv`)
        await composeScene({ frames: fit.frames[i], wav: m.clips[i].path, speed: fit.speed, base, overlays }, part, signal)
        parts.push(part)
      })
      progress(0.1 + (0.7 * (i + 1)) / p.scenes.length)
    }
    await composeFinal(parts, fit.totalFrames, file, signal)
    await verifyOutput(file)
    signal?.throwIfAborted()
    finished = true
    progress(1)
    return { file, warnings }
  } finally {
    await painter?.close()
    await rm(work, { recursive: true, force: true })
    if (!finished) await rm(file, { force: true })
  }
}
