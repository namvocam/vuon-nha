import { describe, expect, test } from 'vitest';
import { newFarm } from '../../src/rules';
import { LocalStorageRepository, MemoryRepository, SAVE_KEY, openRepository } from '../../src/storage/repository';

class FakeStorage implements Storage {
  map = new Map<string, string>();
  failGet = false;
  failSet = false;
  get length() { return this.map.size; }
  clear() { this.map.clear(); }
  getItem(k: string) { if (this.failGet) throw new Error('SecurityError'); return this.map.get(k) ?? null; }
  key(i: number) { return [...this.map.keys()][i] ?? null; }
  removeItem(k: string) { this.map.delete(k); }
  setItem(k: string, v: string) { if (this.failSet) throw new Error('QuotaExceededError'); this.map.set(k, v); }
}

test('khóa lưu', () => {
  expect(SAVE_KEY).toBe('vuon-nha.save.v1');
});

describe('LocalStorageRepository', () => {
  test('chưa có gì', () => {
    expect(new LocalStorageRepository(new FakeStorage()).load(1)).toEqual({ kind: 'none' });
  });

  test('lưu rồi đọc lại', () => {
    const repo = new LocalStorageRepository(new FakeStorage());
    const s = { ...newFarm('An'), gold: 42 };
    expect(repo.save(s)).toBe(true);
    expect(repo.load(1)).toEqual({ kind: 'ok', state: s });
  });

  test('dữ liệu hỏng: sao lưu, xóa khóa chính, báo corrupt một lần', () => {
    const st = new FakeStorage();
    st.setItem(SAVE_KEY, '{rác');
    const repo = new LocalStorageRepository(st);
    expect(repo.load(123)).toEqual({ kind: 'corrupt' });
    expect(st.getItem('vuon-nha.save.corrupt.123')).toBe('{rác');
    expect(st.getItem(SAVE_KEY)).toBeNull();
    expect(repo.load(124)).toEqual({ kind: 'none' });
  });

  test('hỏng mà không sao lưu được vẫn báo corrupt, không ném lỗi', () => {
    const st = new FakeStorage();
    st.setItem(SAVE_KEY, 'rác');
    st.failSet = true;
    expect(new LocalStorageRepository(st).load(5)).toEqual({ kind: 'corrupt' });
  });

  test('không ghi được thì save trả false', () => {
    const st = new FakeStorage();
    st.failSet = true;
    expect(new LocalStorageRepository(st).save(newFarm('An'))).toBe(false);
  });

  test('không đọc được thì load trả none', () => {
    const st = new FakeStorage();
    st.failGet = true;
    expect(new LocalStorageRepository(st).load(1)).toEqual({ kind: 'none' });
  });
});

test('MemoryRepository lưu rồi đọc lại, không dính tham chiếu', () => {
  const repo = new MemoryRepository();
  expect(repo.load(1)).toEqual({ kind: 'none' });
  const s = newFarm('An');
  expect(repo.save(s)).toBe(true);
  s.gold = 0;
  const loaded = repo.load(1);
  expect(loaded.kind === 'ok' && loaded.state.gold).toBe(500);
});

describe('openRepository', () => {
  test('trình duyệt chặn hẳn localStorage: vẫn có kho, và save báo không lưu được', () => {
    const repo = openRepository(() => { throw new Error('SecurityError'); });
    expect(repo.load(1)).toEqual({ kind: 'none' });
    expect(repo.save(newFarm('An'))).toBe(false);
  });

  test('localStorage dùng được: lưu thật', () => {
    const st = new FakeStorage();
    const repo = openRepository(() => st);
    expect(repo.save(newFarm('An'))).toBe(true);
    expect(st.getItem(SAVE_KEY)).not.toBeNull();
  });
});
