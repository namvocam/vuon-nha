import { defineConfig } from 'vitest/config';

/** Kiểm thử chạy với Supabase thật (cần `.env.local`). Chạy bằng `npm run test:supabase`. */
export default defineConfig({
  test: {
    include: ['tests-integration/**/*.test.ts'],
    environment: 'node',
    testTimeout: 60_000,
    hookTimeout: 120_000,
    fileParallelism: false,
  },
});
