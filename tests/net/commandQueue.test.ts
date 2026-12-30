import { expect, test } from 'vitest';
import { ApiError, NetworkError } from '../../src/net/api';
import { CommandQueue } from '../../src/net/commandQueue';
import { newFarm } from '../../src/rules';
import type { Command, FarmState } from '../../src/rules';

type Reply = { ok: true; farm: FarmState; rev: number; events: [] } | { ok: false; reason: string; farm: FarmState; rev: number } | Error;

const SERVER_FARM = { ...newFarm('Máy chủ'), gold: 42 };
const till = (plot: number): Command => ({ type: 'till', plot });
const flush = async () => { for (let i = 0; i < 20; i++) await Promise.resolve(); };

function setup(replies: Reply[], me: FarmState | Error = SERVER_FARM) {
  const calls: { path: string; body: any }[] = [];
  const log: string[] = [];
  let inFlight = 0;
  let maxInFlight = 0;
  const gates: (() => void)[] = [];
  let gated = false;
  const api = {
    async post(path: string, body: unknown) {
      calls.push({ path, body });
      inFlight++;
      maxInFlight = Math.max(maxInFlight, inFlight);
      if (gated) await new Promise<void>((r) => gates.push(r));
      inFlight--;
      const reply = replies.shift();
      if (!reply) throw new Error('hết câu trả lời giả');
      if (reply instanceof Error) throw reply;
      return { now: 1, ...reply } as never;
    },
    async get(path: string) {
      calls.push({ path, body: undefined });
      if (me instanceof Error) throw me;
      return { now: 1, farm: me, rev: 9 } as never;
    },
  };
  let n = 0;
  const queue = new CommandQueue(api, {
    onSynced: (farm, rev) => log.push(`synced:${farm.gold}:${rev}:idle=${queue.idle}`),
    onRejected: (farm, rev) => log.push(`rejected:${farm.gold}:${rev}:idle=${queue.idle}`),
    onOffline: () => log.push('offline'),
    onUnauthenticated: () => log.push('unauth'),
  }, { newId: () => `id-${++n}`, sleep: async () => {} });
  return {
    queue, calls, log,
    maxInFlight: () => maxInFlight,
    gate: () => { gated = true; },
    release: () => gates.shift()?.(),
  };
}
const okReply = (rev: number): Reply => ({ ok: true, farm: SERVER_FARM, rev, events: [] });

test('gửi từng lệnh một, đúng thứ tự, đồng bộ một lần khi hàng đợi rỗng', async () => {
  const s = setup([okReply(1), okReply(2), okReply(3)]);
  s.gate();
  s.queue.enqueue(till(0));
  s.queue.enqueue(till(1));
  s.queue.enqueue(till(2));
  expect(s.queue.idle).toBe(false);
  for (let i = 0; i < 3; i++) { await flush(); s.release(); }
  await flush();
  expect(s.calls.map((c) => c.path)).toEqual(['/api/farm/command', '/api/farm/command', '/api/farm/command']);
  expect(s.calls.map((c) => c.body.cmd.plot)).toEqual([0, 1, 2]);
  expect(s.calls.map((c) => c.body.id)).toEqual(['id-1', 'id-2', 'id-3']);
  expect(s.maxInFlight()).toBe(1);
  expect(s.log).toEqual(['synced:42:3:idle=true']);
  expect(s.queue.idle).toBe(true);
});

test('máy chủ từ chối: bỏ các lệnh còn chờ, báo vườn của máy chủ', async () => {
  const s = setup([okReply(1), { ok: false, reason: 'wrong_state', farm: SERVER_FARM, rev: 1 }]);
  s.queue.enqueue(till(0));
  s.queue.enqueue(till(0));
  s.queue.enqueue(till(1));
  await flush();
  expect(s.calls).toHaveLength(2);
  expect(s.log).toEqual(['rejected:42:1:idle=true']);
});

test('lỗi mạng: thử lại cùng id', async () => {
  const s = setup([new NetworkError('x'), new ApiError(503, 'busy'), okReply(1)]);
  s.queue.enqueue(till(0));
  await flush();
  expect(s.calls.map((c) => c.body.id)).toEqual(['id-1', 'id-1', 'id-1']);
  expect(s.log).toEqual(['synced:42:1:idle=true']);
});

test('hết lượt thử: báo mất kết nối, giữ lệnh; resume gửi tiếp cùng id', async () => {
  const s = setup([new NetworkError('1'), new NetworkError('2'), new NetworkError('3'), new NetworkError('4'), okReply(1), okReply(2)]);
  s.queue.enqueue(till(0));
  s.queue.enqueue(till(1));
  await flush();
  expect(s.calls).toHaveLength(4);
  expect(s.log).toEqual(['offline']);
  expect(s.queue.idle).toBe(false);
  s.queue.resume();
  await flush();
  expect(s.calls.map((c) => c.body.id)).toEqual(['id-1', 'id-1', 'id-1', 'id-1', 'id-1', 'id-2']);
  expect(s.log).toEqual(['offline', 'synced:42:2:idle=true']);
});

test('lệnh thêm vào lúc mất kết nối không tự gửi', async () => {
  const s = setup([new NetworkError('1'), new NetworkError('2'), new NetworkError('3'), new NetworkError('4')]);
  s.queue.enqueue(till(0));
  await flush();
  s.queue.enqueue(till(1));
  await flush();
  expect(s.calls).toHaveLength(4);
});

test('phiên hết hạn', async () => {
  const s = setup([new ApiError(401, 'unauthenticated')]);
  s.queue.enqueue(till(0));
  s.queue.enqueue(till(1));
  await flush();
  expect(s.calls).toHaveLength(1);
  expect(s.log).toEqual(['unauth']);
});

test('máy chủ báo yêu cầu sai: bỏ hàng đợi và lấy lại vườn từ /api/me', async () => {
  const s = setup([new ApiError(400, 'bad_request')]);
  s.queue.enqueue(till(0));
  s.queue.enqueue(till(1));
  await flush();
  expect(s.calls.map((c) => c.path)).toEqual(['/api/farm/command', '/api/me']);
  expect(s.log).toEqual(['rejected:42:9:idle=true']);
});

test('lấy lại vườn thất bại thì báo mất kết nối; resume thử lấy lại', async () => {
  const s = setup([new ApiError(400, 'bad_request')], new NetworkError('x'));
  s.queue.enqueue(till(0));
  await flush();
  expect(s.log).toEqual(['offline']);
  expect(s.queue.idle).toBe(false);
  s.queue.resume();
  await flush();
  expect(s.log).toEqual(['offline', 'offline']);
});
