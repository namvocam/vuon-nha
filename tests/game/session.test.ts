import { expect, test } from 'vitest';
import { Session } from '../../src/game/session';
import type { SessionEvent } from '../../src/game/session';
import { newFarm } from '../../src/rules';
import type { Command } from '../../src/rules';

const clock = () => 5_000;
const rnd = () => 7;
function setup(idle = true) {
  const sent: Command[] = [];
  const sender = { idle, enqueue: (c: Command) => { sent.push(c); } };
  const s = new Session(newFarm('Lan'), clock, rnd, sender);
  const events: SessionEvent[] = [];
  s.on((e) => events.push(e));
  return { s, sent, sender, events };
}

test('bắt đầu từ vườn máy chủ đưa', () => {
  const { s } = setup();
  expect(s.state.playerName).toBe('Lan');
  expect(s.now()).toBe(5_000);
});

test('lệnh được nhận: đổi ngay, đẩy vào hàng đợi, báo changed', () => {
  const { s, sent, events } = setup();
  expect(s.dispatch({ type: 'till', plot: 0 })).toBe(true);
  expect(s.state.plots[0]).toEqual({ kind: 'tilled' });
  expect(sent).toEqual([{ type: 'till', plot: 0 }]);
  expect(events).toEqual([{ type: 'changed' }]);
});

test('lệnh bị luật từ chối: không gửi lên máy chủ', () => {
  const { s, sent, events } = setup();
  s.dispatch({ type: 'till', plot: 0 });
  events.length = 0;
  expect(s.dispatch({ type: 'till', plot: 0 })).toBe(false);
  expect(sent).toHaveLength(1);
  expect(events).toEqual([{ type: 'rejected', reason: 'wrong_state' }]);
});

test('sự kiện game được phát trước changed', () => {
  const { s, events } = setup();
  s.dispatch({ type: 'buySeeds', cropId: 'cai_trang', qty: 1 });
  expect(events).toEqual([{ type: 'game', event: { type: 'gold', delta: -10 } }, { type: 'changed' }]);
});

test('adopt khi hàng đợi rỗng: lấy vườn máy chủ', () => {
  const { s, events } = setup(true);
  const server = { ...newFarm('Lan'), gold: 42 };
  s.adopt(server, 1);
  expect(s.state).toBe(server);
  expect(events).toEqual([{ type: 'changed' }]);
});

test('adopt khi còn lệnh chờ: giữ vườn đang hiện', () => {
  const { s, events } = setup(false);
  s.adopt({ ...newFarm('Lan'), gold: 42 }, 1);
  expect(s.state.gold).toBe(500);
  expect(events).toEqual([]);
});

test('adopt ép buộc: thay kể cả khi còn lệnh chờ, báo resynced', () => {
  const { s, events } = setup(false);
  s.adopt({ ...newFarm('Lan'), gold: 42 }, 1, true);
  expect(s.state.gold).toBe(42);
  expect(events).toEqual([{ type: 'changed' }, { type: 'resynced' }]);
});

test('adopt bỏ qua vườn cũ hơn vườn đã lấy (câu trả lời tới trễ)', () => {
  const { s, events } = setup(true);
  s.adopt({ ...newFarm('Lan'), gold: 50 }, 5);
  s.adopt({ ...newFarm('Lan'), gold: 40 }, 4);
  expect(s.state.gold).toBe(50);
  expect(events).toEqual([{ type: 'changed' }]);
  s.adopt({ ...newFarm('Lan'), gold: 60 }, 5);
  expect(s.state.gold).toBe(60);
  s.adopt({ ...newFarm('Lan'), gold: 70 }, 6);
  expect(s.state.gold).toBe(70);
});

test('adopt ép buộc nhận cả vườn có rev thấp hơn, và lấy rev đó làm mốc', () => {
  const { s } = setup(true);
  s.adopt({ ...newFarm('Lan'), gold: 50 }, 5);
  s.adopt({ ...newFarm('Lan'), gold: 30 }, 3, true);
  expect(s.state.gold).toBe(30);
  s.adopt({ ...newFarm('Lan'), gold: 40 }, 4);
  expect(s.state.gold).toBe(40);
});

test('rev lúc bắt đầu là mốc đầu tiên', () => {
  const s = new Session(newFarm('Lan'), clock, rnd, { idle: true, enqueue: () => undefined }, 7);
  s.adopt({ ...newFarm('Lan'), gold: 1 }, 6);
  expect(s.state.gold).toBe(500);
});

test('hủy đăng ký nghe', () => {
  const { s } = setup();
  const events: SessionEvent[] = [];
  const off = s.on((e) => events.push(e));
  off();
  s.dispatch({ type: 'till', plot: 1 });
  expect(events).toEqual([]);
});

test.each([1.5, -3, 2 ** 40, Number.NaN, Number.POSITIVE_INFINITY])('nextSeed luôn hợp lệ với nguồn %s', (v) => {
  const seed = new Session(newFarm('A'), clock, () => v, { idle: true, enqueue: () => {} }).nextSeed();
  expect(Number.isInteger(seed)).toBe(true);
  expect(seed).toBeGreaterThanOrEqual(0);
  expect(seed).toBeLessThanOrEqual(2 ** 32 - 1);
});
