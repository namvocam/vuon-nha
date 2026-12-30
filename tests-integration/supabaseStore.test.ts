import { existsSync, readFileSync } from 'node:fs';
import { createClient } from '@supabase/supabase-js';
import { afterAll, describe, expect, test } from 'vitest';
import { newFarm } from '../src/rules';
import { SupabaseStore } from '../src/server/supabaseStore';
import { runStoreContract } from '../tests/server/storeContract';

/** Đọc `.env.local` (không in ra, không ghi đi đâu). */
function readEnvLocal(): Record<string, string> {
  if (!existsSync('.env.local')) return {};
  const out: Record<string, string> = {};
  for (const line of readFileSync('.env.local', 'utf8').split(/\r?\n/)) {
    const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/.exec(line);
    if (m) out[m[1]!] = m[2]!;
  }
  return out;
}

const env = { ...readEnvLocal(), ...process.env };
const url = env.SUPABASE_URL ?? '';
const key = env.SUPABASE_SECRET_KEY ?? '';
const ready = url !== '' && key !== '';

/** Mọi tên đăng nhập thử mang tiền tố này, để dọn sau khi chạy. */
const ALL_TEST_USERS = 'zz\\_test\\_%';
const prefix = `zz_test_${Math.floor(Math.random() * 1e9)}_`;

if (!ready) {
  describe.skip('SupabaseStore (thiếu SUPABASE_URL hoặc SUPABASE_SECRET_KEY trong .env.local)', () => {
    test('bỏ qua', () => undefined);
  });
} else {
  const store = new SupabaseStore(url, key);

  afterAll(async () => {
    // Xóa người dùng thử; vườn, phiên, bạn bè, lời nhắn, nhật ký xóa theo (on delete cascade).
    const admin = createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false } });
    const { error } = await admin.from('vuon_nha_users').delete().like('username', ALL_TEST_USERS);
    if (error) throw new Error(error.message);
    const { count } = await admin.from('vuon_nha_users').select('id', { count: 'exact', head: true }).like('username', ALL_TEST_USERS);
    expect(count).toBe(0);
  });

  runStoreContract('supabase', async () => store, prefix);

  describe('SupabaseStore: riêng cho kho thật', () => {
    let seq = 0;
    const user = async (base: string) => (await store.createUser(`${prefix}x${Date.now().toString(36)}${seq++}_${base}`, 'hash', newFarm(base), 1000))!;

    test('hai lần commitVisit cùng lúc: đúng một lần được ghi', async () => {
      const owner = await user('chu');
      const v1 = await user('khach1');
      const v2 = await user('khach2');
      const commit = (visitorId: string, gold: number) => store.commitVisit({
        owner: { id: owner.id, state: { ...newFarm('Chủ'), gold }, rev: 0 },
        visitor: { id: visitorId, state: { ...newFarm('Khách'), gold: 777 }, rev: 0 },
        log: { farmOwnerId: owner.id, actorId: visitorId, kind: 'steal', plot: 0, cropId: 'cai_trang', qty: 1, incident: null, at: 2000 },
      });
      const results = await Promise.all([commit(v1.id, 11), commit(v2.id, 22)]);
      expect(results.filter(Boolean)).toHaveLength(1);
      const farm = (await store.getFarm(owner.id))!;
      expect(farm.rev).toBe(1);
      const winner = results[0] ? v1 : v2;
      const loser = results[0] ? v2 : v1;
      expect(farm.state.gold).toBe(results[0] ? 11 : 22);
      const log = await store.listLog(owner.id, 100);
      expect(log).toHaveLength(1);
      expect(log[0]!.actorId).toBe(winner.id);
      expect((await store.getFarm(winner.id))!).toMatchObject({ rev: 1 });
      expect((await store.getFarm(winner.id))!.state.gold).toBe(777);
      expect((await store.getFarm(loser.id))!).toMatchObject({ rev: 0 });
      expect((await store.getFarm(loser.id))!.state.gold).toBe(500);
    });

    test('saveFarm cùng lúc với cùng rev: đúng một lần được ghi', async () => {
      const u = await user('lan');
      const results = await Promise.all([1, 2, 3, 4].map((n) => store.saveFarm(u.id, { ...newFarm('Lan'), gold: n }, 0, `c${n}`)));
      expect(results.filter(Boolean)).toHaveLength(1);
      expect((await store.getFarm(u.id))!.rev).toBe(1);
    });

    test('id không phải uuid: coi như không có, không văng lỗi', async () => {
      expect(await store.getUserById('khong-phai-uuid')).toBeNull();
      expect(await store.getFarm("' or 1=1 --")).toBeNull();
      expect(await store.getMessage('abc')).toBeNull();
      expect(await store.getUsersByIds(['abc'])).toEqual([]);
      expect(await store.getFarms(['abc'])).toEqual([]);
      expect(await store.getRelation('abc', 'def')).toBeNull();
      expect(await store.listMessages('abc', 10)).toEqual([]);
      expect(await store.saveFarm('abc', newFarm('X'), 0, null)).toBe(false);
      await store.deleteMessage('abc');
    });

    test('tìm tên: dấu gạch dưới và dấu sao là chữ thường, không phải ký tự đại diện', async () => {
      const tag = `${prefix}w${Date.now().toString(36)}`;
      await store.createUser(`${tag}a_b`, 'h', newFarm('X'), 1);
      await store.createUser(`${tag}axb`, 'h', newFarm('X'), 1);
      expect((await store.searchUsers(`${tag}a_`, 10)).map((u) => u.username)).toEqual([`${tag}a_b`]);
      expect(await store.searchUsers(`${tag}*`, 10)).toEqual([]);
      expect(await store.searchUsers(`${tag}a,b`, 10)).toEqual([]);
    });

    test('vườn đọc ra đúng như đã ghi', async () => {
      const u = await user('lan');
      const farm = { ...newFarm('Lân Nguyễn'), gold: 4_000_000_000, seeds: { cai_trang: 3 }, produce: { ngo: 2 } };
      expect(await store.saveFarm(u.id, farm, 0, 'cmd-1')).toBe(true);
      expect((await store.getFarm(u.id))!.state).toEqual(farm);
    });
  });
}
