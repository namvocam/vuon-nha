import { expect, test } from 'vitest';
import { Api, ApiError, NetworkError } from '../../src/net/api';

function fakeFetch(respond: (url: string, init?: RequestInit) => Response | Promise<Response>) {
  const calls: { url: string; init?: RequestInit }[] = [];
  const fn = (async (input: RequestInfo | URL, init?: RequestInit) => {
    calls.push({ url: String(input), init });
    return respond(String(input), init);
  }) as typeof fetch;
  return { fn, calls };
}
const jsonRes = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

test('get trả thân JSON và báo giờ máy chủ', async () => {
  const seen: number[] = [];
  const f = fakeFetch(() => jsonRes({ now: 777, hello: 'x' }));
  const api = new Api(f.fn, (n) => seen.push(n));
  expect(await api.get('/api/me')).toEqual({ now: 777, hello: 'x' });
  expect(seen).toEqual([777]);
  expect(f.calls[0]!.url).toBe('/api/me');
  expect(f.calls[0]!.init).toMatchObject({ method: 'GET', credentials: 'same-origin' });
});

test('post gửi JSON', async () => {
  const f = fakeFetch(() => jsonRes({ now: 1 }));
  await new Api(f.fn, () => {}).post('/api/login', { username: 'lan' });
  const init = f.calls[0]!.init!;
  expect(init.method).toBe('POST');
  expect(new Headers(init.headers).get('content-type')).toBe('application/json');
  expect(init.body).toBe('{"username":"lan"}');
});

test('post không có thân vẫn gửi object rỗng', async () => {
  const f = fakeFetch(() => jsonRes({ now: 1 }));
  await new Api(f.fn, () => {}).post('/api/logout');
  expect(f.calls[0]!.init!.body).toBe('{}');
});

test('mã lỗi của máy chủ thành ApiError, vẫn đồng bộ giờ', async () => {
  const seen: number[] = [];
  const api = new Api(fakeFetch(() => jsonRes({ now: 9, error: 'not_friend' }, 403)).fn, (n) => seen.push(n));
  const err: any = await api.get("/api/farms/u1").catch((e) => e);
  expect(err).toBeInstanceOf(ApiError);
  expect(err).toMatchObject({ status: 403, code: 'not_friend' });
  expect(seen).toEqual([9]);
});

test('trả lời lỗi không phải JSON', async () => {
  const api = new Api(fakeFetch(() => new Response('<html>502</html>', { status: 502 })).fn, () => {});
  expect(await api.get('/api/me').catch((e) => e)).toMatchObject({ status: 502, code: 'server_error' });
});

test('trả lời 200 nhưng không phải JSON coi như lỗi máy chủ', async () => {
  const api = new Api(fakeFetch(() => new Response('<html>index</html>', { status: 200 })).fn, () => {});
  const err: any = await api.get("/api/me").catch((e) => e);
  expect(err).toBeInstanceOf(ApiError);
  expect(err.status).toBe(502);
});

test('không nối được máy chủ thành NetworkError', async () => {
  const api = new Api(fakeFetch(() => { throw new TypeError('Failed to fetch'); }).fn, () => {});
  expect(await api.get('/api/me').catch((e) => e)).toBeInstanceOf(NetworkError);
});
