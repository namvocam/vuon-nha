import type { PlotState } from '../../rules';
import { describePlot } from '../plotText';
import type { PlotTextContext } from '../plotText';
import type { FarmScene } from '../scenes/FarmScene';
import { el } from './dom';

/** Vườn đang hiện trên màn hình, do main.ts cho biết. */
export interface PlotInfoSource {
  plots: readonly PlotState[];
  now: number;
  ctx: PlotTextContext;
}

/** Khung nhỏ hiện thông tin ô đất đang rê chuột vào, hoặc ô nhân vật đang đứng cạnh. */
export function mountPlotInfo(root: HTMLElement, current: () => PlotInfoSource, scene: FarmScene, hidden: () => boolean): void {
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
    const src = current();
    const lines = describePlot(src.plots, plot, src.now, src.ctx);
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
