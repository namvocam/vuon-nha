import { expect, test } from 'vitest';
import { VisitSession } from '../../src/game/visit';
import { newFarm, visitFarmView } from '../../src/rules';
import type { FarmState, VisitFarm } from '../../src/rules';

const farm = (name: string, gold = 500): VisitFarm => visitFarmView({ ...newFarm(name), gold }, 'me');
const tilled = (name: string): VisitFarm => {
  const f = farm(name);
  return { ...f, plots: f.plots.map((p, i) => (i === 0 ? { kind: 'tilled' } : p)) };
};

function setup(replies: Record<string, unknown>) {
  const calls: { method: string; path: string; body?: unknown }[] = [];
  const api = {
    async get(path: string) {
      calls.push({ method: 'GET', path });
      return replies[`GET ${path}`] as never;
    },
    async post(path: string, body?: unknown) {
      calls.push({ method: 'POST', path, body });
      const r = replies[`POST ${path}`];
      if (r instanceof Error) throw r;
      return r as never;
    },
  };
  const home: { farm: FarmState; rev: number }[] = [];
  const visit = new VisitSession(api, { now: () => 777 }, { now: 1, owner: { id: 'u1', username: 'minh' }, farm: farm('Minh') }, (f, rev) => home.push({ farm: f, rev }));
  let changes = 0;
  visit.on(() => changes++);
  return { visit, calls, home, changes: () => changes };
}

test('thông tin vườn đang thăm', () => {
  const { visit } = setup({});
  expect(visit.owner).toEqual({ id: 'u1', username: 'minh' });
  expect(visit.playerName).toBe('Minh');
  expect(visit.level).toBe(1);
  expect(visit.plots).toHaveLength(36);
  expect(visit.now()).toBe(777);
});

test('hái trộm: gọi đúng đường dẫn, cập nhật vườn bạn và vườn mình', async () => {
  const mine = { ...newFarm('Tôi'), produce: { cai_trang: 1 } };
  const { visit, calls, home, changes } = setup({
    'POST /api/farms/u1/steal': { now: 2, ok: true, farm: tilled('Minh'), cropId: 'cai_trang', qty: 1, me: { farm: mine, rev: 4 } },
  });
  const res = await visit.act({ type: 'steal', plot: 0 });
  expect(calls).toEqual([{ method: 'POST', path: '/api/farms/u1/steal', body: { plot: 0 } }]);
  expect(res.ok).toBe(true);
  expect(visit.plots[0]).toEqual({ kind: 'tilled' });
  expect(changes()).toBe(1);
  expect(home).toEqual([{ farm: mine, rev: 4 }]);
});

test('giúp: gửi ô và loại sự cố', async () => {
  const { visit, calls, home } = setup({
    'POST /api/farms/u1/help': { now: 2, ok: true, farm: tilled('Minh'), xpGranted: true, me: { farm: newFarm('Tôi'), rev: 1 }, events: [] },
  });
  await visit.act({ type: 'help', plot: 5, kind: 'pest' });
  expect(calls).toEqual([{ method: 'POST', path: '/api/farms/u1/help', body: { plot: 5, kind: 'pest' } }]);
  expect(home).toHaveLength(1);
});

test('bị từ chối: vẫn lấy vườn bạn mới nhất, không đụng vườn mình', async () => {
  const { visit, home, changes } = setup({
    'POST /api/farms/u1/steal': { now: 2, ok: false, reason: 'already_stole', farm: tilled('Minh') },
  });
  const res = await visit.act({ type: 'steal', plot: 0 });
  expect(res).toMatchObject({ ok: false, reason: 'already_stole' });
  expect(visit.plots[0]).toEqual({ kind: 'tilled' });
  expect(changes()).toBe(1);
  expect(home).toEqual([]);
});

test('lỗi của máy chủ được ném ra cho bên gọi xử lý', async () => {
  const boom = new Error('403');
  const { visit, changes } = setup({ 'POST /api/farms/u1/steal': boom });
  await expect(visit.act({ type: 'steal', plot: 0 })).rejects.toBe(boom);
  expect(changes()).toBe(0);
});

test('refresh nạp lại vườn bạn', async () => {
  const { visit, calls, changes } = setup({
    'GET /api/farms/u1': { now: 3, owner: { id: 'u1', username: 'minh' }, farm: { ...tilled('Minh Béo'), level: 3 } },
  });
  await visit.refresh();
  expect(calls).toEqual([{ method: 'GET', path: '/api/farms/u1' }]);
  expect(visit.playerName).toBe('Minh Béo');
  expect(visit.level).toBe(3);
  expect(changes()).toBe(1);
});

test('refresh bắt đầu trước khi một thao tác xong thì kết quả của nó bị bỏ (đã cũ)', async () => {
  let releaseGet: (v: unknown) => void = () => undefined;
  const afterSteal = { ...tilled('Minh'), level: 9 };
  const api = {
    get: () => new Promise<never>((resolve) => { releaseGet = resolve as (v: unknown) => void; }),
    post: async () => ({ now: 2, ok: false, reason: 'already_stole', farm: afterSteal }) as never,
  };
  const visit = new VisitSession(api, { now: () => 777 }, { now: 1, owner: { id: 'u1', username: 'minh' }, farm: farm('Minh') }, () => undefined);
  const refreshing = visit.refresh();
  await visit.act({ type: 'steal', plot: 0 });
  expect(visit.level).toBe(9);
  releaseGet({ now: 1, owner: { id: 'u1', username: 'minh' }, farm: { ...farm('Minh'), level: 1 } });
  await refreshing;
  expect(visit.level).toBe(9);
});
