import type { Command, FarmState } from '../rules';
import type { CommandRequest, CommandResponse, MeResponse } from '../shared/api';
import { ApiError } from './api';
import type { Api } from './api';

export interface QueueHandlers {
  /** Hàng đợi vừa rỗng và máy chủ đã nhận lệnh cuối: đây là vườn của máy chủ. */
  onSynced(farm: FarmState, rev: number): void;
  /** Máy chủ không nhận một lệnh: mọi lệnh còn chờ đã bị bỏ, đây là vườn của máy chủ. */
  onRejected(farm: FarmState, rev: number): void;
  /** Hết lượt thử lại. Hàng đợi dừng và giữ nguyên lệnh cho tới khi `resume()`. */
  onOffline(): void;
  onUnauthenticated(): void;
}

export interface QueueOptions {
  /** Khoảng chờ trước mỗi lần thử lại; số phần tử là số lần thử lại. */
  retryDelaysMs?: number[];
  newId?: () => string;
  sleep?: (ms: number) => Promise<void>;
}

interface Item { id: string; cmd: Command }

/**
 * Gửi lệnh của vườn mình lên máy chủ, từng lệnh một, đúng thứ tự.
 * Mỗi lệnh mang một `id`; gửi lại dùng đúng `id` đó để máy chủ không áp hai lần.
 */
export class CommandQueue {
  private readonly pending: Item[] = [];
  private running = false;
  private stopped = false;
  /** Đã bỏ hàng đợi vì yêu cầu sai và còn phải lấy lại vườn từ máy chủ. */
  private needsResync = false;
  private readonly delays: number[];
  private readonly newId: () => string;
  private readonly sleep: (ms: number) => Promise<void>;

  constructor(
    private readonly api: Pick<Api, 'post' | 'get'>,
    private readonly handlers: QueueHandlers,
    opts: QueueOptions = {},
  ) {
    this.delays = opts.retryDelaysMs ?? [1000, 2000, 4000];
    this.newId = opts.newId ?? (() => crypto.randomUUID());
    this.sleep = opts.sleep ?? ((ms) => new Promise((resolve) => setTimeout(resolve, ms)));
  }

  /** true khi không có lệnh nào đang gửi hay đang chờ. */
  get idle(): boolean {
    return this.pending.length === 0 && !this.running && !this.needsResync;
  }

  enqueue(cmd: Command): void {
    this.pending.push({ id: this.newId(), cmd });
    void this.pump();
  }

  /** Sau `onOffline`: gửi tiếp từ lệnh đang dở. */
  resume(): void {
    this.stopped = false;
    void this.pump();
  }

  /** Gọi `fn`, thử lại khi lỗi mạng hoặc máy chủ quá tải. Ném lỗi cuối cùng nếu hết lượt. */
  private async withRetry<T>(fn: () => Promise<T>): Promise<T> {
    for (let attempt = 0; ; attempt++) {
      try {
        return await fn();
      } catch (err) {
        const retryable = !(err instanceof ApiError) || err.status >= 500;
        if (!retryable || attempt >= this.delays.length) throw err;
        await this.sleep(this.delays[attempt]!);
      }
    }
  }

  private goOffline(): void {
    this.stopped = true;
    this.running = false;
    this.handlers.onOffline();
  }

  private async pump(): Promise<void> {
    if (this.running || this.stopped) return;
    this.running = true;
    try {
      if (this.needsResync && !(await this.resync())) return;
      while (this.pending.length > 0) {
        const item = this.pending[0]!;
        let res: CommandResponse;
        try {
          res = await this.withRetry(() =>
            this.api.post<CommandResponse>('/api/farm/command', { id: item.id, cmd: item.cmd } satisfies CommandRequest));
        } catch (err) {
          if (err instanceof ApiError && err.status === 401) {
            this.pending.length = 0;
            this.running = false;
            this.handlers.onUnauthenticated();
            return;
          }
          if (err instanceof ApiError && err.status < 500) {
            // Máy chủ không hiểu lệnh này: bỏ cả hàng đợi rồi lấy lại vườn.
            this.pending.length = 0;
            this.needsResync = true;
            if (!(await this.resync())) return;
            continue;
          }
          this.goOffline();
          return;
        }
        if (!res.ok) {
          this.pending.length = 0;
          this.running = false;
          this.handlers.onRejected(res.farm, res.rev);
          return;
        }
        this.pending.shift();
        if (this.pending.length === 0) {
          this.running = false;
          this.handlers.onSynced(res.farm, res.rev);
          return;
        }
      }
    } finally {
      // Lệnh có thể được thêm đúng lúc đang kết thúc: chạy tiếp nếu còn.
      if (this.running) this.running = false;
      if (!this.stopped && this.pending.length > 0) void this.pump();
    }
  }

  /** Lấy vườn từ máy chủ sau khi đã bỏ hàng đợi. Trả false nếu không lấy được (đã báo mất kết nối). */
  private async resync(): Promise<boolean> {
    try {
      const me = await this.withRetry(() => this.api.get<MeResponse>('/api/me'));
      this.needsResync = false;
      if (this.pending.length === 0) this.running = false;
      this.handlers.onRejected(me.farm, me.rev);
      return true;
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        this.needsResync = false;
        this.running = false;
        this.handlers.onUnauthenticated();
        return false;
      }
      this.goOffline();
      return false;
    }
  }
}
