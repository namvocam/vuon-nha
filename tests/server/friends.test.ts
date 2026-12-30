import { expect, test } from 'vitest';
import { incidentSchedule } from '../../src/rules';
import type { PlotState } from '../../src/rules';
import { T0, befriend, client, editFarm, makeTestApp, signup } from './helpers';

async function three() {
  const t = makeTestApp();
  return { t, lan: await signup(t, 'lan'), minh: await signup(t, 'minh'), hoa: await signup(t, 'hoa') };
}
const names = (list: { username: string }[]) => list.map((u) => u.username);

test('tìm theo phần đầu tên đăng nhập', async () => {
  const { lan, minh } = await three();
  const short = await minh.get('/api/users/search?q=la');
  expect(short.status).toBe(400);
  expect(short.body.error).toBe('too_short');
  const found = await minh.get('/api/users/search?q=LAN');
  expect(found.body.users).toEqual([{ id: lan.userId, username: 'lan', displayName: 'Lan', level: 1, relation: 'none' }]);
  expect((await lan.get('/api/users/search?q=lan')).body.users).toEqual([]);
  expect((await minh.get('/api/users/search?q=%25%25%25')).body.users).toEqual([]);
});

test('tìm cần đăng nhập', async () => {
  const { t } = await three();
  expect((await client(t).get('/api/users/search?q=lan')).status).toBe(401);
  expect((await client(t).get('/api/friends')).status).toBe(401);
});

test('mời rồi đồng ý', async () => {
  const { lan, minh } = await three();
  const req = await lan.post('/api/friends/request', { username: 'Minh' });
  expect(req.status).toBe(200);
  expect(req.body.status).toBe('pending');
  expect(names((await minh.get('/api/friends')).body.incoming)).toEqual(['lan']);
  expect(names((await lan.get('/api/friends')).body.outgoing)).toEqual(['minh']);
  expect((await minh.get('/api/users/search?q=lan')).body.users[0].relation).toBe('incoming');
  expect((await lan.get('/api/users/search?q=minh')).body.users[0].relation).toBe('outgoing');
  expect((await minh.post('/api/friends/accept', { userId: lan.userId })).status).toBe(200);
  const a = (await lan.get('/api/friends')).body;
  const b = (await minh.get('/api/friends')).body;
  expect(names(a.friends)).toEqual(['minh']);
  expect(names(b.friends)).toEqual(['lan']);
  expect(a.friends[0]).toEqual({ id: minh.userId, username: 'minh', displayName: 'Minh', level: 1, ripe: 0, incidents: 0 });
  expect([a.incoming, a.outgoing, b.incoming, b.outgoing]).toEqual([[], [], [], []]);
  expect((await lan.get('/api/users/search?q=minh')).body.users[0].relation).toBe('friends');
});

test('hai người mời nhau thì thành bạn luôn', async () => {
  const { lan, minh } = await three();
  await lan.post('/api/friends/request', { username: 'minh' });
  const r = await minh.post('/api/friends/request', { username: 'lan' });
  expect(r.body.status).toBe('friends');
  expect(names((await lan.get('/api/friends')).body.friends)).toEqual(['minh']);
});

test('lời mời không hợp lệ', async () => {
  const { lan, minh } = await three();
  expect((await lan.post('/api/friends/request', { username: 'lan' })).body.error).toBe('self');
  const ghost = await lan.post('/api/friends/request', { username: 'khongco' });
  expect(ghost.status).toBe(404);
  expect((await lan.post('/api/friends/request', { username: 5 })).status).toBe(404);
  await lan.post('/api/friends/request', { username: 'minh' });
  const dup = await lan.post('/api/friends/request', { username: 'minh' });
  expect(dup.status).toBe(409);
  expect(dup.body.error).toBe('already_requested');
  await minh.post('/api/friends/accept', { userId: lan.userId });
  expect((await lan.post('/api/friends/request', { username: 'minh' })).body.error).toBe('already_friends');
});

test('người gửi không tự đồng ý được', async () => {
  const { lan, minh } = await three();
  await lan.post('/api/friends/request', { username: 'minh' });
  expect((await lan.post('/api/friends/accept', { userId: minh.userId })).status).toBe(404);
  expect((await lan.post('/api/friends/decline', { userId: minh.userId })).status).toBe(404);
  expect((await lan.get('/api/friends')).body.friends).toEqual([]);
});

