import { describe, expect, test } from 'vitest';
import {
  applyCommand, farmSummary, grantXp, helpTreat, incidentSchedule, newFarm, plotView, steal, stealAmount,
  visitFarmView, yieldFor,
} from '../../src/rules';
import type { CropId, FarmState, IncidentKind, PlotState } from '../../src/rules';
import { deepFreeze, ok, withPlot } from './helpers';

/** Seed nhỏ nhất có lịch sự cố thỏa điều kiện. */
function seedWhere(pred: (kinds: IncidentKind[]) => boolean): number {
  for (let s = 0; s < 10_000; s++) if (pred(incidentSchedule(s).map((i) => i.kind))) return s;
  throw new Error('không tìm được seed');
}
const CLEAN = seedWhere((k) => k.length === 0);
const ALL3 = seedWhere((k) => k.length === 3);
const DRY_ONLY = seedWhere((k) => k.length === 1 && k[0] === 'dry');

function planted(cropId: CropId, seed: number, extra: Partial<{ stolen: number; thieves: string[] }> = {}): PlotState {
  return { kind: 'planted', planting: { cropId, plantedAt: 0, seed, handled: [], stolen: 0, thieves: [], ...extra } };
}
const owner = (plot: PlotState): FarmState => withPlot(newFarm('Chủ'), 0, plot);
const RIPE_CABBAGE = 60_000;
const RIPE_MELON = 8 * 3_600_000;

test('stealAmount', () => {
  expect(stealAmount(8, 0)).toBe(1);
  expect(stealAmount(8, 1)).toBe(1);
  expect(stealAmount(8, 2)).toBe(0);
  expect(stealAmount(22, 0)).toBe(2);
  expect(stealAmount(22, 5)).toBe(1);
  expect(stealAmount(22, 6)).toBe(0);
  expect(stealAmount(1, 0)).toBe(1);
  expect(stealAmount(1, 1)).toBe(0);
});

describe('trộm', () => {
  test('trộm ô chín', () => {
    const o = deepFreeze(owner(planted('cai_trang', CLEAN)));
    const v = deepFreeze(newFarm('Khách'));
    const r = steal(o, v, 'u2', 0, RIPE_CABBAGE);
    if (!r.ok) throw new Error(r.reason);
    expect(r.qty).toBe(1);
    expect(r.cropId).toBe('cai_trang');
    expect(r.visitor.produce.cai_trang).toBe(1);
    const p = r.owner.plots[0]!;
    expect(p.kind === 'planted' && p.planting.stolen).toBe(1);
    expect(p.kind === 'planted' && p.planting.thieves).toEqual(['u2']);
    expect(v.produce.cai_trang).toBeUndefined();
  });

  test('chưa chín, không có cây, ô sai', () => {
    const v = newFarm('Khách');
    expect(steal(owner(planted('cai_trang', CLEAN)), v, 'u2', 0, RIPE_CABBAGE - 1)).toEqual({ ok: false, reason: 'wrong_state' });
    expect(steal(newFarm('Chủ'), v, 'u2', 0, RIPE_CABBAGE)).toEqual({ ok: false, reason: 'wrong_state' });
    expect(steal(newFarm('Chủ'), v, 'u2', 99, RIPE_CABBAGE)).toEqual({ ok: false, reason: 'bad_plot' });
    expect(steal(newFarm('Chủ'), v, 'u2', 1.5, RIPE_CABBAGE)).toEqual({ ok: false, reason: 'bad_plot' });
  });

  test('cùng người trộm lần hai', () => {
    const o = owner(planted('cai_trang', CLEAN, { stolen: 1, thieves: ['u2'] }));
    expect(steal(o, newFarm('Khách'), 'u2', 0, RIPE_CABBAGE)).toEqual({ ok: false, reason: 'already_stole' });
  });

  test('chạm trần', () => {
    let o = owner(planted('cai_trang', CLEAN));
    for (const id of ['u2', 'u3']) {
      const r = steal(o, newFarm('Khách'), id, 0, RIPE_CABBAGE);
      if (!r.ok) throw new Error(r.reason);
      o = r.owner;
    }
    expect(steal(o, newFarm('Khách'), 'u4', 0, RIPE_CABBAGE)).toEqual({ ok: false, reason: 'nothing_to_steal' });
  });

  test('tính trên sản lượng sau sự cố bỏ lỡ', () => {
    expect(yieldFor(22, 3)).toBe(12);
    let o = owner(planted('dua_hau', ALL3));
    const got: number[] = [];
    for (const id of ['u2', 'u3', 'u4']) {
      const r = steal(o, newFarm('Khách'), id, 0, RIPE_MELON);
      if (!r.ok) throw new Error(r.reason);
      got.push(r.qty);
      o = r.owner;
    }
    expect(got).toEqual([1, 1, 1]);
    expect(steal(o, newFarm('Khách'), 'u5', 0, RIPE_MELON)).toEqual({ ok: false, reason: 'nothing_to_steal' });
  });

  test('chủ hái sau khi bị trộm', () => {
    const o = owner(planted('cai_trang', CLEAN, { stolen: 2, thieves: ['u2', 'u3'] }));
    const r = ok(applyCommand(o, { type: 'harvest', plot: 0 }, RIPE_CABBAGE));
    expect(r.events).toContainEqual({ type: 'harvested', cropId: 'cai_trang', qty: 6, missed: 0, stolen: 2 });
    expect(r.state.produce.cai_trang).toBe(6);
    expect(r.state.xp).toBe(2);
  });

  test('vụ mới xóa dấu vết trộm', () => {
    let s = owner(planted('cai_trang', CLEAN, { stolen: 2, thieves: ['u2', 'u3'] }));
    s = { ...s, seeds: { cai_trang: 1 } };
    s = ok(applyCommand(s, { type: 'harvest', plot: 0 }, RIPE_CABBAGE)).state;
    s = ok(applyCommand(s, { type: 'till', plot: 0 }, RIPE_CABBAGE)).state;
    s = ok(applyCommand(s, { type: 'sow', plot: 0, cropId: 'cai_trang', seed: 1 }, RIPE_CABBAGE)).state;
    const p = s.plots[0]!;
    expect(p.kind === 'planted' && p.planting.stolen).toBe(0);
    expect(p.kind === 'planted' && p.planting.thieves).toEqual([]);
  });
});

