import { expect, test } from 'vitest';
import { hashPassword, normalizeUsername, verifyPassword, vnDay } from '../../src/server/auth';
import { PASSWORD, client, makeTestApp, signup } from './helpers';

const DAY = 24 * 3_600_000;

test('đăng ký tạo tài khoản, vườn mới và phiên', async () => {
  const t = makeTestApp();
  const c = client(t);
  const r = await c.post('/api/register', { username: 'lan', password: PASSWORD, displayName: 'Lan' });
  expect(r.status).toBe(200);
  expect(r.body.user.username).toBe('lan');
  expect(r.body.farm.playerName).toBe('Lan');
  expect(r.body.farm.gold).toBe(500);
  expect(r.body.rev).toBe(0);
  expect(r.body.now).toBe(t.clock.now);
  expect(r.body.notices).toEqual({ requests: 0, messages: 0, helps: 0, steals: 0 });
  const me = await c.get('/api/me');
  expect(me.status).toBe(200);
  expect(me.body.user.id).toBe(r.body.user.id);
});

test.each(['La', 'lan anh', 'lân', 'a'.repeat(21), '', 123, null])('tên đăng nhập sai: %s', async (username) => {
  const r = await client(makeTestApp()).post('/api/register', { username, password: PASSWORD, displayName: 'Lan' });
  expect(r.status).toBe(400);
  expect(r.body.error).toBe('bad_username');
});

test('tên đăng nhập được đưa về chữ thường', async () => {
  const t = makeTestApp();
  const r = await client(t).post('/api/register', { username: 'LAN_92', password: PASSWORD, displayName: 'Lan' });
  expect(r.status).toBe(200);
  expect(r.body.user.username).toBe('lan_92');
  expect(normalizeUsername('  Lan_92 ')).toBe('lan_92');
});

test.each(['1234567', 'x'.repeat(73), 12345678, undefined])('mật khẩu sai: %s', async (password) => {
  const r = await client(makeTestApp()).post('/api/register', { username: 'lan', password, displayName: 'Lan' });
  expect(r.status).toBe(400);
  expect(r.body.error).toBe('bad_password');
});

test.each(['', '   ', 'x'.repeat(17), 5])('tên hiển thị sai: %s', async (displayName) => {
  const r = await client(makeTestApp()).post('/api/register', { username: 'lan', password: PASSWORD, displayName });
  expect(r.status).toBe(400);
  expect(r.body.error).toBe('bad_name');
});

test('trùng tên đăng nhập, kể cả khác hoa thường', async () => {
  const t = makeTestApp();
  await signup(t, 'lan');
  const r = await client(t).post('/api/register', { username: 'LAN', password: PASSWORD, displayName: 'Khác' });
  expect(r.status).toBe(409);
  expect(r.body.error).toBe('username_taken');
});

test('đăng nhập đúng và sai', async () => {
  const t = makeTestApp();
  await signup(t, 'lan');
  const c = client(t);
  expect((await c.post('/api/login', { username: 'lan', password: 'saimatkhau' })).body.error).toBe('bad_credentials');
  const ghost = await c.post('/api/login', { username: 'khongco', password: PASSWORD });
  expect(ghost.status).toBe(401);
  expect(ghost.body.error).toBe('bad_credentials');
  expect((await c.get('/api/me')).status).toBe(401);
  const okLogin = await c.post('/api/login', { username: 'Lan', password: PASSWORD });
  expect(okLogin.status).toBe(200);
  expect(okLogin.body.farm.playerName).toBe('Lan');
  expect((await c.get('/api/me')).status).toBe(200);
});

test('sai 5 lần thì khóa 5 phút, kể cả khi sau đó nhập đúng', async () => {
  const t = makeTestApp();
  await signup(t, 'lan');
  const c = client(t);
  for (let i = 0; i < 5; i++) {
    expect((await c.post('/api/login', { username: 'lan', password: 'saimatkhau' })).status).toBe(401);
  }
  const locked = await c.post('/api/login', { username: 'lan', password: PASSWORD });
  expect(locked.status).toBe(429);
  expect(locked.body.error).toBe('locked');
  t.clock.now += 300_001;
  expect((await c.post('/api/login', { username: 'lan', password: PASSWORD })).status).toBe(200);
});

test('đăng nhập đúng xóa bộ đếm sai', async () => {
  const t = makeTestApp();
  await signup(t, 'lan');
  const c = client(t);
  for (let i = 0; i < 4; i++) await c.post('/api/login', { username: 'lan', password: 'saimatkhau' });
  expect((await c.post('/api/login', { username: 'lan', password: PASSWORD })).status).toBe(200);
  for (let i = 0; i < 4; i++) await c.post('/api/login', { username: 'lan', password: 'saimatkhau' });
  expect((await c.post('/api/login', { username: 'lan', password: PASSWORD })).status).toBe(200);
});

test('đăng xuất xóa phiên', async () => {
  const t = makeTestApp();
  const c = await signup(t, 'lan');
  expect((await c.post('/api/logout')).status).toBe(200);
  expect((await c.get('/api/me')).status).toBe(401);
});

