import { mkdirSync, rmSync } from 'node:fs'
import path from 'node:path'
import { DatabaseSync } from 'node:sqlite'

export const dataDir = () => path.resolve(/* turbopackIgnore: true */ process.env.DATA_DIR || 'data')
export function dataPath(...parts: string[]): string {
  const full = path.join(dataDir(), ...parts)
  mkdirSync(path.dirname(full), { recursive: true })
  return full
}

const SCHEMA = `
CREATE TABLE IF NOT EXISTS projects(id TEXT PRIMARY KEY, revision INTEGER NOT NULL, json TEXT NOT NULL, updated_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS jobs(id TEXT PRIMARY KEY, project_id TEXT NOT NULL, kind TEXT NOT NULL, status TEXT NOT NULL,
  progress REAL NOT NULL DEFAULT 0, error TEXT, scene_id TEXT, warnings TEXT NOT NULL DEFAULT '[]', output TEXT,
  snapshot TEXT NOT NULL, created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS assets(id TEXT PRIMARY KEY, kind TEXT NOT NULL, path TEXT NOT NULL, name TEXT NOT NULL, created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS voice_cache(key TEXT PRIMARY KEY, path TEXT NOT NULL, duration REAL NOT NULL);
CREATE TABLE IF NOT EXISTS stock_cache(key TEXT PRIMARY KEY, json TEXT NOT NULL, at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS stock_used(id INTEGER PRIMARY KEY);
CREATE TABLE IF NOT EXISTS ai_usage(project_id TEXT, input INTEGER NOT NULL, output INTEGER NOT NULL, searches INTEGER NOT NULL, usd REAL, at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS settings(key TEXT PRIMARY KEY, value TEXT NOT NULL);
`

export function openDb(file: string = dataPath('app.db')): DatabaseSync {
  const db = new DatabaseSync(file)
  db.exec('PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000;')
  db.exec(SCHEMA)
  return db
}

/** 프로그램이 꺼질 때 진행 중이던 작업을 표시한다. 다시 켤 때 한 번 부른다. */
export function recoverJobs(db: DatabaseSync): void {
  db.exec("UPDATE jobs SET status='interrupted' WHERE status IN ('queued','running')")
}

const g = globalThis as { __shortsDb?: DatabaseSync }
export function appDb(): DatabaseSync {
  if (!g.__shortsDb) {
    g.__shortsDb = openDb()
    recoverJobs(g.__shortsDb)
    rmSync(path.join(dataDir(), 'work'), { recursive: true, force: true })
  }
  return g.__shortsDb
}
