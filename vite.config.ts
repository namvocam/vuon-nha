import { loadEnv } from 'vite';
import type { Connect, Plugin } from 'vite';
import { defineConfig } from 'vitest/config';
import { createAppFromEnv } from './src/server/createStore';
import { toNodeHandler } from './src/server/nodeAdapter';

/** Chạy API ngay trong máy chủ dev và preview của Vite, để `npm run dev` là đủ. */
function vuonNhaApi(mode: string): Plugin {
  let handler: ReturnType<typeof toNodeHandler> | undefined;
  const middleware: Connect.NextHandleFunction = (req, res, next) => {
    if (!req.url?.startsWith('/api/')) return next();
    // Tạo app một lần, ở yêu cầu đầu tiên, để lệnh build và kiểm thử không đụng tới kho dữ liệu.
    handler ??= toNodeHandler(createAppFromEnv({ ...loadEnv(mode, process.cwd(), ''), ...process.env }));
    void handler(req, res);
  };
  return {
    name: 'vuon-nha-api',
    configureServer(server) {
      server.middlewares.use(middleware);
    },
    configurePreviewServer(server) {
      server.middlewares.use(middleware);
    },
  };
}

export default defineConfig(({ mode }) => ({
  base: './',
  plugins: [vuonNhaApi(mode)],
  test: { include: ['tests/**/*.test.ts'], environment: 'node' },
}));
