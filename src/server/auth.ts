import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';

export const SESSION_COOKIE = 'vn_session';
export const SESSION_MS = 30 * 24 * 3_600_000;
export const MAX_FAILED_LOGINS = 5;
export const LOCK_MS = 5 * 60_000;
/** Tên đăng nhập bắt đầu bằng chuỗi này dành cho kiểm thử tích hợp; người chơi không đăng ký được. */
export const TEST_USERNAME_PREFIX = 'zz_test_';

const USERNAME_RE = /^[a-z0-9_]{3,20}$/;
const KEY_LEN = 32;

function derive(password: string, salt: Buffer): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(password, salt, KEY_LEN, (err, key) => (err ? reject(err) : resolve(key)));
  });
}

/** Băm mật khẩu có muối. Dạng lưu: `scrypt$<muối base64>$<băm base64>`. */
export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await derive(password, salt);
  return `scrypt$${salt.toString('base64')}$${key.toString('base64')}`;
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const parts = stored.split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const salt = Buffer.from(parts[1]!, 'base64');
  const expected = Buffer.from(parts[2]!, 'base64');
  if (expected.length !== KEY_LEN) return false;
  return timingSafeEqual(await derive(password, salt), expected);
}

/** Máy chủ chỉ lưu bản băm của mã phiên. */
export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

/** Tên đăng nhập hợp lệ ở dạng chữ thường, hoặc null. */
export function normalizeUsername(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const name = raw.trim().toLowerCase();
  return USERNAME_RE.test(name) ? name : null;
}

export function isValidPassword(raw: unknown): raw is string {
  return typeof raw === 'string' && raw.length >= 8 && raw.length <= 72;
}

/** Ngày theo giờ Việt Nam (UTC+7), dạng 'YYYY-MM-DD'. */
export function vnDay(now: number): string {
  return new Date(now + 7 * 3_600_000).toISOString().slice(0, 10);
}

export function sessionCookie(token: string, secure: boolean): string {
  return `${SESSION_COOKIE}=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${SESSION_MS / 1000}${secure ? '; Secure' : ''}`;
}

export function clearSessionCookie(secure: boolean): string {
  return `${SESSION_COOKIE}=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0${secure ? '; Secure' : ''}`;
}

export function readSessionToken(cookieHeader: string | null): string | null {
  if (!cookieHeader) return null;
  for (const part of cookieHeader.split(';')) {
    const eq = part.indexOf('=');
    if (eq > 0 && part.slice(0, eq).trim() === SESSION_COOKIE) return part.slice(eq + 1).trim() || null;
  }
  return null;
}
