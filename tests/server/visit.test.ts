import { expect, test } from 'vitest';
import { incidentSchedule } from '../../src/rules';
import type { CropId, PlotState } from '../../src/rules';
import { vnDay } from '../../src/server/auth';
import { T0, befriend, client, editFarm, makeTestApp, signup } from './helpers';
import type { TestApp, TestClient } from './helpers';

function seedWhere(pred: (kinds: string[]) => boolean): number {
  for (let s = 0; s < 10_000; s++) if (pred(incidentSchedule(s).map((i) => i.kind))) return s;
  throw new Error('không tìm được seed');
}
const CLEAN = seedWhere((k) => k.length === 0);
const DRY = seedWhere((k) => k.length === 1 && k[0] === 'dry');
const MIN = 60_000;

async function plant(t: TestApp, owner: TestClient, plot: number, cropId: CropId, seed: number): Promise<void> {
  const p: PlotState = { kind: 'planted', planting: { cropId, plantedAt: T0, seed, handled: [], stolen: 0, thieves: [] } };
  await editFarm(t, owner.userId, (s) => ({ ...s, plots: s.plots.map((x, i) => (i === plot ? p : x)) }));
}

/** lan là chủ vườn; minh và hoa là bạn của lan; la là người lạ. */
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
const farmUrl = (c: TestClient) => `/api/farms/${c.userId}`;

test('người lạ, chính mình, id không tồn tại đều bị từ chối', async () => {
  const { t, lan, la } = await setup();
  for (const r of [
    await la.get(farmUrl(lan)),
    await la.post(`${farmUrl(lan)}/help`, { plot: 0, kind: 'dry' }),
    await la.post(`${farmUrl(lan)}/steal`, { plot: 0 }),
    await lan.get(farmUrl(lan)),
    await lan.get('/api/farms/khong-co'),
  ]) {
    expect(r.status).toBe(403);
    expect(r.body.error).toBe('not_friend');
  }
  expect((await client(t).get(farmUrl(lan))).status).toBe(401);
});

test('xem vườn bạn: không lộ vàng, hạt, kho', async () => {
  const { lan, minh } = await setup();
  const r = await minh.get(farmUrl(lan));
  expect(r.status).toBe(200);
  expect(r.body.owner).toEqual({ id: lan.userId, username: 'lan' });
  expect(Object.keys(r.body.farm).sort()).toEqual(['level', 'playerName', 'plots']);
  expect(r.body.farm.playerName).toBe('Lan');
  expect(r.body.farm.plots).toHaveLength(36);
});

test('giúp: sự cố được xử lý cho chủ, khách được 1 kinh nghiệm, có nhật ký', async () => {
  const { t, lan, minh } = await setup();
  await plant(t, lan, 0, 'dua_hau', DRY);
  t.clock.now = T0 + 8 * 60 * MIN - 1;
  const r = await minh.post(`${farmUrl(lan)}/help`, { plot: 0, kind: 'dry' });
  expect(r.status).toBe(200);
  expect(r.body).toMatchObject({ ok: true, xpGranted: true });
  expect(r.body.me.farm.xp).toBe(1);
  expect(r.body.me.rev).toBe(1);
  expect(r.body.events).toContainEqual({ type: 'xp', amount: 1 });
  expect(r.body.farm.plots[0].planting.handled).toEqual(['dry']);
  const owner = (await t.store.getFarm(lan.userId))!;
  expect(owner.state.xp).toBe(0);
  expect(owner.state.plots[0]).toMatchObject({ planting: { handled: ['dry'] } });
  const log = await t.store.listLog(lan.userId, 10);
  expect(log).toHaveLength(1);
  expect(log[0]).toMatchObject({ kind: 'help', actorId: minh.userId, incident: 'dry', plot: 0, cropId: 'dua_hau', qty: 0, at: t.clock.now });
  expect(await t.store.getUserById(minh.userId)).toMatchObject({ helpXpDay: vnDay(t.clock.now), helpXpCount: 1 });
});

