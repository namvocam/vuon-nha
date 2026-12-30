// @vitest-environment jsdom
import { beforeEach, expect, test } from 'vitest';
import type { Online } from '../../src/game/online';
import { openBoard } from '../../src/game/ui/board';
import { mountDialogs } from '../../src/game/ui/dialogs';
import type { BoardMessage, LogEntry, Notices } from '../../src/shared/api';

const NOW = 1_000_000_000;

interface Fake {
  online: Online;
  posts: { path: string; body: unknown }[];
  gets: string[];
  polls: number;
}

function fakeOnline(messages: BoardMessage[], entries: LogEntry[] = [], notices: Partial<Notices> = {}): Fake {
  const fake: Fake = { online: null as unknown as Online, posts: [], gets: [], polls: 0 };
  fake.online = {
    api: {
      get: async (path: string) => {
        fake.gets.push(path);
        return path === '/api/log' ? { now: NOW, entries } : { now: NOW, messages };
      },
      post: async (path: string, body: unknown) => {
        fake.posts.push({ path, body });
        return { now: NOW };
      },
    },
    clock: { now: () => NOW },
    me: { id: 'me', username: 'lan' },
    notices: () => ({ requests: 0, messages: 0, helps: 0, steals: 0, ...notices }),
    pollNow: async () => {
      fake.polls++;
    },
  } as unknown as Online;
  return fake;
}

const msg = (over: Partial<BoardMessage>): BoardMessage => ({
  id: 'm1', authorId: 'u2', authorName: 'Minh', text: 'Chào', at: NOW - 5 * 60_000, canDelete: true, ...over,
});

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

beforeEach(() => {
  document.body.replaceChildren();
  mountDialogs(document.body);
});

test('lời nhắn chứa thẻ HTML hiện nguyên văn như chữ', async () => {
  const text = '<img src=x onerror=alert(1)>';
  const { online } = fakeOnline([msg({ text })]);
  openBoard(online, { ownerId: 'me', ownerName: 'Lan', isMine: true });
  await settle();
  expect(document.querySelector('img')).toBeNull();
  expect(document.querySelector('.msg-text')!.textContent).toBe(text);
  expect(document.querySelector('.dialog-title')!.textContent).toBe('Bảng tin — Vườn của Lan');
  expect(document.querySelector('.msg-head')!.textContent).toBe('Minh · 5 phút trước');
});

test('tên người viết chứa thẻ HTML cũng chỉ là chữ', async () => {
  const { online } = fakeOnline([msg({ authorName: '<b>x</b>' })]);
  openBoard(online, { ownerId: 'me', ownerName: '<i>Lan</i>', isMine: true });
  await settle();
  expect(document.querySelector('.dialog b, .dialog i')).toBeNull();
  expect(document.querySelector('.msg-head')!.textContent).toContain('<b>x</b>');
});

test('chỉ lời được phép xóa mới có nút Xóa', async () => {
  const { online } = fakeOnline([msg({ id: 'a', canDelete: false }), msg({ id: 'b', canDelete: true })]);
  openBoard(online, { ownerId: 'u9', ownerName: 'Hoa', isMine: false });
  await settle();
  const rows = [...document.querySelectorAll('.msg')];
  expect(rows).toHaveLength(2);
  expect(rows[0]!.querySelector('button')).toBeNull();
  expect(rows[1]!.querySelector('button')!.textContent).toBe('Xóa');
});

test('bảng rỗng', async () => {
  const { online } = fakeOnline([]);
  openBoard(online, { ownerId: 'u9', ownerName: 'Hoa', isMine: false });
  await settle();
  expect(document.querySelector('.dialog-body .dialog-note')!.textContent).toBe('Chưa có lời nhắn nào.');
});

test('vườn mình: hai thẻ ghi số mới, mở là báo đã xem; vườn bạn: không có thẻ Nhật ký, không báo đã xem', async () => {
  const mine = fakeOnline([], [], { messages: 2, helps: 3, steals: 1 });
  openBoard(mine.online, { ownerId: 'me', ownerName: 'Lan', isMine: true });
  await settle();
  expect([...document.querySelectorAll('.tab')].map((t) => t.textContent)).toEqual(['Lời nhắn (2)', 'Nhật ký (4)']);
  expect(mine.gets).toEqual(['/api/farms/me/board']);
  expect(mine.posts).toEqual([{ path: '/api/seen', body: { what: 'board' } }]);
  expect(mine.polls).toBe(1);

  const theirs = fakeOnline([]);
  openBoard(theirs.online, { ownerId: 'u9', ownerName: 'Hoa', isMine: false });
  await settle();
  expect(document.querySelectorAll('.tab')).toHaveLength(0);
  expect(theirs.gets).toEqual(['/api/farms/u9/board']);
  expect(theirs.posts).toEqual([]);
});

test('thẻ Nhật ký liệt kê việc khách đã làm và báo đã xem', async () => {
  const entry: LogEntry = {
    id: 'l1', actorName: 'Minh', kind: 'help', plot: 3, cropId: 'ca_chua', qty: 0, incident: 'dry', at: NOW - 3_600_000,
  };
  const fake = fakeOnline([], [entry], { helps: 1 });
  openBoard(fake.online, { ownerId: 'me', ownerName: 'Lan', isMine: true });
  await settle();
  (document.querySelectorAll('.tab')[1] as HTMLButtonElement).click();
  await settle();
  expect(fake.gets).toContain('/api/log');
  expect(fake.posts).toContainEqual({ path: '/api/seen', body: { what: 'log' } });
  expect(document.querySelector('.log-line')!.textContent).toBe('Minh tưới giúp ô 4');
  expect(document.querySelector('.log-time')!.textContent).toBe('1 giờ trước');
});

test('gửi lời nhắn: gửi lên đúng bảng, xóa ô nhập, nạp lại', async () => {
  const fake = fakeOnline([]);
  openBoard(fake.online, { ownerId: 'u9', ownerName: 'Hoa', isMine: false });
  await settle();
  const input = document.querySelector('.board-form input') as HTMLInputElement;
  expect(input.maxLength).toBe(200);
  input.value = 'Tưới giúp rồi nhé';
  input.dispatchEvent(new Event('input'));
  (document.querySelector('.board-form') as HTMLFormElement).dispatchEvent(new Event('submit', { cancelable: true }));
  await settle();
  expect(fake.posts).toEqual([{ path: '/api/farms/u9/board', body: { text: 'Tưới giúp rồi nhé' } }]);
  expect(fake.gets).toEqual(['/api/farms/u9/board', '/api/farms/u9/board']);
  expect((document.querySelector('.board-form input') as HTMLInputElement).value).toBe('');
});
