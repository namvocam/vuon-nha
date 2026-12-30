import type { Body, BoardMessage, BoardResponse, LogEntry, LogResponse } from '../../shared/api';
import { HttpError, json, readJson, requireUser } from '../http';
import type { Ctx, Route } from '../http';
import { MAX_LOG_ROWS } from '../store';
import type { UserRow } from '../store';
import { normalizeMessage } from '../validate';
import { areFriends } from './friends';

export const BOARD_PAGE = 50;
export const MESSAGE_GAP_MS = 10_000;

/** Bảng tin chỉ dành cho chủ vườn và bạn của chủ vườn. */
async function requireBoardAccess(ctx: Ctx, ownerId: string): Promise<UserRow> {
  const me = requireUser(ctx);
  if (ownerId !== me.id && !(await areFriends(ctx.deps.store, me.id, ownerId))) throw new HttpError(403, 'not_friend');
  return me;
}

/** Tên hiển thị hiện tại của các tài khoản; người không còn vườn thì để tên đăng nhập trống. */
async function displayNames(ctx: Ctx, ids: string[]): Promise<Map<string, string>> {
  const unique = [...new Set(ids)];
  const farms = unique.length > 0 ? await ctx.deps.store.getFarms(unique) : [];
  return new Map(farms.map((f) => [f.userId, f.state.playerName]));
}

async function boardBody(ctx: Ctx, ownerId: string, viewerId: string): Promise<Body<BoardResponse>> {
  const rows = await ctx.deps.store.listMessages(ownerId, BOARD_PAGE);
  const names = await displayNames(ctx, rows.map((m) => m.authorId));
  const messages: BoardMessage[] = rows.map((m) => ({
    id: m.id,
    authorId: m.authorId,
    authorName: names.get(m.authorId) ?? '?',
    text: m.text,
    at: m.at,
    canDelete: viewerId === ownerId || viewerId === m.authorId,
  }));
  return { messages };
}

async function read(ctx: Ctx, params: Record<string, string>): Promise<Response> {
  const ownerId = params.userId!;
  const me = await requireBoardAccess(ctx, ownerId);
  return json(ctx, await boardBody(ctx, ownerId, me.id));
}

async function write(ctx: Ctx, params: Record<string, string>): Promise<Response> {
  const ownerId = params.userId!;
  const me = await requireBoardAccess(ctx, ownerId);
  const text = normalizeMessage((await readJson(ctx)).text);
  if (text === null) throw new HttpError(400, 'bad_message');
  const { store } = ctx.deps;
  const fresh = (await store.getUserById(me.id)) ?? me;
  if (fresh.lastMessageAt > 0 && ctx.now - fresh.lastMessageAt < MESSAGE_GAP_MS) throw new HttpError(429, 'too_fast');
  await store.updateUser(me.id, { lastMessageAt: ctx.now });
  await store.addMessage(ownerId, me.id, text, ctx.now);
  return json(ctx, await boardBody(ctx, ownerId, me.id));
}

async function remove(ctx: Ctx): Promise<Response> {
  const me = requireUser(ctx);
  const { id } = await readJson(ctx);
  if (typeof id !== 'string' || id === '') throw new HttpError(400, 'bad_request');
  const message = await ctx.deps.store.getMessage(id);
  if (!message) throw new HttpError(404, 'not_found');
  if (message.farmOwnerId !== me.id && message.authorId !== me.id) throw new HttpError(403, 'forbidden');
  await ctx.deps.store.deleteMessage(id);
  return json(ctx, {});
}

async function log(ctx: Ctx): Promise<Response> {
  const me = requireUser(ctx);
  const rows = await ctx.deps.store.listLog(me.id, MAX_LOG_ROWS);
  const names = await displayNames(ctx, rows.map((l) => l.actorId));
  const entries: LogEntry[] = rows.map((l) => ({
    id: l.id, actorName: names.get(l.actorId) ?? '?', kind: l.kind, plot: l.plot, cropId: l.cropId, qty: l.qty,
    incident: l.incident, at: l.at,
  }));
  return json(ctx, { entries } satisfies Body<LogResponse>);
}

async function seen(ctx: Ctx): Promise<Response> {
  const me = requireUser(ctx);
  const { what } = await readJson(ctx);
  if (what === 'board') await ctx.deps.store.updateUser(me.id, { boardSeenAt: ctx.now });
  else if (what === 'log') await ctx.deps.store.updateUser(me.id, { logSeenAt: ctx.now });
  else throw new HttpError(400, 'bad_request');
  return json(ctx, {});
}

export const boardRoutes: Route[] = [
  { method: 'GET', pattern: '/api/farms/:userId/board', handler: read },
  { method: 'POST', pattern: '/api/farms/:userId/board', handler: write },
  { method: 'POST', pattern: '/api/board/delete', handler: remove },
  { method: 'GET', pattern: '/api/log', handler: log },
  { method: 'POST', pattern: '/api/seen', handler: seen },
];
