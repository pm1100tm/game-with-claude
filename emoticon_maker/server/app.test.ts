import { beforeEach, describe, expect, it } from 'vitest';
import type { EmoticonDoc, ProjectDetail } from '../src/shared/api/contract.ts';
import { KAKAO_SPECS } from '../src/shared/config/kakao-spec.ts';
import { createApp } from './app.ts';
import { openDatabase } from './db.ts';

let app: ReturnType<typeof createApp>;
beforeEach(() => { app = createApp(openDatabase(':memory:')); });

const send = (path: string, method: string, data?: unknown) =>
  app.request(`/api${path}`, { method, headers: { 'content-type': 'application/json' }, body: data === undefined ? undefined : JSON.stringify(data) });
const create = async (type = 'still') => (await (await send('/projects', 'POST', { type, title: '테스트' })).json()) as ProjectDetail;
const doc: EmoticonDoc = {
  version: 1, outline: null,
  frames: [{ id: 'f', ms: 100, objects: [{ id: 'o', kind: 'shape', shape: 'ellipse', w: 10, h: 10, fill: '#ff0000', stroke: null, strokeWidth: 0, m: [1, 0, 0, 1, 5, 5], opacity: 1 }] }],
};

describe('projects', () => {
  it.each(Object.values(KAKAO_SPECS))('$name: 규격 개수만큼 칸을 만든다', async (spec) => {
    const p = await create(spec.type);
    expect(p.items).toHaveLength(spec.count);
    expect(p.items[0]).toMatchObject({ width: spec.sizes[0].width, height: spec.sizes[0].height });
  });
  it('그림을 저장하면 완성 수에 반영된다', async () => {
    const p = await create();
    expect((await send(`/items/${p.items[3].id}`, 'PATCH', { doc, label: '안녕' })).status).toBe(200);
    const [summary] = await (await send('/projects', 'GET')).json();
    expect(summary).toMatchObject({ drawnCount: 1, totalCount: 32 });
    expect(summary.samples).toHaveLength(1);
  });
  it('순서를 바꾸고, 목록이 맞지 않으면 거부한다', async () => {
    const p = await create();
    const ids = p.items.map((i) => i.id).reverse();
    expect((await send(`/projects/${p.id}/order`, 'PUT', { ids })).status).toBe(200);
    expect((await (await send(`/projects/${p.id}`, 'GET')).json()).items[0].id).toBe(ids[0]);
    expect((await send(`/projects/${p.id}/order`, 'PUT', { ids: ids.slice(1) })).status).toBe(409);
    expect((await send(`/projects/${p.id}/order`, 'PUT', { ids: [ids[0], ...ids.slice(0, -1)] })).status).toBe(409);
  });
  it('삭제하면 칸도 함께 사라진다', async () => {
    const p = await create();
    await send(`/projects/${p.id}`, 'DELETE');
    expect((await send(`/items/${p.items[0].id}`, 'PATCH', { label: 'x' })).status).toBe(404);
  });
  it('잘못된 입력은 400', async () => {
    expect((await send('/projects', 'POST', { type: 'nope', title: 'x' })).status).toBe(400);
    const p = await create();
    expect((await send(`/items/${p.items[0].id}`, 'PATCH', { doc: { version: 1, frames: [] } })).status).toBe(400);
  });
});

describe('assets', () => {
  it('이미지는 저장하고 그 외 파일은 거부한다', async () => {
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10]);
    const saved = await app.request('/api/assets', { method: 'POST', headers: { 'content-type': 'image/png' }, body: png });
    const { id } = await saved.json();
    const loaded = await app.request(`/api/assets/${id}`);
    expect(loaded.headers.get('content-type')).toBe('image/png');
    expect(new Uint8Array(await loaded.arrayBuffer())).toEqual(png);
    expect((await app.request('/api/assets', { method: 'POST', headers: { 'content-type': 'image/png' }, body: '<svg onload=alert(1)>' })).status).toBe(415);
  });
  it('다른 사이트에서 보낸 요청은 막는다', async () => {
    const res = await app.request('http://localhost/api/projects', {
      method: 'POST', headers: { 'content-type': 'text/plain', origin: 'https://evil.example' }, body: JSON.stringify({ type: 'still', title: 'x' }),
    });
    expect(res.status).toBe(403);
  });
});
