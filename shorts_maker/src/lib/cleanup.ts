import { existsSync, readdirSync } from 'node:fs'
import { rm } from 'node:fs/promises'
import path from 'node:path'
import type { DatabaseSync } from 'node:sqlite'
import { dataDir } from './db'
import type { Project } from './domain'

const KEEP_PREVIEWS = 3
const DAY = 86_400_000

const assetsOf = (p: Project) => p.scenes.flatMap(s => (s.background.kind === 'file' ? [s.background.assetId] : []))
const stockOf = (p: Project) => p.scenes.flatMap(s => (s.background.kind === 'stock' && s.background.pick ? [s.background.pick.id] : []))

/**
 * 더는 쓰지 않는 파일을 지운다. 완성한 업로드용 영상은 프로젝트를 지우기 전까지 건드리지 않는다.
 * - 미리보기: 프로젝트마다 최근 3개만 남긴다.
 * - 올린 파일: 어느 프로젝트나 남은 작업도 쓰지 않고, 올린 지 하루가 지났거나 방금 지운 프로젝트(removed)의 것이면 지운다.
 * - 스톡 파일: 쓰는 곳이 없으면 지운다. 필요하면 다시 받는다.
 */
export async function sweepFiles(db: DatabaseSync, removed?: Project): Promise<void> {
  db.exec("DELETE FROM jobs WHERE status NOT IN ('queued','running') AND project_id NOT IN (SELECT id FROM projects)")
  const previews = db.prepare("SELECT id, project_id, output FROM jobs WHERE kind='preview' AND status='done' ORDER BY created_at DESC, rowid DESC").all()
  const seen = new Map<unknown, number>()
  for (const j of previews) {
    const n = (seen.get(j.project_id) ?? 0) + 1
    seen.set(j.project_id, n)
    if (n <= KEEP_PREVIEWS) continue
    db.prepare('DELETE FROM jobs WHERE id=?').run(j.id)
    if (j.output) await rm(j.output as string, { force: true })
  }

  // 파일을 고르고 지우는 동안에는 기다리지 않아 그 사이 새로 쓰기 시작한 파일을 놓치지 않는다.
  const live = [
    ...db.prepare('SELECT json FROM projects').all().map(r => JSON.parse(r.json as string) as Project),
    ...db.prepare('SELECT snapshot FROM jobs').all().map(r => (JSON.parse(r.snapshot as string) as { project: Project }).project),
  ]
  const usedAssets = new Set(live.flatMap(assetsOf))
  const mine = new Set(removed ? assetsOf(removed) : [])
  const before = new Date(Date.now() - DAY).toISOString()
  const files: string[] = []
  for (const a of db.prepare('SELECT id, path, created_at FROM assets').all()) {
    const id = a.id as string
    if (usedAssets.has(id) || (!mine.has(id) && (a.created_at as string) > before)) continue
    db.prepare('DELETE FROM assets WHERE id=?').run(id)
    files.push(a.path as string)
  }
  const usedStock = new Set(live.flatMap(stockOf).map(id => `${id}.mp4`))
  const stockDir = path.join(dataDir(), 'stock')
  if (existsSync(stockDir)) {
    for (const f of readdirSync(stockDir)) if (/^\d+\.mp4$/.test(f) && !usedStock.has(f)) files.push(path.join(stockDir, f))
  }
  for (const f of files) await rm(f, { force: true })
}
