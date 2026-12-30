import { expect, test } from 'vitest';
import { SPAWN, isWalkable } from '../../src/game/layout';
import type { Cell } from '../../src/game/layout';
import { findPath, nearestWalkable } from '../../src/game/pathfinding';

// '.' đi được, '#' tường
function grid(rows: string[]) {
  return (c: Cell) => rows[c.row]?.[c.col] === '.';
}
const adjacent = (a: Cell, b: Cell) => Math.abs(a.col - b.col) + Math.abs(a.row - b.row) === 1;

test('đường thẳng', () => {
  const p = findPath({ col: 0, row: 0 }, { col: 4, row: 0 }, grid(['.....']));
  expect(p).toHaveLength(4);
  expect(p!.at(-1)).toEqual({ col: 4, row: 0 });
});

test('vòng qua tường, mỗi bước liền kề', () => {
  const walk = grid(['.#.', '.#.', '...']);
  const from = { col: 0, row: 0 };
  const p = findPath(from, { col: 2, row: 0 }, walk)!;
  expect(p).toHaveLength(6);
  let prev = from;
  for (const step of p) {
    expect(adjacent(prev, step)).toBe(true);
    expect(walk(step)).toBe(true);
    prev = step;
  }
});

test('đích bị vây kín', () => {
  expect(findPath({ col: 0, row: 0 }, { col: 2, row: 0 }, grid(['.#.', '.##']))).toBeNull();
});

test('đích là tường hoặc ngoài lưới', () => {
  const walk = grid(['..#']);
  expect(findPath({ col: 0, row: 0 }, { col: 2, row: 0 }, walk)).toBeNull();
  expect(findPath({ col: 0, row: 0 }, { col: 9, row: 9 }, walk)).toBeNull();
  expect(findPath({ col: 0, row: 0 }, { col: -1, row: 0 }, walk)).toBeNull();
});

test('đứng sẵn ở đích', () => {
  expect(findPath({ col: 1, row: 0 }, { col: 1, row: 0 }, grid(['...']))).toEqual([]);
});

test('ô đi được gần nhất', () => {
  const walk = grid(['...', '.#.', '...']);
  const n = nearestWalkable({ col: 1, row: 1 }, walk)!;
  expect(walk(n)).toBe(true);
  expect(adjacent(n, { col: 1, row: 1 })).toBe(true);
  expect(nearestWalkable({ col: 0, row: 0 }, walk)).toEqual({ col: 0, row: 0 });
});

test('ô gần nhất của điểm ngoài bản đồ thật', () => {
  for (const target of [{ col: -5, row: -5 }, { col: 100, row: 100 }, { col: 5, row: 0 }]) {
    const n = nearestWalkable(target, isWalkable);
    expect(n).not.toBeNull();
    expect(isWalkable(n!)).toBe(true);
  }
});

test('toạ độ không phải số không gây treo', () => {
  expect(nearestWalkable({ col: Number.NaN, row: 3 }, isWalkable)).toBeNull();
  expect(findPath(SPAWN, { col: Number.NaN, row: 3 }, isWalkable)).toBeNull();
});

test('không có ô nào đi được', () => {
  expect(nearestWalkable({ col: 0, row: 0 }, () => false)).toBeNull();
});

test('bấm lên trời trên bản đồ thật: không có đường, trả về ngay', { timeout: 200 }, () => {
  expect(findPath(SPAWN, { col: 0, row: 0 }, isWalkable)).toBeNull();
});
