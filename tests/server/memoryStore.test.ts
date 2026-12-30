import { expect, test } from 'vitest';
import { newFarm } from '../../src/rules';
import { MemoryStore } from '../../src/server/memoryStore';
import { runStoreContract } from './storeContract';

runStoreContract('memory', async () => new MemoryStore());

test('failNextSave làm các lần ghi vườn kế tiếp thất bại', async () => {
  const store = new MemoryStore();
  const u = (await store.createUser('lan', 'h', newFarm('Lan'), 1))!;
  store.failNextSave = 1;
  expect(await store.saveFarm(u.id, newFarm('Lan'), 0, null)).toBe(false);
  expect(await store.saveFarm(u.id, newFarm('Lan'), 0, null)).toBe(true);
});

test('vườn trả ra là bản sao, sửa không ảnh hưởng kho', async () => {
  const store = new MemoryStore();
  const u = (await store.createUser('lan', 'h', newFarm('Lan'), 1))!;
  (await store.getFarm(u.id))!.state.gold = 0;
  expect((await store.getFarm(u.id))!.state.gold).toBe(500);
});
