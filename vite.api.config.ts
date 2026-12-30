import { defineConfig } from 'vite';

/**
 * Đóng gói máy chủ (`src/server` + `src/rules`) thành một file `api/index.js` cho Vercel.
 * Một file thì hàm trên Vercel không phải tự tìm các file TypeScript khác trong `src/`.
 * Thư viện ngoài (`@supabase/supabase-js`) và module của Node để nguyên, không gói vào.
 * Chạy bằng `npm run build:api`; file sinh ra được commit cùng mã nguồn.
 */
export default defineConfig({
  publicDir: false,
  build: {
    ssr: 'src/server/vercelEntry.ts',
    outDir: 'api',
    emptyOutDir: false,
    minify: false,
    target: 'node22',
    rollupOptions: { output: { format: 'es', entryFileNames: 'index.js' } },
  },
});
