import { expect, test } from 'vitest';
import { client, makeTestApp, signup } from './helpers';

const cmd = (id: string, c: unknown) => ({ id, cmd: c });

test('cuốc đất: máy chủ áp lệnh và lưu', async () => {
  const t = makeTestApp();
  const c = await signup(t, 'lan');
  const r = await c.post('/api/farm/command', cmd('cmd-00001', { type: 'till', plot: 0 }));
  expect(r.status).toBe(200);
  expect(r.body.ok).toBe(true);
  expect(r.body.farm.plots[0].kind).toBe('tilled');
  expect(r.body.rev).toBe(1);
  expect(r.body.events).toEqual([]);
  const me = await c.get('/api/me');
  expect(me.body.farm.plots[0].kind).toBe('tilled');
  expect(me.body.rev).toBe(1);
});

test('chưa đăng nhập', async () => {
  const t = makeTestApp();
  const r = await client(t).post('/api/farm/command', cmd('cmd-00001', { type: 'till', plot: 0 }));
  expect(r.status).toBe(401);
  expect((await client(t).get('/api/poll')).status).toBe(401);
});

test('bị luật từ chối: trả lý do và vườn hiện tại', async () => {
  const t = makeTestApp();
  const c = await signup(t, 'lan');
  await c.post('/api/farm/command', cmd('cmd-00001', { type: 'till', plot: 0 }));
  const r = await c.post('/api/farm/command', cmd('cmd-00002', { type: 'till', plot: 0 }));
  expect(r.status).toBe(200);
  expect(r.body).toMatchObject({ ok: false, reason: 'wrong_state', rev: 1 });
  expect(r.body.farm.plots[0].kind).toBe('tilled');
});

test('gửi lại cùng id thì không áp lần hai', async () => {
  const t = makeTestApp();
  const c = await signup(t, 'lan');
  const buy = cmd('cmd-buy-01', { type: 'buySeeds', cropId: 'cai_trang', qty: 5 });
  const first = await c.post('/api/farm/command', buy);
  const again = await c.post('/api/farm/command', buy);
  for (const r of [first, again]) {
    expect(r.body.ok).toBe(true);
    expect(r.body.farm.gold).toBe(450);
    expect(r.body.farm.seeds.cai_trang).toBe(5);
    expect(r.body.rev).toBe(1);
  }
  expect(again.body.events).toEqual([]);
});

test('seed và thời điểm do máy chủ quyết định', async () => {
  const t = makeTestApp();
  const c = await signup(t, 'lan');
  await c.post('/api/farm/command', cmd('cmd-00001', { type: 'buySeeds', cropId: 'cai_trang', qty: 1 }));
  await c.post('/api/farm/command', cmd('cmd-00002', { type: 'till', plot: 0 }));
  t.clock.now += 5_000;
  const r = await c.post('/api/farm/command', { ...cmd('cmd-00003', { type: 'sow', plot: 0, cropId: 'cai_trang', seed: 1 }), now: 1 });
  expect(r.body.ok).toBe(true);
  expect(r.body.farm.plots[0].planting).toMatchObject({ seed: 12345, plantedAt: t.clock.now, stolen: 0, thieves: [] });
  expect(r.body.now).toBe(t.clock.now);
});

test('gieo không cần gửi seed', async () => {
  const t = makeTestApp();
  const c = await signup(t, 'lan');
  await c.post('/api/farm/command', cmd('cmd-00001', { type: 'buySeeds', cropId: 'cai_trang', qty: 1 }));
  await c.post('/api/farm/command', cmd('cmd-00002', { type: 'till', plot: 0 }));
  const r = await c.post('/api/farm/command', cmd('cmd-00003', { type: 'sow', plot: 0, cropId: 'cai_trang' }));
  expect(r.body.ok).toBe(true);
  expect(r.body.farm.plots[0].planting.seed).toBe(12345);
});