test('trần 30 kinh nghiệm giúp mỗi ngày, sang ngày mới thì đếm lại', async () => {
  const { t, lan, minh } = await setup();
  await plant(t, lan, 0, 'dua_hau', DRY);
  await plant(t, lan, 1, 'dua_hau', DRY);
  t.clock.now = T0 + 8 * 60 * MIN - 1;
  await t.store.updateUser(minh.userId, { helpXpDay: vnDay(t.clock.now), helpXpCount: 30 });
  const capped = await minh.post(`${farmUrl(lan)}/help`, { plot: 0, kind: 'dry' });
  expect(capped.body).toMatchObject({ ok: true, xpGranted: false });
  expect(capped.body.me.farm.xp).toBe(0);
  expect(capped.body.farm.plots[0].planting.handled).toEqual(['dry']);
  expect((await t.store.getUserById(minh.userId))!.helpXpCount).toBe(30);
  await t.store.updateUser(minh.userId, { helpXpDay: vnDay(t.clock.now - 24 * 60 * MIN) });
  const next = await minh.post(`${farmUrl(lan)}/help`, { plot: 1, kind: 'dry' });
  expect(next.body).toMatchObject({ ok: true, xpGranted: true });
  expect(await t.store.getUserById(minh.userId)).toMatchObject({ helpXpCount: 1, helpXpDay: vnDay(t.clock.now) });
});

test('giúp sai', async () => {
  const { t, lan, minh } = await setup();
  await plant(t, lan, 0, 'dua_hau', DRY);
  t.clock.now = T0 + 8 * 60 * MIN - 1;
  const wrong = await minh.post(`${farmUrl(lan)}/help`, { plot: 0, kind: 'pest' });
  expect(wrong.status).toBe(200);
  expect(wrong.body).toMatchObject({ ok: false, reason: 'no_incident' });
  expect(wrong.body.farm.plots).toHaveLength(36);
  for (const body of [{ plot: 0, kind: 'fire' }, { plot: '0', kind: 'dry' }, { kind: 'dry' }, { plot: 0.5, kind: 'dry' }]) {
    const r = await minh.post(`${farmUrl(lan)}/help`, body);
    expect(r.status).toBe(400);
    expect(r.body.error).toBe('bad_request');
  }
  expect(await t.store.listLog(lan.userId, 10)).toEqual([]);
});

test('trộm ô chín', async () => {
  const { t, lan, minh } = await setup();
  await plant(t, lan, 0, 'cai_trang', CLEAN);
  t.clock.now = T0 + MIN;
  const r = await minh.post(`${farmUrl(lan)}/steal`, { plot: 0 });
  expect(r.status).toBe(200);
  expect(r.body).toMatchObject({ ok: true, qty: 1, cropId: 'cai_trang' });
  expect(r.body.me.farm.produce.cai_trang).toBe(1);
  expect(r.body.farm.plots[0].planting.stolen).toBe(1);
  expect(r.body.farm.plots[0].planting.thieves).toEqual([minh.userId]);
  expect((await t.store.listLog(lan.userId, 10))[0]).toMatchObject({ kind: 'steal', actorId: minh.userId, qty: 1, cropId: 'cai_trang', plot: 0, incident: null });
  const again = await minh.post(`${farmUrl(lan)}/steal`, { plot: 0 });
  expect(again.body).toMatchObject({ ok: false, reason: 'already_stole' });
});

test('trộm sai', async () => {
  const { t, lan, minh } = await setup();
  await plant(t, lan, 0, 'cai_trang', CLEAN);
  t.clock.now = T0 + MIN - 1;
  expect((await minh.post(`${farmUrl(lan)}/steal`, { plot: 0 })).body).toMatchObject({ ok: false, reason: 'wrong_state' });
  expect((await minh.post(`${farmUrl(lan)}/steal`, { plot: 99 })).body).toMatchObject({ ok: false, reason: 'bad_plot' });
  expect((await minh.post(`${farmUrl(lan)}/steal`, { plot: 'a' })).status).toBe(400);
  expect((await minh.post(`${farmUrl(lan)}/steal`, {})).status).toBe(400);
});

