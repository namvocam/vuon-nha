import type { Command, CropId, IncidentKind, PlotView } from '../rules';

export type Tool = 'hoe' | 'seed' | 'water' | 'bug' | 'weed' | 'hand';

/** Theo đúng thứ tự phím 1–6. */
export const TOOLS: readonly Tool[] = ['hoe', 'seed', 'water', 'bug', 'weed', 'hand'];

const TREATS: Partial<Record<Tool, IncidentKind>> = { water: 'dry', bug: 'pest', weed: 'weed' };

/**
 * Dùng `tool` lên một ô đất thì thành lệnh gì. `null` nghĩa là công cụ này không
 * có tác dụng với ô đang ở trạng thái đó (không gửi lệnh, không báo lỗi).
 */
export function commandFor(
  tool: Tool,
  plot: number,
  view: PlotView,
  selectedCrop: CropId | null,
  seed: number,
): Command | null {
  switch (view.status) {
    case 'locked':
      return { type: 'unlockPlot', plot };
    case 'wild':
      return tool === 'hoe' ? { type: 'till', plot } : null;
    case 'tilled':
      return tool === 'seed' && selectedCrop ? { type: 'sow', plot, cropId: selectedCrop, seed } : null;
    case 'growing': {
      const kind = TREATS[tool];
      return kind ? { type: 'treat', plot, kind } : null;
    }
    case 'ripe':
      return tool === 'hand' ? { type: 'harvest', plot } : null;
  }
}

/** Công cụ dùng được trong vườn bạn, theo đúng thứ tự phím 1–4. */
export const VISIT_TOOLS: readonly Tool[] = ['water', 'bug', 'weed', 'hand'];

export type VisitAction =
  | { type: 'help'; plot: number; kind: IncidentKind }
  | { type: 'steal'; plot: number };

/** Dùng `tool` lên một ô trong vườn bạn thì thành việc gì; `null` nếu không làm được gì ở ô đó. */
export function visitActionFor(tool: Tool, plot: number, view: PlotView): VisitAction | null {
  if (view.status === 'growing') {
    const kind = TREATS[tool];
    return kind ? { type: 'help', plot, kind } : null;
  }
  if (view.status === 'ripe') return tool === 'hand' ? { type: 'steal', plot } : null;
  return null;
}
