import { expect, test } from 'vitest';
import { Session } from '../../src/game/session';
import type { SessionEvent } from '../../src/game/session';

const clock = () => 5_000;
const rnd = () => 7;
function listen(s: Session): SessionEvent[] {
  const events: SessionEvent[] = [];
  s.on((e) => events.push(e));
  return events;
}

test('vườn mới, tên mặc định', () => {
  const s = new Session(clock, rnd);
  expect(s.state.playerName).toBe('Nông dân');
  expect(s.now()).toBe(5_000);
});

test('lệnh thành công: đổi trạng thái, báo changed', () => {
  const s = new Session(clock, rnd);
  const events = listen(s);
  expect(s.dispatch({ type: 'till', plot: 0 })).toBe(true);
  expect(s.state.plots[0]).toEqual({ kind: 'tilled' });
  expect(events).toEqual([{ type: 'changed' }]);
});

test('lệnh bị từ chối: báo rejected', () => {
  const s = new Session(clock, rnd);
  s.dispatch({ type: 'till', plot: 0 });
  const events = listen(s);
  expect(s.dispatch({ type: 'till', plot: 0 })).toBe(false);
  expect(events).toEqual([{ type: 'rejected', reason: 'wrong_state' }]);
});

test('sự kiện game được phát trước changed', () => {
  const s = new Session(clock, rnd);
  const events = listen(s);
  s.dispatch({ type: 'buySeeds', cropId: 'cai_trang', qty: 1 });
  expect(events).toEqual([{ type: 'game', event: { type: 'gold', delta: -10 } }, { type: 'changed' }]);
});

test('hủy đăng ký nghe', () => {
  const s = new Session(clock, rnd);
  const events: SessionEvent[] = [];
  const off = s.on((e) => events.push(e));
  off();
  s.dispatch({ type: 'till', plot: 0 });
  expect(events).toEqual([]);
});

test.each([1.5, -3, 2 ** 40, Number.NaN, Number.POSITIVE_INFINITY])('nextSeed luôn hợp lệ với nguồn %s', (v) => {
  const seed = new Session(clock, () => v).nextSeed();
  expect(Number.isInteger(seed)).toBe(true);
  expect(seed).toBeGreaterThanOrEqual(0);
  expect(seed).toBeLessThanOrEqual(2 ** 32 - 1);
});
