import { spawn } from 'node:child_process'

/** 외부 프로그램을 셸 없이 실행한다. */
export function run(cmd: 'ffmpeg' | 'ffprobe' | 'say', args: string[], opts: { signal?: AbortSignal } = {}): Promise<string> {
  return new Promise((resolve, reject) => {
    const head = cmd === 'say' ? [] : ['-hide_banner', '-v', 'error']
    const child = spawn(cmd, [...head, ...args], { stdio: ['ignore', 'pipe', 'pipe'], signal: opts.signal, killSignal: 'SIGKILL' })
    let out = ''
    let err = ''
    child.stdout.setEncoding('utf8').on('data', d => { out += d })
    child.stderr.setEncoding('utf8').on('data', d => { err = (err + d).slice(-4000) })
    child.on('error', reject)
    child.on('close', code => (code === 0 ? resolve(out) : reject(new Error(`${cmd} 실패(${code}): ${err.trim().slice(-800)}`))))
  })
}

export type Probe = {
  durationSec: number; width?: number; height?: number; fps?: number; frames?: number
  hasAudio: boolean; hasVideo: boolean; videoCodec?: string; audioCodec?: string; format: string
}

export async function probe(file: string, formats?: string): Promise<Probe> {
  const j = JSON.parse(await run('ffprobe', [...(formats ? ['-format_whitelist', formats] : []), '-show_format', '-show_streams', '-of', 'json', file]))
  const v = j.streams.find((s: { codec_type: string }) => s.codec_type === 'video')
  const a = j.streams.find((s: { codec_type: string }) => s.codec_type === 'audio')
  const [num, den] = (v?.avg_frame_rate ?? '0/1').split('/').map(Number)
  return {
    durationSec: Number(j.format.duration ?? 0), format: j.format.format_name,
    width: v?.width, height: v?.height, fps: v && den ? num / den : undefined,
    frames: v?.nb_frames ? Number(v.nb_frames) : undefined,
    hasAudio: !!a, hasVideo: !!v, videoCodec: v?.codec_name, audioCodec: a?.codec_name,
  }
}
