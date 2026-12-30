import {
  CROPS, MAX_NAME_LEN, MAX_QTY, MISS_PENALTY_PCT, PLOT_COUNT, START_GOLD, START_PLOTS, TREAT_XP,
  cropDef, levelForXp, plotUnlockCost, plotUnlockLevel,
} from './data';
import type { Command, CropId, FarmState, GameEvent, IncidentKind, PlotState, RejectReason, Result } from './types';
import { plotView } from './view';

export function newFarm(playerName: string): FarmState {
  const plots: PlotState[] = [];
  for (let i = 0; i < PLOT_COUNT; i++) plots.push({ kind: i < START_PLOTS ? 'wild' : 'locked' });
  return { version: 2, playerName, gold: START_GOLD, xp: 0, plots, seeds: {}, produce: {} };
}

const reject = (reason: RejectReason): Result => ({ ok: false, reason });

export function isPlotIndex(plot: number): boolean {
  return Number.isInteger(plot) && plot >= 0 && plot < PLOT_COUNT;
}

function isQuantity(qty: number): boolean {
  return Number.isInteger(qty) && qty >= 1 && qty <= MAX_QTY;
}

/** Vàng không bao giờ vượt quá số nguyên an toàn. */
function addGold(gold: number, delta: number): number {
  return Math.min(Number.MAX_SAFE_INTEGER, gold + delta);
}

/** Tên hợp lệ sau khi cắt khoảng trắng, hoặc null nếu không dùng được. */
export function normalizeName(name: unknown): string | null {
  if (typeof name !== 'string') return null;
  const trimmed = name.trim();
  return trimmed.length >= 1 && trimmed.length <= MAX_NAME_LEN ? trimmed : null;
}

export function setPlot(state: FarmState, plot: number, value: PlotState): FarmState {
  const plots = state.plots.slice();
  plots[plot] = value;
  return { ...state, plots };
}

/** Sản lượng sau khi trừ các sự cố bị bỏ lỡ; không bao giờ dưới 1. */
export function yieldFor(baseYield: number, missed: number): number {
  return Math.max(1, Math.floor((baseYield * (100 - MISS_PENALTY_PCT * missed)) / 100));
}

/** Cộng kinh nghiệm và sinh sự kiện xp, cùng sự kiện lên cấp nếu vượt ngưỡng. */
function gainXp(state: FarmState, amount: number, events: GameEvent[]): FarmState {
  const before = levelForXp(state.xp);
  const next = { ...state, xp: state.xp + amount };
  events.push({ type: 'xp', amount });
  const after = levelForXp(next.xp);
  if (after > before) {
    const unlockedCrops: CropId[] = CROPS.filter((c) => c.level > before && c.level <= after).map((c) => c.id);
    events.push({ type: 'levelUp', level: after, unlockedCrops });
  }
  return next;
}

/** Cộng kinh nghiệm cho một vườn ngoài luồng lệnh (ví dụ thưởng vì giúp vườn bạn). */
export function grantXp(state: FarmState, amount: number): { state: FarmState; events: GameEvent[] } {
  const events: GameEvent[] = [];
  return { state: gainXp(state, amount, events), events };
}

/**
 * Đánh dấu một sự cố đang chờ là đã xử lý. Dùng chung cho chủ vườn (`treat`) và khách (`helpTreat`);
 * không cộng kinh nghiệm.
 */
export function markTreated(
  state: FarmState, plot: number, kind: IncidentKind, now: number,
): { ok: true; state: FarmState } | { ok: false; reason: RejectReason } {
  if (!isPlotIndex(plot)) return { ok: false, reason: 'bad_plot' };
  const p = state.plots[plot]!;
  const view = plotView(p, now);
  if (p.kind !== 'planted' || view.status !== 'growing') return { ok: false, reason: 'wrong_state' };
  if (!view.activeIncidents.includes(kind)) return { ok: false, reason: 'no_incident' };
  return {
    ok: true,
    state: setPlot(state, plot, { kind: 'planted', planting: { ...p.planting, handled: [...p.planting.handled, kind] } }),
  };
}

/**
 * Áp một lệnh của người chơi lên trạng thái vườn tại thời điểm `now`.
 * Không sửa `state`; trả trạng thái mới hoặc lý do từ chối.
 */
