import { afterEach, describe, expect, test } from 'vitest';
import { applyCommand, newFarm } from '../../src/rules';
import type { Command, FarmState, Result } from '../../src/rules';
import { ok, reason } from './helpers';

const T0 = 1_000;
const seen: FarmState[] = [];
function run(s: FarmState, cmd: Command): Result {
  const r = applyCommand(s, cmd, T0);
  if (r.ok) seen.push(r.state);
  return r;
}
afterEach(() => {
  for (const s of seen.splice(0)) {
    expect(Number.isSafeInteger(s.gold) && s.gold >= 0).toBe(true);
  }
});

const BAD_QTY = [0, -1, 1.5, Number.NaN, Number.POSITIVE_INFINITY, 1e12, 10000];

describe('mua hạt', () => {
  test('mua 5 cải trắng', () => {
    const r = ok(run(newFarm('An'), { type: 'buySeeds', cropId: 'cai_trang', qty: 5 }));
    expect(r.state.gold).toBe(450);
    expect(r.state.seeds.cai_trang).toBe(5);
    expect(r.events).toEqual([{ type: 'gold', delta: -50 }]);
  });

  test('mua cộng dồn', () => {
    let s = ok(run(newFarm('An'), { type: 'buySeeds', cropId: 'cai_trang', qty: 5 })).state;
    s = ok(run(s, { type: 'buySeeds', cropId: 'cai_trang', qty: 2 })).state;
    expect(s.seeds.cai_trang).toBe(7);
  });

  test('tiêu đúng hết vàng thì được', () => {
    const r = ok(run(newFarm('An'), { type: 'buySeeds', cropId: 'cai_trang', qty: 50 }));
    expect(r.state.gold).toBe(0);
  });

  test('thiếu vàng', () => {
    expect(reason(run(newFarm('An'), { type: 'buySeeds', cropId: 'cai_trang', qty: 51 }))).toBe('not_enough_gold');
  });

  test('chưa đủ cấp', () => {
    expect(reason(run(newFarm('An'), { type: 'buySeeds', cropId: 'ngo', qty: 1 }))).toBe('level_too_low');
  });

  test('cây không tồn tại', () => {
    expect(reason(run(newFarm('An'), { type: 'buySeeds', cropId: 'xoai', qty: 1 } as never))).toBe('unknown_crop');
  });

  test.each(BAD_QTY)('số lượng vô lý: %s', (qty) => {
    const s = newFarm('An');
    expect(reason(run(s, { type: 'buySeeds', cropId: 'cai_trang', qty }))).toBe('bad_quantity');
    expect(s.gold).toBe(500);
  });

  test('số lượng lớn nhất hợp lệ', () => {
    const rich: FarmState = { ...newFarm('An'), gold: 100_000 };
    expect(ok(run(rich, { type: 'buySeeds', cropId: 'cai_trang', qty: 9999 })).state.gold).toBe(10);
  });
});

describe('bán nông sản', () => {
  const stocked = (): FarmState => ({ ...newFarm('An'), produce: { cai_trang: 8, ca_rot: 10 } });

  test('bán 3 cải trắng', () => {
    const r = ok(run(stocked(), { type: 'sellProduce', cropId: 'cai_trang', qty: 3 }));
    expect(r.state.gold).toBe(509);
    expect(r.state.produce.cai_trang).toBe(5);
    expect(r.state.xp).toBe(0);
    expect(r.events).toEqual([{ type: 'gold', delta: 9 }]);
  });

  test('bán quá số có', () => {
    expect(reason(run(stocked(), { type: 'sellProduce', cropId: 'cai_trang', qty: 9 }))).toBe('not_enough_produce');
    expect(reason(run(stocked(), { type: 'sellProduce', cropId: 'ngo', qty: 1 }))).toBe('not_enough_produce');
  });

  test('cây không tồn tại', () => {
    expect(reason(run(stocked(), { type: 'sellProduce', cropId: 'xoai', qty: 1 } as never))).toBe('unknown_crop');
  });

  test.each(BAD_QTY)('số lượng vô lý: %s', (qty) => {
    const s = stocked();
    expect(reason(run(s, { type: 'sellProduce', cropId: 'cai_trang', qty }))).toBe('bad_quantity');
    expect(s.gold).toBe(500);
  });

  test('bán tất cả', () => {
    const r = ok(run(stocked(), { type: 'sellAll' }));
    expect(r.state.gold).toBe(584);
    expect(Object.values(r.state.produce).every((n) => n === 0)).toBe(true);
    expect(r.events).toEqual([{ type: 'gold', delta: 84 }]);
  });

  test('bán tất cả khi kho rỗng', () => {
    expect(reason(run(newFarm('An'), { type: 'sellAll' }))).toBe('nothing_to_sell');
    const zeros: FarmState = { ...newFarm('An'), produce: { cai_trang: 0 } };
    expect(reason(run(zeros, { type: 'sellAll' }))).toBe('nothing_to_sell');
  });
});

describe('đổi tên', () => {
  test('hợp lệ, có cắt khoảng trắng', () => {
    expect(ok(run(newFarm('An'), { type: 'rename', name: '  Bình  ' })).state.playerName).toBe('Bình');
    expect(ok(run(newFarm('An'), { type: 'rename', name: 'a'.repeat(16) })).state.playerName).toHaveLength(16);
  });

  test.each(['', '   ', 'a'.repeat(17)])('không hợp lệ: "%s"', (name) => {
    expect(reason(run(newFarm('An'), { type: 'rename', name }))).toBe('bad_name');
  });

  test('tên không phải chuỗi', () => {
    expect(reason(run(newFarm('An'), { type: 'rename', name: 42 } as never))).toBe('bad_name');
  });
});
