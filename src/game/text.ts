import { cropDef } from '../rules';
import type { IncidentKind, RejectReason } from '../rules';
import type { LogEntry } from '../shared/api';
import type { Tool } from './interaction';

export const GAME_TITLE = 'Vườn Nhà';

export const REJECT_TEXT: Record<RejectReason, string> = {
  bad_plot: 'Ô đất không hợp lệ',
  wrong_state: 'Chưa làm được việc này ở đây',
  unknown_crop: 'Không có loại cây này',
  no_seed: 'Hết hạt giống',
  bad_seed: 'Không gieo được, thử lại nhé',
  no_incident: 'Cây đang ổn, không cần làm gì',
  level_too_low: 'Chưa đủ cấp',
  not_enough_gold: 'Không đủ vàng',
  not_next_plot: 'Hãy mở ô đất kế tiếp trước',
  bad_quantity: 'Số lượng không hợp lệ',
  not_enough_produce: 'Không đủ nông sản',
  nothing_to_sell: 'Kho đang trống',
  bad_name: 'Tên phải từ 1 đến 16 ký tự',
  already_stole: 'Bạn đã hái ở ô này rồi',
  nothing_to_steal: 'Ô này không còn gì để hái trộm',
};

export const TOOL_NAME: Record<Tool, string> = {
  hoe: 'Cuốc',
  seed: 'Hạt giống',
  water: 'Tưới',
  bug: 'Bắt sâu',
  weed: 'Nhổ cỏ',
  hand: 'Hái',
};

export const INCIDENT_NAME: Record<IncidentKind, string> = {
  dry: 'Khô đất',
  pest: 'Sâu',
  weed: 'Cỏ',
};

const two = (n: number) => String(n).padStart(2, '0');

/** '45 giây', '4 phút 05 giây', '1 giờ 30 phút'. Làm tròn lên tới giây. */
export function formatDuration(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  if (hours > 0) return `${hours} giờ ${two(minutes)} phút`;
  if (minutes > 0) return `${minutes} phút ${two(seconds)} giây`;
  return `${seconds} giây`;
}

/** 'vừa xong', '5 phút trước', '3 giờ trước', 'hôm qua', '4 ngày trước'. */
export function formatAgo(ms: number): string {
  const t = Math.max(0, ms);
  if (t < 60_000) return 'vừa xong';
  if (t < 3_600_000) return `${Math.floor(t / 60_000)} phút trước`;
  if (t < 86_400_000) return `${Math.floor(t / 3_600_000)} giờ trước`;
  if (t < 172_800_000) return 'hôm qua';
  return `${Math.floor(t / 86_400_000)} ngày trước`;
}

const HELP_VERB: Record<IncidentKind, string> = { dry: 'tưới', pest: 'bắt sâu', weed: 'nhổ cỏ' };

/** Một dòng nhật ký vườn: 'Minh tưới giúp ô 4', 'Hoa hái trộm 2 quả Cà chua ở ô 7'. */
export function logLine(e: LogEntry): string {
  const plot = e.plot + 1;
  if (e.kind === 'steal') return `${e.actorName} hái trộm ${e.qty} quả ${cropDef(e.cropId)?.name ?? ''} ở ô ${plot}`;
  return `${e.actorName} ${e.incident ? HELP_VERB[e.incident] : 'chăm'} giúp ô ${plot}`;
}

/** Lỗi của bảng tin, theo mã máy chủ trả về. */
export const BOARD_ERROR_TEXT: Record<string, string> = {
  bad_message: 'Lời nhắn phải có 1–200 ký tự, không xuống dòng',
  too_fast: 'Bạn gửi nhanh quá, chờ vài giây nhé',
  not_friend: 'Bạn không còn là bạn của chủ vườn',
  forbidden: 'Bạn không xóa được lời nhắn này',
  not_found: 'Lời nhắn này không còn nữa',
};

export const BOARD_TEXT = {
  titleOf: (ownerName: string) => `Bảng tin — Vườn của ${ownerName}`,
  tabMessages: (fresh: number) => (fresh > 0 ? `Lời nhắn (${fresh})` : 'Lời nhắn'),
  tabLog: (fresh: number) => (fresh > 0 ? `Nhật ký (${fresh})` : 'Nhật ký'),
  empty: 'Chưa có lời nhắn nào.',
  emptyLog: 'Chưa có ai ghé vườn.',
  loading: 'Đang tải…',
  placeholder: 'Viết lời nhắn...',
  send: 'Gửi',
  remove: 'Xóa',
  failed: 'Không làm được, thử lại nhé',
};

/** Dấu chấm ngăn hàng nghìn: 1250 → '1.250'. */
export function formatGold(n: number): string {
  return String(Math.trunc(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

/** Lỗi của màn hình đăng nhập/đăng ký, theo mã lý do của API. */
export const AUTH_ERROR_TEXT: Record<string, string> = {
  bad_username: 'Tên đăng nhập gồm 3–20 ký tự: chữ thường không dấu, số hoặc dấu gạch dưới',
  bad_password: 'Mật khẩu phải từ 8 đến 72 ký tự',
  bad_name: 'Tên hiển thị phải từ 1 đến 16 ký tự',
  username_taken: 'Tên đăng nhập đã có người dùng',
  bad_credentials: 'Sai tên đăng nhập hoặc mật khẩu',
  locked: 'Sai mật khẩu quá nhiều lần. Hãy thử lại sau 5 phút',
};

export const AUTH_TEXT = {
  login: 'Đăng nhập',
  register: 'Đăng ký',
  username: 'Tên đăng nhập',
  password: 'Mật khẩu',
  displayName: 'Tên hiển thị trong vườn',
  defaultName: 'Nông dân',
  noRecovery: 'Không có cách lấy lại mật khẩu. Quên mật khẩu là mất vườn.',
  submitLogin: 'Vào vườn',
  submitRegister: 'Tạo tài khoản',
  waiting: 'Đang xử lý…',
  logout: 'Đăng xuất',
  unknownError: 'Có lỗi xảy ra, thử lại nhé',
};

export const NET_TEXT = {
  offline: 'Mất kết nối tới máy chủ',
  offlineHint: 'Việc bạn vừa làm chưa được lưu. Kiểm tra mạng rồi thử lại.',
  retry: 'Thử lại',
  retrying: 'Đang thử lại…',
  resynced: 'Vườn vừa được cập nhật lại',
  sessionExpired: 'Phiên đăng nhập đã hết hạn',
  connecting: 'Đang vào vườn…',
};

/** Chữ của chế độ thăm vườn bạn. */
export const VISIT_TEXT = {
  notRipe: 'Cây chưa chín',
  alreadyStole: 'Bạn đã hái ở ô này rồi',
  nothingLeft: 'Ô này không còn gì để hái trộm',
  helped: 'Đã giúp',
  helpedNoXp: 'Đã giúp (hết lượt nhận kinh nghiệm hôm nay)',
  kicked: 'Bạn không còn là bạn của chủ vườn',
  home: 'Về nhà',
  stealTool: 'Hái trộm',
  entering: 'Đang sang vườn bạn…',
  cannotEnter: 'Không sang được vườn này',
  lost: 'Mất kết nối',
  titleOf: (name: string, username: string, level: number) => `Vườn của ${name} (@${username}) · Cấp ${level}`,
};
