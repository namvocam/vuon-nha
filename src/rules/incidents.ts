import { mulberry32 } from './rng';
import type { IncidentKind } from './types';

export interface ScheduledIncident {
  kind: IncidentKind;
  /** Phần thời gian lớn tại đó sự cố xuất hiện, trong [0.1, 0.9]. */
  atFraction: number;
}

const KINDS = ['dry', 'pest', 'weed'] as const;

/**
 * Lịch sự cố của một vụ, tính từ số ngẫu nhiên lưu lúc gieo.
 * Thuật toán cố định: máy chủ phải tính ra đúng lịch này từ cùng một seed,
 * nên không được đổi thứ tự hay số lần gọi bộ sinh số.
 */
export function incidentSchedule(seed: number): ScheduledIncident[] {
  const r = mulberry32(seed);
  const out: ScheduledIncident[] = [];
  for (const kind of KINDS) {
    const present = r() < 0.5;
    const at = 0.1 + 0.8 * r();
    if (present) out.push({ kind, atFraction: at });
  }
  return out;
}
