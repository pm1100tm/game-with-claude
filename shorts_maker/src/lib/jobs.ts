import { randomUUID } from 'node:crypto'
import { rm } from 'node:fs/promises'
import type { DatabaseSync } from 'node:sqlite'
import { sweepFiles } from './cleanup'
import { canExport, stockAllowed, type Project } from './domain'
import { AppError } from './http'
import { markStockUsed } from './media/pexels'
import { requireProject } from './projects'
import { measureProject, renderProject, requireFit, type RenderDeps, type RenderKind, type Snapshot } from './render/pipeline'
import { getChannelName } from './settings'

export { recoverJobs } from './db'

export type Job = {
  id: string; projectId: string; kind: RenderKind
  status: 'queued' | 'running' | 'done' | 'failed' | 'cancelled' | 'interrupted'
  progress: number; error: string | null; sceneId: string | null; warnings: string[]; output: string | null; createdAt: string
}

type Queue = { busy: Promise<void> | null; deps: Map<string, RenderDeps>; running: Map<string, AbortController> }
const g = globalThis as { __shortsQueues?: WeakMap<DatabaseSync, Queue> }
function queueOf(db: DatabaseSync): Queue {
  const all = (g.__shortsQueues ??= new WeakMap())
  let q = all.get(db)
  if (!q) all.set(db, q = { busy: null, deps: new Map(), running: new Map() })
  return q
}

const COLS = 'id, project_id, kind, status, progress, error, scene_id, warnings, output, created_at'
const toJob = (r: Record<string, unknown>): Job => ({
  id: r.id as string, projectId: r.project_id as string, kind: r.kind as RenderKind, status: r.status as Job['status'],
  progress: r.progress as number, error: r.error as string | null, sceneId: r.scene_id as string | null,
  warnings: JSON.parse(r.warnings as string), output: r.output as string | null, createdAt: r.created_at as string,
})

export function getJob(db: DatabaseSync, id: string): Job {
  const row = db.prepare(`SELECT ${COLS} FROM jobs WHERE id=?`).get(id)
  if (!row) throw new AppError(404, 'not_found', '작업을 찾을 수 없습니다.')
  return toJob(row)
}
export function listJobs(db: DatabaseSync, projectId: string): Job[] {
  return db.prepare(`SELECT ${COLS} FROM jobs WHERE project_id=? ORDER BY created_at DESC, rowid DESC LIMIT 20`).all(projectId).map(toJob)
}

function insert(db: DatabaseSync, projectId: string, kind: RenderKind, snapshot: string, deps?: RenderDeps): Job {
  const id = randomUUID()
  db.prepare("INSERT INTO jobs(id, project_id, kind, status, snapshot, created_at) VALUES(?,?,?,'queued',?,?)")
    .run(id, projectId, kind, snapshot, new Date().toISOString())
  const q = queueOf(db)
  if (deps) q.deps.set(id, deps)
  kick(db, q)
  return getJob(db, id)
}

function kick(db: DatabaseSync, q: Queue): void {
  if (q.busy || !db.prepare("SELECT 1 FROM jobs WHERE status='queued' LIMIT 1").get()) return
  q.busy = pump(db, q).finally(() => {
    q.busy = null
    kick(db, q)
  })
}

export function enqueue(db: DatabaseSync, project: Project, kind: RenderKind, deps?: RenderDeps): Job {
  const snap: Snapshot = { project, channelName: getChannelName(db) || null }
  return insert(db, project.id, kind, JSON.stringify(snap), deps)
}

/** 확인할 수 있는 문제는 작업을 만들기 전에 알려준다. */
export async function startRender(db: DatabaseSync, projectId: string, kind: RenderKind, deps?: RenderDeps): Promise<Job> {
  const p = requireProject(db, projectId)
  if (!p.scenes.length) throw new AppError(422, 'no_scenes', '장면이 없습니다. 대본을 먼저 써 주세요.')
  if (kind === 'export' && !canExport(p)) throw new AppError(409, 'fact_check_required', '출처를 보고 사실 확인을 마쳐야 업로드용 영상을 만들 수 있습니다.')
  const m = await measureProject(db, p, deps)
  if (kind === 'export' && !m.commercial) throw new AppError(409, 'commercial_voice_required', '업로드용 영상에는 Google 음성 연결이 필요합니다.')
  requireFit(m.fit)
  return enqueue(db, p, kind, deps)
}

async function pump(db: DatabaseSync, q: Queue): Promise<void> {
  await Promise.resolve()
  for (;;) {
    const row = db.prepare("SELECT id, kind, snapshot FROM jobs WHERE status='queued' ORDER BY created_at, rowid LIMIT 1").get()
    if (!row) return
    const id = row.id as string
    const kind = row.kind as RenderKind
    const snap = JSON.parse(row.snapshot as string) as Snapshot
    const ctl = new AbortController()
    q.running.set(id, ctl)
    db.prepare("UPDATE jobs SET status='running' WHERE id=?").run(id)
    try {
      const out = await renderProject(db, snap, kind, {
        id, signal: ctl.signal, deps: q.deps.get(id),
        onProgress: v => { db.prepare('UPDATE jobs SET progress=? WHERE id=?').run(v, id) },
      })
      if (kind === 'export') {
        if (stockAllowed(snap.project.category)) markStockUsed(db, snap.project.scenes.flatMap(s => (s.background.kind === 'stock' && s.background.pick ? [s.background.pick.id] : [])))
      }
      db.prepare("UPDATE jobs SET status='done', progress=1, output=?, warnings=? WHERE id=?").run(out.file, JSON.stringify(out.warnings), id)
    } catch (e) {
      if (ctl.signal.aborted) {
        db.prepare("UPDATE jobs SET status='cancelled' WHERE id=?").run(id)
      } else {
        if (!(e instanceof AppError)) console.error(e)
        const message = e instanceof AppError ? e.message : '영상을 만들지 못했습니다. 터미널 기록을 확인하세요.'
        const sceneId = e instanceof AppError ? (e.extra.sceneId as string | undefined) ?? null : null
        db.prepare("UPDATE jobs SET status='failed', error=?, scene_id=? WHERE id=?").run(message, sceneId, id)
      }
    } finally {
      q.running.delete(id)
      q.deps.delete(id)
      await sweepFiles(db).catch(console.error) // 정리에 실패해도 완성한 영상은 그대로 둔다
    }
  }
}

export function cancelJob(db: DatabaseSync, id: string): void {
  db.prepare("UPDATE jobs SET status='cancelled' WHERE id=? AND status='queued'").run(id)
  queueOf(db).running.get(id)?.abort()
}

export function retryJob(db: DatabaseSync, id: string, deps?: RenderDeps): Job {
  const job = getJob(db, id)
  if (job.status === 'queued' || job.status === 'running') throw new AppError(409, 'job_active', '아직 진행 중인 작업입니다.')
  const { snapshot } = db.prepare('SELECT snapshot FROM jobs WHERE id=?').get(id)!
  return insert(db, job.projectId, job.kind, snapshot as string, deps)
}

export async function waitForIdle(db: DatabaseSync): Promise<void> {
  const q = queueOf(db)
  while (q.busy) await q.busy
}

export async function deleteJobFiles(db: DatabaseSync, projectId: string): Promise<void> {
  for (const j of listJobs(db, projectId)) cancelJob(db, j.id)
  const rows = db.prepare('SELECT output FROM jobs WHERE project_id=? AND output IS NOT NULL').all(projectId)
  for (const r of rows) await rm(r.output as string, { force: true })
  db.prepare("DELETE FROM jobs WHERE project_id=? AND status NOT IN ('running')").run(projectId)
}
