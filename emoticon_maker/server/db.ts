import { randomUUID, createHash } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import type {
  CreatePartInput, CreateProjectInput, EmoticonDoc, EmoticonItem, Part, Project, ProjectDetail, ProjectSummary,
  UpdateItemInput, UpdateProjectInput,
} from '../src/shared/api/contract.ts';
import { KAKAO_SPECS } from '../src/shared/config/kakao-spec.ts';

type Row = Record<string, string | number | null>;

const emptyDoc = (): EmoticonDoc => ({ version: 1, outline: null, frames: [{ id: randomUUID(), ms: 100, objects: [] }] });

const toProject = (r: Row): Project => ({
  id: r.id as string, type: r.type as Project['type'], title: r.title as string, series: r.series as string,
  author: r.author as string, description: r.description as string, icon: r.icon ? JSON.parse(r.icon as string) : null,
  coverIds: JSON.parse(r.cover_ids as string), createdAt: r.created_at as number, updatedAt: r.updated_at as number,
});
const toItem = (r: Row): EmoticonItem => ({
  id: r.id as string, projectId: r.project_id as string, position: r.position as number, label: r.label as string,
  width: r.width as number, height: r.height as number, doc: JSON.parse(r.doc as string), updatedAt: r.updated_at as number,
});

export function openDatabase(path: string) {
  if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true });
  const db = new DatabaseSync(path);
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;
    CREATE TABLE IF NOT EXISTS projects (
      id TEXT PRIMARY KEY, type TEXT NOT NULL, title TEXT NOT NULL,
      series TEXT NOT NULL DEFAULT '', author TEXT NOT NULL DEFAULT '', description TEXT NOT NULL DEFAULT '',
      icon TEXT, cover_ids TEXT NOT NULL DEFAULT '[]',
      created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL
    ) STRICT;
    CREATE TABLE IF NOT EXISTS items (
      id TEXT PRIMARY KEY, project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
      position INTEGER NOT NULL, label TEXT NOT NULL DEFAULT '',
      width INTEGER NOT NULL, height INTEGER NOT NULL, doc TEXT NOT NULL,
      drawn INTEGER NOT NULL DEFAULT 0, updated_at INTEGER NOT NULL
    ) STRICT;
    CREATE INDEX IF NOT EXISTS items_by_project ON items(project_id, position);
    CREATE TABLE IF NOT EXISTS assets (
      id TEXT PRIMARY KEY, mime TEXT NOT NULL, data BLOB NOT NULL, created_at INTEGER NOT NULL
    ) STRICT;
    CREATE TABLE IF NOT EXISTS parts (
      id TEXT PRIMARY KEY, name TEXT NOT NULL, objects TEXT NOT NULL, created_at INTEGER NOT NULL
    ) STRICT;
  `);

  const transaction = <T>(run: () => T): T => {
    db.exec('BEGIN IMMEDIATE');
    try {
      const result = run();
      db.exec('COMMIT');
      return result;
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  };
  const touch = (projectId: string) => db.prepare('UPDATE projects SET updated_at = ? WHERE id = ?').run(Date.now(), projectId);

  const store = {
    close: () => db.close(),

    listProjects(): ProjectSummary[] {
      const projects = db.prepare('SELECT * FROM projects ORDER BY updated_at DESC').all() as Row[];
      const counts = db.prepare('SELECT COUNT(*) AS total, COALESCE(SUM(drawn), 0) AS drawn FROM items WHERE project_id = ?');
      const samples = db.prepare('SELECT * FROM items WHERE project_id = ? AND drawn = 1 ORDER BY position LIMIT 4');
      return projects.map((row) => {
        const count = counts.get(row.id) as Row;
        return {
          ...toProject(row),
          totalCount: count.total as number,
          drawnCount: count.drawn as number,
          samples: (samples.all(row.id) as Row[]).map(toItem).map(({ id, width, height, doc }) => ({
            id, width, height, doc: { ...doc, frames: doc.frames.slice(-1) },
          })),
        };
      });
    },

    getProject(id: string): ProjectDetail | null {
      const row = db.prepare('SELECT * FROM projects WHERE id = ?').get(id) as Row | undefined;
      if (!row) return null;
      const items = db.prepare('SELECT * FROM items WHERE project_id = ? ORDER BY position').all(id) as Row[];
      return { ...toProject(row), items: items.map(toItem) };
    },

    createProject({ type, title }: CreateProjectInput): ProjectDetail {
      const spec = KAKAO_SPECS[type];
      const id = randomUUID();
      const now = Date.now();
      transaction(() => {
        db.prepare('INSERT INTO projects (id, type, title, created_at, updated_at) VALUES (?, ?, ?, ?, ?)').run(id, type, title, now, now);
        const insert = db.prepare('INSERT INTO items (id, project_id, position, width, height, doc, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)');
        const { width, height } = spec.sizes[0];
        for (let i = 0; i < spec.count; i++) insert.run(randomUUID(), id, i, width, height, JSON.stringify(emptyDoc()), now);
      });
      return store.getProject(id)!;
    },

    updateProject(id: string, patch: UpdateProjectInput): boolean {
      const columns: Record<string, string | null> = {};
      if (patch.title !== undefined) columns.title = patch.title;
      if (patch.series !== undefined) columns.series = patch.series;
      if (patch.author !== undefined) columns.author = patch.author;
      if (patch.description !== undefined) columns.description = patch.description;
      if (patch.icon !== undefined) columns.icon = patch.icon ? JSON.stringify(patch.icon) : null;
      if (patch.coverIds !== undefined) columns.cover_ids = JSON.stringify(patch.coverIds);
      const names = Object.keys(columns);
      const sets = [...names.map((n) => `${n} = ?`), 'updated_at = ?'].join(', ');
      return db.prepare(`UPDATE projects SET ${sets} WHERE id = ?`).run(...names.map((n) => columns[n]), Date.now(), id).changes > 0;
    },

    deleteProject: (id: string): boolean => db.prepare('DELETE FROM projects WHERE id = ?').run(id).changes > 0,

    /** 순서를 저장한다. 프로젝트의 칸 목록과 정확히 일치하지 않으면 거부한다. */
    reorder(projectId: string, ids: string[]): boolean {
      const current = (db.prepare('SELECT id FROM items WHERE project_id = ?').all(projectId) as Row[]).map((r) => r.id as string);
      const requested = new Set(ids);
      if (current.length === 0 || current.length !== ids.length || !current.every((id) => requested.has(id))) return false;
      transaction(() => {
        const update = db.prepare('UPDATE items SET position = ? WHERE id = ?');
        ids.forEach((id, i) => update.run(i, id));
        touch(projectId);
      });
      return true;
    },

    updateItem(id: string, patch: UpdateItemInput): EmoticonItem | null {
      const columns: Record<string, string | number> = {};
      if (patch.label !== undefined) columns.label = patch.label;
      if (patch.width !== undefined) columns.width = patch.width;
      if (patch.height !== undefined) columns.height = patch.height;
      if (patch.doc !== undefined) {
        columns.doc = JSON.stringify(patch.doc);
        columns.drawn = patch.doc.frames.some((f) => f.objects.length > 0) ? 1 : 0;
      }
      const names = Object.keys(columns);
      const sets = [...names.map((n) => `${n} = ?`), 'updated_at = ?'].join(', ');
      const row = db.prepare(`UPDATE items SET ${sets} WHERE id = ? RETURNING *`).get(...names.map((n) => columns[n]), Date.now(), id) as Row | undefined;
      if (!row) return null;
      touch(row.project_id as string);
      return toItem(row);
    },

    saveAsset(mime: string, data: Uint8Array): string {
      const id = createHash('sha256').update(data).digest('hex');
      db.prepare('INSERT OR IGNORE INTO assets (id, mime, data, created_at) VALUES (?, ?, ?, ?)').run(id, mime, data, Date.now());
      return id;
    },
    getAsset(id: string): { mime: string; data: Uint8Array<ArrayBuffer> } | null {
      return (db.prepare('SELECT mime, data FROM assets WHERE id = ?').get(id) as { mime: string; data: Uint8Array<ArrayBuffer> } | undefined) ?? null;
    },

    listParts: (): Part[] => (db.prepare('SELECT * FROM parts ORDER BY created_at DESC').all() as Row[]).map((r) => ({
      id: r.id as string, name: r.name as string, objects: JSON.parse(r.objects as string), createdAt: r.created_at as number,
    })),
    createPart({ name, objects }: CreatePartInput): Part {
      const part = { id: randomUUID(), name, objects, createdAt: Date.now() };
      db.prepare('INSERT INTO parts (id, name, objects, created_at) VALUES (?, ?, ?, ?)').run(part.id, name, JSON.stringify(objects), part.createdAt);
      return part;
    },
    deletePart: (id: string): boolean => db.prepare('DELETE FROM parts WHERE id = ?').run(id).changes > 0,
  };
  return store;
}

export type Store = ReturnType<typeof openDatabase>;
