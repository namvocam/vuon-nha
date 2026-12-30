import { randomBytes, randomInt } from 'node:crypto';
import { createApp } from './app';
import { MemoryStore } from './memoryStore';
import type { Store } from './store';
import { SupabaseStore } from './supabaseStore';

type Env = Record<string, string | undefined>;

/** Chọn kho dữ liệu theo biến môi trường. */
export function createStore(env: Env): Store {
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
