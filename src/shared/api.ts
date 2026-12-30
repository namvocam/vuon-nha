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
