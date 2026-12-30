import type { Cell } from './layout';

/** Chặn trên cho mọi vòng tìm kiếm, để một hàm walkable "đi đâu cũng được" không gây treo. */
const MAX_VISITED = 20_000;
const MAX_RADIUS = 256;
const STEPS: readonly Cell[] = [
  { col: 1, row: 0 }, { col: -1, row: 0 }, { col: 0, row: 1 }, { col: 0, row: -1 },
];
const key = (c: Cell) => `${c.col},${c.row}`;
const isCell = (c: Cell) => Number.isInteger(c.col) && Number.isInteger(c.row);

/**
 * Đường đi ngắn nhất theo 4 hướng. Kết quả gồm ô đích, không gồm ô xuất phát;
 * `[]` nếu đã đứng ở đích; `null` nếu không tới được.
 */
export function findPath(from: Cell, to: Cell, walkable: (c: Cell) => boolean): Cell[] | null {
  if (!isCell(from) || !isCell(to) || !walkable(to)) return null;
  if (from.col === to.col && from.row === to.row) return [];
  const goal = key(to);
  const cameFrom = new Map<string, Cell | null>([[key(from), null]]);
  const queue: Cell[] = [from];
  for (let head = 0; head < queue.length && cameFrom.size <= MAX_VISITED; head++) {
    const cur = queue[head]!;
    for (const step of STEPS) {
      const next = { col: cur.col + step.col, row: cur.row + step.row };
      const k = key(next);
      if (cameFrom.has(k) || !walkable(next)) continue;
      cameFrom.set(k, cur);
      if (k === goal) {
        const path: Cell[] = [];
        for (let c: Cell | null = next; c && key(c) !== key(from); c = cameFrom.get(key(c)) ?? null) path.push(c);
        return path.reverse();
      }
      queue.push(next);
    }
  }
  return null;
}

/** Ô đi được gần `target` nhất (chính nó nếu đi được); `null` nếu không tìm thấy. */
export function nearestWalkable(target: Cell, walkable: (c: Cell) => boolean): Cell | null {
  if (!isCell(target)) return null;
  for (let r = 0; r <= MAX_RADIUS; r++) {
    let best: Cell | null = null;
    let bestDist = Infinity;
    for (let dc = -r; dc <= r; dc++) {
      for (let dr = -r; dr <= r; dr++) {
        if (Math.max(Math.abs(dc), Math.abs(dr)) !== r) continue; // chỉ xét viền của vòng r
        const c = { col: target.col + dc, row: target.row + dr };
        const dist = dc * dc + dr * dr;
        if (dist < bestDist && walkable(c)) {
          best = c;
          bestDist = dist;
        }
      }
    }
    if (best) return best;
  }
  return null;
}
