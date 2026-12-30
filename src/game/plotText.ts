import { cropDef, levelForXp, plotUnlockCost, plotUnlockLevel, plotView } from '../rules';
import type { PlotState } from '../rules';
import { INCIDENT_NAME, VISIT_TEXT, formatDuration, formatGold } from './text';

/** Đang xem vườn mình (cần kinh nghiệm để biết ô kế tiếp mở được chưa) hay vườn bạn. */
export type PlotTextContext = { mode: 'home'; xp: number } | { mode: 'visit' };

/** Các dòng thông tin của một ô đất: dòng đầu là tiêu đề. */
export function describePlot(plots: readonly PlotState[], plot: number, now: number, ctx: PlotTextContext): string[] {
  const p = plots[plot]!;
  const view = plotView(p, now);
  const home = ctx.mode === 'home';
  const stolen = p.kind === 'planted' ? p.planting.stolen : 0;
  const stolenLine = stolen > 0 ? [`Đã bị hái trộm ${stolen} quả`] : [];
  switch (view.status) {
    case 'locked': {
      if (!home || plots.findIndex((x) => x.kind === 'locked') !== plot) return ['Chưa mở'];
      const need = plotUnlockLevel(plot);
      return levelForXp(ctx.xp) < need
        ? ['Ô đất kế tiếp', `Cần cấp ${need}`]
        : ['Ô đất kế tiếp', `Bấm để mở: ${formatGold(plotUnlockCost(plot))} vàng`];
    }
    case 'wild':
      return home ? ['Đất hoang', 'Dùng Cuốc'] : ['Đất hoang'];
    case 'tilled':
      return home ? ['Đất trống', 'Gieo Hạt giống'] : ['Đất trống'];
    case 'growing': {
      const lines = [cropDef(view.cropId!)!.name, `Còn ${formatDuration(view.remainingMs ?? 0)}`];
      if (view.activeIncidents.length > 0) {
        lines.push(`Cần xử lý: ${view.activeIncidents.map((k) => INCIDENT_NAME[k]).join(', ')}`);
      }
      return lines;
    }
    case 'ripe': {
      const lines = [cropDef(view.cropId!)!.name, `Đã chín — dùng ${home ? 'Hái' : VISIT_TEXT.stealTool}`];
      if (view.missedIncidents > 0) lines.push(`Bỏ lỡ ${view.missedIncidents} sự cố`);
      return [...lines, ...stolenLine];
    }
  }
}
