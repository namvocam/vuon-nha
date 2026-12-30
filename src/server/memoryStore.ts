import type { FarmState } from '../rules';
import { MAX_BOARD_MESSAGES, MAX_LOG_ROWS } from './store';
import type { FarmRow, LogRow, MessageRow, Relation, Store, UserPatch, UserRow, VisitCommit } from './store';

interface Friendship { a: string; b: string; status: 'pending' | 'friends'; requesterId: string }

const clone = <T>(v: T): T => structuredClone(v);
const pairKey = (x: string, y: string) => (x < y ? `${x}|${y}` : `${y}|${x}`);

/** Store giữ mọi thứ trong bộ nhớ: dùng cho kiểm thử và chơi thử khi chưa có cơ sở dữ liệu. */
export class MemoryStore implements Store {
  /** Số lần ghi vườn kế tiếp (saveFarm, commitVisit) sẽ báo lệch rev. Chỉ để kiểm thử xung đột. */
  failNextSave = 0;

  private nextId = 1;
  private readonly users = new Map<string, UserRow>();
  private readonly sessions = new Map<string, { userId: string; expiresAt: number }>();
  private readonly farms = new Map<string, FarmRow>();
  private readonly friendships = new Map<string, Friendship>();
  private messages: MessageRow[] = [];
  private log: LogRow[] = [];

  private id(prefix: string): string {
    return `${prefix}${this.nextId++}`;
  }

  async createUser(username: string, passwordHash: string, farm: FarmState, now: number): Promise<UserRow | null> {
    for (const u of this.users.values()) if (u.username === username) return null;
    const user: UserRow = {
      id: this.id('u'), username, passwordHash, createdAt: now, failedLogins: 0, lockedUntil: 0,
      helpXpDay: '', helpXpCount: 0, boardSeenAt: now, logSeenAt: now, lastMessageAt: 0,
    };
    this.users.set(user.id, user);
    this.farms.set(user.id, { userId: user.id, state: clone(farm), rev: 0, lastCmdId: null });
    return clone(user);
  }

  async getUserById(id: string): Promise<UserRow | null> {
    const u = this.users.get(id);
    return u ? clone(u) : null;
  }

  async getUsersByIds(ids: string[]): Promise<UserRow[]> {
    return ids.flatMap((id) => {
      const u = this.users.get(id);
      return u ? [clone(u)] : [];
    });
  }

  async getUserByUsername(username: string): Promise<UserRow | null> {
    for (const u of this.users.values()) if (u.username === username) return clone(u);
    return null;
  }

  async updateUser(id: string, patch: UserPatch): Promise<void> {
    const u = this.users.get(id);
    if (u) Object.assign(u, patch);
  }

  async beginLoginAttempt(id: string, now: number, maxAttempts: number, lockMs: number): Promise<boolean> {
    const u = this.users.get(id);
    if (!u || now < u.lockedUntil) return false;
    u.failedLogins += 1;
    if (u.failedLogins >= maxAttempts) {
      u.failedLogins = 0;
      u.lockedUntil = now + lockMs;
    }
    return true;
  }

  async searchUsers(prefix: string, limit: number): Promise<UserRow[]> {
    return [...this.users.values()]
      .filter((u) => u.username.startsWith(prefix))
      .sort((x, y) => (x.username < y.username ? -1 : 1))
      .slice(0, limit)
      .map(clone);
  }

  async createSession(tokenHash: string, userId: string, expiresAt: number): Promise<void> {
    this.sessions.set(tokenHash, { userId, expiresAt });
  }

  async getSession(tokenHash: string): Promise<{ userId: string; expiresAt: number } | null> {
    const s = this.sessions.get(tokenHash);
    return s ? { ...s } : null;
  }

  async touchSession(tokenHash: string, expiresAt: number): Promise<void> {
    const s = this.sessions.get(tokenHash);
    if (s) s.expiresAt = expiresAt;
  }

  async deleteSession(tokenHash: string): Promise<void> {
    this.sessions.delete(tokenHash);
  }

  async getFarm(userId: string): Promise<FarmRow | null> {
    const f = this.farms.get(userId);
    return f ? clone(f) : null;
  }

  async getFarms(userIds: string[]): Promise<FarmRow[]> {
    return userIds.flatMap((id) => {
      const f = this.farms.get(id);
      return f ? [clone(f)] : [];
    });
  }

  private conflictInjected(): boolean {
    if (this.failNextSave <= 0) return false;
    this.failNextSave--;
    return true;
  }

  async saveFarm(userId: string, state: FarmState, expectedRev: number, lastCmdId: string | null): Promise<boolean> {
    if (this.conflictInjected()) return false;
    const f = this.farms.get(userId);
    if (!f || f.rev !== expectedRev) return false;
    this.farms.set(userId, { userId, state: clone(state), rev: expectedRev + 1, lastCmdId });
    return true;
  }

