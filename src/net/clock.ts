/** Đồng hồ chạy theo giờ máy chủ: giữ độ lệch so với đồng hồ của máy người chơi. */
export class ServerClock {
  private offset = 0;

  constructor(private readonly local: () => number) {}

  /** Gọi mỗi khi máy chủ cho biết giờ của nó. */
  sync(serverNow: number): void {
    this.offset = serverNow - this.local();
  }

  now(): number {
    return this.local() + this.offset;
  }
}
