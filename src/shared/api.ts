/** Kiểu của các yêu cầu và câu trả lời API, dùng chung cho máy chủ và trình duyệt. */
import type { FarmState } from '../rules';

export interface Notices {
  /** Lời mời kết bạn đang chờ mình trả lời. */
  requests: number;
  /** Lời nhắn mới trên bảng tin của mình. */
  messages: number;
  /** Lượt giúp mới trong nhật ký. */
  helps: number;
  /** Lượt hái trộm mới trong nhật ký. */
  steals: number;
}

export interface MeResponse {
  now: number;
  user: { id: string; username: string };
  farm: FarmState;
  rev: number;
  notices: Notices;
}

export interface ErrorResponse {
  now: number;
  error: string;
}

/** `id` do trình duyệt sinh cho mỗi lệnh; gửi lại cùng `id` thì máy chủ không áp lần hai. */
export interface CommandRequest {
  id: string;
  cmd: import('../rules').Command;
}

export type CommandResponse =
  | { now: number; ok: true; farm: FarmState; rev: number; events: import('../rules').GameEvent[] }
  | { now: number; ok: false; reason: import('../rules').RejectReason; farm: FarmState; rev: number };

export interface PollResponse {
  now: number;
  farm: FarmState;
  rev: number;
  notices: Notices;
}

/** Phần thân của một câu trả lời khi chưa gắn `now` (máy chủ tự thêm). Giữ nguyên được kiểu hợp. */
export type Body<T> = T extends unknown ? Omit<T, 'now'> : never;

export interface UserInfo {
  id: string;
  username: string;
  displayName: string;
  level: number;
}

export interface FriendInfo extends UserInfo {
  /** Số ô đang chín. */
  ripe: number;
  /** Số ô đang lớn có sự cố chờ xử lý. */
  incidents: number;
}

export interface FriendsResponse {
  now: number;
  friends: FriendInfo[];
  incoming: UserInfo[];
  outgoing: UserInfo[];
}

export type SearchRelation = 'none' | 'friends' | 'incoming' | 'outgoing';

export interface SearchResponse {
  now: number;
  users: (UserInfo & { relation: SearchRelation })[];
}

export interface FriendRequestResponse {
  now: number;
  status: 'pending' | 'friends';
}

export interface VisitResponse {
  now: number;
  owner: { id: string; username: string };
  farm: import('../rules').VisitFarm;
}

/** `me` là vườn của chính khách sau thao tác. */
export type HelpResponse =
  | { now: number; ok: true; farm: import('../rules').VisitFarm; xpGranted: boolean; me: { farm: FarmState; rev: number }; events: import('../rules').GameEvent[] }
  | { now: number; ok: false; reason: import('../rules').RejectReason; farm: import('../rules').VisitFarm };

export type StealResponse =
  | { now: number; ok: true; farm: import('../rules').VisitFarm; cropId: import('../rules').CropId; qty: number; me: { farm: FarmState; rev: number } }
  | { now: number; ok: false; reason: import('../rules').RejectReason; farm: import('../rules').VisitFarm };

export interface BoardMessage {
  id: string;
  authorId: string;
  /** Tên hiển thị hiện tại của người viết. */
  authorName: string;
  text: string;
  at: number;
  canDelete: boolean;
}

export interface BoardResponse {
  now: number;
  messages: BoardMessage[];
}

export interface LogEntry {
  id: string;
  actorName: string;
  kind: 'help' | 'steal';
  plot: number;
  cropId: import('../rules').CropId;
  qty: number;
  incident: import('../rules').IncidentKind | null;
  at: number;
}

export interface LogResponse {
  now: number;
  entries: LogEntry[];
}
