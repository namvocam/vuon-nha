import type { Notices } from '../shared/api';

/** Lỗi của bảng Bạn bè, theo mã lý do của API. */
export const FRIEND_ERROR_TEXT: Record<string, string> = {
  not_found: 'Không tìm thấy người chơi này',
  self: 'Không thể kết bạn với chính mình',
  already_friends: 'Hai bạn đã là bạn rồi',
  already_requested: 'Bạn đã gửi lời mời cho người này',
  friend_limit: 'Danh sách bạn đã đầy (tối đa 50 bạn)',
  request_limit: 'Bạn đang có quá nhiều lời mời chưa được trả lời (tối đa 20)',
  too_short: 'Gõ ít nhất 3 ký tự của tên đăng nhập',
};

export const FRIEND_TEXT = {
  title: 'Bạn bè',
  tabFriends: (n: number) => `Bạn bè (${n})`,
  tabRequests: (n: number) => `Lời mời (${n})`,
  tabSearch: 'Tìm bạn',
  visit: 'Sang thăm',
  unfriend: 'Hủy kết bạn',
  confirm: 'Chắc chắn?',
  accept: 'Đồng ý',
  decline: 'Từ chối',
  withdraw: 'Rút lại',
  add: 'Kết bạn',
  isFriend: 'Đã là bạn',
  requested: 'Đã gửi lời mời',
  search: 'Tìm',
  searchPlaceholder: 'Tên đăng nhập của bạn bè',
  loading: 'Đang tải…',
  noFriends: 'Chưa có bạn nào. Sang thẻ Tìm bạn để kết bạn.',
  noRequests: 'Không có lời mời nào.',
  noResults: 'Không tìm thấy ai.',
  incoming: 'Lời mời gửi đến bạn',
  outgoing: 'Lời mời bạn đã gửi',
  failed: 'Không làm được, thử lại nhé',
  stats: (level: number, ripe: number, incidents: number) => `Cấp ${level} · chín: ${ripe} · sự cố: ${incidents}`,
};

/** Một dòng tóm tắt những gì đã xảy ra lúc người chơi vắng mặt; null nếu không có gì. */
export function noticeSummary(n: Notices): string | null {
  const parts = [
    n.requests > 0 ? `${n.requests} lời mời kết bạn` : '',
    n.messages > 0 ? `${n.messages} lời nhắn` : '',
    n.helps > 0 ? `${n.helps} lượt giúp` : '',
    n.steals > 0 ? `${n.steals} lượt hái trộm` : '',
  ].filter(Boolean);
  return parts.length > 0 ? `Lúc bạn vắng: ${parts.join(', ')}` : null;
}
