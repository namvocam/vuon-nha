import { describe, expect, test } from 'vitest';
import { applyCommand, incidentSchedule, newFarm, plotView, yieldFor } from '../../src/rules';
import type { FarmState, IncidentKind } from '../../src/rules';
import { ok, reason, withSeeds } from './helpers';

const T0 = 1_000;
const GROW = 60_000; // cải trắng

function findSeed(count: number): number {
  for (let s = 0; s < 10_000; s++) if (incidentSchedule(s).length === count) return s;
  throw new Error(`không tìm được seed có ${count} sự cố`);
}
const S0 = findSeed(0);
const S1 = findSeed(1);
const S3 = findSeed(3);

function sown(seed: number): FarmState {
  let s = withSeeds(newFarm('An'), 'cai_trang', 1);
  s = ok(applyCommand(s, { type: 'till', plot: 0 }, T0)).state;
  return ok(applyCommand(s, { type: 'sow', plot: 0, cropId: 'cai_trang', seed }, T0)).state;
}
const appearsAt = (f: number) => T0 + Math.ceil(f * GROW);

describe('lịch sự cố', () => {
  test('tái lập được', () => {
    for (const seed of [0, 1, 99, 4294967295]) expect(incidentSchedule(seed)).toEqual(incidentSchedule(seed));
  });

  test('0–3 sự cố, không trùng loại, trong khoảng 10%–90%', () => {
    const counts = new Set<number>();
    for (let seed = 0; seed < 1000; seed++) {
      const sch = incidentSchedule(seed);
      counts.add(sch.length);
      expect(sch.length).toBeLessThanOrEqual(3);
      expect(new Set(sch.map((i) => i.kind)).size).toBe(sch.length);
      for (const i of sch) {
        expect(i.atFraction).toBeGreaterThanOrEqual(0.1);
        expect(i.atFraction).toBeLessThanOrEqual(0.9);
      }
    }
    expect([...counts].sort()).toEqual([0, 1, 2, 3]);
  });
});

describe('chăm sóc', () => {
  const sch = incidentSchedule(S3);
  const first = Math.min(...sch.map((i) => i.atFraction));
  const last = Math.max(...sch.map((i) => i.atFraction));

  test('trước sự cố đầu tiên không có gì', () => {
    expect(plotView(sown(S3).plots[0]!, appearsAt(first) - 2).activeIncidents).toEqual([]);
  });

  test('sau sự cố cuối, khi chưa chín, có đủ ba', () => {
    const v = plotView(sown(S3).plots[0]!, appearsAt(last));
    expect(v.status).toBe('growing');
    expect([...v.activeIncidents].sort()).toEqual(['dry', 'pest', 'weed']);
    expect(v.missedIncidents).toBe(0);
  });

  test('xử lý từng loại: biến mất và được 1 kinh nghiệm', () => {
    let s = sown(S3);
    const now = appearsAt(last);
    for (const kind of ['dry', 'pest', 'weed'] as IncidentKind[]) {
      const r = ok(applyCommand(s, { type: 'treat', plot: 0, kind }, now));
      expect(r.state.xp).toBe(s.xp + 1);
      expect(r.events).toContainEqual({ type: 'xp', amount: 1 });
      expect(plotView(r.state.plots[0]!, now).activeIncidents).not.toContain(kind);
      s = r.state;
    }
    expect(plotView(s.plots[0]!, now).activeIncidents).toEqual([]);
  });

  test('xử lý lần hai cùng loại bị từ chối', () => {
    const now = appearsAt(last);
    const s = ok(applyCommand(sown(S3), { type: 'treat', plot: 0, kind: 'dry' }, now)).state;
    expect(reason(applyCommand(s, { type: 'treat', plot: 0, kind: 'dry' }, now))).toBe('no_incident');
  });

  test('loại chưa xuất hiện bị từ chối', () => {
    const lastKind = sch.find((i) => i.atFraction === last)!.kind;
    expect(reason(applyCommand(sown(S3), { type: 'treat', plot: 0, kind: lastKind }, appearsAt(last) - 2))).toBe('no_incident');
  });

  test('cây không có sự cố nào', () => {
    expect(reason(applyCommand(sown(S0), { type: 'treat', plot: 0, kind: 'dry' }, T0 + 30_000))).toBe('no_incident');
  });

  test('ô không trồng gì và ô sai chỉ số', () => {
    expect(reason(applyCommand(newFarm('An'), { type: 'treat', plot: 0, kind: 'dry' }, T0))).toBe('wrong_state');
    expect(reason(applyCommand(newFarm('An'), { type: 'treat', plot: 99, kind: 'dry' }, T0))).toBe('bad_plot');
  });
});

describe('thu hoạch có sự cố', () => {
  const RIPE = T0 + GROW;

  test('bỏ lỡ cả ba: hết hạn xử lý, sản lượng còn 4, kinh nghiệm không đổi', () => {
    const s = sown(S3);
    const v = plotView(s.plots[0]!, RIPE);
    expect(v).toMatchObject({ status: 'ripe', missedIncidents: 3, activeIncidents: [] });
    expect(reason(applyCommand(s, { type: 'treat', plot: 0, kind: 'dry' }, RIPE))).toBe('wrong_state');
    const r = ok(applyCommand(s, { type: 'harvest', plot: 0 }, RIPE));
    expect(r.state.produce.cai_trang).toBe(4);
    expect(r.state.xp).toBe(2);
    expect(r.events).toContainEqual({ type: 'harvested', cropId: 'cai_trang', qty: 4, missed: 3, stolen: 0 });
  });

  test('bỏ lỡ một: còn 6', () => {
    const r = ok(applyCommand(sown(S1), { type: 'harvest', plot: 0 }, RIPE));
    expect(r.state.produce.cai_trang).toBe(6);
  });

  test('không có sự cố: đủ 8', () => {
    const r = ok(applyCommand(sown(S0), { type: 'harvest', plot: 0 }, RIPE));
    expect(r.state.produce.cai_trang).toBe(8);
    expect(r.events).toContainEqual({ type: 'harvested', cropId: 'cai_trang', qty: 8, missed: 0, stolen: 0 });
  });

  test('xử lý hết cả ba: đủ 8', () => {
    let s = sown(S3);
    const now = RIPE - 1;
    for (const kind of ['dry', 'pest', 'weed'] as IncidentKind[]) {
      s = ok(applyCommand(s, { type: 'treat', plot: 0, kind }, now)).state;
    }
    expect(plotView(s.plots[0]!, RIPE).missedIncidents).toBe(0);
    expect(ok(applyCommand(s, { type: 'harvest', plot: 0 }, RIPE)).state.produce.cai_trang).toBe(8);
  });

  test('công thức sản lượng', () => {
    expect(yieldFor(8, 0)).toBe(8);
    expect(yieldFor(8, 1)).toBe(6);
    expect(yieldFor(8, 3)).toBe(4);
    expect(yieldFor(22, 2)).toBe(15);
    expect(yieldFor(1, 3)).toBe(1);
  });
});
