/** Bản đồ vườn: lưới ô vuông cố định, vừa một màn hình. */
export const TILE = 32;
export const COLS = 30;
export const ROWS = 17;

export type TileKind = 'sky' | 'fence' | 'grass' | 'path' | 'soil' | 'barn' | 'stall' | 'tree' | 'board';

export interface Cell {
  col: number;
  row: number;
}

interface Rect { col0: number; col1: number; row0: number; row1: number }
const inRect = (c: Cell, r: Rect) => c.col >= r.col0 && c.col <= r.col1 && c.row >= r.row0 && c.row <= r.row1;

const BARN: Rect = { col0: 2, col1: 5, row0: 4, row1: 6 };
const STALL: Rect = { col0: 22, col1: 24, row0: 10, row1: 11 };
/** Ba luống, mỗi luống 2 hàng × 6 cột = 12 ô đất. */
const BEDS: readonly Rect[] = [
  { col0: 12, col1: 17, row0: 5, row1: 6 },
  { col0: 21, col1: 26, row0: 5, row1: 6 },
  { col0: 12, col1: 17, row0: 10, row1: 11 },
];
/** Bảng tin: đứng cạnh chòi, chặn đường đi như chòi. */
export const BOARD: Cell = { col: 7, row: 6 };
/** Chỗ đứng để đọc bảng tin. */
export const BOARD_FRONT: Cell = { col: 7, row: 7 };
const BED_COLS = 6;
const PLOTS_PER_BED = 12;
const TREES: readonly Cell[] = [
  { col: 0, row: 4 }, { col: 28, row: 4 }, { col: 28, row: 14 }, { col: 1, row: 15 },
];

function kindAt(c: Cell): TileKind {
  if (c.row <= 2) return 'sky';
  if (c.row === 3) return 'fence';
  if (inRect(c, BARN)) return 'barn';
  if (inRect(c, STALL)) return 'stall';
  if (c.col === BOARD.col && c.row === BOARD.row) return 'board';
  if (BEDS.some((b) => inRect(c, b))) return 'soil';
  if (TREES.some((t) => t.col === c.col && t.row === c.row)) return 'tree';
  if (c.row === 8 || c.row === 13) return 'path';
  if (c.col === 9 && c.row >= 4 && c.row <= 15) return 'path';
  return 'grass';
}

/** MAP[row][col] */
export const MAP: readonly (readonly TileKind[])[] = Array.from({ length: ROWS }, (_, row) =>
  Array.from({ length: COLS }, (_, col) => kindAt({ col, row })),
);

function tileAt(c: Cell): TileKind | null {
  return MAP[c.row]?.[c.col] ?? null;
}

export function isWalkable(c: Cell): boolean {
  const kind = tileAt(c);
  return kind === 'grass' || kind === 'path' || kind === 'soil';
}

/** Ô vuông của ô đất số `plot` (0..35). */
export function plotCell(plot: number): Cell {
  const bed = BEDS[Math.floor(plot / PLOTS_PER_BED)]!;
  const i = plot % PLOTS_PER_BED;
  return { col: bed.col0 + (i % BED_COLS), row: bed.row0 + Math.floor(i / BED_COLS) };
}

export function plotAt(c: Cell): number | null {
  const bedIndex = BEDS.findIndex((b) => inRect(c, b));
  if (bedIndex < 0) return null;
  const bed = BEDS[bedIndex]!;
  return bedIndex * PLOTS_PER_BED + (c.row - bed.row0) * BED_COLS + (c.col - bed.col0);
}

/** Chỗ đứng để vào kho. */
export const BARN_DOOR: Cell = { col: 3, row: 7 };
/** Chỗ đứng để mua hạt. */
export const STALL_FRONT: Cell = { col: 23, row: 12 };
/** Nơi nhân vật xuất hiện mỗi lần vào game. */
export const SPAWN: Cell = { col: 4, row: 8 };

export type Building = 'barn' | 'stall' | 'board';

export function buildingAt(c: Cell): Building | null {
  const kind = tileAt(c);
  return kind === 'barn' || kind === 'stall' || kind === 'board' ? kind : null;
}
