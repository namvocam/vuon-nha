import { HELP_XP_PER_DAY, TREAT_XP, grantXp, helpTreat, steal, visitFarmView } from '../../rules';
import type { GameEvent } from '../../rules';
import type { Body, HelpResponse, StealResponse, VisitResponse } from '../../shared/api';
import { vnDay } from '../auth';
import { HttpError, json, readJson, requireUser } from '../http';
import type { Ctx, Route } from '../http';
import type { FarmRow, UserRow } from '../store';
import { isIncidentKind } from '../validate';
import { SAVE_ATTEMPTS } from './farm';
import { areFriends } from './friends';

/** Chỉ bạn của chủ vườn mới được vào. Người lạ, chính mình và id không tồn tại đều nhận cùng một lỗi. */
async function requireFriendOf(ctx: Ctx, ownerId: string): Promise<UserRow> {
  const me = requireUser(ctx);
  if (ownerId === me.id || !(await areFriends(ctx.deps.store, me.id, ownerId))) throw new HttpError(403, 'not_friend');
  return me;
}

async function loadBoth(ctx: Ctx, ownerId: string, visitorId: string): Promise<{ owner: FarmRow; visitor: FarmRow }> {
  const [owner, visitor] = await Promise.all([ctx.deps.store.getFarm(ownerId), ctx.deps.store.getFarm(visitorId)]);
  if (!owner) throw new HttpError(403, 'not_friend');
  if (!visitor) throw new HttpError(500, 'server_error');
  return { owner, visitor };
}

async function view(ctx: Ctx, params: Record<string, string>): Promise<Response> {
  const ownerId = params.userId!;
  const me = await requireFriendOf(ctx, ownerId);
  const { store } = ctx.deps;
  const [owner, farm] = await Promise.all([store.getUserById(ownerId), store.getFarm(ownerId)]);
  if (!owner || !farm) throw new HttpError(403, 'not_friend');
  return json(ctx, {
    owner: { id: owner.id, username: owner.username },
    farm: visitFarmView(farm.state, me.id),
  } satisfies Body<VisitResponse>);
}

async function help(ctx: Ctx, params: Record<string, string>): Promise<Response> {
  const ownerId = params.userId!;
  const me = await requireFriendOf(ctx, ownerId);
  const body = await readJson(ctx);
  const { plot, kind } = body;
  if (typeof plot !== 'number' || !Number.isInteger(plot) || !isIncidentKind(kind)) throw new HttpError(400, 'bad_request');
  const { store } = ctx.deps;
  const today = vnDay(ctx.now);

  for (let attempt = 0; attempt < SAVE_ATTEMPTS; attempt++) {
    const { owner, visitor } = await loadBoth(ctx, ownerId, me.id);
    const result = helpTreat(owner.state, plot, kind, ctx.now);
    if (!result.ok) {
      return json(ctx, { ok: false, reason: result.reason, farm: visitFarmView(owner.state, me.id) } satisfies Body<HelpResponse>);
    }
    const user = (await store.getUserById(me.id)) ?? me;
    const earnedToday = user.helpXpDay === today ? user.helpXpCount : 0;
    const xpGranted = earnedToday + TREAT_XP <= HELP_XP_PER_DAY;
    let events: GameEvent[] = [];
    let mine = visitor.state;
    if (xpGranted) ({ state: mine, events } = grantXp(visitor.state, TREAT_XP));
    const before = owner.state.plots[plot]!;
    const committed = await store.commitVisit({
      owner: { id: ownerId, state: result.owner, rev: owner.rev },
      ...(xpGranted
        ? {
            visitor: { id: me.id, state: mine, rev: visitor.rev },
            helpXp: { userId: me.id, day: today, count: earnedToday + TREAT_XP },
          }
        : {}),
      log: {
        farmOwnerId: ownerId, actorId: me.id, kind: 'help', plot, incident: kind, qty: 0, at: ctx.now,
        cropId: before.kind === 'planted' ? before.planting.cropId : 'cai_trang',
      },
    });
    if (committed) {
      return json(ctx, {
        ok: true,
        farm: visitFarmView(result.owner, me.id),
        xpGranted,
        me: { farm: mine, rev: xpGranted ? visitor.rev + 1 : visitor.rev },
        events,
      } satisfies Body<HelpResponse>);
    }
  }
  throw new HttpError(503, 'busy');
}

async function stealFrom(ctx: Ctx, params: Record<string, string>): Promise<Response> {
  const ownerId = params.userId!;
  const me = await requireFriendOf(ctx, ownerId);
  const { plot } = await readJson(ctx);
  if (typeof plot !== 'number' || !Number.isInteger(plot)) throw new HttpError(400, 'bad_request');

  for (let attempt = 0; attempt < SAVE_ATTEMPTS; attempt++) {
    const { owner, visitor } = await loadBoth(ctx, ownerId, me.id);
    const result = steal(owner.state, visitor.state, me.id, plot, ctx.now);
    if (!result.ok) {
      return json(ctx, { ok: false, reason: result.reason, farm: visitFarmView(owner.state, me.id) } satisfies Body<StealResponse>);
    }
    const committed = await ctx.deps.store.commitVisit({
      owner: { id: ownerId, state: result.owner, rev: owner.rev },
      visitor: { id: me.id, state: result.visitor, rev: visitor.rev },
      log: {
        farmOwnerId: ownerId, actorId: me.id, kind: 'steal', plot, cropId: result.cropId, qty: result.qty,
        incident: null, at: ctx.now,
      },
    });
    if (committed) {
      return json(ctx, {
        ok: true,
        farm: visitFarmView(result.owner, me.id),
        cropId: result.cropId,
        qty: result.qty,
        me: { farm: result.visitor, rev: visitor.rev + 1 },
      } satisfies Body<StealResponse>);
    }
  }
  throw new HttpError(503, 'busy');
}

export const visitRoutes: Route[] = [
  { method: 'GET', pattern: '/api/farms/:userId', handler: view },
  { method: 'POST', pattern: '/api/farms/:userId/help', handler: help },
  { method: 'POST', pattern: '/api/farms/:userId/steal', handler: stealFrom },
];
