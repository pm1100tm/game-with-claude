import { rm, writeFile } from 'node:fs/promises'
import { run } from '../exec'
import type { VoiceProvider } from './index'

/** 맥 내장 음성. 약관상 개인적·비상업적 용도라 미리보기에만 쓴다. */
export const sayProvider: VoiceProvider = {
  id: 'say',
  commercial: false,
  async synth(text, _voice, outWav) {
    const txt = `${outWav}.txt`
    await writeFile(txt, text)
    try {
      await run('say', ['-v', 'Yuna', '-f', txt, '-o', outWav, '--file-format=WAVE', '--data-format=LEI16@24000'])
    } finally {
      await rm(txt, { force: true })
    }
  },
}
