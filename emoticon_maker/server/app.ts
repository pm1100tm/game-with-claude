import { Hono, type Context } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { csrf } from 'hono/csrf';
import { z } from 'zod';
import {
  createPartSchema, createProjectSchema, reorderSchema, updateItemSchema, updateProjectSchema,
} from '../src/shared/api/contract.ts';
import type { Store } from './db.ts';

const MB = 1024 * 1024;

/** 확장자나 Content-Type 대신 실제 바이트로 이미지 종류를 판별한다. */
function sniffImage(b: Uint8Array): string | null {
  const ascii = (from: number, to: number) => String.fromCharCode(...b.subarray(from, to));
  if (b[0] === 0x89 && ascii(1, 4) === 'PNG') return 'image/png';
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
  if (ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WEBP') return 'image/webp';
  return null;
}

class BadRequest extends Error {}

async function body<T extends z.ZodType>(c: Context, schema: T): Promise<z.infer<T>> {
  const parsed = schema.safeParse(await c.req.json().catch(() => undefined));
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    throw new BadRequest(`입력값이 올바르지 않습니다: ${issue.path.join('.') || '본문'} (${issue.message})`);
  }
  return parsed.data;
}

export function createApp(store: Store) {
  const app = new Hono().basePath('/api');
  const notFound = (c: Context, what: string) => c.json({ error: `${what}을(를) 찾을 수 없습니다.` }, 404);

  app.use(csrf());
  app.use(bodyLimit({ maxSize: 25 * MB, onError: (c) => c.json({ error: '파일이 너무 큽니다. 25MB 이하로 줄여 주세요.' }, 413) }));
  app.onError((error, c) => {
    if (error instanceof BadRequest) return c.json({ error: error.message }, 400);
    if ('getResponse' in error && typeof error.getResponse === 'function') return error.getResponse() as Response;
    console.error(error);
    return c.json({ error: '서버에서 오류가 발생했습니다.' }, 500);
  });

  app.get('/projects', (c) => c.json(store.listProjects()));
  app.post('/projects', async (c) => c.json(store.createProject(await body(c, createProjectSchema)), 201));
  app.get('/projects/:id', (c) => {
    const project = store.getProject(c.req.param('id'));
    return project ? c.json(project) : notFound(c, '프로젝트');
  });
  app.patch('/projects/:id', async (c) =>
    store.updateProject(c.req.param('id'), await body(c, updateProjectSchema)) ? c.json({ ok: true }) : notFound(c, '프로젝트'));
  app.delete('/projects/:id', (c) => (store.deleteProject(c.req.param('id')) ? c.json({ ok: true }) : notFound(c, '프로젝트')));
  app.put('/projects/:id/order', async (c) => {
    const { ids } = await body(c, reorderSchema);
    return store.reorder(c.req.param('id'), ids) ? c.json({ ok: true }) : c.json({ error: '칸 목록이 바뀌었습니다. 새로고침해 주세요.' }, 409);
  });

  app.patch('/items/:id', async (c) => {
    const item = store.updateItem(c.req.param('id'), await body(c, updateItemSchema));
    return item ? c.json(item) : notFound(c, '이모티콘');
  });

  app.post('/assets', async (c) => {
    const data = new Uint8Array(await c.req.arrayBuffer());
    const mime = sniffImage(data);
    if (!mime) return c.json({ error: 'PNG, JPG, WebP 이미지만 가져올 수 있습니다.' }, 415);
    return c.json({ id: store.saveAsset(mime, data) }, 201);
  });
  app.get('/assets/:id', (c) => {
    const asset = store.getAsset(c.req.param('id'));
    if (!asset) return notFound(c, '이미지');
    return c.body(asset.data, 200, {
      'Content-Type': asset.mime, 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'public, max-age=31536000, immutable',
    });
  });

  app.get('/parts', (c) => c.json(store.listParts()));
  app.post('/parts', async (c) => c.json(store.createPart(await body(c, createPartSchema)), 201));
  app.delete('/parts/:id', (c) => (store.deletePart(c.req.param('id')) ? c.json({ ok: true }) : notFound(c, '부품')));

  return app;
}
