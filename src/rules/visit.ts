import { isPlotIndex, markTreated, setPlot, yieldFor } from './commands';
import { STEAL_CAP_PCT, STEAL_PCT, cropDef, levelForXp } from './data';
import type { CropId, FarmState, IncidentKind, PlotState, RejectReason } from './types';
import { plotView } from './view';

/**
 * Số quả một lần hái trộm lấy được, khi vụ có sản lượng `cropYield` (đã trừ sự cố bỏ lỡ)
 * và đã bị trộm `alreadyStolen` quả. 0 nghĩa là đã chạm trần.
 */
export function stealAmount(cropYield: number, alreadyStolen: number): number {
  const perVisit = Math.max(1, Math.floor((cropYield * STEAL_PCT) / 100));
  const cap = Math.max(1, Math.floor((cropYield * STEAL_CAP_PCT) / 100));
  return Math.max(0, Math.min(perVisit, cap - alreadyStolen));
}

export type HelpResult = { ok: true; owner: FarmState } | { ok: false; reason: RejectReason };

/** Khách xử lý giúp một sự cố trong vườn của chủ. Không ai được kinh nghiệm ở đây. */
export function helpTreat(owner: FarmState, plot: number, kind: IncidentKind, now: number): HelpResult {
  const r = markTreated(owner, plot, kind, now);
  return r.ok ? { ok: true, owner: r.state } : r;
}

export type StealResult =
  | { ok: true; owner: FarmState; visitor: FarmState; cropId: CropId; qty: number }
  | { ok: false; reason: RejectReason };

/** Khách `visitorId` hái trộm ô `plot` đã chín trong vườn của chủ. */
export function steal(owner: FarmState, visitor: FarmState, visitorId: string, plot: number, now: number): StealResult {
  if (!isPlotIndex(plot)) return { ok: false, reason: 'bad_plot' };
  const p = owner.plots[plot]!;
  const view = plotView(p, now);
  if (p.kind !== 'planted' || view.status !== 'ripe') return { ok: false, reason: 'wrong_state' };
  const { planting } = p;
  if (planting.thieves.includes(visitorId)) return { ok: false, reason: 'already_stole' };
  const crop = cropDef(planting.cropId)!;
  const qty = stealAmount(yieldFor(crop.baseYield, view.missedIncidents), planting.stolen);
  if (qty === 0) return { ok: false, reason: 'nothing_to_steal' };
  return {
    ok: true,
    owner: setPlot(owner, plot, {
      kind: 'planted',
      planting: { ...planting, stolen: planting.stolen + qty, thieves: [...planting.thieves, visitorId] },
    }),
    visitor: { ...visitor, produce: { ...visitor.produce, [crop.id]: (visitor.produce[crop.id] ?? 0) + qty } },
    cropId: crop.id,
    qty,
  };
}

/** Vườn như khách nhìn thấy: không có vàng, túi hạt, kho; `thieves` chỉ cho biết chính khách đã trộm hay chưa. */
export interface VisitFarm {
  playerName: string;
  level: number;
  plots: PlotState[];
}

export function visitFarmView(owner: FarmState, viewerId: string): VisitFarm {
  return {
    playerName: owner.playerName,
    level: levelForXp(owner.xp),
    plots: owner.plots.map((p) =>
      p.kind === 'planted'
        ? { kind: 'planted', planting: { ...p.planting, thieves: p.planting.thieves.includes(viewerId) ? [viewerId] : [] } }
        : p,
    ),
  };
}

/** Số liệu tóm tắt cho danh sách bạn bè. `incidents` là số ô đang lớn có sự cố đang chờ. */
export function farmSummary(state: FarmState, now: number): { level: number; ripe: number; incidents: number } {
  let ripe = 0;
  let incidents = 0;
  for (const p of state.plots) {
    const view = plotView(p, now);
    if (view.status === 'ripe') ripe++;
    else if (view.activeIncidents.length > 0) incidents++;
  }
  return { level: levelForXp(state.xp), ripe, incidents };
}
