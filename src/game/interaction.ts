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
