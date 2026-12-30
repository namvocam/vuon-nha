import { cropDef } from './data';
import { incidentSchedule } from './incidents';
import type { CropId, IncidentKind, PlotState } from './types';

export interface PlotView {
  status: 'locked' | 'wild' | 'tilled' | 'growing' | 'ripe';
  cropId?: CropId;
  /** 0 hạt, 1 mầm, 2 cây non, 3 chín. */
  stage?: 0 | 1 | 2 | 3;
  /** 0 khi đã chín. */
  remainingMs?: number;
  /** Sự cố đang chờ xử lý. Luôn rỗng khi cây đã chín. */
  activeIncidents: IncidentKind[];
  /** Số sự cố bị bỏ lỡ. Chỉ khác 0 khi cây đã chín. */
  missedIncidents: number;
}

/** Nhìn một ô đất tại thời điểm `now` (mili giây từ 1970). */
export function plotView(plot: PlotState, now: number): PlotView {
  if (plot.kind !== 'planted') {
    return { status: plot.kind, activeIncidents: [], missedIncidents: 0 };
  }
  const { cropId, plantedAt, seed, handled } = plot.planting;
  const pending = incidentSchedule(seed).filter((i) => !handled.includes(i.kind));
  const growMs = cropDef(cropId)!.growMs;
  // Đồng hồ lùi (now < plantedAt) được coi như vừa gieo.
  const elapsed = Math.max(0, now - plantedAt);
  const remainingMs = Math.max(0, growMs - elapsed);
  if (remainingMs === 0) {
    // Cây đã chín: hết hạn xử lý, sự cố còn lại là bỏ lỡ.
    return { status: 'ripe', cropId, stage: 3, remainingMs: 0, activeIncidents: [], missedIncidents: pending.length };
  }
  const f = elapsed / growMs;
  const stage = f < 1 / 3 ? 0 : f < 2 / 3 ? 1 : 2;
  const activeIncidents = pending.filter((i) => elapsed >= i.atFraction * growMs).map((i) => i.kind);
  return { status: 'growing', cropId, stage, remainingMs, activeIncidents, missedIncidents: 0 };
}
