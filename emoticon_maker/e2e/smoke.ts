/** 실제 Chrome으로 그리기부터 ZIP 내보내기까지 확인한다. 사용: npm run e2e */
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { unzipSync } from 'fflate';
import { chromium, type Page } from 'playwright-core';

const out = process.env.E2E_OUT ?? mkdtempSync(join(tmpdir(), 'conti-e2e-'));
mkdirSync(out, { recursive: true });
const PORT = '8799';
const base = `http://127.0.0.1:${PORT}`;
const server = spawn(process.execPath, ['server/index.ts'], {
  env: { ...process.env, NODE_ENV: 'production', PORT, DB_PATH: join(mkdtempSync(join(tmpdir(), 'conti-db-')), 'e2e.sqlite') }, stdio: 'inherit',
});
const browser = await chromium.launch({ channel: 'chrome' });
const step = (name: string) => console.log('✓', name);

try {
  for (let i = 0; i < 50; i++) { if (await fetch(`${base}/api/projects`).then((r) => r.ok, () => false)) break; await new Promise((r) => setTimeout(r, 100)); }
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
  const problems: string[] = [];
  page.on('pageerror', (e) => problems.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') problems.push(m.text()); });
  page.on('dialog', (d) => d.accept());
  const shot = (name: string) => page.screenshot({ path: join(out, `${name}.png`) });

  const createProject = async (title: string, type: string) => {
    await page.goto(base);
    await page.getByRole('button', { name: '새 이모티콘', exact: true }).click();
    await page.getByLabel('이모티콘 이름').fill(title);
    await page.getByRole('radio', { name: type }).check();
    await page.getByRole('button', { name: '만들기', exact: true }).click();
    await page.getByRole('heading', { name: /개 그림/ }).waitFor();
    return new URL(page.url()).pathname.split('/')[2];
  };
  const api = async (id: string) => (await fetch(`${base}/api/projects/${id}`)).json();
  const saved = () => page.getByText('저장됨').waitFor();
  /** 0~1 비율 좌표로 그림판을 조작한다. */
  const pen = async (p: Page, points: [number, number][]) => {
    const b = (await p.getByTestId('artboard').boundingBox())!;
    const at = ([x, y]: [number, number]) => [b.x + b.width * x, b.y + b.height * y] as const;
    await p.mouse.move(...at(points[0]));
    await p.mouse.down();
    for (const q of points.slice(1)) await p.mouse.move(...at(q), { steps: 3 });
    await p.mouse.up();
  };
  const circle = (cx: number, cy: number, r: number, turn = 1.03) => Array.from({ length: 33 }, (_, i): [number, number] =>
    [cx + Math.cos((i / 32) * Math.PI * 2 * turn) * r, cy + Math.sin((i / 32) * Math.PI * 2 * turn) * r]);

  await page.goto(base);
  await page.getByText('첫 장을 펼쳐 보세요').waitFor();
  await shot('01-empty');

  const id = await createProject('감자 테스트', '움직이는 이모티콘');
  assert.equal(await page.getByRole('listitem').count(), 24);
  await page.getByRole('button', { name: '자주 쓰는 표현 채우기' }).click();
  await shot('02-board');
  step('프로젝트 생성, 24칸');

  await page.getByRole('link', { name: /^1번/ }).click();
  await page.getByTestId('artboard').waitFor();
  await pen(page, circle(0.5, 0.5, 0.28));
  await pen(page, [[0.41, 0.44], [0.41, 0.48]]);
  await pen(page, [[0.59, 0.44], [0.59, 0.48]]);
  await pen(page, [[0.43, 0.58], [0.5, 0.62], [0.57, 0.58]]);
  await page.keyboard.press('g');
  const b = (await page.getByTestId('artboard').boundingBox())!;
  await page.mouse.click(b.x + b.width * 0.5, b.y + b.height * 0.35);
  await page.getByText('채운 색').waitFor();
  await page.mouse.click(b.x + b.width * 0.05, b.y + b.height * 0.05);
  await page.getByText(/선이 열려 있어/).waitFor();
  step('펜과 채우기, 바깥 채우기는 거부');

  await page.keyboard.press('t');
  await page.mouse.click(b.x + b.width * 0.5, b.y + b.height * 0.87);
  await page.getByLabel('글자 내용').fill('안녕!');
  await saved();
  await shot('03-editor');
  let project = await api(id);
  assert.deepEqual(project.items[0].doc.frames[0].objects.map((o: { kind: string }) => o.kind), ['image', 'stroke', 'stroke', 'stroke', 'stroke', 'text']);
  step('글자 입력, 자동 저장, 채운 색은 선 아래');

  // 고르기: 글자를 끌어 옮기고 되돌리기
  await page.keyboard.press('Escape');
  await page.getByLabel('글자 내용').blur();
  const before = project.items[0].doc.frames[0].objects[5].m;
  await pen(page, [[0.5, 0.87], [0.3, 0.8]]);
  await page.waitForTimeout(900);
  const moved = (await api(id)).items[0].doc.frames[0].objects[5].m;
  assert.ok(Math.abs(moved[4] - before[4] + 72) < 3, `이동량 ${moved[4] - before[4]}`);
  await page.keyboard.press('Meta+z');
  await page.waitForTimeout(900);
  assert.deepEqual((await api(id)).items[0].doc.frames[0].objects[5].m, before);
  step('끌어 옮기기와 실행 취소');

  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: '흔들흔들' }).click();
  await page.getByRole('button', { name: '전체에 움직임 주기' }).click();
  await page.getByRole('button', { name: '멈추기' }).waitFor();
  await saved();
  await shot('04-motion');
  assert.equal((await api(id)).items[0].doc.frames.length, 12);
  step('모션 프리셋 12프레임');

  // 저장 대기 중에 바로 다음 칸으로 넘어가도 그림이 남아야 한다.
  const onSlot = (n: number) => page.getByText(new RegExp(`^${n}/24`)).waitFor();
  await page.getByRole('button', { name: '다음 이모티콘' }).click();
  await onSlot(2);
  assert.equal(await page.getByRole('button', { name: '흔들흔들' }).getAttribute('aria-pressed'), 'true');
  await page.keyboard.press('b');
  await pen(page, circle(0.5, 0.5, 0.2));
  await page.getByRole('button', { name: '다음 이모티콘' }).click();
  await onSlot(3);
  await page.waitForTimeout(300);
  project = await api(id);
  assert.equal(project.items[1].doc.frames[0].objects.length, 1);
  assert.equal(project.items[2].doc.frames[0].objects.length, 0);
  step('저장 전에 칸을 옮겨도 유실 없음');

  // 부품 저장과 재사용
  await page.getByRole('button', { name: '이전 이모티콘' }).click();
  await onSlot(2);
  await page.keyboard.press('Meta+a');
  await page.getByLabel('부품 이름').fill('동그라미');
  await page.getByRole('button', { name: '저장', exact: true }).click();
  await page.getByTitle('동그라미 추가').waitFor();
  await page.getByRole('button', { name: '다음 이모티콘' }).click();
  await onSlot(3);
  await page.getByTitle('동그라미 추가').click();
  await saved();
  assert.equal((await api(id)).items[2].doc.frames[0].objects.length, 1);
  step('부품 저장과 재사용');

  // 지우개
  await page.keyboard.press('e');
  await pen(page, [[0.2, 0.5], [0.8, 0.5]]);
  await page.waitForTimeout(900);
  assert.equal((await api(id)).items[2].doc.frames[0].objects[0].erasures.length, 1);
  step('지우개');

  // 채팅방 미리보기, 아이콘 선택
  await page.goto(`${base}/projects/${id}`);
  await page.getByRole('group', { name: '아이콘으로 쓸 그림' }).getByRole('button').first().click();
  await page.getByRole('group', { name: '대표 이미지' }).getByRole('button').first().click();
  await page.waitForTimeout(300);
  await shot('05-board-filled');
  await page.getByRole('link', { name: '채팅방 미리보기' }).click();
  await page.getByRole('button', { name: /보내기/ }).first().click();
  await page.getByRole('button', { name: '다크모드' }).click();
  await page.waitForTimeout(400);
  await shot('06-chat');

  await page.getByRole('link', { name: '검사와 내보내기' }).click();
  await page.getByRole('heading', { name: /고칠 곳이/ }).waitFor();
  await page.getByText('움직이는 그림이 1개입니다').waitFor();
  await page.waitForTimeout(300);
  await shot('07-submit');
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: '지금 상태로 내보내기' }).click()]);
  const zipPath = join(out, 'package.zip');
  await download.saveAs(zipPath);
  const files = unzipSync(new Uint8Array(readFileSync(zipPath)));
  const names = Object.keys(files).map((n) => n.normalize('NFC'));
  for (const n of ['제출정보.txt', '아이콘.png', '이모티콘/01.webp', '이모티콘/02.png', '이모티콘/03.png', '프레임/01/12.png']) assert.ok(names.includes(n), `${n} 없음: ${names}`);
  for (const [n, data] of Object.entries(files)) writeFileSync(join(out, n.replaceAll('/', '_')), data);
  step('검사, ZIP 내보내기');

  // 유형별 캔버스 크기
  const bigId = await createProject('큰 테스트', '큰 이모티콘');
  await page.getByRole('link', { name: /^1번/ }).click();
  await pen(page, circle(0.5, 0.5, 0.3));
  await page.getByRole('button', { name: '가로형' }).click();
  await saved();
  const big = (await api(bigId)).items[0];
  assert.deepEqual([big.width, big.height], [540, 300]);
  await shot('08-big');
  step('큰 이모티콘 가로형');

  // 이미지 여러 장 가져오기(번호순), 배경 지우기
  await createProject('가져오기 테스트', '멈춰있는 이모티콘');
  const sample = await page.evaluate(() => ['#ffffff', '#ffffff'].map((bg, i) => {
    const c = document.createElement('canvas'); c.width = 800; c.height = 600;
    const x = c.getContext('2d')!; x.fillStyle = bg; x.fillRect(0, 0, 800, 600); x.fillStyle = i ? '#3d6fe0' : '#e5383b'; x.beginPath(); x.arc(400, 300, 200, 0, 7); x.fill();
    return c.toDataURL('image/png').split(',')[1];
  }));
  await page.locator('input[type=file]').setInputFiles(sample.map((s, i) => ({ name: `${i ? 10 : 2}.png`, mimeType: 'image/png', buffer: Buffer.from(s, 'base64') })));
  await page.getByText('그림 2개를 가져왔습니다.').waitFor();
  await page.getByRole('link', { name: /^1번/ }).click();
  await page.getByTestId('artboard').waitFor();
  await page.keyboard.press('Meta+a');
  await page.getByRole('button', { name: '단색 배경 지우기' }).click();
  await page.waitForTimeout(1200);
  await shot('09-import');
  step('이미지 가져오기와 배경 지우기');

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${base}/projects/${id}`);
  await page.waitForTimeout(400);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), '모바일 가로 넘침');
  await shot('10-mobile');
  await page.goto(base);
  await page.waitForTimeout(400);
  await shot('11-list-mobile');

  assert.deepEqual(problems, []);
  console.log(`\n모두 통과. 결과물: ${out}`);
} catch (error) {
  const [page] = browser.contexts()[0]?.pages() ?? [];
  await page?.screenshot({ path: join(out, 'fail.png') });
  console.error(`실패 화면: ${join(out, 'fail.png')}`);
  throw error;
} finally {
  await browser.close();
  server.kill();
}
