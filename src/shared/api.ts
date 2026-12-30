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
