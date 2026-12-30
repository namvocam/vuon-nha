import { expect, test } from 'vitest';
import { TOOLS } from '../../src/game/interaction';
import {
  BOARD_ERROR_TEXT, GAME_TITLE, INCIDENT_NAME, REJECT_TEXT, TOOL_NAME, formatAgo, formatDuration, formatGold, logLine,
} from '../../src/game/text';
import type { LogEntry } from '../../src/shared/api';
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

test('thời gian tương đối', () => {
  expect(formatAgo(0)).toBe('vừa xong');
  expect(formatAgo(59_999)).toBe('vừa xong');
  expect(formatAgo(60_000)).toBe('1 phút trước');
  expect(formatAgo(3_599_999)).toBe('59 phút trước');
  expect(formatAgo(3_600_000)).toBe('1 giờ trước');
  expect(formatAgo(86_399_999)).toBe('23 giờ trước');
  expect(formatAgo(86_400_000)).toBe('hôm qua');
  expect(formatAgo(172_799_999)).toBe('hôm qua');
  expect(formatAgo(172_800_000)).toBe('2 ngày trước');
  expect(formatAgo(-5)).toBe('vừa xong');
});

test('dòng nhật ký', () => {
  const help = (incident: LogEntry['incident']): LogEntry => ({
    id: 'a', actorName: 'Minh', kind: 'help', plot: 3, cropId: 'ca_chua', qty: 0, incident, at: 0,
  });
  expect(logLine(help('dry'))).toBe('Minh tưới giúp ô 4');
  expect(logLine(help('pest'))).toBe('Minh bắt sâu giúp ô 4');
  expect(logLine(help('weed'))).toBe('Minh nhổ cỏ giúp ô 4');
  expect(logLine({ id: 'b', actorName: 'Hoa', kind: 'steal', plot: 6, cropId: 'ca_chua', qty: 2, incident: null, at: 0 }))
    .toBe('Hoa hái trộm 2 quả Cà chua ở ô 7');
});

test('lỗi bảng tin có câu tiếng Việt', () => {
  expect(BOARD_ERROR_TEXT.bad_message).toBe('Lời nhắn phải có 1–200 ký tự, không xuống dòng');
  expect(BOARD_ERROR_TEXT.too_fast).toBe('Bạn gửi nhanh quá, chờ vài giây nhé');
  for (const code of ['not_friend', 'forbidden']) expect(BOARD_ERROR_TEXT[code]!.length).toBeGreaterThan(0);
});
