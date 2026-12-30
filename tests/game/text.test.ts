import { expect, test } from 'vitest';
import { TOOLS } from '../../src/game/interaction';
import { GAME_TITLE, INCIDENT_NAME, REJECT_TEXT, TOOL_NAME, formatDuration, formatGold } from '../../src/game/text';
import type { RejectReason } from '../../src/rules';

test('tên game', () => {
  expect(GAME_TITLE).toBe('Vườn Nhà');
});

test('mọi lý do từ chối đều có câu tiếng Việt', () => {
  const all: RejectReason[] = [
    'bad_plot', 'wrong_state', 'unknown_crop', 'no_seed', 'bad_seed', 'no_incident', 'level_too_low',
    'not_enough_gold', 'not_next_plot', 'bad_quantity', 'not_enough_produce', 'nothing_to_sell', 'bad_name',
    'already_stole', 'nothing_to_steal',
  ];
  for (const r of all) expect(REJECT_TEXT[r].length).toBeGreaterThan(0);
  expect(Object.keys(REJECT_TEXT).sort()).toEqual([...all].sort());
});

test('tên công cụ và sự cố', () => {
  expect(TOOLS.map((t) => TOOL_NAME[t])).toEqual(['Cuốc', 'Hạt giống', 'Tưới', 'Bắt sâu', 'Nhổ cỏ', 'Hái']);
  expect(INCIDENT_NAME).toEqual({ dry: 'Khô đất', pest: 'Sâu', weed: 'Cỏ' });
});

test('thời gian', () => {
  expect(formatDuration(0)).toBe('0 giây');
  expect(formatDuration(45_000)).toBe('45 giây');
  expect(formatDuration(245_000)).toBe('4 phút 05 giây');
  expect(formatDuration(5_400_000)).toBe('1 giờ 30 phút');
  expect(formatDuration(28_800_000)).toBe('8 giờ 00 phút');
  expect(formatDuration(500)).toBe('1 giây');
  expect(formatDuration(-5)).toBe('0 giây');
});

test('vàng', () => {
  expect(formatGold(500)).toBe('500');
  expect(formatGold(1250)).toBe('1.250');
  expect(formatGold(1234567)).toBe('1.234.567');
  expect(formatGold(0)).toBe('0');
});
