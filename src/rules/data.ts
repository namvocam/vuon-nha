import type { CropId } from './types';

export interface CropDef {
  id: CropId;
  name: string;
  /** Cấp mở khóa. */
  level: number;
  seedPrice: number;
  growMs: number;
  baseYield: number;
  sellPrice: number;
  /** Kinh nghiệm cho mỗi lần hái một ô. */
  xp: number;
}

const MIN = 60_000;
const HOUR = 60 * MIN;

export const CROPS: readonly CropDef[] = [
  { id: 'cai_trang', name: 'Cải trắng', level: 1, seedPrice: 10, growMs: 1 * MIN, baseYield: 8, sellPrice: 3, xp: 2 },
  { id: 'ca_rot', name: 'Cà rốt', level: 1, seedPrice: 25, growMs: 5 * MIN, baseYield: 10, sellPrice: 6, xp: 5 },
  { id: 'ngo', name: 'Ngô', level: 2, seedPrice: 60, growMs: 15 * MIN, baseYield: 12, sellPrice: 12, xp: 10 },
  { id: 'khoai_tay', name: 'Khoai tây', level: 3, seedPrice: 120, growMs: 30 * MIN, baseYield: 14, sellPrice: 20, xp: 18 },
  { id: 'ca_chua', name: 'Cà chua', level: 5, seedPrice: 250, growMs: 1 * HOUR, baseYield: 16, sellPrice: 35, xp: 30 },
  { id: 'dau_tay', name: 'Dâu tây', level: 7, seedPrice: 500, growMs: 2 * HOUR, baseYield: 18, sellPrice: 60, xp: 50 },
  { id: 'bi_ngo', name: 'Bí ngô', level: 9, seedPrice: 900, growMs: 4 * HOUR, baseYield: 20, sellPrice: 95, xp: 80 },
  { id: 'dua_hau', name: 'Dưa hấu', level: 12, seedPrice: 1600, growMs: 8 * HOUR, baseYield: 22, sellPrice: 150, xp: 130 },
];

const CROP_BY_ID = new Map<string, CropDef>(CROPS.map((c) => [c.id, c]));

export function cropDef(id: string): CropDef | undefined {
  return CROP_BY_ID.get(id);
}

export const PLOT_COUNT = 36;
export const START_PLOTS = 6;
export const START_GOLD = 500;
/** Mỗi sự cố bỏ lỡ trừ bấy nhiêu phần trăm sản lượng. */
export const MISS_PENALTY_PCT = 15;
export const TREAT_XP = 1;
/** Mỗi lần hái trộm lấy bấy nhiêu phần trăm sản lượng vụ (ít nhất 1 quả). */
export const STEAL_PCT = 10;
/** Tổng bị trộm mỗi vụ không quá bấy nhiêu phần trăm sản lượng vụ (ít nhất 1 quả). */
export const STEAL_CAP_PCT = 30;
/** Kinh nghiệm tối đa nhận được mỗi ngày nhờ giúp vườn bạn. */
export const HELP_XP_PER_DAY = 30;
export const MAX_NAME_LEN = 16;
export const MAX_QTY = 9999;

/** Tổng kinh nghiệm cần có để đạt một cấp. */
export function xpForLevel(level: number): number {
  return 25 * (level - 1) * level;
}

export function levelForXp(xp: number): number {
  let level = 1;
  while (xpForLevel(level + 1) <= xp) level++;
  return level;
}

export function plotUnlockLevel(plot: number): number {
  return plot < START_PLOTS ? 1 : 2 + Math.floor((plot - START_PLOTS) / 3);
}

export function plotUnlockCost(plot: number): number {
  return plot < START_PLOTS ? 0 : 50 * (plot - 5) * (plot - 4);
}
