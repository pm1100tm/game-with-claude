'use client'
import { useCallback, useEffect, useRef, useState } from 'react'
import type { Project } from '../domain'

export class ApiError extends Error {
  constructor(public code: string, message: string, public extra: Record<string, unknown>) { super(message) }
}

export async function api<T>(url: string, method = 'GET', body?: unknown): Promise<T> {
  const raw = body instanceof Blob
  const res = await fetch(url, {
    method, body: body === undefined ? undefined : raw ? body : JSON.stringify(body),
    headers: body === undefined || raw ? undefined : { 'Content-Type': 'application/json' },
  }).catch(() => { throw new ApiError('offline', '프로그램에 연결할 수 없습니다. 터미널에서 실행 중인지 확인하세요.', {}) })
  if (res.status === 204) return undefined as T
  const data = await res.json().catch(() => null)
  if (!res.ok) {
    const { code = 'internal', message = '요청에 실패했습니다.', ...extra } = data?.error ?? {}
    throw new ApiError(code, message, extra)
  }
  return data as T
}
export const errorText = (e: unknown) => (e instanceof Error ? e.message : '알 수 없는 문제가 생겼습니다.')

export type Status = { claude: boolean; google: boolean; googleProblem: string | null; pexels: boolean; chrome: boolean; ffmpeg: boolean; model: string }
export type SaveState = 'saved' | 'saving' | 'error' | 'conflict'

/** 프로젝트를 불러오고 0.6초 뒤 자동 저장한다. 저장은 한 번에 하나만 보낸다. */
export function useProject(id: string) {
  const [project, setProject] = useState<Project | null>(null)
  const [save, setSave] = useState<SaveState>('saved')
  const [error, setError] = useState('')
  const local = useRef<Project | null>(null)
  const dirty = useRef(false)
  const blocked = useRef(false)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const flight = useRef<Promise<void> | null>(null)

  const put = useCallback((p: Project) => { local.current = p; setProject(p) }, [])
  const reload = useCallback(async () => {
    clearTimeout(timer.current)
    try {
      const p = await api<Project>(`/api/projects/${id}`)
      dirty.current = blocked.current = false
      put(p); setSave('saved'); setError('')
    } catch (e) { setError(errorText(e)) }
  }, [id, put])

  /** 남은 수정을 모두 저장한다. 실패하면 던진다. */
  const flush = useCallback(async () => {
    clearTimeout(timer.current)
    for (;;) {
      if (flight.current) { await flight.current; continue }
      if (blocked.current) throw new ApiError('conflict', '다른 탭에서 수정했습니다. 새로 불러와 주세요.', {})
      if (!dirty.current || !local.current) return
      const sent = local.current
      dirty.current = false
      setSave('saving')
      let failed: unknown
      flight.current = api<Project>(`/api/projects/${id}`, 'PUT', sent).then(saved => {
        put(local.current === sent ? saved : { ...local.current!, revision: saved.revision })
        setSave(dirty.current ? 'saving' : 'saved'); setError('')
      }, e => {
        dirty.current = true
        failed = e
        blocked.current = e instanceof ApiError && e.code === 'conflict'
        setSave(blocked.current ? 'conflict' : 'error'); setError(errorText(e))
      }).finally(() => { flight.current = null })
      await flight.current
      if (failed) throw failed
    }
  }, [id, put])

  const update = useCallback((fn: (p: Project) => Project) => {
    if (!local.current || blocked.current) return
    put(fn(local.current))
    dirty.current = true
    setSave('saving')
    clearTimeout(timer.current)
    timer.current = setTimeout(() => { flush().catch(() => {}) }, 600)
  }, [flush, put])

  useEffect(() => { void reload() }, [reload])
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => { if (dirty.current || flight.current) e.preventDefault() }
    window.addEventListener('beforeunload', warn)
    return () => { window.removeEventListener('beforeunload', warn); flush().catch(() => {}) }
  }, [flush])

  return { project, update, flush, reload, save, error }
}
export type ProjectStore = ReturnType<typeof useProject>

/** 버튼 하나의 진행 상태와 오류를 관리한다. */
export function useAction() {
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const run = useCallback(async (name: string, fn: () => Promise<void>) => {
    setBusy(name); setError('')
    try { await fn() } catch (e) { setError(errorText(e)) } finally { setBusy('') }
  }, [])
  return { busy, error, run, setError }
}
