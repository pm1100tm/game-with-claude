export class AppError extends Error {
  constructor(public status: number, public code: string, message: string, public extra: Record<string, unknown> = {}) {
    super(message)
  }
}

type Ctx = { params: Promise<Record<string, string>> }
const LOCAL = /^(127\.0\.0\.1|localhost)(:\d+)?$/

function assertLocal(req: Request) {
  const host = req.headers.get('host') ?? ''
  const origin = req.headers.get('origin')
  const site = req.headers.get('sec-fetch-site')
  const originOk = !origin || origin === `http://${host}`
  const siteOk = !site || site === 'same-origin' || site === 'none'
  if (!LOCAL.test(host) || !originOk || !siteOk) throw new AppError(403, 'forbidden', '이 컴퓨터에서만 사용할 수 있습니다.')
}

/** 모든 API 라우트를 감싼다: 로컬 접속만 허용하고 오류를 JSON으로 바꾼다. */
export function route(fn: (req: Request, params: Record<string, string>) => Promise<Response>) {
  return async (req: Request, ctx: Ctx): Promise<Response> => {
    try {
      assertLocal(req)
      return await fn(req, await ctx.params)
    } catch (e) {
      if (e instanceof AppError) {
        return Response.json({ error: { code: e.code, message: e.message, ...e.extra } }, { status: e.status })
      }
      if (e instanceof Error && e.name === 'ZodError') {
        return Response.json({ error: { code: 'invalid', message: '입력한 내용의 형식이 올바르지 않습니다.' } }, { status: 400 })
      }
      console.error(e)
      return Response.json({ error: { code: 'internal', message: '예상하지 못한 문제가 생겼습니다. 터미널 기록을 확인하세요.' } }, { status: 500 })
    }
  }
}

export async function readJson(req: Request): Promise<unknown> {
  try {
    return await req.json()
  } catch {
    throw new AppError(400, 'invalid', '요청을 읽을 수 없습니다.')
  }
}