test('phiên hết hạn sau 30 ngày không dùng', async () => {
  const t = makeTestApp();
  const c = await signup(t, 'lan');
  t.clock.now += 31 * DAY;
  const r = await c.get('/api/me');
  expect(r.status).toBe(401);
  expect(r.body.error).toBe('unauthenticated');
});

test('phiên đang dùng được gia hạn', async () => {
  const t = makeTestApp();
  const c = await signup(t, 'lan');
  t.clock.now += 20 * DAY;
  expect((await c.get('/api/me')).status).toBe(200);
  t.clock.now += 20 * DAY;
  expect((await c.get('/api/me')).status).toBe(200);
});

test('mật khẩu không lưu ở dạng đọc được', async () => {
  const t = makeTestApp();
  const c = await signup(t, 'lan');
  const user = (await t.store.getUserById(c.userId))!;
  expect(JSON.stringify(user)).not.toContain(PASSWORD);
  expect(await verifyPassword(PASSWORD, user.passwordHash)).toBe(true);
  expect(await verifyPassword('saimatkhau', user.passwordHash)).toBe(false);
  expect(await hashPassword(PASSWORD)).not.toBe(await hashPassword(PASSWORD));
  expect(await verifyPassword(PASSWORD, 'rác')).toBe(false);
});

test('cookie phiên là HttpOnly, SameSite=Lax', async () => {
  const t = makeTestApp();
  const res = await t.app(new Request('http://test/api/register', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ username: 'lan', password: PASSWORD, displayName: 'Lan' }),
  }));
  const cookie = res.headers.getSetCookie()[0]!;
  expect(cookie).toMatch(/^vn_session=/);
  expect(cookie).toMatch(/HttpOnly/);
  expect(cookie).toMatch(/SameSite=Lax/);
  expect(cookie).toMatch(/Path=\//);
  expect(cookie).not.toMatch(/Secure/);
});

test('đường dẫn lạ và thân sai dạng', async () => {
  const t = makeTestApp();
  const c = client(t);
  const nope = await c.get('/api/nope');
  expect(nope.status).toBe(404);
  expect(nope.body.error).toBe('not_found');
  expect(nope.body.now).toBe(t.clock.now);
  for (const [body, type] of [['không phải json', 'application/json'], ['[1,2]', 'application/json'], ['{"username":"lan"}', 'text/plain']] as const) {
    const r = await c.raw('/api/login', body, type);
    expect(r.status).toBe(400);
    expect(r.body.error).toBe('bad_request');
  }
});

test('vnDay tính ngày theo giờ Việt Nam', () => {
  expect(vnDay(Date.UTC(2026, 11, 30, 16, 59, 59))).toBe('2026-12-30');
  expect(vnDay(Date.UTC(2026, 11, 30, 17, 0, 0))).toBe('2026-12-31');
});

test('nhiều lần đăng nhập sai cùng lúc: vẫn chỉ được thử 5 lần rồi bị khóa', async () => {
  const t = makeTestApp();
  await signup(t, 'lan');
  const tries = await Promise.all(
    Array.from({ length: 20 }, () => client(t).post('/api/login', { username: 'lan', password: 'saimatkhau' })),
  );
  expect(tries.filter((r) => r.status === 401)).toHaveLength(5);
  expect(tries.filter((r) => r.status === 429)).toHaveLength(15);
  expect((await client(t).post('/api/login', { username: 'lan', password: PASSWORD })).status).toBe(429);
});

test('phiên được gia hạn thì cookie cũng được gửi lại với hạn mới', async () => {
  const t = makeTestApp();
  const reg = await t.app(new Request('http://test/api/register', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ username: 'lan', password: PASSWORD, displayName: 'Lan' }),
  }));
  const first = reg.headers.getSetCookie()[0]!;
  const cookie = first.split(';')[0]!;
  // Trong ngày đầu: chưa cần gia hạn, không gửi lại cookie.
  const same = await t.app(new Request('http://test/api/me', { headers: { cookie } }));
  expect(same.headers.getSetCookie()).toEqual([]);
  t.clock.now += 2 * DAY;
  const later = await t.app(new Request('http://test/api/me', { headers: { cookie } }));
  expect(later.status).toBe(200);
  expect(later.headers.getSetCookie()).toEqual([first]);
  // Đăng xuất đúng lúc phiên cần gia hạn: cookie bị xóa, không bị gửi lại.
  t.clock.now += 2 * DAY;
  const out = await t.app(new Request('http://test/api/logout', {
    method: 'POST', headers: { cookie, 'content-type': 'application/json' }, body: '{}',
  }));
  expect(out.headers.getSetCookie()).toHaveLength(1);
  expect(out.headers.getSetCookie()[0]).toContain('Max-Age=0');
});

test('tên đăng nhập bắt đầu bằng zz_test_ dành cho kiểm thử, không đăng ký được', async () => {
  const t = makeTestApp();
  const r = await client(t).post('/api/register', { username: 'zz_test_abc', password: PASSWORD, displayName: 'X' });
  expect(r.status).toBe(400);
  expect(r.body.error).toBe('bad_username');
  expect(await t.store.getUserByUsername('zz_test_abc')).toBeNull();
});
