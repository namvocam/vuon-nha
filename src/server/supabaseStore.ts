import { createClient } from '@supabase/supabase-js';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { CropId, FarmState, IncidentKind } from '../rules';
import type { FarmRow, LogRow, MessageRow, Relation, Store, UserPatch, UserRow, VisitCommit } from './store';

const USERS = 'vuon_nha_users';
const SESSIONS = 'vuon_nha_sessions';
const FARMS = 'vuon_nha_farms';
const FRIENDSHIPS = 'vuon_nha_friendships';
const MESSAGES = 'vuon_nha_messages';
const LOG = 'vuon_nha_log';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** Cột id là uuid: một chuỗi không đúng dạng thì chắc chắn không có dòng nào, khỏi hỏi cơ sở dữ liệu. */
const isId = (id: string) => UUID.test(id);

interface UserRec {
  id: string; username: string; password_hash: string; created_at: number; failed_logins: number;
  locked_until: number; help_xp_day: string; help_xp_count: number; board_seen_at: number; log_seen_at: number;
  last_message_at: number;
}
interface FarmRec { user_id: string; state: FarmState; rev: number; last_cmd_id: string | null }
interface MessageRec { id: string; farm_owner_id: string; author_id: string; body: string; at: number }
interface LogRec {
  id: string; farm_owner_id: string; actor_id: string; kind: 'help' | 'steal'; plot: number; crop_id: string;
  qty: number; incident: string | null; at: number;
}
interface FriendRec { user_a: string; user_b: string; status: 'pending' | 'friends'; requester_id: string }

const toUser = (r: UserRec): UserRow => ({
  id: r.id, username: r.username, passwordHash: r.password_hash, createdAt: Number(r.created_at),
  failedLogins: r.failed_logins, lockedUntil: Number(r.locked_until), helpXpDay: r.help_xp_day,
  helpXpCount: r.help_xp_count, boardSeenAt: Number(r.board_seen_at), logSeenAt: Number(r.log_seen_at),
  lastMessageAt: Number(r.last_message_at),
});
const toFarm = (r: FarmRec): FarmRow => ({ userId: r.user_id, state: r.state, rev: r.rev, lastCmdId: r.last_cmd_id });
const toMessage = (r: MessageRec): MessageRow => ({
  id: r.id, farmOwnerId: r.farm_owner_id, authorId: r.author_id, text: r.body, at: Number(r.at),
});
const toLog = (r: LogRec): LogRow => ({
  id: r.id, farmOwnerId: r.farm_owner_id, actorId: r.actor_id, kind: r.kind, plot: r.plot, cropId: r.crop_id as CropId,
  qty: r.qty, incident: r.incident as IncidentKind | null, at: Number(r.at),
});

const USER_COLUMN: Record<keyof UserPatch, string> = {
  passwordHash: 'password_hash', createdAt: 'created_at', failedLogins: 'failed_logins', lockedUntil: 'locked_until',
  helpXpDay: 'help_xp_day', helpXpCount: 'help_xp_count', boardSeenAt: 'board_seen_at', logSeenAt: 'log_seen_at',
  lastMessageAt: 'last_message_at',
};

/** Trả dữ liệu hoặc ném lỗi: mọi lỗi của Supabase thành lỗi 500 ở lớp API, không bao giờ bị nuốt. */
function unwrap<T>(res: { data: T | null; error: { message: string } | null }, what: string): T {
  if (res.error) throw new Error(`Supabase ${what}: ${res.error.message}`);
  return res.data as T;
}

/** Hai id của một cặp bạn, theo thứ tự lưu trong bảng (user_a < user_b, so như Postgres so uuid). */
function pair(x: string, y: string): { user_a: string; user_b: string } {
  const a = x.toLowerCase();
  const b = y.toLowerCase();
  return a < b ? { user_a: a, user_b: b } : { user_a: b, user_b: a };
}

