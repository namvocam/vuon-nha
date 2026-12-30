import { expect, test } from 'vitest';
import { ServerClock } from '../../src/net/clock';

test('chưa đồng bộ thì dùng giờ máy', () => {
  expect(new ServerClock(() => 1000).now()).toBe(1000);
});

test('sau khi đồng bộ thì chạy theo giờ máy chủ', () => {
  let local = 1000;
  const clock = new ServerClock(() => local);
  clock.sync(5000);
  expect(clock.now()).toBe(5000);
  local = 1500;
  expect(clock.now()).toBe(5500);
  clock.sync(100);
  expect(clock.now()).toBe(100);
});
