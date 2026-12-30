import { ApiError } from '../../net/api';
import type { FriendInfo, FriendsResponse, SearchResponse, UserInfo } from '../../shared/api';
import { FRIEND_ERROR_TEXT, FRIEND_TEXT } from '../friendsText';
import type { Online } from '../online';
import { NET_TEXT } from '../text';
import { openDialog } from './dialogs';
import { button, el } from './dom';

type Tab = 'friends' | 'requests' | 'search';

function errorText(err: unknown): string {
  if (err instanceof ApiError) return FRIEND_ERROR_TEXT[err.code] ?? FRIEND_TEXT.failed;
  return NET_TEXT.offline;
}

function userRow(u: UserInfo, sub: string): { row: HTMLElement; actions: HTMLElement } {
  const row = el('div', 'row');
  const info = el('div', 'row-info');
  info.append(el('div', 'row-name', `${u.displayName}  @${u.username}`), el('div', 'row-sub', sub));
  const actions = el('div', 'row-actions');
  row.append(info, actions);
  return { row, actions };
}

/** Bảng Bạn bè: danh sách bạn, lời mời, tìm bạn. */
export function openFriends(online: Online, onVisit: (friend: FriendInfo) => void): void {
  const { api } = online;
  let tab: Tab = 'friends';
  let data: FriendsResponse | null = null;
  let results: SearchResponse['users'] | null = null;
  let query = '';
  let error = '';
  let confirming: string | null = null;
  let body: HTMLElement | null = null;
  let close: () => void = () => undefined;

  async function load(): Promise<void> {
    try {
      data = await api.get<FriendsResponse>('/api/friends');
    } catch (err) {
      error = errorText(err);
    }
    draw();
  }

  async function runSearch(): Promise<void> {
    error = '';
    try {
      results = (await api.get<SearchResponse>(`/api/users/search?q=${encodeURIComponent(query.trim())}`)).users;
    } catch (err) {
      results = null;
      error = errorText(err);
    }
    draw();
  }

  /** Gửi một thao tác rồi nạp lại mọi thứ đang hiện. */
  async function act(path: string, payload: object): Promise<void> {
    error = '';
    confirming = null;
    try {
      await api.post(path, payload);
    } catch (err) {
      error = errorText(err);
    }
    await load();
    if (results && !error) await runSearch();
    void online.pollNow();
  }

  function drawFriends(into: HTMLElement, d: FriendsResponse): void {
    if (d.friends.length === 0) {
      into.append(el('p', 'dialog-note', FRIEND_TEXT.noFriends));
      return;
    }
    const list = el('div', 'rows');
    for (const f of d.friends) {
      const { row, actions } = userRow(f, FRIEND_TEXT.stats(f.level, f.ripe, f.incidents));
      actions.append(
        button('btn primary', FRIEND_TEXT.visit, () => {
          close();
          onVisit(f);
        }),
        // Hủy kết bạn cần bấm hai lần, để không lỡ tay.
        confirming === f.id
          ? button('btn danger', FRIEND_TEXT.confirm, () => void act('/api/friends/remove', { userId: f.id }))
          : button('btn', FRIEND_TEXT.unfriend, () => {
              confirming = f.id;
              draw();
            }),
      );
      list.append(row);
    }
    into.append(list);
  }

  function drawRequests(into: HTMLElement, d: FriendsResponse): void {
    if (d.incoming.length === 0 && d.outgoing.length === 0) {
      into.append(el('p', 'dialog-note', FRIEND_TEXT.noRequests));
      return;
    }
    if (d.incoming.length > 0) {
      into.append(el('div', 'section-title', FRIEND_TEXT.incoming));
      const list = el('div', 'rows');
      for (const u of d.incoming) {
        const { row, actions } = userRow(u, `Cấp ${u.level}`);
        actions.append(
          button('btn primary', FRIEND_TEXT.accept, () => void act('/api/friends/accept', { userId: u.id })),
          button('btn', FRIEND_TEXT.decline, () => void act('/api/friends/decline', { userId: u.id })),
        );
        list.append(row);
      }
      into.append(list);
    }
    if (d.outgoing.length > 0) {
      into.append(el('div', 'section-title', FRIEND_TEXT.outgoing));
      const list = el('div', 'rows');
      for (const u of d.outgoing) {
        const { row, actions } = userRow(u, `Cấp ${u.level}`);
        actions.append(button('btn', FRIEND_TEXT.withdraw, () => void act('/api/friends/remove', { userId: u.id })));
        list.append(row);
      }
      into.append(list);
    }
  }

  function drawSearch(into: HTMLElement): void {
    const form = el('form', 'search-form');
    const input = el('input', 'name-input');
    input.type = 'text';
    input.maxLength = 20;
    input.placeholder = FRIEND_TEXT.searchPlaceholder;
    input.value = query;
    input.autocomplete = 'off';
    input.spellcheck = false;
    input.addEventListener('input', () => {
      query = input.value;
    });
    const submit = el('button', 'btn primary', FRIEND_TEXT.search);
    submit.type = 'submit';
    form.append(input, submit);
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      if (query.trim().length < 3) {
        results = null;
        error = FRIEND_ERROR_TEXT.too_short!;
        draw();
        return;
      }
      void runSearch();
    });
    into.append(form);
    if (results) {
      if (results.length === 0) into.append(el('p', 'dialog-note', FRIEND_TEXT.noResults));
      const list = el('div', 'rows');
      for (const u of results) {
        const { row, actions } = userRow(u, `Cấp ${u.level}`);
        if (u.relation === 'none') {
          actions.append(button('btn primary', FRIEND_TEXT.add, () => void act('/api/friends/request', { username: u.username })));
        } else if (u.relation === 'incoming') {
          actions.append(button('btn primary', FRIEND_TEXT.accept, () => void act('/api/friends/accept', { userId: u.id })));
        } else {
          actions.append(el('span', 'row-sub', u.relation === 'friends' ? FRIEND_TEXT.isFriend : FRIEND_TEXT.requested));
        }
        list.append(row);
      }
      into.append(list);
    }
    window.setTimeout(() => input.focus(), 0);
  }

  function draw(): void {
    if (!body) return;
    body.replaceChildren();
    const tabs = el('div', 'tabs');
    const tabButton = (id: Tab, label: string) => {
      const b = button(tab === id ? 'tab active' : 'tab', label, () => {
        tab = id;
        error = '';
        confirming = null;
        draw();
      });
      tabs.append(b);
    };
    tabButton('friends', FRIEND_TEXT.tabFriends(data?.friends.length ?? 0));
    tabButton('requests', FRIEND_TEXT.tabRequests((data?.incoming.length ?? 0) + (data?.outgoing.length ?? 0)));
    tabButton('search', FRIEND_TEXT.tabSearch);
    body.append(tabs);
    if (error) body.append(el('div', 'form-error', error));
    if (tab === 'search') drawSearch(body);
    else if (!data) body.append(el('p', 'dialog-note', FRIEND_TEXT.loading));
    else if (tab === 'friends') drawFriends(body, data);
    else drawRequests(body, data);
  }

  openDialog({
    title: FRIEND_TEXT.title,
    render: (b, c) => {
      body = b;
      close = c;
      draw();
    },
  });
  void load();
}

/** Nút Bạn bè trên HUD, kèm chấm đỏ ghi số lời mời đang chờ. */
export function mountFriendsButton(actions: HTMLElement, online: Online, onOpen: () => void): void {
  const b = button('hud-btn', FRIEND_TEXT.title, onOpen);
  const badge = el('span', 'badge');
  b.append(badge);
  actions.prepend(b);
  const render = () => {
    const n = online.notices().requests;
    badge.textContent = String(n);
    badge.hidden = n === 0;
  };
  online.onNotices(render);
  render();
}
