import { expect, test } from 'vitest';
import { describePlot } from '../../src/game/plotText';
import { incidentSchedule, newFarm } from '../../src/rules';
import type { PlotState } from '../../src/rules';

let clean = 0;
while (incidentSchedule(clean).length > 0) clean++;
let dry = 0;
while (!(incidentSchedule(dry).length === 1 && incidentSchedule(dry)[0]!.kind === 'dry')) dry++;
const planted = (seed: number, stolen = 0): PlotState => ({
  kind: 'planted', planting: { cropId: 'cai_trang', plantedAt: 0, seed, handled: [], stolen, thieves: [] },
});
const plots = (p: PlotState): PlotState[] => newFarm('A').plots.map((x, i) => (i === 0 ? p : x));

test('vườn mình: gợi ý công cụ', () => {
  const mine = newFarm('A').plots;
  expect(describePlot(mine, 0, 0, { mode: 'home', xp: 0 })).toEqual(['Đất hoang', 'Dùng Cuốc']);
  expect(describePlot(mine, 6, 0, { mode: 'home', xp: 0 })).toEqual(['Ô đất kế tiếp', 'Cần cấp 2']);
  expect(describePlot(mine, 6, 0, { mode: 'home', xp: 50 })).toEqual(['Ô đất kế tiếp', 'Bấm để mở: 100 vàng']);
  expect(describePlot(mine, 7, 0, { mode: 'home', xp: 0 })).toEqual(['Chưa mở']);
  expect(describePlot(plots(planted(clean)), 0, 60_000, { mode: 'home', xp: 0 })).toEqual(['Cải trắng', 'Đã chín — dùng Hái']);
});

test('cây bị hái trộm hiện số quả đã mất, ở cả hai chế độ', () => {
  expect(describePlot(plots(planted(clean, 2)), 0, 60_000, { mode: 'home', xp: 0 }))
    .toEqual(['Cải trắng', 'Đã chín — dùng Hái', 'Đã bị hái trộm 2 quả']);
  expect(describePlot(plots(planted(clean, 1)), 0, 60_000, { mode: 'visit' }))
    .toEqual(['Cải trắng', 'Đã chín — dùng Hái trộm', 'Đã bị hái trộm 1 quả']);
});

test('vườn bạn: không gợi ý việc không làm được', () => {
  const theirs = newFarm('B').plots;
  expect(describePlot(theirs, 0, 0, { mode: 'visit' })).toEqual(['Đất hoang']);
  expect(describePlot(theirs, 6, 0, { mode: 'visit' })).toEqual(['Chưa mở']);
  expect(describePlot(plots({ kind: 'tilled' }), 0, 0, { mode: 'visit' })).toEqual(['Đất trống']);
  const at = Math.ceil(incidentSchedule(dry)[0]!.atFraction * 60_000);
  expect(describePlot(plots(planted(dry)), 0, at, { mode: 'visit' })[2]).toBe('Cần xử lý: Khô đất');
});
