import { applyCommand, newFarm } from '../rules';
import type { Command, FarmState, GameEvent, RejectReason } from '../rules';
import type { FarmRepository } from '../storage/repository';

export type SessionEvent =
  | { type: 'changed' }
  | { type: 'rejected'; reason: RejectReason }
  | { type: 'game'; event: GameEvent }
  | { type: 'saveFailed' };

const DEFAULT_NAME = 'Nông dân';

/** Một phiên chơi: giữ trạng thái vườn, gửi lệnh vào luật chơi, lưu và báo cho giao diện. */
export class Session {
  /** true nếu không có dữ liệu lưu dùng được; giao diện dùng để hỏi tên. */
  readonly startedFresh: boolean;
  readonly recoveredFromCorrupt: boolean;
  private current: FarmState;
  private readonly listeners = new Set<(e: SessionEvent) => void>();
  private saveFailureReported = false;

  constructor(
    private readonly repo: FarmRepository,
    private readonly clock: () => number,
    private readonly randomSeed: () => number,
  ) {
    const loaded = repo.load(clock());
    this.recoveredFromCorrupt = loaded.kind === 'corrupt';
    this.startedFresh = loaded.kind !== 'ok';
    this.current = loaded.kind === 'ok' ? loaded.state : newFarm(DEFAULT_NAME);
  }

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
    if (!this.repo.save(this.current) && !this.saveFailureReported) {
      this.saveFailureReported = true;
      this.emit({ type: 'saveFailed' });
    }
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
