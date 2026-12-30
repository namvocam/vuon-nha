import { ApiError } from '../net/api';
import type { Api } from '../net/api';
import type { ServerClock } from '../net/clock';
import { CommandQueue } from '../net/commandQueue';
import type { MeResponse, Notices, PollResponse } from '../shared/api';
import { Session } from './session';
import { NET_TEXT } from './text';

export const POLL_MS = 60_000;

/** Những gì phần nối mạng cần giao diện làm hộ. */
export interface OnlineUi {
  showOffline(onRetry: () => void): void;
  hideOffline(): void;
  toast(text: string): void;
  reload(): void;
}

/** Mọi thứ nối mạng của một người chơi đã đăng nhập. */
export interface Online {
  api: Api;
  clock: ServerClock;
  session: Session;
  me: { id: string; username: string };
  notices(): Notices;
  onNotices(listener: (n: Notices) => void): () => void;
  /** Hỏi máy chủ ngay (thông báo và vườn của mình). Không ném lỗi. */
  pollNow(): Promise<void>;
  logout(): Promise<void>;
  /** true khi không còn lệnh nào của vườn mình đang gửi hay đang chờ. */
  idle(): boolean;
  /** Khi đang thăm vườn bạn thì tạm không lấy vườn mình từ poll về màn hình. */
  setHomeActive(active: boolean): void;
}

const sameNotices = (a: Notices, b: Notices) =>
  a.requests === b.requests && a.messages === b.messages && a.helps === b.helps && a.steals === b.steals;

export function startOnline(me: MeResponse, api: Api, clock: ServerClock, ui: OnlineUi): Online {
  let notices = me.notices;
  const noticeListeners = new Set<(n: Notices) => void>();
  let homeActive = true;
  let expired = false;
  let lastPollAt = clock.now();

  function sessionExpired(): void {
    if (expired) return;
    expired = true;
    ui.toast(NET_TEXT.sessionExpired);
    window.setTimeout(() => ui.reload(), 1500);
  }

  const queue: CommandQueue = new CommandQueue(api, {
    onSynced: (farm, rev) => {
      ui.hideOffline();
      session.adopt(farm, rev);
    },
    onRejected: (farm, rev) => {
      ui.hideOffline();
      session.adopt(farm, rev, true);
    },
    onOffline: () => ui.showOffline(() => queue.resume()),
    onUnauthenticated: sessionExpired,
  });
  const session = new Session(me.farm, () => clock.now(), () => Math.floor(Math.random() * 2 ** 32), queue, me.rev);

  function setNotices(next: Notices): void {
    if (sameNotices(notices, next)) return;
    notices = next;
    for (const listener of [...noticeListeners]) listener(next);
  }

  async function pollNow(): Promise<void> {
    lastPollAt = clock.now();
    try {
      const res = await api.get<PollResponse>('/api/poll');
      setNotices(res.notices);
      if (homeActive) session.adopt(res.farm, res.rev);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) sessionExpired();
      // Lỗi mạng ở lần hỏi định kỳ: bỏ qua, lần sau hỏi lại.
    }
  }

  window.setInterval(() => {
    if (document.visibilityState === 'visible') void pollNow();
  }, POLL_MS);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && clock.now() - lastPollAt >= POLL_MS) void pollNow();
  });

  return {
    api,
    clock,
    session,
    me: me.user,
    notices: () => notices,
    onNotices(listener) {
      noticeListeners.add(listener);
      return () => noticeListeners.delete(listener);
    },
    pollNow,
    async logout() {
      try {
        await api.post('/api/logout');
      } finally {
        ui.reload();
      }
    },
    idle: () => queue.idle,
    setHomeActive(active) {
      homeActive = active;
    },
  };
}
