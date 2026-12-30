import { PLOT_COUNT, cropDef, normalizeName } from '../rules';
import type { CropId, FarmState, IncidentKind, PlotState } from '../rules';

const INCIDENT_KINDS: readonly string[] = ['dry', 'pest', 'weed'];

function isObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function isCount(v: unknown): v is number {
  return typeof v === 'number' && Number.isSafeInteger(v) && v >= 0;
}

function parsePlot(v: unknown): PlotState | null {
  if (!isObject(v)) return null;
  if (v.kind === 'locked' || v.kind === 'wild' || v.kind === 'tilled') return { kind: v.kind };
  if (v.kind !== 'planted' || !isObject(v.planting)) return null;
  const p = v.planting;
  if (typeof p.cropId !== 'string' || !cropDef(p.cropId)) return null;
  if (!isCount(p.plantedAt)) return null;
  if (!isCount(p.seed) || p.seed > 2 ** 32 - 1) return null;
  if (!Array.isArray(p.handled)) return null;
  const handled: IncidentKind[] = [];
  for (const h of p.handled) {
    if (typeof h !== 'string' || !INCIDENT_KINDS.includes(h) || handled.includes(h as IncidentKind)) return null;
    handled.push(h as IncidentKind);
  }
  return {
    kind: 'planted',
    planting: { cropId: p.cropId as CropId, plantedAt: p.plantedAt, seed: p.seed, handled },
  };
}

function parseCounts(v: unknown): Partial<Record<CropId, number>> | null {
  if (!isObject(v)) return null;
  const out: Partial<Record<CropId, number>> = {};
  for (const [key, n] of Object.entries(v)) {
    if (!cropDef(key) || !isCount(n)) return null;
    out[key as CropId] = n;
  }
  return out;
}

/**
 * Đọc dữ liệu lưu. Trả null nếu có bất kỳ chỗ nào không đúng dạng: người chơi có thể
 * sửa tay localStorage, nên không tin trường nào cả.
 */
export function parseSave(raw: string): FarmState | null {
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!isObject(data) || data.version !== 1) return null;
  const playerName = normalizeName(data.playerName);
  if (playerName === null) return null;
  if (!isCount(data.gold) || !isCount(data.xp)) return null;
  if (!Array.isArray(data.plots) || data.plots.length !== PLOT_COUNT) return null;
  const plots: PlotState[] = [];
  for (const p of data.plots) {
    const plot = parsePlot(p);
    if (!plot) return null;
    plots.push(plot);
  }
  const seeds = parseCounts(data.seeds);
  const produce = parseCounts(data.produce);
  if (!seeds || !produce) return null;
  return { version: 1, playerName, gold: data.gold, xp: data.xp, plots, seeds, produce };
}
