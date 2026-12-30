import type { Command, IncidentKind } from '../rules';

const INCIDENTS: readonly string[] = ['dry', 'pest', 'weed'];

export function isIncidentKind(v: unknown): v is IncidentKind {
  return typeof v === 'string' && INCIDENTS.includes(v);
}

const isNum = (v: unknown): v is number => typeof v === 'number';
const isStr = (v: unknown): v is string => typeof v === 'string';

/**
 * Đọc một lệnh từ thân yêu cầu. Chỉ kiểm tra hình dạng và kiểu; giá trị vô lý (ô 1e9, số lượng âm)
 * vẫn đi qua để luật chơi từ chối với lý do rõ ràng. Sai hình dạng → null.
 * Với `sow`, `seed` của trình duyệt bị bỏ; máy chủ tự điền.
 */
export function parseCommand(raw: unknown): Command | null {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return null;
  const c = raw as Record<string, unknown>;
  switch (c.type) {
    case 'till':
    case 'harvest':
    case 'unlockPlot':
      return isNum(c.plot) ? { type: c.type, plot: c.plot } : null;
    case 'sow':
      return isNum(c.plot) && isStr(c.cropId) ? { type: 'sow', plot: c.plot, cropId: c.cropId as never, seed: 0 } : null;
    case 'treat':
      return isNum(c.plot) && isIncidentKind(c.kind) ? { type: 'treat', plot: c.plot, kind: c.kind } : null;
    case 'buySeeds':
    case 'sellProduce':
      return isStr(c.cropId) && isNum(c.qty) ? { type: c.type, cropId: c.cropId as never, qty: c.qty } : null;
    case 'sellAll':
      return { type: 'sellAll' };
    case 'rename':
      return isStr(c.name) ? { type: 'rename', name: c.name } : null;
    default:
      return null;
  }
}

export const MAX_MESSAGE_CHARS = 200;

/** Lời nhắn hợp lệ sau khi cắt khoảng trắng đầu cuối: 1–200 ký tự, không xuống dòng. Sai → null. */
export function normalizeMessage(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const text = raw.trim();
  if (/[\r\n]/.test(text)) return null;
  const chars = [...text].length;
  return chars >= 1 && chars <= MAX_MESSAGE_CHARS ? text : null;
}
