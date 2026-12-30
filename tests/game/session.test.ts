import { expect, test } from 'vitest';
import { Session } from '../../src/game/session';
import type { SessionEvent } from '../../src/game/session';
import type { FarmState } from '../../src/rules';
import { MemoryRepository, openRepository } from '../../src/storage/repository';
import type { FarmRepository, LoadResult } from '../../src/storage/repository';

const clock = () => 5_000;
const rnd = () => 7;
function listen(s: Session): SessionEvent[] {
  const events: SessionEvent[] = [];
  s.on((e) => events.push(e));
  return events;
}
class CountingRepo extends MemoryRepository {
  saves = 0;
  override save(state: FarmState) { this.saves++; return super.save(state); }
}

test('chưa có dữ liệu: vườn mới, tên mặc định', () => {
  const s = new Session(new MemoryRepository(), clock, rnd);
  expect(s.startedFresh).toBe(true);
  expect(s.recoveredFromCorrupt).toBe(false);
  expect(s.state.playerName).toBe('Nông dân');
  expect(s.now()).toBe(5_000);
});

test('lệnh thành công: đổi trạng thái, báo changed, lưu', () => {
  const repo = new CountingRepo();
  const s = new Session(repo, clock, rnd);
  const events = listen(s);
  expect(s.dispatch({ type: 'till', plot: 0 })).toBe(true);
  expect(s.state.plots[0]).toEqual({ kind: 'tilled' });
  expect(events).toEqual([{ type: 'changed' }]);
  expect(repo.saves).toBe(1);
});

test('lệnh bị từ chối: báo rejected, không lưu', () => {
  const repo = new CountingRepo();
  const s = new Session(repo, clock, rnd);
  s.dispatch({ type: 'till', plot: 0 });
  const events = listen(s);
  expect(s.dispatch({ type: 'till', plot: 0 })).toBe(false);
  expect(events).toEqual([{ type: 'rejected', reason: 'wrong_state' }]);
  expect(repo.saves).toBe(1);
});

test('sự kiện game được phát trước changed', () => {
  const s = new Session(new MemoryRepository(), clock, rnd);
  const events = listen(s);
  s.dispatch({ type: 'buySeeds', cropId: 'cai_trang', qty: 1 });
  expect(events).toEqual([{ type: 'game', event: { type: 'gold', delta: -10 } }, { type: 'changed' }]);
});

test('phiên sau đọc lại đúng vườn', () => {
  const repo = new MemoryRepository();
  new Session(repo, clock, rnd).dispatch({ type: 'till', plot: 0 });
  const again = new Session(repo, clock, rnd);
  expect(again.startedFresh).toBe(false);
  expect(again.state.plots[0]).toEqual({ kind: 'tilled' });
});

test('dữ liệu hỏng: vườn mới và có cờ báo', () => {
  const repo: FarmRepository = { load: (): LoadResult => ({ kind: 'corrupt' }), save: () => true };
  const s = new Session(repo, clock, rnd);
  expect(s.recoveredFromCorrupt).toBe(true);
  expect(s.startedFresh).toBe(true);
  expect(s.state.gold).toBe(500);
});

test('không lưu được: vẫn chơi tiếp, chỉ cảnh báo một lần', () => {
  const repo: FarmRepository = { load: (): LoadResult => ({ kind: 'none' }), save: () => false };
  const s = new Session(repo, clock, rnd);
  const events = listen(s);
  s.dispatch({ type: 'till', plot: 0 });
  s.dispatch({ type: 'till', plot: 1 });
  s.dispatch({ type: 'till', plot: 2 });
  expect(events.filter((e) => e.type === 'saveFailed')).toHaveLength(1);
  expect(s.state.plots.slice(0, 3).every((p) => p.kind === 'tilled')).toBe(true);
});

test('hủy đăng ký nghe', () => {
  const s = new Session(new MemoryRepository(), clock, rnd);
  const events: SessionEvent[] = [];
  const off = s.on((e) => events.push(e));
  off();
  s.dispatch({ type: 'till', plot: 0 });
  expect(events).toEqual([]);
});

test.each([1.5, -3, 2 ** 40, Number.NaN, Number.POSITIVE_INFINITY])('nextSeed luôn hợp lệ với nguồn %s', (v) => {
  const seed = new Session(new MemoryRepository(), clock, () => v).nextSeed();
  expect(Number.isInteger(seed)).toBe(true);
  expect(seed).toBeGreaterThanOrEqual(0);
  expect(seed).toBeLessThanOrEqual(2 ** 32 - 1);
});

test('localStorage bị chặn hẳn: người chơi được cảnh báo ngay ở lệnh đầu tiên', () => {
  const s = new Session(openRepository(() => { throw new Error('SecurityError'); }), clock, rnd);
  const events = listen(s);
  expect(s.dispatch({ type: 'rename', name: 'An' })).toBe(true);
  expect(events).toContainEqual({ type: 'saveFailed' });
});
