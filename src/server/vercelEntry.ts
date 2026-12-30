import { createAppFromEnv } from './createStore';

/**
 * Điểm vào trên Vercel. `vercel.json` chuyển mọi `/api/...` về một hàm duy nhất (`/api`)
 * và gửi kèm phần đường dẫn phía sau trong tham số `__path`.
 *
 * Tài liệu Vercel không nói rõ sau khi rewrite thì `request.url` là đường dẫn gốc hay
 * đường dẫn đích, nên hàm này chạy đúng với cả hai: nếu đường dẫn đã là `/api/...` thì giữ,
 * nếu chỉ còn `/api` thì dựng lại từ `__path`.
 */
export async function originalRequest(request: Request): Promise<Request> {
  const url = new URL(request.url, 'http://localhost');
  const rest = url.searchParams.get('__path');
  if (rest === null) return request;
  url.searchParams.delete('__path');
  if (url.pathname === '/api' || url.pathname === '/api/' || url.pathname === '/api/index') {
    url.pathname = `/api/${rest}`;
  }
  const init: RequestInit = { method: request.method, headers: request.headers };
  if (request.method !== 'GET' && request.method !== 'HEAD') init.body = await request.arrayBuffer();
  return new Request(url, init);
}

// Tạo app một lần cho mỗi bản hàm đang chạy; các yêu cầu sau dùng lại.
const app = createAppFromEnv(process.env);

export default {
  async fetch(request: Request): Promise<Response> {
    return app(await originalRequest(request));
  },
};
