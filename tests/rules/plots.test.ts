import { describe, expect, test } from 'vitest';
import { applyCommand, newFarm, plotView } from '../../src/rules';
import type { FarmState } from '../../src/rules';
import { deepFreeze, ok, reason, withPlot, withSeeds } from './helpers';

const T0 = 1_000;

function sownCabbage(seed = 7): FarmState {
  let s = withSeeds(newFarm('An'), 'cai_trang', 1);
  s = ok(applyCommand(s, { type: 'till', plot: 0 }, T0)).state;
  return ok(applyCommand(s, { type: 'sow', plot: 0, cropId: 'cai_trang', seed }, T0)).state;
}

test('vườn mới', () => {
  const f = newFarm('An');
  expect(f.version).toBe(1);
  expect(f.playerName).toBe('An');
  expect(f.gold).toBe(500);
  expect(f.xp).toBe(0);
  expect(f.plots).toHaveLength(36);
  expect(f.plots.slice(0, 6).every((p) => p.kind === 'wild')).toBe(true);
  expect(f.plots.slice(6).every((p) => p.kind === 'locked')).toBe(true);
  expect(f.seeds).toEqual({});
  expect(f.produce).toEqual({});
});

test('cuốc → gieo → lớn → chín → hái', () => {
  const s = sownCabbage();
  expect(s.seeds.cai_trang).toBe(0);
  expect(plotView(s.plots[0]!, T0)).toMatchObject({ status: 'growing', cropId: 'cai_trang', stage: 0, remainingMs: 60_000 });
  expect(plotView(s.plots[0]!, T0 + 20_000).stage).toBe(1);
  expect(plotView(s.plots[0]!, T0 + 40_000).stage).toBe(2);
  expect(plotView(s.plots[0]!, T0 + 59_999)).toMatchObject({ status: 'growing', stage: 2, remainingMs: 1 });
  expect(plotView(s.plots[0]!, T0 + 60_000)).toMatchObject({ status: 'ripe', stage: 3, remainingMs: 0 });
  expect(applyCommand(s, { type: 'harvest', plot: 0 }, T0 + 59_999)).toEqual({ ok: false, reason: 'wrong_state' });

  const r = ok(applyCommand(s, { type: 'harvest', plot: 0 }, T0 + 60_000));
  expect(r.state.produce.cai_trang).toBeGreaterThanOrEqual(1);
  expect(r.state.xp).toBe(2);
  expect(r.state.plots[0]).toEqual({ kind: 'wild' });
  expect(r.events).toContainEqual({ type: 'xp', amount: 2 });
});

test('cây vẫn chín khi quay lại sau rất lâu', () => {
  expect(plotView(sownCabbage().plots[0]!, T0 + 10 * 24 * 3_600_000)).toMatchObject({ status: 'ripe', remainingMs: 0 });
});

test('đồng hồ lùi: cây ở giai đoạn đầu, thời gian còn lại bằng thời gian lớn', () => {
  let s = withSeeds(newFarm('An'), 'cai_trang', 1);
  s = ok(applyCommand(s, { type: 'till', plot: 0 }, 100_000)).state;
  s = ok(applyCommand(s, { type: 'sow', plot: 0, cropId: 'cai_trang', seed: 7 }, 100_000)).state;
  expect(plotView(s.plots[0]!, 50_000)).toMatchObject({ status: 'growing', stage: 0, remainingMs: 60_000 });
});

test('ô không có cây', () => {
  expect(plotView({ kind: 'locked' }, T0)).toEqual({ status: 'locked', activeIncidents: [], missedIncidents: 0 });
  expect(plotView({ kind: 'wild' }, T0).status).toBe('wild');
  expect(plotView({ kind: 'tilled' }, T0).status).toBe('tilled');
});

test('không sửa state đầu vào', () => {
  const s = deepFreeze(withSeeds(newFarm('An'), 'cai_trang', 1));
  const tilled = deepFreeze(ok(applyCommand(s, { type: 'till', plot: 0 }, T0)).state);
  const sown = deepFreeze(ok(applyCommand(tilled, { type: 'sow', plot: 0, cropId: 'cai_trang', seed: 1 }, T0)).state);
  expect(() => applyCommand(sown, { type: 'harvest', plot: 0 }, T0 + 60_000)).not.toThrow();
  expect(s.plots[0]).toEqual({ kind: 'wild' });
  expect(s.seeds.cai_trang).toBe(1);
});