test('đồng ý khi không có lời mời', async () => {
  const { lan, minh } = await three();
  expect((await lan.post('/api/friends/accept', { userId: minh.userId })).status).toBe(404);
  expect((await lan.post('/api/friends/accept', { userId: 12 })).status).toBe(400);
});

test('từ chối xóa lời mời, mời lại được', async () => {
  const { lan, minh } = await three();
  await lan.post('/api/friends/request', { username: 'minh' });
  expect((await minh.post('/api/friends/decline', { userId: lan.userId })).status).toBe(200);
  expect((await lan.get('/api/friends')).body.outgoing).toEqual([]);
  expect((await minh.get('/api/friends')).body.friends).toEqual([]);
  expect((await lan.post('/api/friends/request', { username: 'minh' })).body.status).toBe('pending');
});

test('hủy kết bạn có hiệu lực cho cả hai', async () => {
  const { lan, minh } = await three();
  await befriend(lan, minh, 'minh');
  expect((await lan.post('/api/friends/remove', { userId: minh.userId })).status).toBe(200);
  expect((await lan.get('/api/friends')).body.friends).toEqual([]);
  expect((await minh.get('/api/friends')).body.friends).toEqual([]);
  expect((await lan.post('/api/friends/remove', { userId: minh.userId })).status).toBe(404);
});

test('rút lại lời mời đã gửi; bên nhận không rút hộ được', async () => {
  const { lan, minh } = await three();
  await lan.post('/api/friends/request', { username: 'minh' });
  expect((await minh.post('/api/friends/remove', { userId: lan.userId })).status).toBe(404);
  expect((await lan.post('/api/friends/remove', { userId: minh.userId })).status).toBe(200);
  expect((await minh.get('/api/friends')).body.incoming).toEqual([]);
});

test('trần 50 bạn áp cho cả hai phía', async () => {
  const { t, lan, hoa, minh } = await three();
  for (let i = 0; i < 50; i++) {
    await t.store.putRequest(`ma${i}`, lan.userId, T0);
    await t.store.acceptRequest(`ma${i}`, lan.userId);
  }
  const toFull = await hoa.post('/api/friends/request', { username: 'lan' });
  expect(toFull.status).toBe(409);
  expect(toFull.body.error).toBe('friend_limit');
  expect((await lan.post('/api/friends/request', { username: 'hoa' })).body.error).toBe('friend_limit');
  // Lời mời có từ trước khi đầy: đồng ý cũng bị chặn.
  await t.store.putRequest(minh.userId, lan.userId, T0);
  expect((await lan.post('/api/friends/accept', { userId: minh.userId })).body.error).toBe('friend_limit');
});

test('trần 20 lời mời đi đang chờ', async () => {
  const { t, lan } = await three();
  for (let i = 0; i < 20; i++) await t.store.putRequest(lan.userId, `ma${i}`, T0);
  const r = await lan.post('/api/friends/request', { username: 'minh' });
  expect(r.status).toBe(409);
  expect(r.body.error).toBe('request_limit');
});

test('danh sách bạn có số ô chín, số ô có sự cố, sắp theo ô chín', async () => {
  const { t, lan, minh, hoa } = await three();
  await befriend(lan, minh, 'minh');
  await befriend(lan, hoa, 'hoa');
  let clean = 0;
  while (incidentSchedule(clean).length > 0) clean++;
  let dry = 0;
  while (!(incidentSchedule(dry).length === 1 && incidentSchedule(dry)[0]!.kind === 'dry')) dry++;
  const plant = (cropId: 'cai_trang' | 'dua_hau', seed: number): PlotState => ({
    kind: 'planted', planting: { cropId, plantedAt: T0, seed, handled: [], stolen: 0, thieves: [] },
  });
  await editFarm(t, minh.userId, (s) => ({
    ...s, xp: 50,
    plots: s.plots.map((p, i) => (i < 2 ? plant('cai_trang', clean) : i === 2 ? plant('dua_hau', dry) : p)),
  }));
  t.clock.now = T0 + 8 * 3_600_000 - 1;
  const friends = (await lan.get('/api/friends')).body.friends;
  expect(names(friends)).toEqual(['minh', 'hoa']);
  expect(friends[0]).toMatchObject({ username: 'minh', level: 2, ripe: 2, incidents: 1 });
  expect(friends[1]).toMatchObject({ username: 'hoa', ripe: 0, incidents: 0 });
});
