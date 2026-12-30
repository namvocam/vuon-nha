import type { Api } from '../net/api';
import type { FarmState, PlotState, VisitFarm } from '../rules';
import type { HelpResponse, StealResponse, VisitResponse } from '../shared/api';
import type { FarmSource } from './farmSource';
import type { VisitAction } from './interaction';

/**
 * Vườn của một người bạn mà mình đang thăm. Mọi thao tác gửi lên máy chủ và chờ trả lời,
 * vì kết quả còn phụ thuộc vào chủ vườn và những khách khác.
 */
export class VisitSession implements FarmSource {
  readonly owner: { id: string; username: string };
  private farm: VisitFarm;
  private readonly listeners = new Set<() => void>();
  /** Tăng mỗi khi một thao tác bắt đầu hoặc xong; dùng để nhận ra kết quả nạp lại đã cũ. */
  private actEpoch = 0;

  constructor(
    private readonly api: Pick<Api, 'get' | 'post'>,
    private readonly clock: { now(): number },
    first: VisitResponse,
    /** Vườn của chính mình sau một lần giúp hoặc trộm (thêm kinh nghiệm, thêm nông sản). */
    private readonly onHomeFarm: (farm: FarmState, rev: number) => void,
  ) {
    this.owner = first.owner;
    this.farm = first.farm;
  }

  get plots(): readonly PlotState[] {
    return this.farm.plots;
  }

  get playerName(): string {
    return this.farm.playerName;
  }

  get level(): number {
    return this.farm.level;
  }

  now(): number {
    return this.clock.now();
  }

  /** Đăng ký nghe mỗi khi vườn bạn đổi; trả hàm để hủy. */
  on(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  /** Giúp hoặc hái trộm. Ném ApiError/NetworkError nếu máy chủ không xử lý được. */
  async act(action: VisitAction): Promise<HelpResponse | StealResponse> {
    const base = `/api/farms/${encodeURIComponent(this.owner.id)}`;
    this.actEpoch++;
    const res = action.type === 'help'
      ? await this.api.post<HelpResponse>(`${base}/help`, { plot: action.plot, kind: action.kind })
      : await this.api.post<StealResponse>(`${base}/steal`, { plot: action.plot });
    this.actEpoch++;
    this.setFarm(res.farm);
    if (res.ok) this.onHomeFarm(res.me.farm, res.me.rev);
    return res;
  }

  /** Nạp lại vườn bạn để thấy những gì chủ vườn và khách khác vừa làm. */
  async refresh(): Promise<void> {
    const epoch = this.actEpoch;
    const res = await this.api.get<VisitResponse>(`/api/farms/${encodeURIComponent(this.owner.id)}`);
    // Có thao tác chen vào trong lúc chờ: vườn vừa nạp có thể cũ hơn vườn thao tác đó trả về.
    if (epoch !== this.actEpoch) return;
    this.setFarm(res.farm);
  }

  private setFarm(farm: VisitFarm): void {
    this.farm = farm;
    for (const listener of [...this.listeners]) listener();
  }
}
