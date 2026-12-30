import { describe, expect, test } from 'vitest';
import { newFarm } from '../../src/rules';
import type { LogRow, Store, UserRow } from '../../src/server/store';

/** Bộ kiểm thử chung cho mọi bản Store. `prefix` giúp dọn dữ liệu thử ở kho thật. */
export function runStoreContract(name: string, make: () => Promise<Store>, prefix = ''): void {
  describe(`Store contract: ${name}`, () => {
    let seq = 0;
    const uname = (base: string) => `${prefix}${base}_${Date.now().toString(36)}${(seq++).toString(36)}`.slice(0, 40);
    async function user(store: Store, base: string): Promise<UserRow> {
      const u = await store.createUser(uname(base), 'hash', newFarm(base), 1000);
      if (!u) throw new Error('không tạo được người dùng');
      return u;
    }
    const logOf = (owner: string, actor: string, at: number): Omit<LogRow, 'id'> => ({
      farmOwnerId: owner, actorId: actor, kind: 'steal', plot: 0, cropId: 'cai_trang', qty: 1, incident: null, at,
    });

    test('tạo người dùng kèm vườn; trùng tên trả null', async () => {
      const store = await make();
      const n = uname('lan');
      const u = await store.createUser(n, 'hash', newFarm('Lan'), 1000);
      expect(u).not.toBeNull();
      expect(u!.username).toBe(n);
      expect(u!.boardSeenAt).toBe(1000);
      expect(u!.logSeenAt).toBe(1000);
      expect(await store.createUser(n, 'hash2', newFarm('Khác'), 2000)).toBeNull();
      const farm = await store.getFarm(u!.id);
      expect(farm).toMatchObject({ userId: u!.id, rev: 0, lastCmdId: null });
      expect(farm!.state.playerName).toBe('Lan');
      expect((await store.getUserByUsername(n))!.id).toBe(u!.id);
      expect((await store.getUserById(u!.id))!.passwordHash).toBe('hash');
      expect(await store.getUserByUsername(uname('khongco'))).toBeNull();
    });

    test('updateUser ghi các trường được đưa', async () => {
      const store = await make();
      const u = await user(store, 'lan');
      await store.updateUser(u.id, { failedLogins: 3, lockedUntil: 99, lastMessageAt: 5 });
      expect(await store.getUserById(u.id)).toMatchObject({ failedLogins: 3, lockedUntil: 99, lastMessageAt: 5, passwordHash: 'hash' });
    });

    test('saveFarm chỉ ghi khi rev khớp', async () => {
      const store = await make();
      const u = await user(store, 'lan');
      const changed = { ...newFarm('Lan'), gold: 123 };
      expect(await store.saveFarm(u.id, changed, 5, 'c1')).toBe(false);
      expect((await store.getFarm(u.id))!.state.gold).toBe(500);
      expect(await store.saveFarm(u.id, changed, 0, 'c1')).toBe(true);
      expect(await store.getFarm(u.id)).toMatchObject({ rev: 1, lastCmdId: 'c1' });
      expect((await store.getFarm(u.id))!.state.gold).toBe(123);
    });

    test('getFarms và getUsersByIds trả theo danh sách id', async () => {
      const store = await make();
      const a = await user(store, 'a');
      const b = await user(store, 'b');
      expect((await store.getFarms([a.id, b.id])).map((f) => f.userId).sort()).toEqual([a.id, b.id].sort());
      expect((await store.getUsersByIds([b.id])).map((x) => x.id)).toEqual([b.id]);
      expect(await store.getFarms([])).toEqual([]);
    });

    test('commitVisit: lệch rev vườn khách thì không ghi gì', async () => {
      const store = await make();
      const o = await user(store, 'chu');
      const v = await user(store, 'khach');
      const okCommit = await store.commitVisit({
        owner: { id: o.id, state: { ...newFarm('Chủ'), gold: 1 }, rev: 0 },
        visitor: { id: v.id, state: { ...newFarm('Khách'), gold: 2 }, rev: 7 },
        log: logOf(o.id, v.id, 2000),
      });
      expect(okCommit).toBe(false);
      expect((await store.getFarm(o.id))!.state.gold).toBe(500);
      expect((await store.getFarm(o.id))!.rev).toBe(0);
      expect(await store.listLog(o.id, 100)).toEqual([]);
    });

    test('commitVisit: đúng rev thì ghi hai vườn, nhật ký và helpXp', async () => {
      const store = await make();
      const o = await user(store, 'chu');
      const v = await user(store, 'khach');
      const done = await store.commitVisit({
        owner: { id: o.id, state: { ...newFarm('Chủ'), gold: 1 }, rev: 0 },
        visitor: { id: v.id, state: { ...newFarm('Khách'), gold: 2 }, rev: 0 },
        helpXp: { userId: v.id, day: '2026-12-30', count: 4 },
        log: { ...logOf(o.id, v.id, 2000), kind: 'help', incident: 'dry', qty: 0 },
      });
      expect(done).toBe(true);
      expect(await store.getFarm(o.id)).toMatchObject({ rev: 1 });
      expect((await store.getFarm(o.id))!.state.gold).toBe(1);
      expect((await store.getFarm(v.id))!.state.gold).toBe(2);
      expect((await store.getFarm(v.id))!.rev).toBe(1);
      expect(await store.getUserById(v.id)).toMatchObject({ helpXpDay: '2026-12-30', helpXpCount: 4 });
      const log = await store.listLog(o.id, 100);
      expect(log).toHaveLength(1);
      expect(log[0]).toMatchObject({ farmOwnerId: o.id, actorId: v.id, kind: 'help', incident: 'dry', plot: 0, cropId: 'cai_trang', qty: 0, at: 2000 });
      expect(await store.countLogSince(o.id, 1999)).toEqual({ help: 1, steal: 0 });
      expect(await store.countLogSince(o.id, 2000)).toEqual({ help: 0, steal: 0 });
    });

    test('commitVisit không có vườn khách vẫn ghi vườn chủ', async () => {
      const store = await make();
      const o = await user(store, 'chu');
      const v = await user(store, 'khach');
      expect(await store.commitVisit({ owner: { id: o.id, state: { ...newFarm('Chủ'), gold: 9 }, rev: 0 }, log: logOf(o.id, v.id, 1) })).toBe(true);
      expect((await store.getFarm(o.id))!.state.gold).toBe(9);
      expect((await store.getFarm(v.id))!.rev).toBe(0);
    });

    test('nhật ký chỉ giữ 100 dòng mới nhất, mới nhất trước', async () => {
      const store = await make();
      const o = await user(store, 'chu');
      const v = await user(store, 'khach');
      for (let i = 0; i < 105; i++) {
        expect(await store.commitVisit({ owner: { id: o.id, state: newFarm('Chủ'), rev: i }, log: logOf(o.id, v.id, 10_000 + i) })).toBe(true);
      }
      const log = await store.listLog(o.id, 500);
      expect(log).toHaveLength(100);
      expect(log[0]!.at).toBe(10_104);
      expect(log[99]!.at).toBe(10_005);
      expect(await store.listLog(o.id, 3)).toHaveLength(3);
    }, 120_000);

    test('kết bạn: mời, đồng ý, hủy', async () => {
      const store = await make();
      const a = await user(store, 'a');
      const b = await user(store, 'b');
      expect(await store.getRelation(a.id, b.id)).toBeNull();
      await store.putRequest(a.id, b.id, 1000);
      expect(await store.getRelation(a.id, b.id)).toEqual({ status: 'pending', requesterId: a.id });
      expect(await store.getRelation(b.id, a.id)).toEqual({ status: 'pending', requesterId: a.id });
      expect(await store.listIncomingIds(b.id)).toEqual([a.id]);
      expect(await store.listOutgoingIds(a.id)).toEqual([b.id]);
      expect(await store.listIncomingIds(a.id)).toEqual([]);
      expect(await store.listFriendIds(a.id)).toEqual([]);
      await store.acceptRequest(b.id, a.id);
      expect((await store.getRelation(a.id, b.id))!.status).toBe('friends');
      expect(await store.listFriendIds(a.id)).toEqual([b.id]);
      expect(await store.listFriendIds(b.id)).toEqual([a.id]);
      expect(await store.listIncomingIds(b.id)).toEqual([]);
      expect(await store.listOutgoingIds(a.id)).toEqual([]);
      await store.removeRelation(b.id, a.id);
      expect(await store.getRelation(a.id, b.id)).toBeNull();
      expect(await store.listFriendIds(a.id)).toEqual([]);
    });

    test('bảng tin giữ 200 lời mới nhất, mới nhất trước', async () => {
      const store = await make();
      const o = await user(store, 'chu');
      const v = await user(store, 'khach');
      for (let i = 0; i < 205; i++) await store.addMessage(o.id, v.id, `lời ${i}`, 5000 + i);
      const all = await store.listMessages(o.id, 500);
      expect(all).toHaveLength(200);
      expect(all[0]).toMatchObject({ text: 'lời 204', authorId: v.id, farmOwnerId: o.id, at: 5204 });
      expect(all[199]!.text).toBe('lời 5');
      expect(await store.listMessages(o.id, 50)).toHaveLength(50);
    }, 120_000);

    test('đọc, xóa và đếm lời nhắn', async () => {
      const store = await make();
      const o = await user(store, 'chu');
      const v = await user(store, 'khach');
      const m1 = await store.addMessage(o.id, v.id, 'chào', 100);
      await store.addMessage(o.id, o.id, 'chủ tự viết', 200);
      await store.addMessage(o.id, v.id, 'lần nữa', 300);
      expect(await store.getMessage(m1.id)).toMatchObject({ id: m1.id, text: 'chào' });
      expect(await store.countMessagesSince(o.id, 0, o.id)).toBe(2);
      expect(await store.countMessagesSince(o.id, 100, o.id)).toBe(1);
      await store.deleteMessage(m1.id);
      expect(await store.getMessage(m1.id)).toBeNull();
      expect((await store.listMessages(o.id, 50)).map((m) => m.text)).toEqual(['lần nữa', 'chủ tự viết']);
    });

    test('tìm theo phần đầu tên đăng nhập, có giới hạn', async () => {
      const store = await make();
      const tag = `${prefix}s${Date.now().toString(36)}${(seq++).toString(36)}`;
      for (let i = 0; i < 12; i++) await store.createUser(`${tag}la${i}`, 'h', newFarm('X'), 1);
      await store.createUser(`${tag}mi`, 'h', newFarm('X'), 1);
      const found = await store.searchUsers(`${tag}la`, 10);
      expect(found).toHaveLength(10);
      expect(found.every((u) => u.username.startsWith(`${tag}la`))).toBe(true);
      expect((await store.searchUsers(`${tag}m`, 10)).map((u) => u.username)).toEqual([`${tag}mi`]);
      expect(await store.searchUsers(`${tag}%`, 10)).toEqual([]);
    });

    test('beginLoginAttempt: đếm lần thử, tới lần thứ max thì khóa, đang khóa thì từ chối', async () => {
      const store = await make();
      const u = await user(store, 'lan');
      for (let i = 0; i < 4; i++) expect(await store.beginLoginAttempt(u.id, 1000, 5, 300)).toBe(true);
      expect(await store.getUserById(u.id)).toMatchObject({ failedLogins: 4, lockedUntil: 0 });
      expect(await store.beginLoginAttempt(u.id, 1000, 5, 300)).toBe(true);
      expect(await store.getUserById(u.id)).toMatchObject({ failedLogins: 0, lockedUntil: 1300 });
      expect(await store.beginLoginAttempt(u.id, 1299, 5, 300)).toBe(false);
      expect(await store.getUserById(u.id)).toMatchObject({ failedLogins: 0, lockedUntil: 1300 });
      expect(await store.beginLoginAttempt(u.id, 1300, 5, 300)).toBe(true);
      expect(await store.getUserById(u.id)).toMatchObject({ failedLogins: 1 });
    });

    test('beginLoginAttempt cùng lúc: đúng max lần được phép', async () => {
      const store = await make();
      const u = await user(store, 'lan');
      const allowed = await Promise.all(Array.from({ length: 12 }, () => store.beginLoginAttempt(u.id, 1000, 5, 300)));
      expect(allowed.filter(Boolean)).toHaveLength(5);
      expect(await store.getUserById(u.id)).toMatchObject({ failedLogins: 0, lockedUntil: 1300 });
    });

    test('phiên: tạo, đọc, gia hạn, xóa', async () => {
      const store = await make();
      const u = await user(store, 'lan');
      const th = `th_${uname('s')}`;
      expect(await store.getSession(th)).toBeNull();
      await store.createSession(th, u.id, 5000);
      expect(await store.getSession(th)).toEqual({ userId: u.id, expiresAt: 5000 });
      await store.touchSession(th, 9000);
      expect((await store.getSession(th))!.expiresAt).toBe(9000);
      await store.deleteSession(th);
      expect(await store.getSession(th)).toBeNull();
    });
  });
}
