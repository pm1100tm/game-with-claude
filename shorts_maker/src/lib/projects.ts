import { randomUUID } from 'node:crypto'
import type { DatabaseSync } from 'node:sqlite'
import { projectSchema, type Category, type Project } from './domain'
import { AppError } from './http'
import { suggestStyle } from './style'

export class ConflictError extends AppError {
  constructor() {
    super(409, 'conflict', '다른 탭에서 이 프로젝트를 수정했습니다. 새로 불러와 주세요.')
  }
}

export function createProject(db: DatabaseSync, input: { title: string; category: Category }): Project {
  const now = new Date().toISOString()
  const recent = db.prepare('SELECT json FROM projects ORDER BY rowid DESC LIMIT 5').all().map(r => (JSON.parse(r.json as string) as Project).style)
  const p = projectSchema.parse({
    id: randomUUID(), revision: 1, title: input.title, category: input.category, targetSec: 25,
    scenes: [], sources: [], style: suggestStyle(recent),
    voice: { name: 'Kore', speed: 1 }, factCheck: null, meta: { titles: [], summary: '', hashtags: [] },
    createdAt: now, updatedAt: now,
  })
  db.prepare('INSERT INTO projects VALUES(?,?,?,?)').run(p.id, p.revision, JSON.stringify(p), now)
  return p
}

export function getProject(db: DatabaseSync, id: string): Project | null {
  const row = db.prepare('SELECT json FROM projects WHERE id=?').get(id)
  return row ? projectSchema.parse(JSON.parse(row.json as string)) : null
}

export function requireProject(db: DatabaseSync, id: string): Project {
  const p = getProject(db, id)
  if (!p) throw new AppError(404, 'not_found', '프로젝트를 찾을 수 없습니다.')
  return p
}

export function listProjects(db: DatabaseSync) {
  return db.prepare('SELECT json FROM projects ORDER BY updated_at DESC, rowid DESC').all().map(r => {
    const { id, title, category, updatedAt } = JSON.parse(r.json as string) as Project
    return { id, title, category, updatedAt }
  })
}

export function saveProject(db: DatabaseSync, next: Project): Project {
  const parsed = projectSchema.parse(next)
  const current = requireProject(db, parsed.id)
  const wasAi = new Set(current.scenes.filter(s => s.origin === 'ai').map(s => s.id))
  const wasFact = new Set(current.scenes.filter(s => s.factual).map(s => s.id))
  // 같은 밀리초에 저장해도 목록 순서가 유지되도록 시각을 항상 앞으로 보낸다.
  const last = db.prepare('SELECT max(updated_at) AS t FROM projects').get()!.t as string
  const updatedAt = new Date(Math.max(Date.now(), Date.parse(last) + 1)).toISOString()
  const saved: Project = {
    ...parsed,
    createdAt: current.createdAt,
    scenes: parsed.scenes.map(s => ({ ...s, ...(wasAi.has(s.id) && { origin: 'ai' as const }), ...(wasFact.has(s.id) && { factual: true }) })),
    revision: parsed.revision + 1,
    updatedAt,
  }
  const res = db.prepare('UPDATE projects SET revision=?, json=?, updated_at=? WHERE id=? AND revision=?')
    .run(saved.revision, JSON.stringify(saved), updatedAt, saved.id, parsed.revision)
  if (res.changes === 0) throw new ConflictError()
  return saved
}

export function deleteProject(db: DatabaseSync, id: string): void {
  db.prepare('DELETE FROM projects WHERE id=?').run(id)
}
