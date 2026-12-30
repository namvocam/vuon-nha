import { expect, test } from 'vitest';
import {
  BARN_DOOR, BOARD, BOARD_FRONT, COLS, MAP, ROWS, SPAWN, STALL_FRONT, TILE,
  buildingAt, isWalkable, plotAt, plotCell,
} from '../../src/game/layout';
import { findPath } from '../../src/game/pathfinding';

test('kích thước lưới', () => {
  expect([TILE, COLS, ROWS]).toEqual([32, 30, 17]);
  expect(MAP).toHaveLength(17);
  for (const row of MAP) expect(row).toHaveLength(30);
});

test('36 ô đất khác nhau, là đất, đi được, tra ngược đúng', () => {
  const seen = new Set<string>();
  for (let i = 0; i < 36; i++) {
    const c = plotCell(i);
    seen.add(`${c.col},${c.row}`);
    expect(MAP[c.row]![c.col]).toBe('soil');
    expect(isWalkable(c)).toBe(true);
    expect(plotAt(c)).toBe(i);
  }
  expect(seen.size).toBe(36);
});

test('vị trí các luống', () => {
  expect(plotCell(0)).toEqual({ col: 12, row: 5 });
  expect(plotCell(5)).toEqual({ col: 17, row: 5 });
  expect(plotCell(11)).toEqual({ col: 17, row: 6 });
  expect(plotCell(12)).toEqual({ col: 21, row: 5 });
  expect(plotCell(24)).toEqual({ col: 12, row: 10 });
  expect(plotCell(35)).toEqual({ col: 17, row: 11 });
});

test('chỗ không phải ô đất', () => {
  expect(plotAt(SPAWN)).toBeNull();
  expect(plotAt({ col: -1, row: 0 })).toBeNull();
});

test('trời, hàng rào, chòi, quầy, cây không đi được; ngoài bản đồ cũng không', () => {
  for (const c of [
    { col: 5, row: 0 }, { col: 5, row: 3 }, { col: 3, row: 5 }, { col: 23, row: 10 }, { col: 0, row: 4 },
    { col: -1, row: 8 }, { col: 30, row: 8 }, { col: 4, row: 17 }, { col: 4, row: -1 },
  ]) expect(isWalkable(c)).toBe(false);
});

test('chòi và quầy', () => {
  expect(buildingAt({ col: 2, row: 4 })).toBe('barn');
  expect(buildingAt({ col: 5, row: 6 })).toBe('barn');
  expect(buildingAt({ col: 22, row: 11 })).toBe('stall');
  expect(buildingAt(SPAWN)).toBeNull();
});

test('điểm đứng đều đi được và tới được mọi nơi cần tới', () => {
  for (const c of [BARN_DOOR, STALL_FRONT, SPAWN]) expect(isWalkable(c)).toBe(true);
  expect(BARN_DOOR).toEqual({ col: 3, row: 7 });
  expect(STALL_FRONT).toEqual({ col: 23, row: 12 });
  expect(SPAWN).toEqual({ col: 4, row: 8 });
  for (let i = 0; i < 36; i++) expect(findPath(SPAWN, plotCell(i), isWalkable)).not.toBeNull();
  expect(findPath(SPAWN, BARN_DOOR, isWalkable)).not.toBeNull();
  expect(findPath(SPAWN, STALL_FRONT, isWalkable)).not.toBeNull();
});

test('bảng tin: chặn đường, có chỗ đứng đọc, không đè lên luống hay đường đất', () => {
  expect(BOARD).toEqual({ col: 7, row: 6 });
  expect(BOARD_FRONT).toEqual({ col: 7, row: 7 });
  expect(isWalkable(BOARD)).toBe(false);
  expect(isWalkable(BOARD_FRONT)).toBe(true);
  expect(buildingAt(BOARD)).toBe('board');
  expect(MAP[BOARD.row]![BOARD.col]).toBe('board');
  expect(plotAt(BOARD)).toBeNull();
  expect(MAP.flat().filter((k) => k === 'board')).toHaveLength(1);
  expect(MAP.flat().filter((k) => k === 'soil')).toHaveLength(36);
  expect(MAP.flat().filter((k) => k === 'path')).toHaveLength(30 + 30 + 12 - 2);
  expect(findPath(SPAWN, BOARD_FRONT, isWalkable)).not.toBeNull();
});
