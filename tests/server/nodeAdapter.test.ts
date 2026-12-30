import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, expect, test } from 'vitest';
import { createAppFromEnv, createStore } from '../../src/server/createStore';
import { MemoryStore } from '../../src/server/memoryStore';
import { toNodeHandler } from '../../src/server/nodeAdapter';
import { PASSWORD, makeTestApp } from './helpers';

let close: (() => Promise<void>) | undefined;
afterEach(async () => {
  await close?.();
  close = undefined;
});

async function serve(app: (req: Request) => Promise<Response>): Promise<string> {
  const server = createServer(toNodeHandler(app));
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  close = () => new Promise((resolve) => server.close(() => resolve()));
  return `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
}

test('yêu cầu thật đi qua máy chủ Node tới app và ngược lại', async () => {
  const base = await serve(makeTestApp().app);
  const reg = await fetch(`${base}/api/register`, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ username: 'lan', password: PASSWORD, displayName: 'Lân' }),
  });
  expect(reg.status).toBe(200);
  expect((await reg.json()).farm.playerName).toBe('Lân');
  const cookie = reg.headers.getSetCookie()[0]!;
  expect(cookie).toMatch(/^vn_session=/);
  const me = await fetch(`${base}/api/me`, { headers: { cookie: cookie.split(';')[0]! } });
  expect(me.status).toBe(200);
  expect(me.headers.get('content-type')).toMatch(/application\/json/);
  expect((await me.json()).user.username).toBe('lan');
  const nope = await fetch(`${base}/api/nope?x=1`);
  expect(nope.status).toBe(404);
  expect((await nope.json()).error).toBe('not_found');
});

test('app ném lỗi thì trả 500 thay vì treo', async () => {
  const base = await serve(async () => { throw new Error('hỏng'); });
  expect((await fetch(`${base}/api/me`)).status).toBe(500);
});

test('createStore: không có Supabase hoặc ép memory thì dùng bộ nhớ', () => {
  const warn = console.warn;
  console.warn = () => {};
  try {
    expect(createStore({})).toBeInstanceOf(MemoryStore);
    expect(createStore({ VUON_NHA_STORE: 'memory', SUPABASE_URL: 'https://x.supabase.co', SUPABASE_SECRET_KEY: 'k' })).toBeInstanceOf(MemoryStore);
  } finally {
    console.warn = warn;
  }
});

test('createAppFromEnv dựng app chạy được với kho bộ nhớ', async () => {
  const app = createAppFromEnv({ VUON_NHA_STORE: 'memory' });
  const res = await app(new Request('http://x/api/me'));
  expect(res.status).toBe(401);
  const body = await res.json();
  expect(Math.abs(body.now - Date.now())).toBeLessThan(5_000);
});
