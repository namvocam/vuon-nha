import { farmSummary } from '../../rules';
import type {
  Body, FriendInfo, FriendRequestResponse, FriendsResponse, SearchRelation, SearchResponse, UserInfo,
} from '../../shared/api';
import { normalizeUsername } from '../auth';
import { HttpError, json, readJson, requireUser } from '../http';
import type { Ctx, Route } from '../http';
import type { Store } from '../store';

export const MAX_FRIENDS = 50;
export const MAX_OUTGOING = 20;
export const SEARCH_MIN_CHARS = 3;
export const SEARCH_LIMIT = 10;

export async function areFriends(store: Store, a: string, b: string): Promise<boolean> {
  return (await store.getRelation(a, b))?.status === 'friends';
}

/** Thông tin hiển thị của các tài khoản, kèm số liệu vườn. Bỏ qua id không còn tồn tại. */
async function friendInfos(ctx: Ctx, ids: string[]): Promise<FriendInfo[]> {
  if (ids.length === 0) return [];
  const { store } = ctx.deps;
  const [users, farms] = await Promise.all([store.getUsersByIds(ids), store.getFarms(ids)]);
  const farmOf = new Map(farms.map((f) => [f.userId, f.state]));
  const out: FriendInfo[] = [];
  for (const u of users) {
    const farm = farmOf.get(u.id);
    if (!farm) continue;
    out.push({ id: u.id, username: u.username, displayName: farm.playerName, ...farmSummary(farm, ctx.now) });
  }
  return out;
}

const basic = ({ id, username, displayName, level }: FriendInfo): UserInfo => ({ id, username, displayName, level });
const byName = (a: UserInfo, b: UserInfo) => a.displayName.localeCompare(b.displayName, 'vi') || (a.username < b.username ? -1 : 1);

async function search(ctx: Ctx): Promise<Response> {
  const me = requireUser(ctx);
  const q = (ctx.url.searchParams.get('q') ?? '').trim().toLowerCase();
  if (q.length < SEARCH_MIN_CHARS) throw new HttpError(400, 'too_short');
  const { store } = ctx.deps;
  // Lấy dư một để còn đủ SEARCH_LIMIT sau khi bỏ chính mình.
  const found = (await store.searchUsers(q, SEARCH_LIMIT + 1)).filter((u) => u.id !== me.id).slice(0, SEARCH_LIMIT);
  const infos = await friendInfos(ctx, found.map((u) => u.id));
  const users: SearchResponse['users'] = [];
  for (const info of infos.sort((a, b) => (a.username < b.username ? -1 : 1))) {
    const rel = await store.getRelation(me.id, info.id);
    const relation: SearchRelation = !rel ? 'none' : rel.status === 'friends' ? 'friends' : rel.requesterId === me.id ? 'outgoing' : 'incoming';
    users.push({ ...basic(info), relation });
  }
  return json(ctx, { users } satisfies Body<SearchResponse>);
}

async function list(ctx: Ctx): Promise<Response> {
  const me = requireUser(ctx);
  const { store } = ctx.deps;
  const [friendIds, incomingIds, outgoingIds] = await Promise.all([
    store.listFriendIds(me.id), store.listIncomingIds(me.id), store.listOutgoingIds(me.id),
  ]);
  const [friends, incoming, outgoing] = await Promise.all([
    friendInfos(ctx, friendIds), friendInfos(ctx, incomingIds), friendInfos(ctx, outgoingIds),
  ]);
  return json(ctx, {
    friends: friends.sort((a, b) => b.ripe - a.ripe || byName(a, b)),
    incoming: incoming.map(basic).sort(byName),
    outgoing: outgoing.map(basic).sort(byName),
  } satisfies Body<FriendsResponse>);
}

async function isFull(store: Store, userId: string): Promise<boolean> {
  return (await store.listFriendIds(userId)).length >= MAX_FRIENDS;
}

async function request(ctx: Ctx): Promise<Response> {
  const me = requireUser(ctx);
  const { store } = ctx.deps;
  const username = normalizeUsername((await readJson(ctx)).username);
  const target = username ? await store.getUserByUsername(username) : null;
  if (!target) throw new HttpError(404, 'not_found');
  if (target.id === me.id) throw new HttpError(400, 'self');
  const rel = await store.getRelation(me.id, target.id);
  if (rel?.status === 'friends') throw new HttpError(409, 'already_friends');
  if (rel && rel.requesterId === me.id) throw new HttpError(409, 'already_requested');
  if ((await isFull(store, me.id)) || (await isFull(store, target.id))) throw new HttpError(409, 'friend_limit');
  if (rel) {
    // Bên kia đã mời mình trước: gửi lời mời nghĩa là đồng ý.
    await store.acceptRequest(me.id, target.id);
    return json(ctx, { status: 'friends' } satisfies Body<FriendRequestResponse>);
  }
  if ((await store.listOutgoingIds(me.id)).length >= MAX_OUTGOING) throw new HttpError(409, 'request_limit');
  await store.putRequest(me.id, target.id, ctx.now);
  return json(ctx, { status: 'pending' } satisfies Body<FriendRequestResponse>);
}

async function otherId(ctx: Ctx): Promise<string> {
  const userId = (await readJson(ctx)).userId;
  if (typeof userId !== 'string' || userId === '') throw new HttpError(400, 'bad_request');
  return userId;
}

/** Lời mời đang chờ do `otherUserId` gửi cho mình, hoặc 404. */
async function requireIncoming(ctx: Ctx, meId: string, otherUserId: string): Promise<void> {
  const rel = await ctx.deps.store.getRelation(meId, otherUserId);
  if (!rel || rel.status !== 'pending' || rel.requesterId !== otherUserId) throw new HttpError(404, 'not_found');
}

async function accept(ctx: Ctx): Promise<Response> {
  const me = requireUser(ctx);
  const other = await otherId(ctx);
  await requireIncoming(ctx, me.id, other);
  const { store } = ctx.deps;
  if ((await isFull(store, me.id)) || (await isFull(store, other))) throw new HttpError(409, 'friend_limit');
  await store.acceptRequest(me.id, other);
  return json(ctx, {});
}

async function decline(ctx: Ctx): Promise<Response> {
  const me = requireUser(ctx);
  const other = await otherId(ctx);
  await requireIncoming(ctx, me.id, other);
  await ctx.deps.store.removeRelation(me.id, other);
  return json(ctx, {});
}

/** Hủy kết bạn, hoặc rút lời mời mình đã gửi. Lời mời người khác gửi thì phải dùng decline. */
async function remove(ctx: Ctx): Promise<Response> {
  const me = requireUser(ctx);
  const other = await otherId(ctx);
  const rel = await ctx.deps.store.getRelation(me.id, other);
  if (!rel || (rel.status === 'pending' && rel.requesterId !== me.id)) throw new HttpError(404, 'not_found');
  await ctx.deps.store.removeRelation(me.id, other);
  return json(ctx, {});
}

export const friendRoutes: Route[] = [
  { method: 'GET', pattern: '/api/users/search', handler: search },
  { method: 'GET', pattern: '/api/friends', handler: list },
  { method: 'POST', pattern: '/api/friends/request', handler: request },
  { method: 'POST', pattern: '/api/friends/accept', handler: accept },
  { method: 'POST', pattern: '/api/friends/decline', handler: decline },
  { method: 'POST', pattern: '/api/friends/remove', handler: remove },
];
