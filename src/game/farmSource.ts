import type { PlotState } from '../rules';

/** Một vườn để vẽ: vườn của mình, hoặc vườn bạn khi đang thăm. */
export interface FarmSource {
  readonly plots: readonly PlotState[];
  /** Giờ máy chủ. */
  now(): number;
}
