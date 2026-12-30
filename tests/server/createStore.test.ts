import { expect, test, vi } from 'vitest';
import { createStore } from '../../src/server/createStore';
import { MemoryStore } from '../../src/server/memoryStore';
import { SupabaseStore } from '../../src/server/supabaseStore';

const SUPA = { SUPABASE_URL: 'https://example.supabase.co', SUPABASE_SECRET_KEY: 'khoa-gia-de-thu' };

test('trên máy: không có Supabase thì dùng bộ nhớ, có thì dùng Supabase, ép memory được', () => {
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  expect(createStore({})).toBeInstanceOf(MemoryStore);
  expect(warn).toHaveBeenCalledTimes(1);
  warn.mockRestore();
  expect(createStore(SUPA)).toBeInstanceOf(SupabaseStore);
  expect(createStore({ ...SUPA, VUON_NHA_STORE: 'memory' })).toBeInstanceOf(MemoryStore);
});

test('trên Vercel: thiếu Supabase hoặc ép memory thì từ chối chạy, không âm thầm dùng bộ nhớ', () => {
  expect(() => createStore({ VERCEL: '1' })).toThrow(/SUPABASE_URL/);
  expect(() => createStore({ VERCEL: '1', SUPABASE_URL: SUPA.SUPABASE_URL })).toThrow(/SUPABASE_SECRET_KEY/);
  expect(() => createStore({ VERCEL: '1', ...SUPA, VUON_NHA_STORE: 'memory' })).toThrow(/VUON_NHA_STORE/);
  expect(createStore({ VERCEL: '1', ...SUPA })).toBeInstanceOf(SupabaseStore);
});