  async commitVisit(c: VisitCommit): Promise<boolean> {
    if (this.conflictInjected()) return false;
    const owner = this.farms.get(c.owner.id);
    if (!owner || owner.rev !== c.owner.rev) return false;
    if (c.visitor) {
      const visitor = this.farms.get(c.visitor.id);
      if (!visitor || visitor.rev !== c.visitor.rev) return false;
      this.farms.set(c.visitor.id, { ...visitor, state: clone(c.visitor.state), rev: visitor.rev + 1 });
    }
    this.farms.set(c.owner.id, { ...owner, state: clone(c.owner.state), rev: owner.rev + 1 });
    if (c.helpXp) {
      const u = this.users.get(c.helpXp.userId);
      if (u) Object.assign(u, { helpXpDay: c.helpXp.day, helpXpCount: c.helpXp.count });
    }
    this.log.push({ ...c.log, id: this.id('l') });
    const mine = this.logOf(c.log.farmOwnerId);
    const drop = new Set(mine.slice(MAX_LOG_ROWS).map((l) => l.id));
    if (drop.size > 0) this.log = this.log.filter((l) => !drop.has(l.id));
    return true;
  }

  async getRelation(a: string, b: string): Promise<Relation> {
    const f = this.friendships.get(pairKey(a, b));
    return f ? { status: f.status, requesterId: f.requesterId } : null;
  }

  async putRequest(fromId: string, toId: string, _now: number): Promise<void> {
    this.friendships.set(pairKey(fromId, toId), { a: fromId, b: toId, status: 'pending', requesterId: fromId });
  }

  async acceptRequest(a: string, b: string): Promise<void> {
    const f = this.friendships.get(pairKey(a, b));
    if (f) f.status = 'friends';
  }

  async removeRelation(a: string, b: string): Promise<void> {
    this.friendships.delete(pairKey(a, b));
  }

  private related(userId: string, pick: (f: Friendship) => boolean): string[] {
    const out: string[] = [];
    for (const f of this.friendships.values()) {
      if ((f.a === userId || f.b === userId) && pick(f)) out.push(f.a === userId ? f.b : f.a);
    }
    return out;
  }

  async listFriendIds(userId: string): Promise<string[]> {
    return this.related(userId, (f) => f.status === 'friends');
  }

  async listIncomingIds(userId: string): Promise<string[]> {
    return this.related(userId, (f) => f.status === 'pending' && f.requesterId !== userId);
  }

  async listOutgoingIds(userId: string): Promise<string[]> {
    return this.related(userId, (f) => f.status === 'pending' && f.requesterId === userId);
  }

  /** Lời nhắn của một bảng, mới nhất trước (cùng thời điểm thì lời thêm sau đứng trước). */
  private boardOf(farmOwnerId: string): MessageRow[] {
    return this.messages.filter((m) => m.farmOwnerId === farmOwnerId).reverse().sort((x, y) => y.at - x.at);
  }

  private logOf(farmOwnerId: string): LogRow[] {
    return this.log.filter((l) => l.farmOwnerId === farmOwnerId).reverse().sort((x, y) => y.at - x.at);
  }

  async addMessage(farmOwnerId: string, authorId: string, text: string, now: number): Promise<MessageRow> {
    const row: MessageRow = { id: this.id('m'), farmOwnerId, authorId, text, at: now };
    this.messages.push(row);
    const drop = new Set(this.boardOf(farmOwnerId).slice(MAX_BOARD_MESSAGES).map((m) => m.id));
    if (drop.size > 0) this.messages = this.messages.filter((m) => !drop.has(m.id));
    return { ...row };
  }

  async listMessages(farmOwnerId: string, limit: number): Promise<MessageRow[]> {
    return this.boardOf(farmOwnerId).slice(0, limit).map(clone);
  }

  async getMessage(id: string): Promise<MessageRow | null> {
    const m = this.messages.find((x) => x.id === id);
    return m ? { ...m } : null;
  }

  async deleteMessage(id: string): Promise<void> {
    this.messages = this.messages.filter((m) => m.id !== id);
  }

  async countMessagesSince(farmOwnerId: string, since: number, exceptAuthorId: string): Promise<number> {
    return this.messages.filter((m) => m.farmOwnerId === farmOwnerId && m.at > since && m.authorId !== exceptAuthorId).length;
  }

  async listLog(farmOwnerId: string, limit: number): Promise<LogRow[]> {
    return this.logOf(farmOwnerId).slice(0, limit).map(clone);
  }

  async countLogSince(farmOwnerId: string, since: number): Promise<{ help: number; steal: number }> {
    const recent = this.log.filter((l) => l.farmOwnerId === farmOwnerId && l.at > since);
    return { help: recent.filter((l) => l.kind === 'help').length, steal: recent.filter((l) => l.kind === 'steal').length };
  }
}
