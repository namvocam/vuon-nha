import { randomBytes, randomInt } from 'node:crypto';
import { createApp } from './app';
import { MemoryStore } from './memoryStore';
import type { Store } from './store';
import { SupabaseStore } from './supabaseStore';

type Env = Record<string, string | undefined>;

/** Chọn kho dữ liệu theo biến môi trường. */
export function createStore(env: Env): Store {
  // Trên Vercel mỗi bản hàm có bộ nhớ riêng và bị xóa bất cứ lúc nào: dùng bộ nhớ ở đó là mất tài khoản
  // và vườn của người chơi. Thà không chạy còn hơn.
  if (env.VERCEL === '1') {
    if (!env.SUPABASE_URL) throw new Error('Thiếu biến môi trường SUPABASE_URL trên Vercel.');
    if (!env.SUPABASE_SECRET_KEY) throw new Error('Thiếu biến môi trường SUPABASE_SECRET_KEY trên Vercel.');
    if (env.VUON_NHA_STORE === 'memory') throw new Error('Không dùng VUON_NHA_STORE=memory trên Vercel.');
  }
  if (env.VUON_NHA_STORE === 'memory') return new MemoryStore();
  if (env.SUPABASE_URL && env.SUPABASE_SECRET_KEY) return new SupabaseStore(env.SUPABASE_URL, env.SUPABASE_SECRET_KEY);
  console.warn('[api] Chưa có SUPABASE_URL và SUPABASE_SECRET_KEY: dùng dữ liệu trong bộ nhớ, sẽ mất khi tắt máy chủ.');
  return new MemoryStore();
}

export function createAppFromEnv(env: Env): (req: Request) => Promise<Response> {
  return createApp({
    store: createStore(env),
    now: Date.now,
    randomSeed: () => randomInt(2 ** 32),
    randomToken: () => randomBytes(32).toString('base64url'),
    secureCookies: env.VERCEL === '1',
  });
}
