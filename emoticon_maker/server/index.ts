import { readFileSync } from 'node:fs';
import { serve } from '@hono/node-server';
import { serveStatic } from '@hono/node-server/serve-static';
import { Hono } from 'hono';
import { createApp } from './app.ts';
import { openDatabase } from './db.ts';

const root = new URL('..', import.meta.url).pathname;
const store = openDatabase(process.env.DB_PATH ?? `${decodeURIComponent(root)}data/conti.sqlite`);
const port = Number(process.env.PORT ?? 8787);

const server = new Hono().route('/', createApp(store));
if (process.env.NODE_ENV === 'production') {
  const dist = `${decodeURIComponent(root)}dist`;
  server.use('/*', serveStatic({ root: dist }));
  server.get('/*', (c) => c.html(readFileSync(`${dist}/index.html`, 'utf8')));
}

// 로그인이 없으므로 이 컴퓨터에서만 접속할 수 있게 한다.
serve({ fetch: server.fetch, port, hostname: '127.0.0.1' }, () => console.log(`콘티 서버: http://127.0.0.1:${port}`));
