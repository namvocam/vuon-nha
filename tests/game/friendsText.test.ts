import { expect, test } from 'vitest';
import { FRIEND_ERROR_TEXT, noticeSummary } from '../../src/game/friendsText';

test('tóm tắt việc xảy ra lúc vắng', () => {
  expect(noticeSummary({ requests: 0, messages: 2, helps: 3, steals: 1 })).toBe('Lúc bạn vắng: 2 lời nhắn, 3 lượt giúp, 1 lượt hái trộm');
  expect(noticeSummary({ requests: 1, messages: 0, helps: 0, steals: 0 })).toBe('Lúc bạn vắng: 1 lời mời kết bạn');
  expect(noticeSummary({ requests: 2, messages: 1, helps: 4, steals: 5 })).toBe('Lúc bạn vắng: 2 lời mời kết bạn, 1 lời nhắn, 4 lượt giúp, 5 lượt hái trộm');
  expect(noticeSummary({ requests: 0, messages: 0, helps: 0, steals: 0 })).toBeNull();
});

test('mọi mã lỗi kết bạn đều có câu tiếng Việt', () => {
  for (const code of ['not_found', 'self', 'already_friends', 'already_requested', 'friend_limit', 'request_limit', 'too_short']) {
    expect(FRIEND_ERROR_TEXT[code]!.length).toBeGreaterThan(0);
  }
});