describe('từ chối', () => {
  test.each([-1, 36, 1.5, Number.NaN])('bad_plot: %s', (plot) => {
    expect(reason(applyCommand(newFarm('An'), { type: 'till', plot }, T0))).toBe('bad_plot');
    expect(reason(applyCommand(newFarm('An'), { type: 'harvest', plot }, T0))).toBe('bad_plot');
  });

  test('cuốc ô đã cuốc', () => {
    const s = ok(applyCommand(newFarm('An'), { type: 'till', plot: 0 }, T0)).state;
    expect(reason(applyCommand(s, { type: 'till', plot: 0 }, T0))).toBe('wrong_state');
  });

  test('gieo ô còn hoang', () => {
    const s = withSeeds(newFarm('An'), 'cai_trang', 1);
    expect(reason(applyCommand(s, { type: 'sow', plot: 0, cropId: 'cai_trang', seed: 1 }, T0))).toBe('wrong_state');
  });

  const tilled = () => ok(applyCommand(newFarm('An'), { type: 'till', plot: 0 }, T0)).state;

  test('cây không tồn tại', () => {
    const cmd = { type: 'sow', plot: 0, cropId: 'xoai', seed: 1 } as never;
    expect(reason(applyCommand(tilled(), cmd, T0))).toBe('unknown_crop');
  });

  test('chưa đủ cấp dù có hạt', () => {
    const s = withSeeds(tilled(), 'ngo', 3);
    expect(reason(applyCommand(s, { type: 'sow', plot: 0, cropId: 'ngo', seed: 1 }, T0))).toBe('level_too_low');
  });

  test('hết hạt', () => {
    expect(reason(applyCommand(tilled(), { type: 'sow', plot: 0, cropId: 'cai_trang', seed: 1 }, T0))).toBe('no_seed');
    const zero = withSeeds(tilled(), 'cai_trang', 0);
    expect(reason(applyCommand(zero, { type: 'sow', plot: 0, cropId: 'cai_trang', seed: 1 }, T0))).toBe('no_seed');
  });

  test.each([-1, 1.5, 2 ** 32, Number.NaN])('bad_seed: %s', (seed) => {
    const s = withSeeds(tilled(), 'cai_trang', 1);
    expect(reason(applyCommand(s, { type: 'sow', plot: 0, cropId: 'cai_trang', seed }, T0))).toBe('bad_seed');
  });

  test('seed lớn nhất hợp lệ được chấp nhận', () => {
    const s = withSeeds(tilled(), 'cai_trang', 1);
    expect(applyCommand(s, { type: 'sow', plot: 0, cropId: 'cai_trang', seed: 2 ** 32 - 1 }, T0).ok).toBe(true);
  });
});

describe('mở ô', () => {
  const level2 = (gold: number): FarmState => ({ ...newFarm('An'), xp: 50, gold });

  test('mở ô 6 thành công', () => {
    const r = ok(applyCommand(level2(500), { type: 'unlockPlot', plot: 6 }, T0));
    expect(r.state.gold).toBe(400);
    expect(r.state.plots[6]).toEqual({ kind: 'wild' });
    expect(r.events).toContainEqual({ type: 'gold', delta: -100 });
  });

  test('phải mở theo thứ tự', () => {
    expect(reason(applyCommand(level2(99_999), { type: 'unlockPlot', plot: 7 }, T0))).toBe('not_next_plot');
  });

  test('ô đã mở', () => {
    expect(reason(applyCommand(level2(500), { type: 'unlockPlot', plot: 0 }, T0))).toBe('wrong_state');
  });

  test('chưa đủ cấp', () => {
    expect(reason(applyCommand(newFarm('An'), { type: 'unlockPlot', plot: 6 }, T0))).toBe('level_too_low');
  });

  test('thiếu vàng', () => {
    expect(reason(applyCommand(level2(99), { type: 'unlockPlot', plot: 6 }, T0))).toBe('not_enough_gold');
  });
});

test('hái làm lên cấp và báo cây vừa mở', () => {
  const s: FarmState = { ...sownCabbage(), xp: 48 };
  const r = ok(applyCommand(s, { type: 'harvest', plot: 0 }, T0 + 60_000));
  expect(r.state.xp).toBe(50);
  expect(r.events).toContainEqual({ type: 'levelUp', level: 2, unlockedCrops: ['ngo'] });
});

test('hái không lên cấp thì không có sự kiện lên cấp', () => {
  const r = ok(applyCommand(sownCabbage(), { type: 'harvest', plot: 0 }, T0 + 60_000));
  expect(r.events.some((e) => e.type === 'levelUp')).toBe(false);
});

test('ô đang trồng không cuốc, không gieo đè được', () => {
  const s = withSeeds(sownCabbage(), 'cai_trang', 1);
  expect(reason(applyCommand(s, { type: 'till', plot: 0 }, T0))).toBe('wrong_state');
  expect(reason(applyCommand(s, { type: 'sow', plot: 0, cropId: 'cai_trang', seed: 1 }, T0))).toBe('wrong_state');
  expect(withPlot(s, 1, { kind: 'tilled' }).plots[1]).toEqual({ kind: 'tilled' });
});
