import type { Store, UserRow } from './store';

export interface AppDeps {
  store: Store;
  now: () => number;
  /** Số nguyên trong 0..2^32-1 cho mỗi vụ gieo. */
  randomSeed: () => number;
  /** Mã phiên ngẫu nhiên, đủ dài để không đoán được. */
  randomToken: () => string;
  secureCookies: boolean;
}

/** Bối cảnh của một yêu cầu. `now` cố định cho cả yêu cầu. */
export interface Ctx {
  deps: AppDeps;
  req: Request;
  url: URL;
  now: number;
  user: UserRow | null;
  tokenHash: string | null;
  /** Cookie phiên cần gửi lại kèm câu trả lời (phiên vừa được gia hạn). */
  renewCookie: string | null;
}

export class HttpError extends Error {
  constructor(public readonly status: number, public readonly code: string) {
    super(code);
  }
}

export type Handler = (ctx: Ctx, params: Record<string, string>) => Promise<Response>;
export interface Route {
  method: 'GET' | 'POST';
  /** Ví dụ `/api/farms/:userId/help`. */
  pattern: string;
  handler: Handler;
}

/** Trả JSON, luôn kèm giờ máy chủ. */
export function json(ctx: Ctx, body: object, init: { status?: number; headers?: HeadersInit } = {}): Response {
  const headers = new Headers(init.headers);
  headers.set('content-type', 'application/json; charset=utf-8');
  headers.set('cache-control', 'no-store');
  return new Response(JSON.stringify({ ...body, now: ctx.now }), { status: init.status ?? 200, headers });
}

/** Đọc thân JSON là một object; sai dạng thì 400 bad_request. */
export async function readJson(ctx: Ctx): Promise<Record<string, unknown>> {
  if (!(ctx.req.headers.get('content-type') ?? '').toLowerCase().includes('application/json')) {
    throw new HttpError(400, 'bad_request');
  }
  let value: unknown;
  try {
    value = JSON.parse(await ctx.req.text());
  } catch {
    throw new HttpError(400, 'bad_request');
  }
  if (typeof value !== 'object' || value === null || Array.isArray(value)) throw new HttpError(400, 'bad_request');
  return value as Record<string, unknown>;
}

export function requireUser(ctx: Ctx): UserRow {
  if (!ctx.user) throw new HttpError(401, 'unauthenticated');
  return ctx.user;
}

/** So đường dẫn với mẫu; trả các tham số `:ten`, hoặc null nếu không khớp. */
export function matchPath(pattern: string, path: string): Record<string, string> | null {
  const want = pattern.split('/');
  const got = path.split('/');
  if (want.length !== got.length) return null;
  const params: Record<string, string> = {};
  for (let i = 0; i < want.length; i++) {
    const w = want[i]!;
    const g = got[i]!;
    if (w.startsWith(':')) {
      if (g === '') return null;
      try {
        params[w.slice(1)] = decodeURIComponent(g);
      } catch {
        return null;
      }
    } else if (w !== g) {
      return null;
    }
  }
  return params;
}
