import { expect, test } from 'vitest';
import { CROPS, cropDef, levelForXp, plotUnlockCost, plotUnlockLevel, xpForLevel } from '../../src/rules/data';

test('bảng cây khớp spec', () => {
  expect(CROPS.map((c) => c.id)).toEqual([
    'cai_trang', 'ca_rot', 'ngo', 'khoai_tay', 'ca_chua', 'dau_tay', 'bi_ngo', 'dua_hau',
  ]);
  expect(cropDef('cai_trang')).toMatchObject({
    name: 'Cải trắng', level: 1, seedPrice: 10, growMs: 60_000, baseYield: 8, sellPrice: 3, xp: 2,
  });
  expect(cropDef('dua_hau')).toMatchObject({
    level: 12, seedPrice: 1600, growMs: 28_800_000, baseYield: 22, sellPrice: 150, xp: 130,
  });
  expect(cropDef('khong_co')).toBeUndefined();
});

test('cấp', () => {
  expect([0, 49, 50, 149, 150, 3300].map(levelForXp)).toEqual([1, 1, 2, 2, 3, 12]);
  expect(xpForLevel(1)).toBe(0);
});

test('mở ô tăng dần', () => {
  expect(plotUnlockLevel(6)).toBe(2);
  expect(plotUnlockCost(6)).toBe(100);
  expect(plotUnlockLevel(35)).toBe(11);
  for (let i = 7; i < 36; i++) expect(plotUnlockCost(i)).toBeGreaterThan(plotUnlockCost(i - 1));
});

test('ô mở sẵn không tốn gì', () => {
  expect(plotUnlockLevel(0)).toBe(1);
  expect(plotUnlockCost(5)).toBe(0);
});
