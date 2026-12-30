import { applyCommand } from '../rules';
import type { Command, FarmState, GameEvent, PlotState, RejectReason } from '../rules';
import type { FarmSource } from './farmSource';

export type SessionEvent =
  | { type: 'changed' }
  | { type: 'rejected'; reason: RejectReason }
  | { type: 'game'; event: GameEvent }
  /** Vườn đang hiện đã bị thay bằng vườn của máy chủ vì hai bên lệch nhau. */
  | { type: 'resynced' };

/** Nơi nhận lệnh để gửi lên máy chủ (hàng đợi lệnh). */
export interface CommandSender {
  enqueue(cmd: Command): void;
  /** true khi không còn lệnh nào đang gửi hay đang chờ. */
  readonly idle: boolean;
}

/**
 * Vườn của chính người chơi. Lệnh được áp ngay bằng luật chơi để màn hình phản hồi tức thì,
 * rồi gửi lên máy chủ; vườn của máy chủ là chuẩn và được lấy về qua `adopt`.
 */
export class Session implements FarmSource {
  private current: FarmState;
  private readonly listeners = new Set<(e: SessionEvent) => void>();

  constructor(
    initial: FarmState,
    private readonly clock: () => number,
    private readonly randomSeed: () => number,
    private readonly sender: CommandSender,
    /** Số phiên bản (rev) của vườn máy chủ mới nhất đã lấy về. */
    private rev = 0,
  ) {
    this.current = initial;
  }

  get state(): FarmState {
    return this.current;
  }

  get plots(): readonly PlotState[] {
    return this.current.plots;
  }

  now(): number {
    return this.clock();
  }

  /** Số ngẫu nhiên cho một vụ gieo, luôn là số nguyên trong 0..2^32-1. (Máy chủ sẽ thay bằng số của nó.) */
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
    this.sender.enqueue(cmd);
    for (const event of result.events) this.emit({ type: 'game', event });
    this.emit({ type: 'changed' });
    return true;
  }

  /**
   * Lấy vườn của máy chủ. Khi còn lệnh chưa gửi xong thì bỏ qua (vườn đang hiện đi trước máy chủ),
   * trừ khi `force`: lúc đó máy chủ đã bỏ các lệnh ấy. Vườn có `rev` thấp hơn vườn đã lấy là câu
   * trả lời tới trễ (hỏi trước, về sau một lệnh mới hơn): bỏ qua, để không đè vườn cũ lên vườn mới.
   */
  adopt(farm: FarmState, rev: number, force = false): void {
    if (!force && (!this.sender.idle || rev < this.rev)) return;
    this.rev = rev;
    this.current = farm;
    this.emit({ type: 'changed' });
    if (force) this.emit({ type: 'resynced' });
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
