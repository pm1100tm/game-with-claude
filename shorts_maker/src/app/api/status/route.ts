import { existsSync } from 'node:fs'
import { aiModel } from '@/lib/ai/client'
import { run } from '@/lib/exec'
import { route } from '@/lib/http'
import { googleStatus } from '@/lib/voice/google'

export const dynamic = 'force-dynamic'
const CHROME = ['/Applications/Google Chrome.app', `${process.env.HOME}/Applications/Google Chrome.app`]

export const GET = route(async () => {
  const google = await googleStatus()
  return Response.json({
  claude: !!process.env.ANTHROPIC_API_KEY,
  pexels: !!process.env.PEXELS_API_KEY,
  google: google.ready,
  googleProblem: google.problem,
  ffmpeg: await run('ffmpeg', ['-version']).then(() => true, () => false),
  chrome: CHROME.some(p => existsSync(/* turbopackIgnore: true */ p)),
  model: aiModel(),
  })
})