export function applyCommand(state: FarmState, cmd: Command, now: number): Result {
  switch (cmd.type) {
    case 'till': {
      if (!isPlotIndex(cmd.plot)) return reject('bad_plot');
      if (state.plots[cmd.plot]!.kind !== 'wild') return reject('wrong_state');
      return { ok: true, state: setPlot(state, cmd.plot, { kind: 'tilled' }), events: [] };
    }

    case 'sow': {
      if (!isPlotIndex(cmd.plot)) return reject('bad_plot');
      if (state.plots[cmd.plot]!.kind !== 'tilled') return reject('wrong_state');
      const crop = cropDef(cmd.cropId);
      if (!crop) return reject('unknown_crop');
      if (levelForXp(state.xp) < crop.level) return reject('level_too_low');
      const have = state.seeds[crop.id] ?? 0;
      if (have < 1) return reject('no_seed');
      if (!Number.isInteger(cmd.seed) || cmd.seed < 0 || cmd.seed > 2 ** 32 - 1) return reject('bad_seed');
      const next = setPlot(state, cmd.plot, {
        kind: 'planted',
        planting: { cropId: crop.id, plantedAt: now, seed: cmd.seed, handled: [], stolen: 0, thieves: [] },
      });
      return { ok: true, state: { ...next, seeds: { ...state.seeds, [crop.id]: have - 1 } }, events: [] };
    }

    case 'harvest': {
      if (!isPlotIndex(cmd.plot)) return reject('bad_plot');
      const view = plotView(state.plots[cmd.plot]!, now);
      if (view.status !== 'ripe') return reject('wrong_state');
      const crop = cropDef(view.cropId!)!;
      const missed = view.missedIncidents;
      const plot = state.plots[cmd.plot]!;
      const stolen = plot.kind === 'planted' ? plot.planting.stolen : 0;
      const qty = Math.max(0, yieldFor(crop.baseYield, missed) - stolen);
      const events: GameEvent[] = [{ type: 'harvested', cropId: crop.id, qty, missed, stolen }];
      let next = setPlot(state, cmd.plot, { kind: 'wild' });
      next = { ...next, produce: { ...state.produce, [crop.id]: (state.produce[crop.id] ?? 0) + qty } };
      next = gainXp(next, crop.xp, events);
      return { ok: true, state: next, events };
    }

    case 'treat': {
      const treated = markTreated(state, cmd.plot, cmd.kind, now);
      if (!treated.ok) return reject(treated.reason);
      const events: GameEvent[] = [];
      return { ok: true, state: gainXp(treated.state, TREAT_XP, events), events };
    }

    case 'unlockPlot': {
      if (!isPlotIndex(cmd.plot)) return reject('bad_plot');
      if (state.plots[cmd.plot]!.kind !== 'locked') return reject('wrong_state');
      if (state.plots.findIndex((p) => p.kind === 'locked') !== cmd.plot) return reject('not_next_plot');
      if (levelForXp(state.xp) < plotUnlockLevel(cmd.plot)) return reject('level_too_low');
      const cost = plotUnlockCost(cmd.plot);
      if (state.gold < cost) return reject('not_enough_gold');
      const next = setPlot(state, cmd.plot, { kind: 'wild' });
      return { ok: true, state: { ...next, gold: state.gold - cost }, events: [{ type: 'gold', delta: -cost }] };
    }

    case 'buySeeds': {
      const crop = cropDef(cmd.cropId);
      if (!crop) return reject('unknown_crop');
      if (!isQuantity(cmd.qty)) return reject('bad_quantity');
      if (levelForXp(state.xp) < crop.level) return reject('level_too_low');
      const cost = crop.seedPrice * cmd.qty;
      if (state.gold < cost) return reject('not_enough_gold');
      return {
        ok: true,
        state: {
          ...state,
          gold: state.gold - cost,
          seeds: { ...state.seeds, [crop.id]: (state.seeds[crop.id] ?? 0) + cmd.qty },
        },
        events: [{ type: 'gold', delta: -cost }],
      };
    }

    case 'sellProduce': {
      const crop = cropDef(cmd.cropId);
      if (!crop) return reject('unknown_crop');
      if (!isQuantity(cmd.qty)) return reject('bad_quantity');
      const have = state.produce[crop.id] ?? 0;
      if (have < cmd.qty) return reject('not_enough_produce');
      const gain = crop.sellPrice * cmd.qty;
      return {
        ok: true,
        state: {
          ...state,
          gold: addGold(state.gold, gain),
          produce: { ...state.produce, [crop.id]: have - cmd.qty },
        },
        events: [{ type: 'gold', delta: gain }],
      };
    }

    case 'sellAll': {
      let gain = 0;
      const produce = { ...state.produce };
      for (const crop of CROPS) {
        gain += crop.sellPrice * (produce[crop.id] ?? 0);
        if (crop.id in produce) produce[crop.id] = 0;
      }
      if (gain === 0) return reject('nothing_to_sell');
      return {
        ok: true,
        state: { ...state, gold: addGold(state.gold, gain), produce },
        events: [{ type: 'gold', delta: gain }],
      };
    }

    case 'rename': {
      const name = normalizeName(cmd.name);
      if (name === null) return reject('bad_name');
      return { ok: true, state: { ...state, playerName: name }, events: [] };
    }
  }
}
