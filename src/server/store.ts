import type { CropId, FarmState, IncidentKind } from '../rules';

export interface UserRow {
  id: string;
  username: string;
  passwordHash: string;
  createdAt: number;
  failedLogins: number;
  lockedUntil: number;
  /** Ngày (giờ Việt Nam, 'YYYY-MM-DD') mà `helpXpCount` đang đếm. */
  helpXpDay: string;
  helpXpCount: number;
  boardSeenAt: number;
  logSeenAt: number;
  lastMessageAt: number;
}

export interface FarmRow {
  userId: string;
  state: FarmState;
  rev: number;
  lastCmdId: string | null;
}

export interface MessageRow {
  id: string;
  farmOwnerId: string;
  authorId: string;
  text: string;
  at: number;
}

export interface LogRow {
  id: string;
  farmOwnerId: string;
  actorId: string;
  kind: 'help' | 'steal';
  plot: number;
  cropId: CropId;
  qty: number;
  incident: IncidentKind | null;
  at: number;
}

export type Relation = { status: 'pending' | 'friends'; requesterId: string } | null;

/** Mọi thứ một lần giúp hoặc trộm phải ghi, trong một giao dịch. */
export interface VisitCommit {
  owner: { id: string; state: FarmState; rev: number };
  visitor?: { id: string; state: FarmState; rev: number };
  helpXp?: { userId: string; day: string; count: number };
  log: Omit<LogRow, 'id'>;
}

export type UserPatch = Partial<Omit<UserRow, 'id' | 'username'>>;

export interface Store {
  /** null nếu tên đăng nhập đã có. Tạo luôn vườn (rev 0). */
  createUser(username: string, passwordHash: string, farm: FarmState, now: number): Promise<UserRow | null>;
  getUserById(id: string): Promise<UserRow | null>;
  getUsersByIds(ids: string[]): Promise<UserRow[]>;
  getUserByUsername(username: string): Promise<UserRow | null>;
  updateUser(id: string, patch: UserPatch): Promise<void>;
  /**
   * Ghi nhận một lần sắp thử mật khẩu, trong một thao tác không chia cắt được (nhiều yêu cầu cùng lúc
   * không đếm thiếu). Đang bị khóa: trả false, không đếm. Còn lại: đếm thêm một lần và trả true;
   * lần thứ `maxAttempts` thì khóa tới `now + lockMs` và đưa bộ đếm về 0.
   */
  beginLoginAttempt(id: string, now: number, maxAttempts: number, lockMs: number): Promise<boolean>;
  /** Tên đăng nhập bắt đầu bằng `prefix` (so nguyên văn), sắp theo tên. */
  searchUsers(prefix: string, limit: number): Promise<UserRow[]>;

  createSession(tokenHash: string, userId: string, expiresAt: number): Promise<void>;
  getSession(tokenHash: string): Promise<{ userId: string; expiresAt: number } | null>;
  touchSession(tokenHash: string, expiresAt: number): Promise<void>;
  deleteSession(tokenHash: string): Promise<void>;

  getFarm(userId: string): Promise<FarmRow | null>;
  getFarms(userIds: string[]): Promise<FarmRow[]>;
  /** Ghi nếu rev còn đúng `expectedRev`; rev tăng 1. false nếu đã lệch. */
  saveFarm(userId: string, state: FarmState, expectedRev: number, lastCmdId: string | null): Promise<boolean>;
  /** Ghi tất cả hoặc không gì; false nếu rev của bất kỳ vườn nào đã lệch. Giữ 100 dòng nhật ký mới nhất. */
  commitVisit(c: VisitCommit): Promise<boolean>;

  getRelation(a: string, b: string): Promise<Relation>;
  putRequest(fromId: string, toId: string, now: number): Promise<void>;
  acceptRequest(a: string, b: string): Promise<void>;
  removeRelation(a: string, b: string): Promise<void>;
  listFriendIds(userId: string): Promise<string[]>;
  listIncomingIds(userId: string): Promise<string[]>;
  listOutgoingIds(userId: string): Promise<string[]>;

  /** Thêm rồi giữ 200 lời mới nhất của bảng đó. */
  addMessage(farmOwnerId: string, authorId: string, text: string, now: number): Promise<MessageRow>;
  /** Mới nhất trước. */
  listMessages(farmOwnerId: string, limit: number): Promise<MessageRow[]>;
  getMessage(id: string): Promise<MessageRow | null>;
  deleteMessage(id: string): Promise<void>;
  /** Số lời nhắn sau `since`, không tính lời của `exceptAuthorId`. */
  countMessagesSince(farmOwnerId: string, since: number, exceptAuthorId: string): Promise<number>;

  /** Mới nhất trước. */
  listLog(farmOwnerId: string, limit: number): Promise<LogRow[]>;
  countLogSince(farmOwnerId: string, since: number): Promise<{ help: number; steal: number }>;
}

export const MAX_BOARD_MESSAGES = 200;
export const MAX_LOG_ROWS = 100;
