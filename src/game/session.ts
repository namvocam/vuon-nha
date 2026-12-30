import { applyCommand, newFarm } from '../rules';
import type { Command, FarmState, GameEvent, RejectReason } from '../rules';

export type SessionEvent =
  | { type: 'changed' }
  | { type: 'rejected'; reason: RejectReason }
  | { type: 'game'; event: GameEvent };

const DEFAULT_NAME = 'Nông dân';

/** Một phiên chơi: giữ trạng thái vườn, gửi lệnh vào luật chơi và báo cho giao diện. */
export class Session {
  private current: FarmState = newFarm(DEFAULT_NAME);
  private readonly listeners = new Set<(e: SessionEvent) => void>();

  constructor(
    private readonly clock: () => number,
    private readonly randomSeed: () => number,
  ) {}

  get state(): FarmState {
    return this.current;
  }

  now(): number {
    return this.clock();
  }

  /** Số ngẫu nhiên cho một vụ gieo, luôn là số nguyên trong 0..2^32-1. */
  nextSeed(): number {
    const v = this.randomSeed();
    return Number.isFinite(v) ? Math.floor(Math.abs(v)) % 2 ** 32 : 0;
  }

  /** Trả true nếu lệnh được chấp nhận. */
  dispatch(cmd: Command): boolean {
    const result = applyCommand(this.current, cmd, this.clock());
    if (!result.ok) {
      this.emit({ type: 'rejected', reason: result.reason });
      return false;
    }
    this.current = result.state;
    for (const event of result.events) this.emit({ type: 'game', event });
    this.emit({ type: 'changed' });
    return true;
  }

  /** Đăng ký nghe; trả hàm để hủy. */
  on(listener: (e: SessionEvent) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private emit(e: SessionEvent): void {
    for (const listener of [...this.listeners]) listener(e);
  }
}
