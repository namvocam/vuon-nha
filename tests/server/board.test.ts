import { expect, test } from 'vitest';
import { incidentSchedule } from '../../src/rules';
import type { PlotState } from '../../src/rules';
import { T0, befriend, client, editFarm, makeTestApp, signup } from './helpers';
import type { TestClient } from './helpers';

async function setup() {
  const t = makeTestApp();
  const lan = await signup(t, 'lan');
  const minh = await signup(t, 'minh');
  const hoa = await signup(t, 'hoa');
  const la = await signup(t, 'nguoi_la');
  await befriend(lan, minh, 'minh');
  await befriend(lan, hoa, 'hoa');
  return { t, lan, minh, hoa, la };
}
const board = (c: TestClient) => `/api/farms/${c.userId}/board`;
const texts = (r: { body: any }) => r.body.messages.map((m: any) => m.text);

test('bạn viết, chủ đọc', async () => {
  const { t, lan, minh } = await setup();
  const w = await minh.post(board(lan), { text: '  Tưới giúp rồi nhé  ' });
  expect(w.status).toBe(200);
  expect(texts(w)).toEqual(['Tưới giúp rồi nhé']);
  const r = await lan.get(board(lan));
  expect(r.status).toBe(200);
  expect(r.body.messages).toHaveLength(1);
  expect(r.body.messages[0]).toMatchObject({ authorId: minh.userId, authorName: 'Minh', text: 'Tưới giúp rồi nhé', at: t.clock.now, canDelete: true });
  expect(typeof r.body.messages[0].id).toBe('string');
});

test('người lạ không đọc, không viết được; chủ viết lên bảng mình được', async () => {
  const { t, lan, la } = await setup();
  for (const r of [await la.get(board(lan)), await la.post(board(lan), { text: 'chào' }), await la.get('/api/farms/khong-co/board')]) {
    expect(r.status).toBe(403);
    expect(r.body.error).toBe('not_friend');
  }
  expect((await client(t).get(board(lan))).status).toBe(401);
  expect((await lan.post(board(lan), { text: 'Cảm ơn mọi người' })).status).toBe(200);
});

test('thẻ HTML được giữ nguyên văn như chữ', async () => {
  const { lan, minh } = await setup();
  const evil = '<img src=x onerror=alert(1)> <b>hi</b> & "ok"';
  await minh.post(board(lan), { text: evil });
  expect(texts(await lan.get(board(lan)))).toEqual([evil]);
});

test.each([['rỗng', ''], ['toàn khoảng trắng', '   '], ['xuống dòng', 'a\nb'], ['CR', 'a\rb'], ['201 ký tự', 'x'.repeat(201)], ['không phải chuỗi', 123], ['thiếu', undefined]])(
  'lời nhắn sai (%s) → 400 bad_message', async (_n, text) => {
    const { lan, minh } = await setup();
    const r = await minh.post(board(lan), { text });
    expect(r.status).toBe(400);
    expect(r.body.error).toBe('bad_message');
    expect(texts(await lan.get(board(lan)))).toEqual([]);
  });

test('200 ký tự có dấu và biểu tượng vẫn được nhận', async () => {
  const { t, lan, minh } = await setup();
  expect((await minh.post(board(lan), { text: 'ơ'.repeat(200) })).status).toBe(200);
  t.clock.now += 10_000;
  expect((await minh.post(board(lan), { text: '🌽'.repeat(200) })).status).toBe(200);
});

test('mỗi người 1 lời mỗi 10 giây', async () => {
  const { t, lan, minh, hoa } = await setup();
  expect((await minh.post(board(lan), { text: 'một' })).status).toBe(200);
  t.clock.now += 9_999;
  const fast = await minh.post(board(lan), { text: 'hai' });
  expect(fast.status).toBe(429);
  expect(fast.body.error).toBe('too_fast');
  expect((await hoa.post(board(lan), { text: 'người khác không bị chặn' })).status).toBe(200);
  t.clock.now += 1;
  expect((await minh.post(board(lan), { text: 'hai' })).status).toBe(200);
  expect(texts(await lan.get(board(lan)))).toEqual(['hai', 'người khác không bị chặn', 'một']);
});

test('tên người viết lấy lúc xem', async () => {
  const { lan, minh } = await setup();
  await minh.post(board(lan), { text: 'chào' });
  await minh.post('/api/farm/command', { id: 'cmd-rename', cmd: { type: 'rename', name: 'Minh Béo' } });
  expect((await lan.get(board(lan))).body.messages[0].authorName).toBe('Minh Béo');
});

