import { newFarm, normalizeName } from '../../rules';
import type { MeResponse, Notices } from '../../shared/api';
import {
  LOCK_MS, MAX_FAILED_LOGINS, SESSION_MS, TEST_USERNAME_PREFIX, clearSessionCookie, hashPassword, hashToken, isValidPassword,
  normalizeUsername, sessionCookie, verifyPassword,
} from '../auth';
import { HttpError, json, readJson, requireUser } from '../http';
import type { Ctx, Route } from '../http';
import type { UserRow } from '../store';

/** Số việc mới của một người kể từ lần cuối họ mở bảng tin và nhật ký. Dùng cho cả me và poll. */
export async function noticesFor(ctx: Ctx, user: UserRow): Promise<Notices> {
  const { store } = ctx.deps;
  const [incoming, messages, log] = await Promise.all([
    store.listIncomingIds(user.id),
    store.countMessagesSince(user.id, user.boardSeenAt, user.id),
    store.countLogSince(user.id, user.logSeenAt),
  ]);
  return { requests: incoming.length, messages, helps: log.help, steals: log.steal };
}

export async function meBody(ctx: Ctx, user: UserRow): Promise<Omit<MeResponse, 'now'>> {
  const farm = await ctx.deps.store.getFarm(user.id);
  if (!farm) throw new HttpError(500, 'server_error');
  return { user: { id: user.id, username: user.username }, farm: farm.state, rev: farm.rev, notices: await noticesFor(ctx, user) };
}

/** Mở phiên mới và trả câu trả lời kèm cookie. */
async function startSession(ctx: Ctx, user: UserRow): Promise<Response> {
  const token = ctx.deps.randomToken();
  await ctx.deps.store.createSession(hashToken(token), user.id, ctx.now + SESSION_MS);
  return json(ctx, await meBody(ctx, user), { headers: { 'set-cookie': sessionCookie(token, ctx.deps.secureCookies) } });
}

async function register(ctx: Ctx): Promise<Response> {
  const body = await readJson(ctx);
  const username = normalizeUsername(body.username);
  // Tiền tố dành cho tài khoản của kiểm thử tích hợp (chúng bị xóa sau mỗi lần chạy).
  if (!username || username.startsWith(TEST_USERNAME_PREFIX)) throw new HttpError(400, 'bad_username');
  if (!isValidPassword(body.password)) throw new HttpError(400, 'bad_password');
  const displayName = normalizeName(body.displayName);
  if (!displayName) throw new HttpError(400, 'bad_name');
  const user = await ctx.deps.store.createUser(username, await hashPassword(body.password), newFarm(displayName), ctx.now);
  if (!user) throw new HttpError(409, 'username_taken');
  return startSession(ctx, user);
}

async function login(ctx: Ctx): Promise<Response> {
  const body = await readJson(ctx);
  const username = normalizeUsername(body.username);
  const password = typeof body.password === 'string' ? body.password : '';
  const user = username ? await ctx.deps.store.getUserByUsername(username) : null;
  // Tên không tồn tại và sai mật khẩu trả cùng một lỗi, để không lộ tên nào đã đăng ký.
  if (!user) throw new HttpError(401, 'bad_credentials');
  // Đếm lần thử TRƯỚC khi so mật khẩu, trong một thao tác không chia cắt được ở kho dữ liệu:
  // gửi nhiều yêu cầu cùng lúc cũng chỉ được thử đúng MAX_FAILED_LOGINS lần rồi bị khóa.
  if (!(await ctx.deps.store.beginLoginAttempt(user.id, ctx.now, MAX_FAILED_LOGINS, LOCK_MS))) {
    throw new HttpError(429, 'locked');
  }
  if (!(await verifyPassword(password, user.passwordHash))) throw new HttpError(401, 'bad_credentials');
  // Đúng mật khẩu: xóa bộ đếm, và gỡ khóa nếu chính lần thử này vừa chạm ngưỡng.
  await ctx.deps.store.updateUser(user.id, { failedLogins: 0, lockedUntil: 0 });
  return startSession(ctx, user);
}

async function logout(ctx: Ctx): Promise<Response> {
  if (ctx.tokenHash) await ctx.deps.store.deleteSession(ctx.tokenHash);
  return json(ctx, {}, { headers: { 'set-cookie': clearSessionCookie(ctx.deps.secureCookies) } });
}

async function me(ctx: Ctx): Promise<Response> {
  return json(ctx, await meBody(ctx, requireUser(ctx)));
}

export const accountRoutes: Route[] = [
  { method: 'POST', pattern: '/api/register', handler: register },
  { method: 'POST', pattern: '/api/login', handler: login },
  { method: 'POST', pattern: '/api/logout', handler: logout },
  { method: 'GET', pattern: '/api/me', handler: me },
];
