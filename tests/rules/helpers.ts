import type { CropId, FarmState, PlotState, Result } from '../../src/rules/types';

export function ok(r: Result): Extract<Result, { ok: true }> {
  if (!r.ok) throw new Error(`mong lệnh thành công nhưng bị từ chối: ${r.reason}`);
  return r;
}

export function reason(r: Result): string {
  if (r.ok) throw new Error('mong lệnh bị từ chối nhưng lại thành công');
  return r.reason;
}

export function withSeeds(state: FarmState, cropId: CropId, n: number): FarmState {
  return { ...state, seeds: { ...state.seeds, [cropId]: n } };
}

export function withPlot(state: FarmState, plot: number, p: PlotState): FarmState {
  const plots = state.plots.slice();
  plots[plot] = p;
  return { ...state, plots };
}

export function deepFreeze<T>(value: T): T {
  if (value && typeof value === 'object') {
    Object.freeze(value);
    for (const v of Object.values(value)) deepFreeze(v);
  }
  return value;
}
