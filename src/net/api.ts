/** Máy chủ trả lời nhưng báo lỗi. `code` là mã lý do ngắn của API. */
export class ApiError extends Error {
  constructor(public readonly status: number, public readonly code: string) {
    super(`${status} ${code}`);
  }
}

/** Không nối được tới máy chủ. */
export class NetworkError extends Error {}

/** Gọi API từ trình duyệt. Mọi câu trả lời có `now` đều được báo cho `onServerNow` để chỉnh đồng hồ. */
export class Api {
  constructor(
    private readonly fetchFn: typeof fetch,
    private readonly onServerNow: (now: number) => void,
  ) {}

  get<T>(path: string): Promise<T> {
    return this.send<T>(path, { method: 'GET', credentials: 'same-origin' });
  }

  post<T>(path: string, body?: unknown): Promise<T> {
    return this.send<T>(path, {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body ?? {}),
    });
  }

  private async send<T>(path: string, init: RequestInit): Promise<T> {
    let res: Response;
    try {
      res = await this.fetchFn(path, init);
    } catch (err) {
      throw new NetworkError(err instanceof Error ? err.message : 'network');
    }
    let body: unknown = null;
    try {
      body = await res.json();
    } catch {
      // Không phải JSON: thường là trang lỗi của máy chủ trung gian.
    }
    const data = typeof body === 'object' && body !== null ? (body as Record<string, unknown>) : null;
    if (data && typeof data.now === 'number') this.onServerNow(data.now);
    if (!res.ok) throw new ApiError(res.status, data && typeof data.error === 'string' ? data.error : 'server_error');
    if (!data) throw new ApiError(502, 'server_error');
    return data as T;
  }
}
