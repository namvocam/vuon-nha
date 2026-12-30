import { describe, expect, test } from 'vitest';
import { TOOLS, VISIT_TOOLS, commandFor, visitActionFor } from '../../src/game/interaction';
import type { Tool } from '../../src/game/interaction';
import type { PlotView } from '../../src/rules';

const view = (status: PlotView['status']): PlotView => ({ status, activeIncidents: [], missedIncidents: 0 });

test('thứ tự công cụ theo phím 1–6', () => {
  expect(TOOLS).toEqual(['hoe', 'seed', 'water', 'bug', 'weed', 'hand']);
});

test('ô khóa: công cụ nào cũng là mở ô', () => {
  for (const tool of TOOLS) {
    expect(commandFor(tool, 6, view('locked'), null, 1)).toEqual({ type: 'unlockPlot', plot: 6 });
  }
});

test('cuốc đất hoang', () => {
  expect(commandFor('hoe', 2, view('wild'), null, 1)).toEqual({ type: 'till', plot: 2 });
});

test('gieo hạt mang đúng seed', () => {
  expect(commandFor('seed', 2, view('tilled'), 'ca_rot', 987)).toEqual({ type: 'sow', plot: 2, cropId: 'ca_rot', seed: 987 });
});

test('gieo khi chưa chọn hạt', () => {
  expect(commandFor('seed', 2, view('tilled'), null, 1)).toBeNull();
});

test('chăm sóc', () => {
  expect(commandFor('water', 2, view('growing'), null, 1)).toEqual({ type: 'treat', plot: 2, kind: 'dry' });
  expect(commandFor('bug', 2, view('growing'), null, 1)).toEqual({ type: 'treat', plot: 2, kind: 'pest' });
  expect(commandFor('weed', 2, view('growing'), null, 1)).toEqual({ type: 'treat', plot: 2, kind: 'weed' });
});

test('hái cây chín', () => {
  expect(commandFor('hand', 2, view('ripe'), null, 1)).toEqual({ type: 'harvest', plot: 2 });
});

test('công cụ không hợp với trạng thái ô', () => {
  const nulls: [Tool, PlotView['status']][] = [
    ['hoe', 'growing'], ['hoe', 'tilled'], ['hoe', 'ripe'], ['hand', 'growing'], ['hand', 'wild'],
    ['seed', 'wild'], ['seed', 'growing'], ['water', 'ripe'], ['water', 'tilled'], ['bug', 'wild'],
  ];
  for (const [tool, status] of nulls) expect(commandFor(tool, 2, view(status), 'ca_rot', 1)).toBeNull();
});

describe('visitActionFor: công cụ trong vườn bạn', () => {
  const view = (status: PlotView['status'], extra: Partial<PlotView> = {}): PlotView =>
    ({ status, activeIncidents: [], missedIncidents: 0, ...extra });

  test('bốn công cụ, đúng thứ tự phím 1–4', () => {
    expect(VISIT_TOOLS).toEqual(['water', 'bug', 'weed', 'hand']);
  });

  test('ô đang lớn: công cụ chăm sóc thành giúp', () => {
    expect(visitActionFor('water', 3, view('growing'))).toEqual({ type: 'help', plot: 3, kind: 'dry' });
    expect(visitActionFor('bug', 3, view('growing'))).toEqual({ type: 'help', plot: 3, kind: 'pest' });
    expect(visitActionFor('weed', 3, view('growing'))).toEqual({ type: 'help', plot: 3, kind: 'weed' });
    expect(visitActionFor('hand', 3, view('growing'))).toBeNull();
  });

  test('ô chín: chỉ Hái trộm có tác dụng', () => {
    expect(visitActionFor('hand', 3, view('ripe'))).toEqual({ type: 'steal', plot: 3 });
    expect(visitActionFor('water', 3, view('ripe'))).toBeNull();
  });

  test.each(['locked', 'wild', 'tilled'] as const)('ô %s: không làm gì được', (status) => {
    for (const tool of ['water', 'bug', 'weed', 'hand', 'hoe', 'seed'] as const) {
      expect(visitActionFor(tool, 0, view(status))).toBeNull();
    }
  });

  test('cuốc và hạt giống không dùng được trong vườn bạn', () => {
    expect(visitActionFor('hoe', 0, view('growing'))).toBeNull();
    expect(visitActionFor('seed', 0, view('ripe'))).toBeNull();
  });
});
