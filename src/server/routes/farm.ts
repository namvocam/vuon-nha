import { applyCommand } from '../../rules';
import type { Body, CommandResponse, PollResponse } from '../../shared/api';
import { HttpError, json, readJson, requireUser } from '../http';
import type { Ctx, Route } from '../http';
import { parseCommand } from '../validate';
import { noticesFor } from './account';

/** Số lần thử ghi lại khi vườn vừa bị người khác đổi. */
export const SAVE_ATTEMPTS = 3;

async function command(ctx: Ctx): Promise<Response> {
  const user = requireUser(ctx);
  const body = await readJson(ctx);
  const id = body.id;
  const cmd = parseCommand(body.cmd);
  if (typeof id !== 'string' || id.length < 8 || id.length > 64 || !cmd) throw new HttpError(400, 'bad_request');
  if (cmd.type === 'sow') cmd.seed = ctx.deps.randomSeed();

  for (let attempt = 0; attempt < SAVE_ATTEMPTS; attempt++) {
    const row = await ctx.deps.store.getFarm(user.id);
    if (!row) throw new HttpError(500, 'server_error');
    // Câu trả lời trước đã mất và trình duyệt gửi lại: lệnh đã được áp, không áp lần nữa.
    if (row.lastCmdId === id) {
      return json(ctx, { ok: true, farm: row.state, rev: row.rev, events: [] } satisfies Body<CommandResponse>);
    }
    const result = applyCommand(row.state, cmd, ctx.now);
    if (!result.ok) {
      return json(ctx, { ok: false, reason: result.reason, farm: row.state, rev: row.rev } satisfies Body<CommandResponse>);
    }
    if (await ctx.deps.store.saveFarm(user.id, result.state, row.rev, id)) {
      return json(ctx, { ok: true, farm: result.state, rev: row.rev + 1, events: result.events } satisfies Body<CommandResponse>);
    }
  }
  throw new HttpError(503, 'busy');
}

async function poll(ctx: Ctx): Promise<Response> {
  const user = requireUser(ctx);
  const row = await ctx.deps.store.getFarm(user.id);
  if (!row) throw new HttpError(500, 'server_error');
  return json(ctx, { farm: row.state, rev: row.rev, notices: await noticesFor(ctx, user) } satisfies Body<PollResponse>);
}

export const farmRoutes: Route[] = [
  { method: 'POST', pattern: '/api/farm/command', handler: command },
  { method: 'GET', pattern: '/api/poll', handler: poll },
];
