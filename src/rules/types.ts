export type CropId =
  | 'cai_trang' | 'ca_rot' | 'ngo' | 'khoai_tay'
  | 'ca_chua' | 'dau_tay' | 'bi_ngo' | 'dua_hau';

export type IncidentKind = 'dry' | 'pest' | 'weed';

export interface Planting {
  cropId: CropId;
  plantedAt: number;
  seed: number;
  handled: IncidentKind[];
  /** Tổng số quả đã bị hái trộm trong vụ này. */
  stolen: number;
  /** Mã tài khoản đã hái trộm vụ này. */
  thieves: string[];
}

export type PlotState =
  | { kind: 'locked' }
  | { kind: 'wild' }
  | { kind: 'tilled' }
  | { kind: 'planted'; planting: Planting };

export interface FarmState {
  version: 2;
  playerName: string;
  gold: number;
  xp: number;
  /** Luôn đúng PLOT_COUNT phần tử. */
  plots: PlotState[];
  /** Túi hạt. */
  seeds: Partial<Record<CropId, number>>;
  /** Kho nông sản. */
  produce: Partial<Record<CropId, number>>;
}

export type Command =
  | { type: 'till'; plot: number }
  | { type: 'sow'; plot: number; cropId: CropId; seed: number }
  | { type: 'treat'; plot: number; kind: IncidentKind }
  | { type: 'harvest'; plot: number }
  | { type: 'unlockPlot'; plot: number }
  | { type: 'buySeeds'; cropId: CropId; qty: number }
  | { type: 'sellProduce'; cropId: CropId; qty: number }
  | { type: 'sellAll' }
  | { type: 'rename'; name: string };

export type RejectReason =
  | 'bad_plot' | 'wrong_state' | 'unknown_crop' | 'no_seed' | 'bad_seed'
  | 'no_incident' | 'level_too_low' | 'not_enough_gold' | 'not_next_plot'
  | 'bad_quantity' | 'not_enough_produce' | 'nothing_to_sell' | 'bad_name'
  | 'already_stole' | 'nothing_to_steal';

export type GameEvent =
  | { type: 'xp'; amount: number }
  | { type: 'gold'; delta: number }
  | { type: 'harvested'; cropId: CropId; qty: number; missed: number; stolen: number }
  | { type: 'levelUp'; level: number; unlockedCrops: CropId[] };

export type Result =
  | { ok: true; state: FarmState; events: GameEvent[] }
  | { ok: false; reason: RejectReason };