test('quyền xóa: chủ vườn hoặc người viết', async () => {
  const { t, lan, minh, hoa, la } = await setup();
  await minh.post(board(lan), { text: 'của minh' });
  await hoa.post(board(lan), { text: 'của hoa' });
  const seenByHoa = (await hoa.get(board(lan))).body.messages;
  const ofMinh = seenByHoa.find((m: any) => m.text === 'của minh');
  const ofHoa = seenByHoa.find((m: any) => m.text === 'của hoa');
  expect(ofMinh.canDelete).toBe(false);
  expect(ofHoa.canDelete).toBe(true);
  const denied = await hoa.post('/api/board/delete', { id: ofMinh.id });
  expect(denied.status).toBe(403);
  expect(denied.body.error).toBe('forbidden');
  expect((await la.post('/api/board/delete', { id: ofMinh.id })).status).toBe(403);
  expect((await client(t).post('/api/board/delete', { id: ofMinh.id })).status).toBe(401);
  expect((await minh.post('/api/board/delete', { id: ofMinh.id })).status).toBe(200);
  expect((await lan.post('/api/board/delete', { id: ofHoa.id })).status).toBe(200);
  expect(texts(await lan.get(board(lan)))).toEqual([]);
  expect((await lan.post('/api/board/delete', { id: ofHoa.id })).status).toBe(404);
  expect((await lan.post('/api/board/delete', { id: 5 })).status).toBe(400);
});

test('chỉ hiện 50 lời mới nhất', async () => {
  const { t, lan, minh } = await setup();
  for (let i = 0; i < 60; i++) {
    t.clock.now += 10_000;
    await minh.post(board(lan), { text: `lời ${i}` });
  }
  const r = await lan.get(board(lan));
  expect(r.body.messages).toHaveLength(50);
  expect(r.body.messages[0].text).toBe('lời 59');
  expect(r.body.messages[49].text).toBe('lời 10');
});

/** minh giúp ô 0 rồi trộm ô 1 trong vườn lan. */
async function helpAndSteal(t: Awaited<ReturnType<typeof setup>>['t'], lan: TestClient, minh: TestClient) {
  let clean = 0;
  while (incidentSchedule(clean).length > 0) clean++;
  let dry = 0;
  while (!(incidentSchedule(dry).length === 1 && incidentSchedule(dry)[0]!.kind === 'dry')) dry++;
  const plant = (cropId: 'cai_trang' | 'dua_hau', seed: number): PlotState => ({
    kind: 'planted', planting: { cropId, plantedAt: T0, seed, handled: [], stolen: 0, thieves: [] },
  });
  await editFarm(t, lan.userId, (s) => ({
    ...s, plots: s.plots.map((p, i) => (i === 0 ? plant('dua_hau', dry) : i === 1 ? plant('cai_trang', clean) : p)),
  }));
  t.clock.now = T0 + 8 * 3_600_000 - 2;
  expect((await minh.post(`/api/farms/${lan.userId}/help`, { plot: 0, kind: 'dry' })).body.ok).toBe(true);
  t.clock.now += 1;
  expect((await minh.post(`/api/farms/${lan.userId}/steal`, { plot: 1 })).body.ok).toBe(true);
}

test('nhật ký: chỉ chủ vườn xem, mới nhất trước', async () => {
  const { t, lan, minh } = await setup();
  await helpAndSteal(t, lan, minh);
  const r = await lan.get('/api/log');
  expect(r.status).toBe(200);
  expect(r.body.entries).toHaveLength(2);
  expect(r.body.entries[0]).toMatchObject({ actorName: 'Minh', kind: 'steal', plot: 1, cropId: 'cai_trang', qty: 1, incident: null });
  expect(r.body.entries[1]).toMatchObject({ actorName: 'Minh', kind: 'help', plot: 0, cropId: 'dua_hau', qty: 0, incident: 'dry' });
  expect((await minh.get('/api/log')).body.entries).toEqual([]);
  expect((await client(t).get('/api/log')).status).toBe(401);
});

test('thông báo: đếm việc mới, xem rồi thì về 0', async () => {
  const { t, lan, minh, la } = await setup();
  await la.post('/api/friends/request', { username: 'lan' });
  await helpAndSteal(t, lan, minh);
  await minh.post(`/api/farms/${lan.userId}/board`, { text: 'một' });
  t.clock.now += 10_000;
  await minh.post(`/api/farms/${lan.userId}/board`, { text: 'hai' });
  await lan.post(`/api/farms/${lan.userId}/board`, { text: 'chủ tự viết' });
  expect((await lan.get('/api/poll')).body.notices).toEqual({ requests: 1, messages: 2, helps: 1, steals: 1 });
  expect((await lan.get('/api/me')).body.notices).toEqual({ requests: 1, messages: 2, helps: 1, steals: 1 });
  expect((await minh.get('/api/poll')).body.notices).toEqual({ requests: 0, messages: 0, helps: 0, steals: 0 });

  t.clock.now += 1;
  expect((await lan.post('/api/seen', { what: 'board' })).status).toBe(200);
  expect((await lan.get('/api/poll')).body.notices).toEqual({ requests: 1, messages: 0, helps: 1, steals: 1 });
  expect((await lan.post('/api/seen', { what: 'log' })).status).toBe(200);
  expect((await lan.get('/api/poll')).body.notices).toEqual({ requests: 1, messages: 0, helps: 0, steals: 0 });
  const bad = await lan.post('/api/seen', { what: 'x' });
  expect(bad.status).toBe(400);
  expect(bad.body.error).toBe('bad_request');
  expect((await client(t).post('/api/seen', { what: 'log' })).status).toBe(401);
});
