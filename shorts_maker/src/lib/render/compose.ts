import { copyFile, link, mkdtemp, rm, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { probe, run } from '../exec'
import { AppError } from '../http'
import { FPS } from '../timing'

export type SceneInput = {
  frames: number
  wav: string
  speed: number
  base: { kind: 'video'; path: string } | { kind: 'image'; path: string } | { kind: 'none' }
  overlays: { png: string; frames: number }[]
}

const PNG = 'scale=out_color_matrix=bt709:out_range=tv,format=yuva420p'
const BT709 = ['-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv']
const FILL = 'scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,setsar=1,scale=out_color_matrix=bt709:out_range=tv,format=yuv420p'

/** 장면 하나를 정확히 frames 길이의 무손실 음성 MKV로 만든다. */
export async function composeScene(s: SceneInput, out: string, signal?: AbortSignal): Promise<void> {
  const seq = await mkdtemp(path.join(path.dirname(out), 'seq-'))
  try {
    // 번호가 이어지는 이미지로 펼쳐 프레임 단위로 정확히 바뀌게 한다(파일은 하드링크라 용량이 늘지 않는다).
    let n = 0
    for (const o of s.overlays) {
      for (let i = 0; i < o.frames; i++) {
        const to = path.join(seq, `${String(n++).padStart(5, '0')}.png`)
        await link(o.png, to).catch(() => copyFile(o.png, to))
      }
    }
    const sec = s.frames / FPS
    const overlay = ['-framerate', String(FPS), '-i', path.join(seq, '%05d.png')]
    const voice = ['-i', s.wav]
    const inputs = s.base.kind === 'video' ? ['-stream_loop', '-1', '-i', s.base.path]
      : s.base.kind === 'image' ? ['-i', s.base.path] : []
    const at = s.base.kind === 'none' ? 0 : 1
    const video = s.base.kind === 'video' ? `[0:v]fps=${FPS},${FILL}[b];[1:v]${PNG}[o];[b][o]overlay=format=yuv420,format=yuv420p[v]`
      // 두 배로 키운 뒤 확대해 떨림을 줄인다.
      : s.base.kind === 'image' ? `[0:v]scale=2160:3840:force_original_aspect_ratio=increase,crop=2160:3840,setsar=1,scale=out_color_matrix=bt709:out_range=tv,format=yuv420p,`
        + `zoompan=z='1+0.08*on/${s.frames}':x='iw/2-iw/zoom/2':y='ih/2-ih/zoom/2':d=${s.frames}:s=1080x1920:fps=${FPS}[b];[1:v]${PNG}[o];[b][o]overlay=format=yuv420,format=yuv420p[v]`
        : '[0:v]scale=out_color_matrix=bt709:out_range=tv,format=yuv420p[v]'
    const audio = `[${at + 1}:a]atempo=${s.speed.toFixed(6)},aresample=48000,aformat=channel_layouts=stereo,apad,atrim=0:${sec.toFixed(6)}[a]`
    await run('ffmpeg', ['-y', ...inputs, ...overlay, ...voice, '-filter_complex', `${video};${audio}`,
      '-map', '[v]', '-map', '[a]', '-frames:v', String(s.frames), '-r', String(FPS),
      '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '14', ...BT709, '-c:a', 'pcm_s16le', '-f', 'matroska', out], { signal })
  } finally {
    await rm(seq, { recursive: true, force: true })
  }
}

export async function composeFinal(parts: string[], totalFrames: number, out: string, signal?: AbortSignal): Promise<void> {
  const list = `${out}.txt`
  await writeFile(list, parts.map(p => `file '${path.resolve(p).replaceAll("'", "'\\''")}'`).join('\n'))
  const sec = (totalFrames / FPS).toFixed(6)
  try {
    await run('ffmpeg', ['-y', '-f', 'concat', '-safe', '0', '-i', list,
      '-vf', `fps=${FPS}`, '-af', `loudnorm=I=-14:TP=-1.5:LRA=11,aresample=48000,apad,atrim=0:${sec}`,
      '-frames:v', String(totalFrames), '-t', sec, '-c:v', 'libx264', '-preset', 'medium', '-crf', '18', '-pix_fmt', 'yuv420p', ...BT709,
      '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', out], { signal })
  } finally {
    await rm(list, { force: true })
  }
}

export async function verifyOutput(file: string): Promise<void> {
  const p = await probe(file)
  const problems = [
    (p.width !== 1080 || p.height !== 1920) && `크기 ${p.width}×${p.height}`,
    Math.abs((p.fps ?? 0) - FPS) > 0.01 && `초당 ${p.fps}프레임`,
    (p.durationSec < 15 || p.durationSec > 30) && `길이 ${p.durationSec.toFixed(2)}초`,
    (p.videoCodec !== 'h264' || p.audioCodec !== 'aac') && `형식 ${p.videoCodec}/${p.audioCodec}`,
  ].filter(Boolean)
  if (problems.length) throw new AppError(500, 'bad_output', `완성된 영상이 규격에 맞지 않습니다: ${problems.join(', ')}`)
}
