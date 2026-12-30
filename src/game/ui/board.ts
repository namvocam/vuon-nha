import { ApiError } from '../../net/api';
import type { BoardMessage, BoardResponse, LogEntry, LogResponse } from '../../shared/api';
import type { Online } from '../online';
import { BOARD_ERROR_TEXT, BOARD_TEXT, NET_TEXT, formatAgo, logLine } from '../text';
import { openDialog } from './dialogs';
import { button, el } from './dom';

type Tab = 'messages' | 'log';

export interface BoardTarget {
  ownerId: string;
  ownerName: string;
  /** true: bảng tin của vườn mình (có thêm thẻ Nhật ký, mở ra là tính đã xem). */
  isMine: boolean;
}

function errorText(err: unknown): string {
  if (err instanceof ApiError) return BOARD_ERROR_TEXT[err.code] ?? BOARD_TEXT.failed;
  return NET_TEXT.offline;
}

/** Bảng tin của một vườn; ở vườn mình có thêm thẻ Nhật ký. Mọi chữ của người chơi đi qua textContent. */
export function openBoard(online: Online, target: BoardTarget): void {
  const { api, clock } = online;
  const boardPath = `/api/farms/${encodeURIComponent(target.ownerId)}/board`;
  // Số "mới" trên thẻ là số lúc mở hộp thoại.
  const opened = online.notices();
  const fresh = { messages: opened.messages, log: opened.helps + opened.steals };
  let tab: Tab = 'messages';
  let messages: BoardMessage[] | null = null;
  let entries: LogEntry[] | null = null;
  let draft = '';
  let error = '';
  let sending = false;
  let focusInput = false;
  let body: HTMLElement | null = null;

  /** Ghi mốc đã xem cho thẻ đang mở (chỉ ở vườn mình), rồi hỏi lại thông báo để dấu báo mất đi. */
  async function markSeen(what: 'board' | 'log'): Promise<void> {
    if (!target.isMine) return;
    try {
      await api.post('/api/seen', { what });
    } catch {
      // Không ghi được mốc đã xem thì lần sau vẫn còn dấu báo; không cần làm phiền người chơi.
    }
    void online.pollNow();
  }

  async function loadMessages(): Promise<void> {
    try {
      messages = (await api.get<BoardResponse>(boardPath)).messages;
    } catch (err) {
      error = errorText(err);
    }
    draw();
  }

  async function loadLog(): Promise<void> {
    try {
      entries = (await api.get<LogResponse>('/api/log')).entries;
    } catch (err) {
      error = errorText(err);
    }
    draw();
  }

  async function send(): Promise<void> {
    if (sending) return;
    sending = true;
    error = '';
    try {
      await api.post(boardPath, { text: draft });
      draft = '';
    } catch (err) {
      error = errorText(err);
    }
    sending = false;
    focusInput = true;
    await loadMessages();
  }

  async function remove(id: string): Promise<void> {
    error = '';
    try {
      await api.post('/api/board/delete', { id });
    } catch (err) {
      error = errorText(err);
    }
    await loadMessages();
  }

  function drawMessages(into: HTMLElement): void {
    if (!messages) {
      into.append(el('p', 'dialog-note', error ? '' : BOARD_TEXT.loading));
    } else if (messages.length === 0) {
      into.append(el('p', 'dialog-note', BOARD_TEXT.empty));
    } else {
      const list = el('div', 'board-list');
      const now = clock.now();
      for (const m of messages) {
        const row = el('div', 'msg');
        const top = el('div', 'msg-top');
        top.append(el('span', 'msg-head', `${m.authorName} · ${formatAgo(now - m.at)}`));
        if (m.canDelete) top.append(button('btn small', BOARD_TEXT.remove, () => void remove(m.id)));
        row.append(top, el('div', 'msg-text', m.text));
        list.append(row);
      }
      into.append(list);
    }

    const form = el('form', 'board-form');
    const input = el('input', 'name-input');
    input.type = 'text';
    input.maxLength = 200;
    input.placeholder = BOARD_TEXT.placeholder;
    input.value = draft;
    input.autocomplete = 'off';
    input.addEventListener('input', () => {
      draft = input.value;
    });
    const submit = el('button', 'btn primary', BOARD_TEXT.send);
    submit.type = 'submit';
    submit.disabled = sending;
    form.append(input, submit);
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      void send();
    });
    into.append(form);
    if (focusInput) {
      focusInput = false;
      window.setTimeout(() => input.focus(), 0);
    }
  }

  function drawLog(into: HTMLElement): void {
    if (!entries) {
      into.append(el('p', 'dialog-note', error ? '' : BOARD_TEXT.loading));
      return;
    }
    if (entries.length === 0) {
      into.append(el('p', 'dialog-note', BOARD_TEXT.emptyLog));
      return;
    }
    const list = el('div', 'board-list');
    const now = clock.now();
    for (const e of entries) {
      const row = el('div', 'log-row');
      row.append(el('span', 'log-line', logLine(e)), el('span', 'log-time', formatAgo(now - e.at)));
      list.append(row);
    }
    into.append(list);
  }

  function openTab(next: Tab): void {
    tab = next;
    error = '';
    draw();
    if (next === 'messages') void loadMessages().then(() => markSeen('board'));
    else void loadLog().then(() => markSeen('log'));
  }

  function draw(): void {
    if (!body) return;
    body.replaceChildren();
    if (target.isMine) {
      const tabs = el('div', 'tabs');
      tabs.append(
        button(tab === 'messages' ? 'tab active' : 'tab', BOARD_TEXT.tabMessages(fresh.messages), () => openTab('messages')),
        button(tab === 'log' ? 'tab active' : 'tab', BOARD_TEXT.tabLog(fresh.log), () => openTab('log')),
      );
      body.append(tabs);
    }
    if (error) body.append(el('div', 'form-error', error));
    if (tab === 'messages') drawMessages(body);
    else drawLog(body);
  }

  openDialog({
    title: BOARD_TEXT.titleOf(target.ownerName),
    render: (b) => {
      body = b;
      draw();
    },
  });
  openTab('messages');
}