/** Store trên Supabase, đi qua API của Supabase bằng khóa bí mật. Chỉ dùng ở phía máy chủ. */
export class SupabaseStore implements Store {
  private readonly db: SupabaseClient;

  constructor(url: string, secretKey: string) {
    this.db = createClient(url, secretKey, {
      auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
    });
  }

  async createUser(username: string, passwordHash: string, farm: FarmState, now: number): Promise<UserRow | null> {
    const id = unwrap<string | null>(
      await this.db.rpc('vuon_nha_register', { p_username: username, p_password_hash: passwordHash, p_farm: farm, p_now: now }),
      'register',
    );
    return id ? this.getUserById(id) : null;
  }

  async getUserById(id: string): Promise<UserRow | null> {
    if (!isId(id)) return null;
    const row = unwrap<UserRec | null>(await this.db.from(USERS).select('*').eq('id', id).maybeSingle(), 'getUserById');
    return row ? toUser(row) : null;
  }

  async getUsersByIds(ids: string[]): Promise<UserRow[]> {
    const valid = ids.filter(isId);
    if (valid.length === 0) return [];
    const rows = unwrap<UserRec[]>(await this.db.from(USERS).select('*').in('id', valid), 'getUsersByIds');
    const byId = new Map(rows.map((r) => [r.id, toUser(r)]));
    return valid.flatMap((id) => byId.get(id.toLowerCase()) ?? []);
  }

  async getUserByUsername(username: string): Promise<UserRow | null> {
    const row = unwrap<UserRec | null>(
      await this.db.from(USERS).select('*').eq('username', username).maybeSingle(),
      'getUserByUsername',
    );
    return row ? toUser(row) : null;
  }

  async updateUser(id: string, patch: UserPatch): Promise<void> {
    if (!isId(id)) return;
    const columns: Record<string, unknown> = {};
    for (const key of Object.keys(patch) as (keyof UserPatch)[]) {
      if (patch[key] !== undefined) columns[USER_COLUMN[key]] = patch[key];
    }
    if (Object.keys(columns).length === 0) return;
    unwrap(await this.db.from(USERS).update(columns).eq('id', id), 'updateUser');
  }

  async beginLoginAttempt(id: string, now: number, maxAttempts: number, lockMs: number): Promise<boolean> {
    if (!isId(id)) return false;
    return unwrap<boolean>(
      await this.db.rpc('vuon_nha_begin_login', { p_user: id, p_now: now, p_max: maxAttempts, p_lock_ms: lockMs }),
      'beginLoginAttempt',
    ) === true;
  }

  async searchUsers(prefix: string, limit: number): Promise<UserRow[]> {
    // Tên đăng nhập chỉ gồm a-z, 0-9 và gạch dưới; chuỗi tìm có ký tự khác thì không thể khớp tên nào.
    // Chặn ở đây cũng là để không ký tự nào mang nghĩa đặc biệt (%, *, dấu phẩy…) lọt vào bộ lọc.
    if (!/^[a-z0-9_]+$/.test(prefix)) return [];
    const pattern = `${prefix.replace(/_/g, '\\_')}%`;
    const rows = unwrap<UserRec[]>(
      await this.db.from(USERS).select('*').like('username', pattern).order('username').limit(limit),
      'searchUsers',
    );
    return rows.map(toUser);
  }

  async createSession(tokenHash: string, userId: string, expiresAt: number): Promise<void> {
    unwrap(
      await this.db.from(SESSIONS).upsert({ token_hash: tokenHash, user_id: userId, expires_at: expiresAt }),
      'createSession',
    );
  }

  async getSession(tokenHash: string): Promise<{ userId: string; expiresAt: number } | null> {
    const row = unwrap<{ user_id: string; expires_at: number } | null>(
      await this.db.from(SESSIONS).select('user_id, expires_at').eq('token_hash', tokenHash).maybeSingle(),
      'getSession',
    );
    return row ? { userId: row.user_id, expiresAt: Number(row.expires_at) } : null;
  }