describe('giúp', () => {
  const growMs = 60_000;
  const dryAt = Math.ceil(incidentSchedule(DRY_ONLY)[0]!.atFraction * growMs);

  test('xử lý sự cố cho chủ, không ai được kinh nghiệm', () => {
    const o = deepFreeze(owner(planted('cai_trang', DRY_ONLY)));
    const r = helpTreat(o, 0, 'dry', dryAt);
    if (!r.ok) throw new Error(r.reason);
    const p = r.owner.plots[0]!;
    expect(p.kind === 'planted' && p.planting.handled).toEqual(['dry']);
    expect(r.owner.xp).toBe(0);
    expect(plotView(o.plots[0]!, growMs).missedIncidents).toBe(1);
    expect(plotView(p, growMs).missedIncidents).toBe(0);
  });

  test('bị từ chối', () => {
    const o = owner(planted('cai_trang', DRY_ONLY));
    expect(helpTreat(o, 0, 'pest', dryAt)).toEqual({ ok: false, reason: 'no_incident' });
    expect(helpTreat(o, 0, 'dry', growMs)).toEqual({ ok: false, reason: 'wrong_state' });
    expect(helpTreat(o, 99, 'dry', dryAt)).toEqual({ ok: false, reason: 'bad_plot' });
    expect(helpTreat(newFarm('Chủ'), 0, 'dry', dryAt)).toEqual({ ok: false, reason: 'wrong_state' });
  });
});

test('visitFarmView giấu vàng, hạt, kho và danh sách người trộm', () => {
  const o: FarmState = { ...owner(planted('cai_trang', CLEAN, { stolen: 1, thieves: ['u2'] })), xp: 50 };
  const mine = visitFarmView(o, 'u2');
  expect(Object.keys(mine).sort()).toEqual(['level', 'playerName', 'plots']);
  expect(mine.level).toBe(2);
  expect(mine.playerName).toBe('Chủ');
  const p = mine.plots[0]!;
  expect(p.kind === 'planted' && p.planting.thieves).toEqual(['u2']);
  const other = visitFarmView(o, 'u3').plots[0]!;
  expect(other.kind === 'planted' && other.planting.thieves).toEqual([]);
  expect(other.kind === 'planted' && other.planting.stolen).toBe(1);
});

test('farmSummary đếm ô chín và ô có sự cố', () => {
  const dryAt = Math.ceil(incidentSchedule(DRY_ONLY)[0]!.atFraction * 300_000);
  let s = owner(planted('cai_trang', CLEAN));
  s = withPlot(s, 1, planted('cai_trang', CLEAN));
  s = withPlot(s, 2, planted('ca_rot', DRY_ONLY));
  s = withPlot(s, 3, planted('ca_rot', CLEAN));
  expect(farmSummary(s, Math.max(60_000, dryAt))).toEqual({ level: 1, ripe: 2, incidents: 1 });
});

test('grantXp cộng kinh nghiệm và báo lên cấp', () => {
  const r = grantXp({ ...newFarm('A'), xp: 49 }, 1);
  expect(r.state.xp).toBe(50);
  expect(r.events).toContainEqual({ type: 'xp', amount: 1 });
  expect(r.events).toContainEqual({ type: 'levelUp', level: 2, unlockedCrops: ['ngo'] });
});
