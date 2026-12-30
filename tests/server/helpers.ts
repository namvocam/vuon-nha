import { createApp } from '../../src/server/app';
import { MemoryStore } from '../../src/server/memoryStore';

export const T0 = 1_700_000_000_000;

export function makeTestApp() {
  const store = new MemoryStore();
  const clock = { now: T0 };
  let n = 0;
  const app = createApp({
    store,
    now: () => clock.now,
    randomSeed: () => 12345,
    randomToken: () => `token-${++n}-${'x'.repeat(32)}`,
    secureCookies: false,
  });
  return { app, store, clock };
}
export type TestApp = ReturnType<typeof makeTestApp>;

export interface TestClient {
  get(path: string): Promise<{ status: number; body: any }>;
  post(path: string, body?: unknown): Promise<{ status: number; body: any }>;
  /** Gửi thân thô, không qua JSON.stringify. */
  raw(path: string, body: string, contentType: string): Promise<{ status: number; body: any }>;
  userId: string;
}

/** Một "trình duyệt": giữ cookie giữa các lần gọi. */
export function client(t: TestApp): TestClient {
  const cookies = new Map<string, string>();
  async function send(method: string, path: string, body: string | undefined, contentType?: string) {
    const headers: Record<string, string> = {};
    if (cookies.size > 0) headers.cookie = [...cookies].map(([k, v]) => `${k}=${v}`).join('; ');
    if (contentType) headers['content-type'] = contentType;
    const res = await t.app(new Request(`http://test${path}`, { method, headers, body }));
    for (const line of res.headers.getSetCookie()) {
      const [pair] = line.split(';');
      const eq = pair!.indexOf('=');
      const name = pair!.slice(0, eq);
      const value = pair!.slice(eq + 1);
      if (value === '' || /max-age=0/i.test(line)) cookies.delete(name);
      else cookies.set(name, value);
    }
    const text = await res.text();
    return { status: res.status, body: text ? JSON.parse(text) : null };
  }
  const c: TestClient = {
    userId: '',
    get: (path) => send('GET', path, undefined),
    post: (path, body) => send('POST', path, JSON.stringify(body ?? {}), 'application/json'),
    raw: (path, body, contentType) => send('POST', path, body, contentType),
  };
  return c;
}

export const PASSWORD = 'matkhau123';

export async function signup(t: TestApp, username: string, displayName?: string): Promise<TestClient> {
  const c = client(t);
  const name = displayName ?? username.charAt(0).toUpperCase() + username.slice(1);
  const r = await c.post('/api/register', { username, password: PASSWORD, displayName: name });
  if (r.status !== 200) throw new Error(`đăng ký ${username} thất bại: ${r.status} ${JSON.stringify(r.body)}`);
  c.userId = r.body.user.id;
  return c;
}

/** Sửa thẳng vườn của một người trong kho (bỏ qua luật), để dựng tình huống. */
export async function editFarm(
  t: TestApp, userId: string, edit: (s: import('../../src/rules').FarmState) => import('../../src/rules').FarmState,
): Promise<void> {
  const row = (await t.store.getFarm(userId))!;
  if (!(await t.store.saveFarm(userId, edit(row.state), row.rev, row.lastCmdId))) throw new Error('không ghi được vườn');
}

/** `a` mời, `b` đồng ý. */
export async function befriend(a: TestClient, b: TestClient, bUsername: string): Promise<void> {
  const r = await a.post('/api/friends/request', { username: bUsername });
  if (r.status !== 200) throw new Error(`mời thất bại: ${JSON.stringify(r.body)}`);
  const acc = await b.post('/api/friends/accept', { userId: a.userId });
  if (acc.status !== 200) throw new Error(`đồng ý thất bại: ${JSON.stringify(acc.body)}`);
}