  async touchSession(tokenHash: string, expiresAt: number): Promise<void> {
    unwrap(await this.db.from(SESSIONS).update({ expires_at: expiresAt }).eq('token_hash', tokenHash), 'touchSession');
  }

  async deleteSession(tokenHash: string): Promise<void> {
    unwrap(await this.db.from(SESSIONS).delete().eq('token_hash', tokenHash), 'deleteSession');
  }

  async getFarm(userId: string): Promise<FarmRow | null> {
    if (!isId(userId)) return null;
    const row = unwrap<FarmRec | null>(
      await this.db.from(FARMS).select('user_id, state, rev, last_cmd_id').eq('user_id', userId).maybeSingle(),
      'getFarm',
    );
    return row ? toFarm(row) : null;
  }

  async getFarms(userIds: string[]): Promise<FarmRow[]> {
    const valid = userIds.filter(isId);
    if (valid.length === 0) return [];
    const rows = unwrap<FarmRec[]>(
      await this.db.from(FARMS).select('user_id, state, rev, last_cmd_id').in('user_id', valid),
      'getFarms',
    );
    const byId = new Map(rows.map((r) => [r.user_id, toFarm(r)]));
    return valid.flatMap((id) => byId.get(id.toLowerCase()) ?? []);
  }

  async saveFarm(userId: string, state: FarmState, expectedRev: number, lastCmdId: string | null): Promise<boolean> {
    if (!isId(userId)) return false;
    // Một lệnh update có điều kiện rev: hai lần ghi cùng lúc thì chỉ một lần khớp.
    const rows = unwrap<{ user_id: string }[]>(
      await this.db
        .from(FARMS)
        .update({ state, rev: expectedRev + 1, last_cmd_id: lastCmdId, updated_at: new Date().toISOString() })
        .eq('user_id', userId)
        .eq('rev', expectedRev)
        .select('user_id'),
      'saveFarm',
    );
    return rows.length === 1;
  }

  async commitVisit(c: VisitCommit): Promise<boolean> {
    return unwrap<boolean>(await this.db.rpc('vuon_nha_commit_visit', { p: c }), 'commitVisit') === true;
  }

  async getRelation(a: string, b: string): Promise<Relation> {
    if (!isId(a) || !isId(b)) return null;
    const row = unwrap<FriendRec | null>(
      await this.db.from(FRIENDSHIPS).select('status, requester_id').match(pair(a, b)).maybeSingle(),
      'getRelation',
    );
    return row ? { status: row.status, requesterId: row.requester_id } : null;
  }

  async putRequest(fromId: string, toId: string, now: number): Promise<void> {
    unwrap(
      await this.db
        .from(FRIENDSHIPS)
        .upsert({ ...pair(fromId, toId), status: 'pending', requester_id: fromId, created_at: now }),
      'putRequest',
    );
  }

  async acceptRequest(a: string, b: string): Promise<void> {
    if (!isId(a) || !isId(b)) return;
    unwrap(await this.db.from(FRIENDSHIPS).update({ status: 'friends' }).match(pair(a, b)), 'acceptRequest');
  }

  async removeRelation(a: string, b: string): Promise<void> {
    if (!isId(a) || !isId(b)) return;
    unwrap(await this.db.from(FRIENDSHIPS).delete().match(pair(a, b)), 'removeRelation');
  }

  /** Id của người kia trong mọi quan hệ của `userId` thỏa `pick`. */
  private async related(userId: string, status: 'pending' | 'friends', pick: (r: FriendRec) => boolean): Promise<string[]> {
    if (!isId(userId)) return [];
    const rows = unwrap<FriendRec[]>(
      await this.db
        .from(FRIENDSHIPS)
        .select('user_a, user_b, status, requester_id')
        .eq('status', status)
        .or(`user_a.eq.${userId},user_b.eq.${userId}`)
        .order('created_at'),
      'friendships',
    );
    const me = userId.toLowerCase();
    return rows.filter(pick).map((r) => (r.user_a === me ? r.user_b : r.user_a));
  }

