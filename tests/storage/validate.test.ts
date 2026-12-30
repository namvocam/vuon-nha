import { describe, expect, test } from 'vitest';
import { newFarm } from '../../src/rules';
import type { FarmState } from '../../src/rules';
import { parseSave } from '../../src/storage/validate';

function sample(): FarmState {
  const s = newFarm('An');
  s.plots[0] = { kind: 'tilled' };
  s.plots[1] = { kind: 'planted', planting: { cropId: 'ca_rot', plantedAt: 1_700_000_000_000, seed: 123, handled: ['dry'] } };
  s.seeds = { cai_trang: 3 };
  s.produce = { ca_rot: 10, cai_trang: 0 };
  s.gold = 1234;
  s.xp = 77;
  return s;
}
const patched = (patch: (s: any) => void): string => {
  const s: any = JSON.parse(JSON.stringify(sample()));
  patch(s);
  return JSON.stringify(s);
};

test('khứ hồi', () => {
  expect(parseSave(JSON.stringify(sample()))).toEqual(sample());
});

test('bỏ khóa thừa ở cấp cao nhất', () => {
  const out = parseSave(patched((s) => { s.cheat = true; }));
  expect(out).toEqual(sample());
});

describe('dữ liệu hỏng trả null', () => {
  test.each(['', '{', 'null', '[]', '42', '"abc"'])('chuỗi: %s', (raw) => {
    expect(parseSave(raw)).toBeNull();
  });

  const cases: [string, (s: any) => void][] = [
    ['version 2', (s) => { s.version = 2; }],
    ['vàng âm', (s) => { s.gold = -1; }],
    ['vàng lẻ', (s) => { s.gold = 1.5; }],
    ['vàng là chuỗi', (s) => { s.gold = '500'; }],
    ['vàng null (từ NaN)', (s) => { s.gold = null; }],
    ['vàng quá lớn', (s) => { s.gold = 2 ** 60; }],
    ['thiếu xp', (s) => { delete s.xp; }],
    ['xp âm', (s) => { s.xp = -5; }],
    ['35 ô', (s) => { s.plots.pop(); }],
    ['37 ô', (s) => { s.plots.push({ kind: 'wild' }); }],
    ['plots không phải mảng', (s) => { s.plots = {}; }],
    ['ô lạ', (s) => { s.plots[3] = { kind: 'lava' }; }],
    ['ô null', (s) => { s.plots[3] = null; }],
    ['cây lạ', (s) => { s.plots[1].planting.cropId = 'xoai'; }],
    ['thiếu planting', (s) => { delete s.plots[1].planting; }],
    ['seed âm', (s) => { s.plots[1].planting.seed = -1; }],
    ['seed quá lớn', (s) => { s.plots[1].planting.seed = 2 ** 32; }],
    ['plantedAt là chuỗi', (s) => { s.plots[1].planting.plantedAt = 'hôm qua'; }],
    ['plantedAt âm', (s) => { s.plots[1].planting.plantedAt = -1; }],
    ['handled trùng', (s) => { s.plots[1].planting.handled = ['dry', 'dry']; }],
    ['handled lạ', (s) => { s.plots[1].planting.handled = ['fire']; }],
    ['handled không phải mảng', (s) => { s.plots[1].planting.handled = 'dry'; }],
    ['hạt của cây lạ', (s) => { s.seeds = { xoai: 1 }; }],
    ['hạt âm', (s) => { s.seeds = { cai_trang: -1 }; }],
    ['nông sản âm', (s) => { s.produce = { ca_rot: -3 }; }],
    ['nông sản lẻ', (s) => { s.produce = { ca_rot: 0.5 }; }],
    ['seeds là mảng', (s) => { s.seeds = []; }],
    ['produce null', (s) => { s.produce = null; }],
    ['tên rỗng', (s) => { s.playerName = ''; }],
    ['tên quá dài', (s) => { s.playerName = 'a'.repeat(17); }],
    ['tên là số', (s) => { s.playerName = 7; }],
  ];
  test.each(cases)('%s', (_name, patch) => {
    expect(parseSave(patched(patch))).toBeNull();
  });
});
