import { readFileSync } from 'node:fs';
import { build } from 'vite';
import { beforeAll, expect, test } from 'vitest';
import { originalRequest } from '../../src/server/vercelEntry';

type Entry = { fetch(request: Request): Promise<Response> };
let entry: Entry;

beforeAll(async () => {
  // Không đụng tới Supabase: ép dùng bộ nhớ trước khi nạp điểm vào.
  process.env.VUON_NHA_STORE = 'memory';
  // File thật mà Vercel sẽ chạy (bản đóng gói đã commit).
  const file = '../../api/index.js';
  entry = ((await import(/* @vite-ignore */ file)) as { default: Entry }).default;
});

test('điểm vào Vercel trả lời /api/me bằng 401 JSON khi chưa đăng nhập', async () => {
  const res = await entry.fetch(new Request('http://x/api/me'));
  expect(res.status).toBe(401);
  expect(res.headers.get('content-type')).toContain('application/json');
  expect(await res.json()).toMatchObject({ error: 'unauthenticated', now: expect.any(Number) });
});

test('đường dẫn bị rewrite về /api kèm __path vẫn tới đúng chỗ, cả GET lẫn POST', async () => {
  const reg = await entry.fetch(new Request('http://x/api?__path=register', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ username: 'vercel_lan', password: 'matkhau123', displayName: 'Lân' }),
  }));
  expect(reg.status).toBe(200);
  const cookie = reg.headers.get('set-cookie')!.split(';')[0]!;
  const found = await entry.fetch(new Request('http://x/api?__path=users/search&q=vercel', { headers: { cookie } }));
  expect(found.status).toBe(200);
  expect(await entry.fetch(new Request('http://x/api?__path=khong/co')).then((r) => r.status)).toBe(404);
});

test('originalRequest dựng lại đường dẫn gốc và giữ các tham số khác', async () => {
  const same = new Request('http://x/api/farm/command', { method: 'POST', body: '{}' });
  expect(await originalRequest(same)).toBe(same);

  const get = await originalRequest(new Request('https://vuon.example/api?__path=users/search&q=la_n', { headers: { cookie: 'a=b' } }));
  expect(get.url).toBe('https://vuon.example/api/users/search?q=la_n');
  expect(get.headers.get('cookie')).toBe('a=b');

  const post = await originalRequest(new Request('https://vuon.example/api/index?__path=farms/u1/board', {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: '{"text":"chào"}',
  }));
  expect(post.url).toBe('https://vuon.example/api/farms/u1/board');
  expect(post.method).toBe('POST');
  expect(await post.json()).toEqual({ text: 'chào' });

  // Nền tảng đã giữ nguyên đường dẫn gốc: chỉ bỏ tham số thừa.
  const kept = await originalRequest(new Request('https://vuon.example/api/me?__path=me'));
  expect(kept.url).toBe('https://vuon.example/api/me');
});

test('api/index.js đã commit khớp với mã nguồn (chạy `npm run build:api` nếu lệch)', async () => {
  const out = await build({ configFile: 'vite.api.config.ts', logLevel: 'silent', build: { write: false } });
  const chunks = (Array.isArray(out) ? out[0]! : out) as { output: { type: string; code?: string }[] };
  const fresh = chunks.output.find((o) => o.type === 'chunk')!.code!;
  const norm = (s: string) => s.replace(/\r\n/g, '\n').trim();
  expect(norm(readFileSync('api/index.js', 'utf8'))).toBe(norm(fresh));
}, 60_000);