  async listFriendIds(userId: string): Promise<string[]> {
    return this.related(userId, 'friends', () => true);
  }

  async listIncomingIds(userId: string): Promise<string[]> {
    return this.related(userId, 'pending', (r) => r.requester_id !== userId.toLowerCase());
  }

  async listOutgoingIds(userId: string): Promise<string[]> {
    return this.related(userId, 'pending', (r) => r.requester_id === userId.toLowerCase());
  }

  async addMessage(farmOwnerId: string, authorId: string, text: string, now: number): Promise<MessageRow> {
    const row = unwrap<MessageRec>(
      await this.db.rpc('vuon_nha_add_message', { p_owner: farmOwnerId, p_author: authorId, p_body: text, p_now: now }),
      'addMessage',
    );
    return toMessage(row);
  }

  async listMessages(farmOwnerId: string, limit: number): Promise<MessageRow[]> {
    if (!isId(farmOwnerId)) return [];
    const rows = unwrap<MessageRec[]>(
      await this.db
        .from(MESSAGES)
        .select('id, farm_owner_id, author_id, body, at')
        .eq('farm_owner_id', farmOwnerId)
        .order('at', { ascending: false })
        .order('seq', { ascending: false })
        .limit(limit),
      'listMessages',
    );
    return rows.map(toMessage);
  }

  async getMessage(id: string): Promise<MessageRow | null> {
    if (!isId(id)) return null;
    const row = unwrap<MessageRec | null>(
      await this.db.from(MESSAGES).select('id, farm_owner_id, author_id, body, at').eq('id', id).maybeSingle(),
      'getMessage',
    );
    return row ? toMessage(row) : null;
  }

  async deleteMessage(id: string): Promise<void> {
    if (!isId(id)) return;
    unwrap(await this.db.from(MESSAGES).delete().eq('id', id), 'deleteMessage');
  }

  async countMessagesSince(farmOwnerId: string, since: number, exceptAuthorId: string): Promise<number> {
    if (!isId(farmOwnerId)) return 0;
    let query = this.db
      .from(MESSAGES)
      .select('id', { count: 'exact', head: true })
      .eq('farm_owner_id', farmOwnerId)
      .gt('at', since);
    if (isId(exceptAuthorId)) query = query.neq('author_id', exceptAuthorId);
    const res = await query;
    if (res.error) throw new Error(`Supabase countMessagesSince: ${res.error.message}`);
    return res.count ?? 0;
  }

  async listLog(farmOwnerId: string, limit: number): Promise<LogRow[]> {
    if (!isId(farmOwnerId)) return [];
    const rows = unwrap<LogRec[]>(
      await this.db
        .from(LOG)
        .select('id, farm_owner_id, actor_id, kind, plot, crop_id, qty, incident, at')
        .eq('farm_owner_id', farmOwnerId)
        .order('at', { ascending: false })
        .order('seq', { ascending: false })
        .limit(limit),
      'listLog',
    );
    return rows.map(toLog);
  }

  async countLogSince(farmOwnerId: string, since: number): Promise<{ help: number; steal: number }> {
    if (!isId(farmOwnerId)) return { help: 0, steal: 0 };
    // Mỗi vườn giữ nhiều nhất 100 dòng nhật ký nên đọc cột kind rồi đếm là đủ.
    const rows = unwrap<{ kind: string }[]>(
      await this.db.from(LOG).select('kind').eq('farm_owner_id', farmOwnerId).gt('at', since),
      'countLogSince',
    );
    return { help: rows.filter((r) => r.kind === 'help').length, steal: rows.filter((r) => r.kind === 'steal').length };
  }
}
