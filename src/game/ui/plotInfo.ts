import { cropDef, levelForXp, plotUnlockCost, plotUnlockLevel, plotView } from '../../rules';
import type { FarmScene } from '../scenes/FarmScene';
import type { Session } from '../session';
import { INCIDENT_NAME, formatDuration, formatGold } from '../text';
import { el } from './dom';

function describe(session: Session, plot: number): string[] {
  const state = session.state;
  const view = plotView(state.plots[plot]!, session.now());
  switch (view.status) {
    case 'locked': {
      if (state.plots.findIndex((p) => p.kind === 'locked') !== plot) return ['Chưa mở'];
      const need = plotUnlockLevel(plot);
      return levelForXp(state.xp) < need
        ? ['Ô đất kế tiếp', `Cần cấp ${need}`]
        : ['Ô đất kế tiếp', `Bấm để mở: ${formatGold(plotUnlockCost(plot))} vàng`];
    }
    case 'wild':
      return ['Đất hoang', 'Dùng Cuốc'];
    case 'tilled':
      return ['Đất trống', 'Gieo Hạt giống'];
    case 'growing': {
      const lines = [cropDef(view.cropId!)!.name, `Còn ${formatDuration(view.remainingMs ?? 0)}`];
      if (view.activeIncidents.length > 0) {
        lines.push(`Cần xử lý: ${view.activeIncidents.map((k) => INCIDENT_NAME[k]).join(', ')}`);
      }
      return lines;
    }
    case 'ripe': {
      const lines = [cropDef(view.cropId!)!.name, 'Đã chín — dùng Hái'];
      if (view.missedIncidents > 0) lines.push(`Bỏ lỡ ${view.missedIncidents} sự cố`);
      return lines;
    }
  }
}

/** Khung nhỏ hiện thông tin ô đất đang rê chuột vào, hoặc ô nhân vật đang đứng cạnh. */
export function mountPlotInfo(root: HTMLElement, session: Session, scene: FarmScene, hidden: () => boolean): void {
  const box = el('div', 'plot-info');
  box.hidden = true;
  root.append(box);
  let shown = '';

  const tick = () => {
    window.requestAnimationFrame(tick);
    const plot = hidden() ? null : (scene.hoveredPlot() ?? scene.facingPlot());
    if (plot === null) {
      box.hidden = true;
      shown = '';
      return;
    }
    const lines = describe(session, plot);
    const key = `${plot}|${lines.join('|')}`;
    if (key === shown) return;
    shown = key;
    box.replaceChildren(...lines.map((line, i) => el('div', i === 0 ? 'plot-info-title' : undefined, line)));
    const pos = scene.plotScreenPosition(plot);
    box.style.left = `${pos.x}px`;
    box.style.top = `${pos.y + 40}px`;
    box.hidden = false;
  };
  window.requestAnimationFrame(tick);
}
