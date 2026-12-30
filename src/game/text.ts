import type { IncidentKind, RejectReason } from '../rules';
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

/** Dấu chấm ngăn hàng nghìn: 1250 → '1.250'. */
export function formatGold(n: number): string {
  return String(Math.trunc(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}
