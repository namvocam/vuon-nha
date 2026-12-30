import { SESSION_MS, hashToken, readSessionToken, sessionCookie } from './auth';
import { HttpError, json, matchPath } from './http';
import type { AppDeps, Ctx, Route } from './http';
import { accountRoutes } from './routes/account';
import { boardRoutes } from './routes/board';
import { farmRoutes } from './routes/farm';
import { friendRoutes } from './routes/friends';
import { visitRoutes } from './routes/visit';

export type { AppDeps } from './http';

const DAY_MS = 24 * 3_600_000;
const ROUTES: Route[] = [...accountRoutes, ...farmRoutes, ...friendRoutes, ...visitRoutes, ...boardRoutes];

/** Tìm người dùng của phiên trong cookie; gia hạn phiên nếu đã dùng được hơn một ngày. */
async function attachUser(ctx: Ctx): Promise<void> {
  const token = readSessionToken(ctx.req.headers.get('cookie'));
  if (!token) return;
  const tokenHash = hashToken(token);
  const session = await ctx.deps.store.getSession(tokenHash);
  if (!session) return;
  if (session.expiresAt <= ctx.now) {
    await ctx.deps.store.deleteSession(tokenHash);
    return;
  }
  ctx.tokenHash = tokenHash;
  ctx.user = await ctx.deps.store.getUserById(session.userId);
  if (ctx.user && session.expiresAt - ctx.now < SESSION_MS - DAY_MS) {
    await ctx.deps.store.touchSession(tokenHash, ctx.now + SESSION_MS);
    // Trình duyệt cũng phải được báo hạn mới, nếu không nó tự bỏ cookie sau 30 ngày kể từ lúc đăng nhập.
    ctx.renewCookie = sessionCookie(token, ctx.deps.secureCookies);
  }
}

/** Toàn bộ API là một hàm nhận Request trả Response, không dính tới nền tảng chạy nó. */
export function createApp(deps: AppDeps): (req: Request) => Promise<Response> {
  return async (req) => {
    const url = new URL(req.url);
    const ctx: Ctx = { deps, req, url, now: deps.now(), user: null, tokenHash: null, renewCookie: null };
    try {
      for (const route of ROUTES) {
        if (route.method !== req.method) continue;
        const params = matchPath(route.pattern, url.pathname);
        if (!params) continue;
        await attachUser(ctx);
        const res = await route.handler(ctx, params);
        // Đường dẫn tự đặt cookie (đăng nhập, đăng xuất) thì giữ cookie của nó.
        if (ctx.renewCookie && !res.headers.has('set-cookie')) res.headers.append('set-cookie', ctx.renewCookie);
        return res;
      }
      throw new HttpError(404, 'not_found');
    } catch (err) {
      if (err instanceof HttpError) return json(ctx, { error: err.code }, { status: err.status });
      console.error('[api] lỗi không mong đợi:', err);
      return json(ctx, { error: 'server_error' }, { status: 500 });
    }
  };
}