test('khách khác không thấy ai đã trộm', async () => {
  const { t, lan, minh, hoa } = await setup();
  await plant(t, lan, 0, 'cai_trang', CLEAN);
  t.clock.now = T0 + MIN;
  await minh.post(`${farmUrl(lan)}/steal`, { plot: 0 });
  const seen = (await hoa.get(farmUrl(lan))).body.farm.plots[0].planting;
  expect(seen.thieves).toEqual([]);
  expect(seen.stolen).toBe(1);
});

test('chạm trần rồi chủ hái phần còn lại', async () => {
  const { t, lan, minh, hoa } = await setup();
  const ba = await signup(t, 'bao');
  await befriend(lan, ba, 'bao');
  await plant(t, lan, 0, 'cai_trang', CLEAN);
  t.clock.now = T0 + MIN;
  expect((await minh.post(`${farmUrl(lan)}/steal`, { plot: 0 })).body.ok).toBe(true);
  expect((await hoa.post(`${farmUrl(lan)}/steal`, { plot: 0 })).body.ok).toBe(true);
  expect((await ba.post(`${farmUrl(lan)}/steal`, { plot: 0 })).body).toMatchObject({ ok: false, reason: 'nothing_to_steal' });
  const harvest = await lan.post('/api/farm/command', { id: 'cmd-harvest', cmd: { type: 'harvest', plot: 0 } });
  expect(harvest.body.events).toContainEqual({ type: 'harvested', cropId: 'cai_trang', qty: 6, missed: 0, stolen: 2 });
  expect(harvest.body.farm.produce.cai_trang).toBe(6);
});

test('xung đột ghi: thử lại không trộm hai lần; hết lượt thì không đổi gì', async () => {
  const { t, lan, minh, hoa } = await setup();
  await plant(t, lan, 0, 'cai_trang', CLEAN);
  t.clock.now = T0 + MIN;
  t.store.failNextSave = 1;
  const r = await minh.post(`${farmUrl(lan)}/steal`, { plot: 0 });
  expect(r.body).toMatchObject({ ok: true, qty: 1 });
  expect(r.body.farm.plots[0].planting.stolen).toBe(1);
  expect((await t.store.getFarm(minh.userId))!.state.produce.cai_trang).toBe(1);
  expect(await t.store.listLog(lan.userId, 10)).toHaveLength(1);

  t.store.failNextSave = 3;
  const busy = await hoa.post(`${farmUrl(lan)}/steal`, { plot: 0 });
  expect(busy.status).toBe(503);
  expect(busy.body.error).toBe('busy');
  t.store.failNextSave = 0;
  expect((await t.store.getFarm(lan.userId))!.state.plots[0]).toMatchObject({ planting: { stolen: 1 } });
  expect((await t.store.getFarm(hoa.userId))!.state.produce.cai_trang).toBeUndefined();
  expect(await t.store.listLog(lan.userId, 10)).toHaveLength(1);
});

test('bị hủy kết bạn giữa chừng thì thao tác kế tiếp bị từ chối', async () => {
  const { t, lan, minh } = await setup();
  await plant(t, lan, 0, 'cai_trang', CLEAN);
  t.clock.now = T0 + MIN;
  await lan.post('/api/friends/remove', { userId: minh.userId });
  const r = await minh.post(`${farmUrl(lan)}/steal`, { plot: 0 });
  expect(r.status).toBe(403);
  expect(r.body.error).toBe('not_friend');
  expect((await t.store.getFarm(lan.userId))!.state.plots[0]).toMatchObject({ planting: { stolen: 0 } });
});