test.each([
  ['lệnh lạ', { id: 'cmd-00001', cmd: { type: 'hack' } }],
  ['plot là chuỗi', { id: 'cmd-00001', cmd: { type: 'till', plot: '0' } }],
  ['thiếu plot', { id: 'cmd-00001', cmd: { type: 'till' } }],
  ['cmd null', { id: 'cmd-00001', cmd: null }],
  ['cmd là mảng', { id: 'cmd-00001', cmd: [] }],
  ['thiếu id', { cmd: { type: 'till', plot: 0 } }],
  ['id quá ngắn', { id: 'x', cmd: { type: 'till', plot: 0 } }],
  ['id quá dài', { id: 'x'.repeat(65), cmd: { type: 'till', plot: 0 } }],
  ['qty là chuỗi', { id: 'cmd-00001', cmd: { type: 'buySeeds', cropId: 'cai_trang', qty: '5' } }],
  ['cropId là số', { id: 'cmd-00001', cmd: { type: 'buySeeds', cropId: 7, qty: 5 } }],
  ['kind lạ', { id: 'cmd-00001', cmd: { type: 'treat', plot: 0, kind: 'fire' } }],
  ['tên là số', { id: 'cmd-00001', cmd: { type: 'rename', name: 5 } }],
  ['type kế thừa', { id: 'cmd-00001', cmd: { type: 'constructor' } }],
])('thân sai dạng (%s) → 400, vườn không đổi', async (_name, body) => {
  const t = makeTestApp();
  const c = await signup(t, 'lan');
  const r = await c.post('/api/farm/command', body);
  expect(r.status).toBe(400);
  expect(r.body.error).toBe('bad_request');
  expect((await c.get('/api/me')).body.rev).toBe(0);
});

test('thân không phải JSON → 400', async () => {
  const t = makeTestApp();
  const c = await signup(t, 'lan');
  expect((await c.raw('/api/farm/command', '{{{', 'application/json')).status).toBe(400);
});

test('số vô lý đúng kiểu thì do luật từ chối', async () => {
  const t = makeTestApp();
  const c = await signup(t, 'lan');
  const far = await c.post('/api/farm/command', cmd('cmd-00001', { type: 'till', plot: 1e9 }));
  expect(far.body).toMatchObject({ ok: false, reason: 'bad_plot' });
  const neg = await c.post('/api/farm/command', cmd('cmd-00002', { type: 'buySeeds', cropId: 'cai_trang', qty: -1 }));
  expect(neg.body).toMatchObject({ ok: false, reason: 'bad_quantity' });
  const crop = await c.post('/api/farm/command', cmd('cmd-00003', { type: 'buySeeds', cropId: 'xoai', qty: 1 }));
  expect(crop.body).toMatchObject({ ok: false, reason: 'unknown_crop' });
  expect((await c.get('/api/me')).body.farm.gold).toBe(500);
});

test('xung đột ghi: thử lại tối đa 3 lần', async () => {
  const t = makeTestApp();
  const c = await signup(t, 'lan');
  t.store.failNextSave = 2;
  const r = await c.post('/api/farm/command', cmd('cmd-00001', { type: 'till', plot: 0 }));
  expect(r.body).toMatchObject({ ok: true, rev: 1 });
  t.store.failNextSave = 3;
  const busy = await c.post('/api/farm/command', cmd('cmd-00002', { type: 'till', plot: 1 }));
  expect(busy.status).toBe(503);
  expect(busy.body.error).toBe('busy');
  t.store.failNextSave = 0;
  const me = await c.get('/api/me');
  expect(me.body.rev).toBe(1);
  expect(me.body.farm.plots[1].kind).toBe('wild');
});

test('poll trả vườn, rev, thông báo và giờ máy chủ', async () => {
  const t = makeTestApp();
  const c = await signup(t, 'lan');
  t.clock.now += 1234;
  const r = await c.get('/api/poll');
  expect(r.status).toBe(200);
  expect(r.body.now).toBe(t.clock.now);
  expect(r.body.rev).toBe(0);
  expect(r.body.farm.playerName).toBe('Lan');
  expect(r.body.notices).toEqual({ requests: 0, messages: 0, helps: 0, steals: 0 });
});
