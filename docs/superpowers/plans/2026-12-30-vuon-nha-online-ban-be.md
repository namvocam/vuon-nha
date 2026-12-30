# Vườn Nhà phần 2 (tài khoản, kết bạn, sang thăm, lời nhắn) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Người chơi đăng ký tài khoản, vườn lưu trên máy chủ, kết bạn, sang thăm vườn bạn để giúp hoặc hái trộm, để lại lời nhắn trên bảng tin và xem nhật ký vườn.

**Architecture:** Luật giúp và trộm là hàm thuần trong `src/rules`. `src/server` là một hàm `(Request) => Promise<Response>` phân đường bên trong, nói chuyện với dữ liệu qua giao diện `Store` có hai bản: trong bộ nhớ (kiểm thử, chơi thử) và Supabase (`supabase-js` + khóa bí mật). Trình duyệt áp lệnh của vườn mình ngay rồi gửi theo hàng đợi, lấy vườn của máy chủ làm chuẩn; thao tác trong vườn bạn thì chờ máy chủ trả lời.

**Tech Stack:** TypeScript strict, Phaser, Vite, Vitest (đang có). Thêm `@supabase/supabase-js`, `@types/node`. Node 24 (`node:crypto` cho scrypt và sha256). Vercel Functions cho bản trên mạng.

**Spec:** `docs/superpowers/specs/2026-12-30-vuon-nha-online-ban-be-design.md`

## Global Constraints

- `src/rules` không import gì ngoài chính nó; không `Date.now()`, không `Math.random()`, không DOM.
- `src/server` không import từ `src/game`, `src/net` hay Phaser. `src/net` và `src/game` không import từ `src/server`. Kiểu dùng chung giữa hai phía nằm trong `src/shared/api.ts`.
- Trình duyệt chỉ gửi lệnh. Vườn, số ngẫu nhiên lúc gieo và thời điểm do máy chủ quyết định. Mọi câu trả lời JSON của API có trường `now` (giờ máy chủ, mili giây).
- `SUPABASE_SECRET_KEY` chỉ đọc từ biến môi trường phía máy chủ; không vào gói code trình duyệt, không vào git, không ghi vào tài liệu hay kiểm thử. `.env` và `.env.local` nằm trong `.gitignore`.
- Mọi bảng và hàm trong Supabase mang tiền tố `vuon_nha_`. Bật RLS, không có chính sách; hàm RPC chỉ cấp cho `service_role`. Không dùng Supabase Auth.
- Lời nhắn và tên chỉ được đưa vào trang bằng `textContent`, không bao giờ `innerHTML`.
- Mọi chữ người chơi thấy là tiếng Việt có dấu, gom trong `src/game/text.ts`. API trả mã lý do tiếng Anh ngắn.
- Con số của luật nằm trong `src/rules/data.ts`: trộm 10% mỗi lần, trần 30% mỗi vụ, 30 kinh nghiệm giúp mỗi ngày (ngày theo giờ Việt Nam, UTC+7).
- Giới hạn: tên đăng nhập `^[a-z0-9_]{3,20}$` (lưu chữ thường); mật khẩu 8–72 ký tự; 50 bạn; 20 lời mời đi đang chờ; lời nhắn 1–200 ký tự, không xuống dòng, 1 lời mỗi 10 giây mỗi người, mỗi bảng giữ 200, hiện 50; nhật ký giữ 100; tìm bạn tối thiểu 3 ký tự, tối đa 10 kết quả; sai mật khẩu 5 lần thì khóa 5 phút; phiên 30 ngày; hỏi thông báo mỗi 60 giây khi thẻ đang hiện.
- `npm test` không cần mạng. Kiểm thử với Supabase thật chạy bằng `npm run test:supabase`.
- Viết kiểm thử trước cho `src/rules`, `src/server`, `src/net` và các file logic thuần của `src/game`.
- Commit theo từng task, thông điệp tiếng Anh ngắn, kết bằng dòng `Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>`.

## Review Focus

1. **Câu trả lời bị mất rồi trình duyệt gửi lại lệnh** (mua, bán, hái): lệnh chỉ được áp một lần. → Task 3.
2. **Thân yêu cầu sai dạng** (không phải JSON, lệnh lạ, `plot` là chuỗi hay `1e9`, thiếu trường): trả 400 `bad_request`, không văng lỗi, vườn không đổi. → Task 3.
3. **Hai người trộm cùng một ô cùng lúc, hoặc chủ hái đúng lúc bị trộm:** tổng bị trộm không vượt trần, không ai nhận quả hai lần. → Task 5 (xung đột giả lập) và Task 13 (Supabase thật).
4. **Bị hủy kết bạn trong lúc đang thăm vườn:** thao tác kế tiếp bị từ chối 403; trình duyệt đưa về nhà kèm thông báo, không kẹt ở vườn bạn. → Task 5 và Task 11.
5. **Lời nhắn chứa thẻ HTML, chỉ có khoảng trắng, có xuống dòng, hoặc dài 201 ký tự:** thẻ HTML hiện nguyên văn như chữ; ba loại còn lại bị từ chối. → Task 6 và Task 12.

---

## File Structure

```
src/rules/data.ts            + STEAL_PCT, STEAL_CAP_PCT, HELP_XP_PER_DAY
src/rules/types.ts           FarmState version 2, Planting.stolen/thieves, lý do từ chối mới
src/rules/commands.ts        harvest trừ số bị trộm; xuất grantXp
src/rules/visit.ts           stealAmount, helpTreat, steal, visitFarmView, farmSummary
src/shared/api.ts            kiểu của mọi yêu cầu và câu trả lời API
src/server/store.ts          giao diện Store và kiểu dòng dữ liệu
src/server/memoryStore.ts    Store trong bộ nhớ
src/server/supabaseStore.ts  Store qua supabase-js
src/server/auth.ts           băm mật khẩu, mã phiên, cookie, kiểm tra tên/mật khẩu
src/server/validate.ts       parseCommand và các hàm đọc thân yêu cầu
src/server/http.ts           json(), lỗi, đọc thân, bộ phân đường nhỏ
src/server/app.ts            createApp: nối các nhóm đường dẫn
src/server/routes/account.ts register, login, logout, me
src/server/routes/farm.ts    command, poll
src/server/routes/friends.ts search, danh sách, request/accept/decline/remove
src/server/routes/visit.ts   xem vườn bạn, help, steal
src/server/routes/board.ts   bảng tin, nhật ký, seen
src/server/nodeAdapter.ts    nối app vào máy chủ Node (dùng cho Vite dev/preview)
src/server/createStore.ts    chọn Store theo biến môi trường
api/index.ts                 điểm vào Vercel
vercel.json                  chuyển /api/* về một hàm
supabase/schema.sql          bảng và hàm RPC
src/net/api.ts               gọi API từ trình duyệt
src/net/clock.ts             độ lệch giờ máy chủ
src/net/commandQueue.ts      hàng đợi lệnh
src/game/session.ts          (sửa) áp lệnh ngay + đẩy vào hàng đợi + nhận vườn máy chủ
src/game/visit.ts            VisitSession: vườn bạn, help, steal
src/game/interaction.ts      (sửa) + VISIT_TOOLS, visitActionFor
src/game/layout.ts           (sửa) + bảng tin
src/game/text.ts             (sửa) + chữ mới, formatAgo
src/game/ui/auth.ts          màn hình đăng nhập/đăng ký
src/game/ui/friends.ts       bảng Bạn bè
src/game/ui/board.ts         bảng tin + nhật ký
src/game/ui/visitBar.ts      dải "Vườn của…" + Về nhà
src/game/ui/hud.ts, toolbar.ts, plotInfo.ts, dialogs.ts, ui.css   (sửa)
src/game/scenes/FarmScene.ts (sửa) nguồn vườn thay được, vẽ bảng tin
src/main.ts                  (sửa) khởi động qua đăng nhập
src/storage/, tests/storage/ XÓA
tests/rules/visit.test.ts, tests/server/*.test.ts, tests/net/*.test.ts, tests/game/*  kiểm thử
tests-integration/supabaseStore.test.ts   chạy với Supabase thật
```

---

### Task 1: Luật giúp và trộm

**Files:**
- Modify: `src/rules/data.ts`, `src/rules/types.ts`, `src/rules/commands.ts`, `src/rules/index.ts`, `tests/rules/helpers.ts` và mọi kiểm thử đang tạo `planting` tay
- Create: `src/rules/visit.ts`, `tests/rules/visit.test.ts`
- Delete: `src/storage/`, `tests/storage/` (Task 8 viết lại `Session`; ở task này sửa `src/main.ts` và `src/game/session.ts` tối thiểu để còn biên dịch: `Session` dùng một kho trong bộ nhớ nội bộ)

**Interfaces — Produces:**

```ts
// data.ts
export const STEAL_PCT = 10; export const STEAL_CAP_PCT = 30; export const HELP_XP_PER_DAY = 30;
// types.ts
interface Planting { cropId; plantedAt; seed; handled; stolen: number; thieves: string[] }
interface FarmState { version: 2; ... }
type RejectReason = ... | 'already_stole' | 'nothing_to_steal';
type GameEvent = ... | { type: 'harvested'; cropId; qty; missed; stolen: number };
// commands.ts
export function grantXp(state: FarmState, amount: number): { state: FarmState; events: GameEvent[] };
// visit.ts
export function stealAmount(cropYield: number, alreadyStolen: number): number;
export type HelpResult = { ok: true; owner: FarmState } | { ok: false; reason: RejectReason };
export function helpTreat(owner: FarmState, plot: number, kind: IncidentKind, now: number): HelpResult;
export type StealResult =
  | { ok: true; owner: FarmState; visitor: FarmState; cropId: CropId; qty: number }
  | { ok: false; reason: RejectReason };
export function steal(owner: FarmState, visitor: FarmState, visitorId: string, plot: number, now: number): StealResult;
/** Vườn như khách thấy: không vàng, hạt, kho; `thieves` chỉ còn `[viewerId]` hoặc `[]`. */
export interface VisitFarm { playerName: string; level: number; plots: PlotState[] }
export function visitFarmView(owner: FarmState, viewerId: string): VisitFarm;
export function farmSummary(state: FarmState, now: number): { level: number; ripe: number; incidents: number };
```

`incidents` trong `farmSummary` là số ô đang lớn có ít nhất một sự cố đang chờ. `harvest` cho chủ `max(0, yieldFor(...) - stolen)` quả. `sow` tạo vụ với `stolen: 0, thieves: []`. `helpTreat` không cộng kinh nghiệm cho ai.

- [ ] **Step 1: Viết kiểm thử thất bại** trong `tests/rules/visit.test.ts` (dùng `newFarm`, `withPlot`, `ok`, `reason` có sẵn; cây `cai_trang` sản lượng 8, lớn 60 000 ms; `dua_hau` sản lượng 22):

```ts
test('stealAmount', () => {
  expect(stealAmount(8, 0)).toBe(1);   expect(stealAmount(8, 1)).toBe(1);   expect(stealAmount(8, 2)).toBe(0);
  expect(stealAmount(22, 0)).toBe(2);  expect(stealAmount(22, 5)).toBe(1);  expect(stealAmount(22, 6)).toBe(0);
  expect(stealAmount(1, 0)).toBe(1);   expect(stealAmount(1, 1)).toBe(0);
});
```

Các test còn lại, mỗi test một tên và khẳng định:
- `trộm ô chín`: chủ có ô 0 `cai_trang` gieo lúc 0, seed không sinh sự cố; `steal(owner, visitor, 'u2', 0, 60_000)` → `qty 1`, `visitor.produce.cai_trang === 1`, ô chủ `stolen 1`, `thieves ['u2']`; hai vườn gốc không bị sửa (`deepFreeze`).
- `trộm khi chưa chín` → `wrong_state`; `ô không có cây` → `wrong_state`; `plot 99` → `bad_plot`.
- `trộm lần hai cùng người` → `already_stole`.
- `chạm trần`: `u2`, `u3` trộm xong, `u4` → `nothing_to_steal`.
- `trộm tính trên sản lượng sau sự cố bỏ lỡ`: `dua_hau` với 3 sự cố bỏ lỡ (sản lượng vụ `yieldFor(22, 3) === 12`) → mỗi lần 1, trần 3.
- `chủ hái sau khi bị trộm`: `stolen 2` trên ô `cai_trang` → sự kiện `harvested` có `qty 6, stolen 2`, kho chủ +6, kinh nghiệm vẫn +2.
- `vụ mới xóa dấu vết`: hái, cuốc, gieo lại → `stolen 0`, `thieves []`.
- `giúp`: ô đang lớn có sự cố `dry` đang chờ → `helpTreat(...)` ok, `handled` có `'dry'`, `xp` chủ không đổi; khi chín `missedIncidents` giảm đi 1.
- `giúp sai`: không có sự cố đó → `no_incident`; cây đã chín → `wrong_state`.
- `visitFarmView`: không có khóa `gold`, `seeds`, `produce`; `thieves` của ô là `['u2']` khi xem bằng `u2`, `[]` khi xem bằng `u3`; `level` đúng `levelForXp`.
- `farmSummary`: vườn có 2 ô chín, 1 ô lớn có sự cố → `{ ripe: 2, incidents: 1 }`.
- `grantXp(state, 1)` từ 49 xp → 50 xp và có sự kiện `levelUp` cấp 2.

Để tìm seed có/không có sự cố, viết helper trong test dùng `incidentSchedule(seed)` và dò seed từ 0.

- [ ] **Step 2:** `npx vitest run tests/rules/visit.test.ts` → FAIL (chưa có `src/rules/visit.ts`).
- [ ] **Step 3:** Sửa `data.ts`, `types.ts`, `commands.ts` (đổi `gainXp` nội bộ thành dùng chung với `grantXp`), viết `visit.ts`, xuất qua `index.ts`. `helpTreat` và lệnh `treat` dùng chung một hàm kiểm tra.
- [ ] **Step 4:** Xóa `src/storage`, `tests/storage`; sửa các kiểm thử cũ tạo `planting` cho đủ `stolen`, `thieves` và `version: 2`.
- [ ] **Step 5:** `npm test` → tất cả PASS. `npx tsc --noEmit` → không lỗi.
- [ ] **Step 6:** Commit `Add visit rules: help and steal`.

---

### Task 2: Máy chủ — khung, kho dữ liệu trong bộ nhớ, tài khoản

**Files:**
- Create: `src/shared/api.ts`, `src/server/store.ts`, `src/server/memoryStore.ts`, `src/server/auth.ts`, `src/server/http.ts`, `src/server/app.ts`, `src/server/routes/account.ts`, `tests/server/helpers.ts`, `tests/server/account.test.ts`, `tests/server/storeContract.ts`, `tests/server/memoryStore.test.ts`
- Modify: `package.json` (thêm devDependency `@types/node`), `tsconfig.json` (`types: ["vite/client", "node"]`, `include` thêm `api`, `tests-integration`)

**Interfaces — Produces:**

```ts
// store.ts — mọi hàm trả Promise
export interface UserRow {
  id: string; username: string; passwordHash: string; createdAt: number;
  failedLogins: number; lockedUntil: number;
  helpXpDay: string; helpXpCount: number;      // ngày dạng 'YYYY-MM-DD' giờ VN
  boardSeenAt: number; logSeenAt: number; lastMessageAt: number;
}
export interface FarmRow { userId: string; state: FarmState; rev: number; lastCmdId: string | null }
export interface MessageRow { id: string; farmOwnerId: string; authorId: string; text: string; at: number }
export interface LogRow { id: string; farmOwnerId: string; actorId: string; kind: 'help' | 'steal';
  plot: number; cropId: CropId; qty: number; incident: IncidentKind | null; at: number }
export type Relation = { status: 'pending' | 'friends'; requesterId: string } | null;
export interface VisitCommit {
  owner: { id: string; state: FarmState; rev: number };
  visitor?: { id: string; state: FarmState; rev: number };
  helpXp?: { userId: string; day: string; count: number };
  log: Omit<LogRow, 'id'>;
}
export interface Store {
  createUser(username: string, passwordHash: string, farm: FarmState, now: number): Promise<UserRow | null>; // null: trùng tên
  getUserById(id: string): Promise<UserRow | null>;
  getUsersByIds(ids: string[]): Promise<UserRow[]>;
  getUserByUsername(username: string): Promise<UserRow | null>;
  updateUser(id: string, patch: Partial<Omit<UserRow, 'id' | 'username'>>): Promise<void>;
  searchUsers(prefix: string, limit: number): Promise<UserRow[]>;
  createSession(tokenHash: string, userId: string, expiresAt: number): Promise<void>;
  getSession(tokenHash: string): Promise<{ userId: string; expiresAt: number } | null>;
  touchSession(tokenHash: string, expiresAt: number): Promise<void>;
  deleteSession(tokenHash: string): Promise<void>;
  getFarm(userId: string): Promise<FarmRow | null>;
  getFarms(userIds: string[]): Promise<FarmRow[]>;
  /** Ghi nếu rev còn đúng `expectedRev`; rev tăng 1. false nếu đã lệch. */
  saveFarm(userId: string, state: FarmState, expectedRev: number, lastCmdId: string | null): Promise<boolean>;
  /** Ghi mọi thứ trong một giao dịch; false nếu rev của bất kỳ vườn nào đã lệch. Cắt nhật ký còn 100 dòng. */
  commitVisit(c: VisitCommit): Promise<boolean>;
  getRelation(a: string, b: string): Promise<Relation>;
  putRequest(fromId: string, toId: string, now: number): Promise<void>;
  acceptRequest(a: string, b: string): Promise<void>;
  removeRelation(a: string, b: string): Promise<void>;
  listFriendIds(userId: string): Promise<string[]>;
  listIncomingIds(userId: string): Promise<string[]>;
  listOutgoingIds(userId: string): Promise<string[]>;
  /** Thêm rồi cắt bảng còn 200 lời mới nhất. */
  addMessage(farmOwnerId: string, authorId: string, text: string, now: number): Promise<MessageRow>;
  listMessages(farmOwnerId: string, limit: number): Promise<MessageRow[]>;  // mới nhất trước
  getMessage(id: string): Promise<MessageRow | null>;
  deleteMessage(id: string): Promise<void>;
  countMessagesSince(farmOwnerId: string, since: number, exceptAuthorId: string): Promise<number>;
  listLog(farmOwnerId: string, limit: number): Promise<LogRow[]>;            // mới nhất trước
  countLogSince(farmOwnerId: string, since: number): Promise<{ help: number; steal: number }>;
}
// memoryStore.ts
export class MemoryStore implements Store { /* + */ failNextSave = 0; }  // số lần saveFarm/commitVisit kế tiếp trả false, để thử xung đột
// auth.ts
export function hashPassword(password: string): Promise<string>;                 // 'scrypt$<salt b64>$<hash b64>'
export function verifyPassword(password: string, stored: string): Promise<boolean>; // so sánh thời gian hằng
export function hashToken(token: string): string;                                // sha256 hex
export function normalizeUsername(raw: unknown): string | null;
export function isValidPassword(raw: unknown): raw is string;
export const SESSION_COOKIE = 'vn_session'; export const SESSION_MS = 30 * 24 * 3600_000;
export function vnDay(now: number): string;                                      // 'YYYY-MM-DD' theo UTC+7
// app.ts
export interface AppDeps { store: Store; now: () => number; randomSeed: () => number;
  randomToken: () => string; secureCookies: boolean }
export function createApp(deps: AppDeps): (req: Request) => Promise<Response>;
// http.ts — dùng cho mọi nhóm đường dẫn
export interface Ctx { deps: AppDeps; req: Request; url: URL; now: number; user: UserRow | null; tokenHash: string | null }
export class HttpError extends Error { constructor(public status: number, public code: string) }
export function json(ctx: Ctx, body: object, init?: { status?: number; headers?: HeadersInit }): Response; // tự thêm `now`
export function readJson(ctx: Ctx): Promise<Record<string, unknown>>;  // sai Content-Type hoặc không phải object JSON → HttpError(400,'bad_request')
export function requireUser(ctx: Ctx): UserRow;                        // không có → HttpError(401,'unauthenticated')
export type Route = { method: 'GET' | 'POST'; pattern: string; handler: (ctx: Ctx, params: Record<string, string>) => Promise<Response> };
// routes/*.ts mỗi file: export const xxxRoutes: Route[]
// tests/server/helpers.ts
export function makeTestApp(): { app; store: MemoryStore; clock: { now: number } };  // now bắt đầu 1_700_000_000_000; randomSeed trả 12345
export interface TestClient { get(path: string): Promise<{ status: number; body: any }>;
  post(path: string, body?: unknown): Promise<{ status: number; body: any }>; userId: string }
export function client(t: ReturnType<typeof makeTestApp>): TestClient;               // giữ cookie giữa các lần gọi
export function signup(t, username: string, displayName?: string): Promise<TestClient>; // mật khẩu 'matkhau123'
```

`createApp` bắt mọi lỗi: `HttpError` → mã và `{ error, now }`; lỗi khác → 500 `{ error: 'server_error', now }`. Đường dẫn không có → 404 `not_found`. Phiên: đọc cookie, tra `hashToken`, hết hạn thì coi như chưa đăng nhập; nếu còn dưới 29 ngày thì `touchSession` thêm 30 ngày. Cookie: `HttpOnly; SameSite=Lax; Path=/; Max-Age=2592000`, thêm `Secure` khi `secureCookies`.

Đường dẫn của task này (kiểu trong `src/shared/api.ts`):

| Đường dẫn | Thân | Trả về |
|---|---|---|
| `POST /api/register` | `{ username, password, displayName }` | 200 `MeResponse`; 400 `bad_username` / `bad_password` / `bad_name`; 409 `username_taken` |
| `POST /api/login` | `{ username, password }` | 200 `MeResponse`; 401 `bad_credentials`; 429 `locked` |
| `POST /api/logout` | — | 200 `{}` và xóa cookie |
| `GET /api/me` | — | 200 `MeResponse`; 401 `unauthenticated` |

```ts
export interface Notices { requests: number; messages: number; helps: number; steals: number }
export interface MeResponse { now: number; user: { id: string; username: string }; farm: FarmState; rev: number; notices: Notices }
```

Ở task này `notices` toàn số 0 (Task 6 tính thật). `displayName` qua `normalizeName` của `rules`; vườn mới là `newFarm(displayName)`. Tên đăng nhập không tồn tại và sai mật khẩu trả cùng `bad_credentials`.

- [ ] **Step 1: Viết kiểm thử thất bại.** `tests/server/storeContract.ts` xuất `runStoreContract(name: string, make: () => Promise<Store>)` gồm các test: tạo người trùng tên trả `null`; `saveFarm` sai `expectedRev` trả `false` và không đổi vườn, đúng thì `rev` tăng 1 và `lastCmdId` được ghi; `commitVisit` với rev vườn khách lệch trả `false` và **vườn chủ cũng không đổi**, không có dòng nhật ký; `commitVisit` đúng thì cả hai vườn đổi, có một dòng nhật ký, `helpXp` được ghi vào người dùng; yêu cầu kết bạn → `getRelation` `pending` đúng `requesterId` từ cả hai chiều → `acceptRequest` → hai bên thấy nhau trong `listFriendIds`; `removeRelation` xóa cả hai chiều; `addMessage` 205 lần thì `listMessages(owner, 500)` còn 200 và mới nhất đứng đầu; nhật ký sau 105 lần `commitVisit` còn 100; `countMessagesSince` bỏ lời của `exceptAuthorId`; `searchUsers('la', 10)` trả các tên bắt đầu bằng `la`, không quá 10; phiên tạo, đọc, gia hạn, xóa. `tests/server/memoryStore.test.ts` gọi `runStoreContract('memory', async () => new MemoryStore())`.

`tests/server/account.test.ts`:
- `đăng ký`: 200, `body.farm.playerName === 'Lan'`, `body.farm.gold === 500`, `body.rev === 0`, có `body.now`; `GET /api/me` sau đó 200 cùng `user.id`.
- `tên đăng nhập`: `'La'` (2 ký tự), `'lan anh'`, `'lân'`, `'a'.repeat(21)` → 400 `bad_username`; `'LAN_92'` được nhận và lưu thành `lan_92`.
- `mật khẩu`: 7 ký tự và 73 ký tự → 400 `bad_password`. `displayName` rỗng hoặc 17 ký tự → 400 `bad_name`.
- `trùng tên` → 409 `username_taken` (kể cả khác hoa thường).
- `đăng nhập sai` → 401 `bad_credentials`; tên không tồn tại → cùng mã.
- `khóa`: sai 5 lần → lần thứ 6 **đúng mật khẩu** vẫn 429 `locked`; tăng `clock.now` thêm 300 001 ms → đăng nhập được.
- `đăng xuất`: sau đó `GET /api/me` → 401.
- `phiên hết hạn`: tăng `clock.now` thêm 31 ngày → 401.
- `mật khẩu không lưu thô`: `store` không chứa chuỗi `'matkhau123'` ở bất kỳ trường nào của người dùng; `verifyPassword` đúng/sai.
- `không có đường dẫn` → 404 `not_found`; `POST /api/login` với thân không phải JSON → 400 `bad_request`.
- `vnDay(Date.UTC(2026, 11, 30, 16, 59, 59))` là `'2026-12-30'`; `vnDay(Date.UTC(2026, 11, 30, 17, 0, 0))` là `'2026-12-31'`.

- [ ] **Step 2:** `npx vitest run tests/server` → FAIL.
- [ ] **Step 3:** `npm i -D @types/node`; viết các file ở trên. Bộ phân đường trong `http.ts` so `pattern` dạng `/api/farms/:userId/help`.
- [ ] **Step 4:** `npm test` và `npx tsc --noEmit` → PASS.
- [ ] **Step 5:** Commit `Add API server core, memory store and accounts`.

---

### Task 3: Máy chủ — lệnh lên vườn của mình và hỏi định kỳ

**Files:**
- Create: `src/server/validate.ts`, `src/server/routes/farm.ts`, `tests/server/farm.test.ts`
- Modify: `src/server/app.ts`, `src/shared/api.ts`

**Interfaces:**
- Consumes: `Ctx`, `Route`, `readJson`, `requireUser`, `Store.getFarm/saveFarm`, `applyCommand`.
- Produces:

```ts
// validate.ts
export function parseCommand(raw: unknown): Command | null;  // đúng một trong 9 loại, đủ trường, đúng kiểu; không thì null
// shared/api.ts
export interface CommandRequest { id: string; cmd: Command }
export type CommandResponse =
  | { now: number; ok: true; farm: FarmState; rev: number; events: GameEvent[] }
  | { now: number; ok: false; reason: RejectReason; farm: FarmState; rev: number };
export interface PollResponse { now: number; farm: FarmState; rev: number; notices: Notices }
// routes/farm.ts
export const farmRoutes: Route[];
```

| Đường dẫn | Hành vi |
|---|---|
| `POST /api/farm/command` | `id` là chuỗi 8–64 ký tự, `cmd` qua `parseCommand`; sai → 400 `bad_request`. Nếu `id === farm.lastCmdId` → trả `ok: true`, vườn hiện tại, `events: []`, **không áp lại**. Lệnh `sow`: thay `seed` bằng `deps.randomSeed()`. Áp bằng `applyCommand(state, cmd, now)`; bị từ chối → 200 `ok: false` kèm vườn hiện tại. Thành công → `saveFarm(..., rev, id)`; trả `false` thì nạp lại và thử lại, tối đa 3 lần, rồi 503 `busy`. |
| `GET /api/poll` | Vườn hiện tại, `rev`, `notices` (số 0 cho tới Task 6). |

- [ ] **Step 1: Viết kiểm thử thất bại** `tests/server/farm.test.ts`:
- `cuốc đất`: `{ id: 'cmd-00001', cmd: { type: 'till', plot: 0 } }` → `ok: true`, `farm.plots[0].kind === 'tilled'`, `rev === 1`; `GET /api/me` thấy cùng vườn.
- `chưa đăng nhập` → 401.
- `bị luật từ chối`: cuốc ô 0 hai lần (hai `id` khác nhau) → lần hai `ok: false`, `reason: 'wrong_state'`, `rev` vẫn 1.
- `gửi lại cùng id`: mua 5 hạt `cai_trang` với `id: 'cmd-buy-01'` hai lần → vàng `450` sau cả hai lần, `seeds.cai_trang === 5`, `rev === 1`.
- `seed của trình duyệt bị bỏ`: mua hạt, cuốc, gieo với `seed: 1` → `farm.plots[0].planting.seed === 12345`.
- `giờ máy chủ`: gieo lúc `clock.now = T` → `plantedAt === T` dù thân yêu cầu có thêm trường `now` khác.
- `thân sai dạng`, mỗi trường hợp → 400 `bad_request` và `rev` không đổi: `cmd: { type: 'hack' }`; `cmd: { type: 'till', plot: '0' }`; `cmd: { type: 'till' }`; `cmd: null`; thiếu `id`; `id: 'x'`; `cmd: { type: 'buySeeds', cropId: 'cai_trang', qty: '5' }`.
- `số vô lý đi qua luật`: `{ type: 'till', plot: 1e9 }` → `ok: false`, `reason: 'bad_plot'`; `{ type: 'buySeeds', cropId: 'cai_trang', qty: -1 }` → `bad_quantity`.
- `xung đột rồi thử lại`: `store.failNextSave = 2` → lệnh vẫn `ok: true`, `rev === 1`. `store.failNextSave = 3` → 503 `busy`, vườn không đổi.
- `poll`: trả `farm`, `rev`, `notices` bốn số 0, `now === clock.now`.

- [ ] **Step 2:** `npx vitest run tests/server/farm.test.ts` → FAIL.
- [ ] **Step 3:** Viết `validate.ts`, `routes/farm.ts`; nối vào `createApp`.
- [ ] **Step 4:** `npm test`, `npx tsc --noEmit` → PASS.
- [ ] **Step 5:** Commit `Add farm command and poll endpoints`.

---

### Task 4: Máy chủ — tìm bạn và kết bạn

**Files:**
- Create: `src/server/routes/friends.ts`, `tests/server/friends.test.ts`
- Modify: `src/server/app.ts`, `src/shared/api.ts`

**Interfaces — Produces:**

```ts
export interface UserInfo { id: string; username: string; displayName: string; level: number }
export interface FriendInfo extends UserInfo { ripe: number; incidents: number }
export interface FriendsResponse { now: number; friends: FriendInfo[]; incoming: UserInfo[]; outgoing: UserInfo[] }
export interface SearchResponse { now: number; users: (UserInfo & { relation: 'none' | 'friends' | 'incoming' | 'outgoing' })[] }
export const MAX_FRIENDS = 50; export const MAX_OUTGOING = 20;   // trong src/server/routes/friends.ts
export function areFriends(store: Store, a: string, b: string): Promise<boolean>;  // Task 5, 6 dùng
```

| Đường dẫn | Hành vi |
|---|---|
| `GET /api/users/search?q=` | `q` chữ thường, dưới 3 ký tự → 400 `too_short`. Tối đa 10, không gồm chính mình. |
| `GET /api/friends` | `friends` sắp theo `ripe` giảm dần rồi `displayName`; `ripe`, `incidents`, `level` từ `farmSummary(state, now)`. |
| `POST /api/friends/request` `{ username }` | 404 `not_found`; 400 `self`; 409 `already_friends`; 409 `already_requested`; 409 `friend_limit` (mình hoặc bên kia đã đủ 50); 409 `request_limit` (đã 20 lời mời đi). Bên kia đã mời mình trước → thành bạn luôn, trả `{ status: 'friends' }`; không thì `{ status: 'pending' }`. |
| `POST /api/friends/accept` `{ userId }` | Chỉ khi có lời mời đang chờ **do bên kia gửi**; không thì 404 `not_found`. 409 `friend_limit` nếu một trong hai đã đủ. |
| `POST /api/friends/decline` `{ userId }` | Xóa lời mời bên kia gửi; không có → 404. |
| `POST /api/friends/remove` `{ userId }` | Hủy kết bạn hoặc rút lời mời mình đã gửi; không có quan hệ → 404. |

- [ ] **Step 1: Viết kiểm thử thất bại** `tests/server/friends.test.ts` (ba người `lan`, `minh`, `hoa` qua `signup`):
- `tìm`: `minh` tìm `la` → 400 `too_short`; tìm `lan` → một kết quả `username 'lan'`, `relation 'none'`, `level 1`; `lan` tìm `lan` → rỗng.
- `mời rồi đồng ý`: `lan` mời `minh` → `pending`; `GET /api/friends` của `minh` có `incoming[0].username === 'lan'`, của `lan` có `outgoing[0].username === 'minh'`; `minh` accept → cả hai có nhau trong `friends`, `incoming`/`outgoing` rỗng.
- `mời hai chiều`: `lan` mời `minh`, `minh` mời `lan` → `{ status: 'friends' }`.
- `mời lặp` → 409 `already_requested`; mời bạn → 409 `already_friends`; mời chính mình → 400 `self`; mời tên không có → 404.
- `người gửi không tự đồng ý được`: `lan` mời `minh`, `lan` gọi accept với id của `minh` → 404.
- `từ chối`: `minh` decline → `lan` không còn `outgoing`, không ai là bạn; `lan` mời lại được.
- `hủy kết bạn`: `lan` remove `minh` → cả hai `friends` rỗng.
- `rút lời mời`: `lan` mời rồi remove → `minh` không còn `incoming`.
- `trần bạn`: ghi thẳng 50 quan hệ bạn cho `lan` qua `store`, `hoa` mời `lan` → 409 `friend_limit`.
- `trần lời mời đi`: `lan` có 20 lời mời đi (ghi qua `store`), lời thứ 21 → 409 `request_limit`.
- `danh sách bạn có số liệu`: đặt vườn `minh` trong `store` có 2 ô chín và 1 ô lớn có sự cố → `lan` thấy `ripe 2`, `incidents 1`; người có `ripe` cao hơn đứng trước.

- [ ] **Step 2:** chạy → FAIL. **Step 3:** viết `routes/friends.ts`, nối vào app. **Step 4:** `npm test`, `npx tsc --noEmit` → PASS.
- [ ] **Step 5:** Commit `Add friend search, requests and friend list`.

---

### Task 5: Máy chủ — sang thăm, giúp, trộm

**Files:**
- Create: `src/server/routes/visit.ts`, `tests/server/visit.test.ts`
- Modify: `src/server/app.ts`, `src/shared/api.ts`

**Interfaces:**
- Consumes: `areFriends`, `helpTreat`, `steal`, `grantXp`, `visitFarmView`, `vnDay`, `HELP_XP_PER_DAY`, `Store.commitVisit`.
- Produces:

```ts
export interface VisitResponse { now: number; owner: { id: string; username: string }; farm: VisitFarm }
export type HelpResponse =
  | { now: number; ok: true; farm: VisitFarm; xpGranted: boolean; me: { farm: FarmState; rev: number }; events: GameEvent[] }
  | { now: number; ok: false; reason: RejectReason; farm: VisitFarm };
export type StealResponse =
  | { now: number; ok: true; farm: VisitFarm; cropId: CropId; qty: number; me: { farm: FarmState; rev: number } }
  | { now: number; ok: false; reason: RejectReason; farm: VisitFarm };
```

| Đường dẫn | Hành vi |
|---|---|
| `GET /api/farms/:userId` | Không phải bạn (kể cả chính mình, id không tồn tại) → 403 `not_friend`. |
| `POST /api/farms/:userId/help` `{ plot, kind }` | `plot` không phải số nguyên hoặc `kind` không thuộc `dry/pest/weed` → 400 `bad_request`. `helpTreat` trên vườn chủ. Nếu `helpXpDay !== vnDay(now)` thì coi số đã nhận là 0; còn dưới 30 → `grantXp(visitor, 1)`, `xpGranted: true`, ghi `helpXp`; đủ 30 → vườn khách không đổi, `xpGranted: false`. Ghi nhật ký `kind 'help'`, `incident`, `cropId`, `qty 0`. |
| `POST /api/farms/:userId/steal` `{ plot }` | `steal(owner, visitor, visitorId, plot, now)`; ghi nhật ký `kind 'steal'`, `qty`. |

Cả hai ghi bằng một lần `commitVisit`; trả `false` thì nạp lại cả hai vườn, tính lại và thử lại, tối đa 3 lần, rồi 503 `busy`. Bị luật từ chối → 200 `ok: false` kèm vườn mới nhất của chủ.

- [ ] **Step 1: Viết kiểm thử thất bại** `tests/server/visit.test.ts` (helper `befriend(a, b)`; helper đặt vườn chủ qua `store.saveFarm` với ô đã gieo; dùng seed dò được như Task 1):
- `người lạ` → `GET`, `help`, `steal` đều 403 `not_friend`; xem vườn chính mình → 403.
- `xem vườn bạn`: `farm` không có `gold`, `seeds`, `produce`; `farm.playerName` đúng; `owner.username` đúng.
- `giúp`: ô đang lớn có sự cố `dry` → `ok: true`, `xpGranted: true`, `me.farm.xp === 1`; vườn chủ trong `store` có `handled` chứa `'dry'` và `xp` chủ không đổi; nhật ký chủ có một dòng `kind 'help'`, `actorId` là khách, `incident 'dry'`.
- `trần kinh nghiệm giúp`: đặt `helpXpCount 30`, `helpXpDay vnDay(now)` cho khách → giúp vẫn `ok: true`, `xpGranted: false`, `me.farm.xp` không đổi. Tăng `clock.now` thêm 24 giờ → `xpGranted: true`, `helpXpCount === 1`.
- `giúp sai` → `ok: false`, `reason: 'no_incident'`; `kind: 'fire'` → 400.
- `trộm`: ô `cai_trang` chín → `ok: true`, `qty 1`, `cropId 'cai_trang'`, `me.farm.produce.cai_trang === 1`; `farm.plots[0].planting.stolen === 1`; `farm.plots[0].planting.thieves` đúng bằng `[id của khách]`; nhật ký có dòng `steal` `qty 1`.
- `trộm lần hai` → `ok: false`, `already_stole`. `chưa chín` → `wrong_state`.
- `không lộ danh sách người trộm`: `minh` trộm, `hoa` xem vườn → `thieves` là `[]` nhưng `stolen 1`.
- `chạm trần`: `minh`, `hoa` trộm; người thứ ba → `nothing_to_steal`; chủ hái qua `/api/farm/command` → sự kiện `harvested` `qty 6`, `stolen 2`.
- `xung đột`: `store.failNextSave = 1` rồi trộm → `ok: true`, `stolen === 1` (không thành 2), kho khách đúng 1 quả. `store.failNextSave = 3` → 503 `busy`, không vườn nào đổi, không có dòng nhật ký.
- `bị hủy kết bạn giữa chừng`: `lan` remove `minh`, `minh` gọi `steal` → 403 `not_friend`.

- [ ] **Step 2:** chạy → FAIL. **Step 3:** viết `routes/visit.ts`. **Step 4:** `npm test`, `npx tsc --noEmit` → PASS.
- [ ] **Step 5:** Commit `Add farm visits with help and steal`.

---

### Task 6: Máy chủ — bảng tin, nhật ký, thông báo

**Files:**
- Create: `src/server/routes/board.ts`, `tests/server/board.test.ts`
- Modify: `src/server/routes/account.ts`, `src/server/routes/farm.ts` (tính `notices` thật), `src/server/app.ts`, `src/shared/api.ts`

**Interfaces — Produces:**

```ts
export interface BoardMessage { id: string; authorId: string; authorName: string; text: string; at: number; canDelete: boolean }
export interface BoardResponse { now: number; messages: BoardMessage[] }
export interface LogEntry { id: string; actorName: string; kind: 'help' | 'steal'; plot: number; cropId: CropId;
  qty: number; incident: IncidentKind | null; at: number }
export interface LogResponse { now: number; entries: LogEntry[] }
export function normalizeMessage(raw: unknown): string | null;       // src/server/validate.ts
export function computeNotices(store: Store, user: UserRow): Promise<Notices>;  // src/server/routes/board.ts
```

`normalizeMessage`: phải là chuỗi; cắt khoảng trắng đầu cuối; có `\n` hoặc `\r` → `null`; độ dài tính bằng số ký tự (`[...text].length`) phải 1–200.

| Đường dẫn | Hành vi |
|---|---|
| `GET /api/farms/:userId/board` | Chủ vườn hoặc bạn của chủ; không thì 403 `not_friend`. 50 lời mới nhất, mới nhất trước. `authorName` là tên hiển thị hiện tại của người viết. `canDelete` khi người xem là chủ vườn hoặc người viết. |
| `POST /api/farms/:userId/board` `{ text }` | Cùng quyền. Sai → 400 `bad_message`. `now - lastMessageAt < 10_000` → 429 `too_fast`. Ghi `lastMessageAt`. Trả `BoardResponse` mới. |
| `POST /api/board/delete` `{ id }` | Chủ vườn hoặc người viết; không thì 403 `forbidden`; không có → 404. |
| `GET /api/log` | 100 dòng mới nhất của vườn mình. |
| `POST /api/seen` `{ what: 'board' \| 'log' }` | Ghi `boardSeenAt` hoặc `logSeenAt = now`; giá trị khác → 400. |

`notices`: `requests` = số lời mời đến; `messages` = `countMessagesSince(me, boardSeenAt, me)`; `helps`, `steals` = `countLogSince(me, logSeenAt)`. Dùng trong `MeResponse` và `PollResponse`. `boardSeenAt` và `logSeenAt` của tài khoản mới bằng thời điểm đăng ký.

- [ ] **Step 1: Viết kiểm thử thất bại** `tests/server/board.test.ts`:
- `bạn viết, chủ đọc`: `minh` viết `'Tưới giúp rồi nhé'` lên bảng `lan` → `lan` đọc thấy `text` đó, `authorName 'Minh'`, `canDelete true`.
- `người lạ` đọc và viết → 403 `not_friend`. Chủ viết lên bảng mình → 200.
- `HTML giữ nguyên văn`: gửi `'<img src=x onerror=alert(1)> <b>hi</b>'` → đọc lại đúng chuỗi đó, không bị đổi.
- `lời nhắn sai` → 400 `bad_message`: `''`, `'   '`, `'a\nb'`, `'x'.repeat(201)`, `123`. `'x'.repeat(200)` và `'ơ'.repeat(200)` được nhận.
- `quá nhanh`: hai lời cách nhau 9 999 ms → lần hai 429 `too_fast`; cách 10 000 ms → 200.
- `tên hiển thị lấy lúc xem`: `minh` đổi tên qua lệnh `rename` thành `'Minh Béo'` → bảng `lan` hiện `authorName 'Minh Béo'`.
- `quyền xóa`: `hoa` (bạn của `lan`) không xóa được lời của `minh` → 403 `forbidden`; `minh` xóa được lời mình; `lan` xóa được lời của `hoa`; `canDelete` của `hoa` trên lời của `minh` là `false`.
- `chỉ hiện 50`: 60 lời (tăng `clock.now` 10 giây mỗi lần) → `messages.length === 50`, lời đầu là lời mới nhất.
- `nhật ký`: sau một lần giúp và một lần trộm (Task 5) → `GET /api/log` của chủ có 2 dòng, mới nhất trước, `actorName` đúng; khách gọi `/api/log` chỉ thấy nhật ký vườn mình (rỗng).
- `thông báo`: `minh` mời, viết 2 lời, giúp 1, trộm 1 → `GET /api/poll` của `lan`: `{ requests: 1, messages: 2, helps: 1, steals: 1 }`. `lan` tự viết một lời → `messages` vẫn 2. `POST /api/seen { what: 'board' }` → `messages 0`, `helps 1`. `{ what: 'log' }` → `helps 0`, `steals 0`. `{ what: 'x' }` → 400.

- [ ] **Step 2:** chạy → FAIL. **Step 3:** viết `routes/board.ts`, `normalizeMessage`, nối `computeNotices` vào `me` và `poll`. **Step 4:** `npm test`, `npx tsc --noEmit` → PASS.
- [ ] **Step 5:** Commit `Add message board, farm log and notices`.

---

### Task 7: Chạy API trên máy cùng `npm run dev`

**Files:**
- Create: `src/server/nodeAdapter.ts`, `src/server/createStore.ts`, `.env.example`, `.env.local` (không commit), `tests/server/nodeAdapter.test.ts`
- Modify: `vite.config.ts`, `.gitignore`

**Interfaces — Produces:**

```ts
// nodeAdapter.ts
export function toNodeHandler(app: (req: Request) => Promise<Response>):
  (req: IncomingMessage, res: ServerResponse) => Promise<void>;   // giữ nguyên method, đường dẫn, header, thân, mọi Set-Cookie
// createStore.ts
export function createStore(env: Record<string, string | undefined>): Store;
export function createAppFromEnv(env: Record<string, string | undefined>): (req: Request) => Promise<Response>;
```

`createStore`: `VUON_NHA_STORE=memory` → `MemoryStore`; ngược lại nếu có `SUPABASE_URL` và `SUPABASE_SECRET_KEY` → `SupabaseStore` (Task 13; cho tới lúc đó ném lỗi `'SupabaseStore chưa có'`); không có gì → `MemoryStore` kèm một dòng cảnh báo ra console. `createAppFromEnv` dùng `Date.now`, `crypto.randomInt(2 ** 32)`, `crypto.randomBytes(32).toString('base64url')`, `secureCookies = env.VERCEL === '1'`.

- [ ] **Step 1:** Thêm `.env`, `.env.local`, `.env.*.local`, `.vercel` vào `.gitignore`. Tạo `.env.example`:

```
# Để trống cả hai thì API chạy với dữ liệu trong bộ nhớ (mất khi tắt).
SUPABASE_URL=
SUPABASE_SECRET_KEY=
# Đặt "memory" để ép dùng bộ nhớ dù đã có Supabase.
VUON_NHA_STORE=
```

Tạo `.env.local` với `SUPABASE_URL` và `SUPABASE_SECRET_KEY` người dùng đã đưa trong hội thoại, và `VUON_NHA_STORE=memory` (bỏ dòng này ở Task 13). Chạy `git status --short` → `.env.local` **không** xuất hiện.
- [ ] **Step 2: Viết kiểm thử thất bại** `tests/server/nodeAdapter.test.ts`: dựng `http.createServer(toNodeHandler(app))` trên cổng 0 với app của `makeTestApp()`; `fetch` thật: `POST /api/register` → 200 và có header `set-cookie` chứa `vn_session=`; gửi lại cookie tới `GET /api/me` → 200; `GET /api/nope` → 404 JSON.
- [ ] **Step 3:** chạy → FAIL. Viết `nodeAdapter.ts`, `createStore.ts`.
- [ ] **Step 4:** Trong `vite.config.ts` thêm plugin `vuonNhaApi()` dùng `configureServer` và `configurePreviewServer`: mọi yêu cầu có đường dẫn bắt đầu bằng `/api/` đi vào `toNodeHandler(createAppFromEnv({ ...process.env, ...loadEnv(mode, process.cwd(), '') }))`. App tạo một lần cho mỗi lần chạy máy chủ. `test.include` thêm không gì; cấu hình test giữ nguyên.
- [ ] **Step 5:** Kiểm tra: `npm test` PASS. Chạy `npm run dev`, rồi

```bash
curl -s -c c.txt -H "Content-Type: application/json" -d '{"username":"thu_01","password":"matkhau123","displayName":"Thử"}' http://localhost:5173/api/register
curl -s -b c.txt http://localhost:5173/api/me
```

Lệnh thứ hai in JSON có `"username":"thu_01"`. Xóa `c.txt`. `npm run build` vẫn thành công và `dist/` không chứa chuỗi `sb_secret`.
- [ ] **Step 6:** Commit `Serve the API from the Vite dev server` (không gồm `.env.local`).

---

### Task 8: Trình duyệt — gọi API, đồng hồ máy chủ, hàng đợi lệnh, Session mới

**Files:**
- Create: `src/net/api.ts`, `src/net/clock.ts`, `src/net/commandQueue.ts`, `tests/net/api.test.ts`, `tests/net/clock.test.ts`, `tests/net/commandQueue.test.ts`
- Modify: `src/game/session.ts`, `tests/game/session.test.ts`

**Interfaces — Produces:**

```ts
// api.ts
export class ApiError extends Error { constructor(public status: number, public code: string) }
export class NetworkError extends Error {}
export class Api {
  constructor(fetchFn: typeof fetch, onServerNow: (now: number) => void);
  get<T>(path: string): Promise<T>;                 // credentials: 'same-origin'
  post<T>(path: string, body?: unknown): Promise<T>; // Content-Type: application/json
}
// clock.ts
export class ServerClock { constructor(local: () => number); sync(serverNow: number): void; now(): number }
// commandQueue.ts
export interface QueueHandlers {
  onSynced(farm: FarmState, rev: number): void;   // hàng đợi vừa rỗng và lệnh cuối được nhận
  onRejected(farm: FarmState, rev: number): void; // máy chủ từ chối: đã bỏ mọi lệnh còn chờ
  onOffline(): void;                              // hết lượt thử lại; hàng đợi dừng, lệnh vẫn giữ
  onUnauthenticated(): void;
}
export class CommandQueue {
  constructor(api: Pick<Api, 'post'>, handlers: QueueHandlers, opts?: { retryDelaysMs?: number[]; newId?: () => string;
    sleep?: (ms: number) => Promise<void> });       // mặc định thử lại sau 1000, 2000, 4000 ms
  enqueue(cmd: Command): void;
  get idle(): boolean;                              // không có lệnh đang gửi hay đang chờ
  resume(): void;                                   // sau onOffline: gửi tiếp từ lệnh đang dở, **cùng id**
}
// session.ts
export type SessionEvent = { type: 'changed' } | { type: 'rejected'; reason: RejectReason }
  | { type: 'game'; event: GameEvent } | { type: 'resynced' };
export class Session {
  constructor(initial: FarmState, clock: () => number, randomSeed: () => number,
    sender: { enqueue(cmd: Command): void; readonly idle: boolean });
  get state(): FarmState; now(): number; nextSeed(): number;
  dispatch(cmd: Command): boolean;          // áp ngay bằng applyCommand; được nhận thì enqueue
  /** Lấy vườn máy chủ. Chỉ thay khi sender.idle hoặc `force`. Phát 'changed'; phát thêm 'resynced' khi `force`. */
  adopt(farm: FarmState, force?: boolean): void;
  on(listener: (e: SessionEvent) => void): () => void;
}
```

`Api`: trả lời có `now` kiểu số thì gọi `onServerNow`. Mã không phải 2xx → `ApiError(status, body.error ?? 'server_error')`. `fetch` ném lỗi → `NetworkError`. `CommandQueue` gửi từng lệnh một tới `/api/farm/command`; `ok: false` → bỏ hàng đợi, `onRejected`; `NetworkError` hoặc `ApiError` 5xx → thử lại cùng `id`; 401 → `onUnauthenticated`; 400 → xử lý như `ok: false` nhưng phải lấy vườn bằng `GET /api/me` (thêm `get` vào kiểu `api` nếu cần).

- [ ] **Step 1: Viết kiểm thử thất bại.**
  - `clock.test.ts`: `local` trả 1000, `sync(5000)` → `now() === 5000`; `local` thành 1500 → `now() === 5500`; chưa `sync` thì `now() === local()`.
  - `api.test.ts` (fetch giả): `get` thành công gọi `onServerNow` với `now`; 403 `{ error: 'not_friend' }` → ném `ApiError` có `status 403`, `code 'not_friend'`; fetch ném → `NetworkError`; `post` gửi header `Content-Type: application/json` và thân JSON.
  - `commandQueue.test.ts` (api giả ghi lại các lần gọi, `sleep` giả trả ngay): ba lệnh `enqueue` liên tiếp → ba lần gọi theo đúng thứ tự, không có hai lần gọi chồng nhau, `onSynced` gọi **một lần** sau lệnh thứ ba; `idle` là `false` trong lúc gửi và `true` sau đó. Lệnh thứ hai `ok: false` → lệnh thứ ba không được gửi, `onRejected` nhận vườn của máy chủ, `idle === true`. Lần gọi đầu ném `NetworkError` rồi thành công → hai lần gọi **cùng `id`**, không gọi `onOffline`. Ném `NetworkError` 4 lần → `onOffline` một lần, `idle === false`; `resume()` → gọi lại cùng `id`. 401 → `onUnauthenticated`.
  - `session.test.ts` (viết lại): lệnh được nhận → `state` đổi ngay, `sender.enqueue` nhận đúng lệnh, phát `changed`; lệnh bị luật từ chối → không `enqueue`, phát `rejected`; `adopt(farm)` khi `idle` → `state === farm`; `adopt(farm)` khi không `idle` → `state` giữ nguyên; `adopt(farm, true)` → thay và phát `resynced`; `nextSeed()` luôn là số nguyên trong `0..2^32-1`.
- [ ] **Step 2:** `npx vitest run tests/net tests/game/session.test.ts` → FAIL.
- [ ] **Step 3:** Viết ba file `src/net`, viết lại `Session`. Sửa `src/main.ts` tạm để còn biên dịch (Task 9 làm thật).
- [ ] **Step 4:** `npm test`, `npx tsc --noEmit` → PASS.
- [ ] **Step 5:** Commit `Add API client, server clock, command queue and online session`.

---

### Task 9: Trình duyệt — đăng nhập và chơi vườn mình qua máy chủ

**Files:**
- Create: `src/game/ui/auth.ts`, `src/game/online.ts`
- Modify: `src/main.ts`, `src/game/ui/dialogs.ts`, `src/game/ui/hud.ts`, `src/game/ui/ui.css`, `src/game/text.ts`, `README.md` (dòng "xóa khóa localStorage" không còn đúng)

**Interfaces:**
- Consumes: `Api`, `ServerClock`, `CommandQueue`, `Session`, `MeResponse`, `PollResponse`.
- Produces:

```ts
// ui/auth.ts — trả về khi đã đăng nhập xong
export function showAuthScreen(root: HTMLElement, api: Api): Promise<MeResponse>;
// online.ts — gom mọi thứ nối mạng cho main.ts và các task sau
export interface Online {
  api: Api; clock: ServerClock; session: Session; me: { id: string; username: string };
  notices(): Notices; onNotices(listener: (n: Notices) => void): () => void;
  pollNow(): Promise<void>; logout(): Promise<void>;
  /** Tạm dừng/tiếp tục việc lấy vườn mình từ poll (Task 11 dùng khi đang thăm). */
  setHomeActive(active: boolean): void;
}
export function startOnline(me: MeResponse, api: Api, clock: ServerClock, ui: OnlineUi): Online;
export interface OnlineUi { showOffline(onRetry: () => void): void; hideOffline(): void; toast(text: string): void; reload(): void }
// text.ts
export const AUTH_ERROR_TEXT: Record<string, string>;   // bad_username, bad_password, bad_name, username_taken, bad_credentials, locked
export const NET_TEXT: { offline: string; retry: string; resynced: string; sessionExpired: string };
```

Hành vi:
- `main.ts`: tạo `Api` + `ServerClock`; `GET /api/me`; 401 → `showAuthScreen`; `NetworkError` → màn hình "Mất kết nối" có nút **Thử lại**. Có `MeResponse` rồi mới tạo `Session`, cảnh Phaser và giao diện như hiện nay. Bỏ `openNamePrompt` lúc đầu (tên nhập khi đăng ký); nút đổi tên giữ nguyên.
- Màn hình đăng nhập: hai thẻ **Đăng nhập** / **Đăng ký**; ô tên đăng nhập, mật khẩu (`type="password"`), và ở thẻ đăng ký thêm tên hiển thị (mặc định "Nông dân", tối đa 16) cùng dòng "Không có cách lấy lại mật khẩu. Quên mật khẩu là mất vườn." Lỗi hiện ngay dưới form bằng `AUTH_ERROR_TEXT`. Nút bị khóa trong lúc chờ.
- `startOnline`: `CommandQueue` nối với `Session` — `onSynced` → `session.adopt(farm)`; `onRejected` → `session.adopt(farm, true)` và `toast(NET_TEXT.resynced)` ("Vườn vừa được cập nhật lại"); `onOffline` → `showOffline(() => queue.resume())`, lớp phủ chặn mọi thao tác; lệnh kế tiếp thành công → `hideOffline`; `onUnauthenticated` → `toast(NET_TEXT.sessionExpired)` rồi `reload()`.
- Hỏi `GET /api/poll` ngay sau khi vào và mỗi 60 000 ms, chỉ khi `document.visibilityState === 'visible'`; khi thẻ hiện lại mà lần hỏi cuối đã quá 60 giây thì hỏi ngay. Kết quả: `session.adopt(farm)` (không ép, và chỉ khi `homeActive`), cập nhật `notices`. Lỗi mạng ở poll thì bỏ qua lần đó.
- HUD thêm nút **Đăng xuất** (trong hộp thoại trợ giúp `[?]` hoặc cạnh nó) gọi `logout()` rồi tải lại trang.
- Mọi hiển thị thời gian và mọi `applyCommand` phía trình duyệt dùng `clock.now()`.

- [ ] **Step 1:** Viết `auth.ts`, `online.ts`, sửa `main.ts`, chữ và CSS.
- [ ] **Step 2:** `npm test`, `npx tsc --noEmit`, `npm run build` → PASS.
- [ ] **Step 3: Chơi thử trong trình duyệt** (`npm run dev`, kho bộ nhớ). Kiểm từng mục:
  1. Mở trang → thấy màn hình đăng nhập, không thấy vườn.
  2. Đăng ký `lan` / `matkhau123` / "Lan" → vào vườn, biển tên "Lan", vàng 500.
  3. Mua hạt cải trắng, cuốc, gieo, chờ 1 phút, hái, bán → như phần 1, không thấy trễ.
  4. Tải lại trang → vẫn đăng nhập, vườn và vàng giữ nguyên.
  5. Mở thẻ thứ hai cùng tài khoản, cuốc một ô ở thẻ hai; ở thẻ một cuốc đúng ô đó → thẻ một hiện "Vườn vừa được cập nhật lại" và khớp với thẻ hai.
  6. Tắt máy chủ dev, bấm cuốc → sau vài giây hiện "Mất kết nối" chặn màn hình; bật lại máy chủ (kho bộ nhớ đã mất nên phiên hết hạn) → về màn hình đăng nhập.
  7. Đăng ký tên đã có → "Tên đăng nhập đã có người dùng"; sai mật khẩu → thông báo lỗi tiếng Việt.
  8. Đăng xuất → về màn hình đăng nhập.
- [ ] **Step 4:** Commit `Add login screen and play the farm through the server`.

---

### Task 10: Trình duyệt — bảng Bạn bè

**Files:**
- Create: `src/game/ui/friends.ts`, `src/game/friendsText.ts`, `tests/game/friendsText.test.ts`
- Modify: `src/game/ui/hud.ts`, `src/game/ui/ui.css`, `src/game/text.ts`, `src/main.ts`

**Interfaces — Produces:**

```ts
// ui/friends.ts
export function openFriends(online: Online, onVisit: (friend: FriendInfo) => void): void;
// friendsText.ts (thuần)
export const FRIEND_ERROR_TEXT: Record<string, string>;  // not_found, self, already_friends, already_requested, friend_limit, request_limit, too_short
export function noticeSummary(n: Notices): string | null;
```

`noticeSummary({ requests: 0, messages: 2, helps: 3, steals: 1 })` là `'Lúc bạn vắng: 2 lời nhắn, 3 lượt giúp, 1 lượt hái trộm'`; phần nào bằng 0 thì bỏ; có `requests` thì thêm `'N lời mời kết bạn'` ở đầu; tất cả bằng 0 → `null`.

Hành vi:
- HUD thêm nút **Bạn bè** trước nút Kho, kèm chấm đỏ ghi `notices.requests` (ẩn khi 0), cập nhật qua `online.onNotices`.
- Hộp thoại ba thẻ theo bản vẽ trong spec: *Bạn bè (n)*, *Lời mời (n)*, *Tìm bạn*. Mở hộp thoại thì gọi `GET /api/friends`.
- Thẻ *Bạn bè*: mỗi dòng tên hiển thị, `@username`, cấp, "chín: N", "sự cố: N", nút **Sang thăm** (gọi `onVisit`, đóng hộp thoại), nút **Hủy kết bạn** (bấm lần đầu đổi thành "Chắc chắn?", bấm lần hai mới gửi). Danh sách rỗng: "Chưa có bạn nào. Sang thẻ Tìm bạn để kết bạn."
- Thẻ *Lời mời*: lời mời đến có **Đồng ý** / **Từ chối**; lời mời đã gửi có **Rút lại**.
- Thẻ *Tìm bạn*: ô nhập + nút **Tìm** (Enter cũng tìm); dưới 3 ký tự hiện `FRIEND_ERROR_TEXT.too_short`; mỗi kết quả có nút theo `relation`: **Kết bạn** / "Đã là bạn" / "Đã gửi lời mời" / **Đồng ý**.
- Sau mỗi thao tác: nạp lại danh sách và gọi `online.pollNow()`. Lỗi hiện bằng `FRIEND_ERROR_TEXT[code]` trong hộp thoại.
- Ở Task 10 `onVisit` trong `main.ts` chỉ `toast('Sắp có')`; Task 11 nối thật.
- Lần poll đầu tiên sau khi vào game: nếu `noticeSummary` khác `null` thì `toast` nó.
- Tên và mọi chữ từ máy chủ đưa vào bằng `textContent`.

- [ ] **Step 1:** Viết kiểm thử `friendsText.test.ts` cho `noticeSummary` (4 trường hợp: ví dụ trên; chỉ `requests: 1` → `'Lúc bạn vắng: 1 lời mời kết bạn'`; toàn 0 → `null`; đủ cả bốn theo thứ tự lời mời, lời nhắn, lượt giúp, lượt hái trộm) và kiểm `FRIEND_ERROR_TEXT` có đủ 7 khóa. Chạy → FAIL.
- [ ] **Step 2:** Viết `friendsText.ts`, `friends.ts`, sửa HUD. `npm test`, `npx tsc --noEmit` → PASS.
- [ ] **Step 3: Chơi thử** với hai cửa sổ (một cửa sổ thường, một cửa sổ ẩn danh), tài khoản `lan` và `minh`: tìm `min` → thấy `minh`; **Kết bạn**; bên `minh` trong vòng 60 giây nút Bạn bè hiện chấm đỏ ①; **Đồng ý**; cả hai thấy nhau ở thẻ Bạn bè; **Hủy kết bạn** hai bước hoạt động; tìm `mi` → báo cần ít nhất 3 ký tự.
- [ ] **Step 4:** Commit `Add friends dialog and notice badge`.

---

### Task 11: Trình duyệt — sang thăm vườn bạn

**Files:**
- Create: `src/game/visit.ts`, `src/game/ui/visitBar.ts`, `tests/game/visit.test.ts`
- Modify: `src/game/interaction.ts`, `tests/game/interaction.test.ts`, `src/game/scenes/FarmScene.ts`, `src/game/ui/toolbar.ts`, `src/game/ui/plotInfo.ts`, `src/game/ui/hud.ts`, `src/game/text.ts`, `src/game/ui/ui.css`, `src/main.ts`

**Interfaces — Produces:**

```ts
// interaction.ts
export const VISIT_TOOLS: readonly Tool[] = ['water', 'bug', 'weed', 'hand'];
export type VisitAction = { type: 'help'; plot: number; kind: IncidentKind } | { type: 'steal'; plot: number };
export function visitActionFor(tool: Tool, plot: number, view: PlotView): VisitAction | null;
// scenes/FarmScene.ts — cảnh đọc vườn qua nguồn thay được
export interface FarmSource { readonly plots: readonly PlotState[]; readonly playerName: string; now(): number;
  on(listener: () => void): () => void }
// FarmScene: setSource(source: FarmSource, mode: 'home' | 'visit'): void  — vẽ lại toàn bộ ô, đưa nhân vật về SPAWN
// visit.ts
export class VisitSession implements FarmSource {
  constructor(api: Api, clock: ServerClock, first: VisitResponse, onHomeFarm: (farm: FarmState, rev: number) => void);
  readonly owner: { id: string; username: string };
  get plots(): readonly PlotState[]; get playerName(): string; get level(): number; now(): number;
  on(listener: () => void): () => void;
  /** Gửi lên máy chủ, cập nhật vườn bạn từ câu trả lời. Ném ApiError/NetworkError. */
  act(action: VisitAction): Promise<HelpResponse | StealResponse>;
  refresh(): Promise<void>;
}
// text.ts
export const VISIT_TEXT: { notRipe: string; alreadyStole: string; nothingLeft: string; helped: string;
  helpedNoXp: string; kicked: string; home: string; titleOf(name: string, username: string, level: number): string };
```

`visitActionFor`: ô `growing` + công cụ `water`/`bug`/`weed` → `help` với `dry`/`pest`/`weed`; ô `ripe` + `hand` → `steal`; mọi trường hợp khác (kể cả `locked`, `wild`, `tilled`) → `null`. `VISIT_TEXT`: "Cây chưa chín", "Bạn đã hái ở ô này rồi", "Ô này không còn gì để hái trộm", "Đã giúp", "Đã giúp (hết lượt nhận kinh nghiệm hôm nay)", "Bạn không còn là bạn của chủ vườn", "Về nhà", `titleOf` → `'Vườn của Minh (@minh92) · Cấp 5'`.

Hành vi:
- **Sang thăm** (từ Task 10): `GET /api/farms/:id` → tạo `VisitSession` → `scene.setSource(visit, 'visit')`, `online.setHomeActive(false)`. Chỉ được sang khi hàng đợi lệnh của vườn mình đang `idle`; chưa thì chờ tới khi `idle`.
- Khi thăm: HUD thường ẩn, hiện `visitBar` (tiêu đề + nút **Về nhà**); thanh công cụ chỉ có bốn món của `VISIT_TOOLS`, nhãn món cuối là "Hái trộm", phím 1–4; bấm chòi, quầy, ô chưa mở không làm gì.
- Dùng công cụ lên ô: tới nơi → `visitActionFor`; `null` thì thôi (ô `growing` + `hand` hiện `VISIT_TEXT.notRipe`); có thì `scene.setBusy` cho tới khi `act` trả lời (tối đa 10 giây). Kết quả: giúp → chữ nổi `helped` hoặc `helpedNoXp`; trộm → `+N <tên cây>`; `ok: false` → chữ nổi theo `reason` (`already_stole`, `nothing_to_steal`, `wrong_state` → `notRipe`, `no_incident` → không hiện gì). Câu trả lời có `me` → gọi `onHomeFarm` để `session.adopt(me.farm, true)` mà không phát thông báo "cập nhật lại" (thêm tham số im lặng nếu cần).
- `ApiError` 403 `not_friend` ở bất kỳ lúc nào → về nhà và `toast(VISIT_TEXT.kicked)`. `NetworkError` → chữ nổi "Mất kết nối", ở lại vườn bạn.
- Khi thăm, `refresh()` mỗi 60 giây (thay cho việc lấy vườn mình từ poll; `notices` vẫn cập nhật).
- `plotInfo`: thêm dòng `Đã bị hái trộm N quả` khi `stolen > 0` (cả ở vườn mình).
- **Về nhà:** `scene.setSource(homeSource, 'home')`, `online.setHomeActive(true)`, `online.pollNow()`.
- `Session` cũng thỏa `FarmSource` (thêm getter `plots`, `playerName`; `on` bọc sự kiện `changed`).

- [ ] **Step 1: Viết kiểm thử thất bại.** `interaction.test.ts`: bảng `visitActionFor` — `growing`+`water` → `{ type: 'help', plot: 3, kind: 'dry' }`; `growing`+`bug` → `pest`; `growing`+`weed` → `weed`; `growing`+`hand` → `null`; `ripe`+`hand` → `{ type: 'steal', plot: 3 }`; `ripe`+`water` → `null`; `locked`/`wild`/`tilled` với cả bốn công cụ → `null`; `hoe`, `seed` → `null`. `visit.test.ts` (api giả): `act({ type: 'steal', plot: 0 })` gọi `POST /api/farms/u1/steal` với `{ plot: 0 }`, sau đó `plots` là của câu trả lời, listener được gọi, `onHomeFarm` nhận `me.farm`; `act` help gọi đúng đường dẫn với `{ plot, kind }`; `ok: false` vẫn cập nhật `plots` và không gọi `onHomeFarm`; `refresh()` gọi `GET /api/farms/u1`.
- [ ] **Step 2:** chạy → FAIL. **Step 3:** viết code. `npm test`, `npx tsc --noEmit`, `npm run build` → PASS.
- [ ] **Step 4: Chơi thử** hai cửa sổ `lan` và `minh` (đã là bạn). `minh` gieo cải trắng (1 phút) ở vài ô.
  1. `lan` bấm **Sang thăm** → thấy vườn `minh`, dải "Vườn của Minh (@minh) · Cấp 1", bốn công cụ.
  2. Khi một ô có sự cố, `lan` dùng đúng công cụ → "Đã giúp"; ở cửa sổ `minh`, trong 60 giây biểu tượng sự cố biến mất.
  3. Ô chín: `lan` **Hái trộm** → "+1 Cải trắng"; lần hai → "Bạn đã hái ở ô này rồi"; rê chuột thấy "Đã bị hái trộm 1 quả".
  4. `lan` **Về nhà** → kho có 1 cải trắng.
  5. `minh` hái ô đó → chữ nổi ghi nhận bị hái trộm, nhận 7 quả.
  6. `lan` đang thăm, `minh` hủy kết bạn, `lan` hái trộm ô khác → `lan` về nhà kèm "Bạn không còn là bạn của chủ vườn".
  7. Trong vườn bạn, bấm chòi, quầy hạt, ô chưa mở → không có gì xảy ra.
- [ ] **Step 5:** Commit `Add visiting a friend's farm`.

---

### Task 12: Trình duyệt — bảng tin và nhật ký

**Files:**
- Create: `src/game/ui/board.ts`, `tests/game/boardText.test.ts`
- Modify: `src/game/layout.ts`, `tests/game/layout.test.ts`, `src/game/assets.ts`, `CREDITS.md`, `src/game/scenes/FarmScene.ts`, `src/game/text.ts`, `tests/game/text.test.ts`, `src/game/ui/ui.css`, `src/main.ts`

**Interfaces — Produces:**

```ts
// layout.ts
export type TileKind = ... | 'board';
export const BOARD: Cell = { col: 7, row: 6 };          // chặn đường đi
export const BOARD_FRONT: Cell = { col: 7, row: 7 };    // chỗ đứng để đọc
export function buildingAt(c: Cell): 'barn' | 'stall' | 'board' | null;
// FarmScene: onBuildingReached?: (b: 'barn' | 'stall' | 'board') => void; setBoardBadge(visible: boolean): void
// text.ts
export function formatAgo(ms: number): string;
export function logLine(e: LogEntry): string;
export const BOARD_ERROR_TEXT: Record<string, string>;  // bad_message, too_fast, not_friend, forbidden
// ui/board.ts
export function openBoard(online: Online, target: { ownerId: string; ownerName: string; isMine: boolean }): void;
```

`formatAgo`: dưới 60 000 → `'vừa xong'`; dưới 1 giờ → `'N phút trước'`; dưới 24 giờ → `'N giờ trước'`; dưới 48 giờ → `'hôm qua'`; còn lại → `'N ngày trước'`; số âm coi như 0. `logLine`: giúp → `'Minh tưới giúp ô 4'` / `'Minh bắt sâu giúp ô 4'` / `'Minh nhổ cỏ giúp ô 4'` theo `incident` (`dry`/`pest`/`weed`); trộm → `'Hoa hái trộm 2 quả Cà chua ở ô 7'`. Số ô hiển thị là `plot + 1`.

Hành vi:
- Bảng tin là vật mới cạnh chòi: vẽ bằng hình tạo bằng code (tấm gỗ có cọc) qua bảng tra hình trong `assets.ts`, ghi vào `CREDITS.md` là hình tự tạo. Bấm vào → nhân vật đi tới `BOARD_FRONT` rồi `openBoard`. Hoạt động ở cả vườn mình và vườn bạn.
- Hộp thoại theo bản vẽ trong spec. Tiêu đề `Bảng tin — Vườn của <tên>`. Mỗi lời: tên người viết, `formatAgo(clock.now() - at)`, nội dung, nút **Xóa** khi `canDelete`. Ô nhập `maxlength="200"`, nút **Gửi** và Enter; gửi xong xóa ô nhập và nạp lại. Rỗng: "Chưa có lời nhắn nào."
- Ở vườn mình có hai thẻ *Lời nhắn* và *Nhật ký*; ở vườn bạn chỉ có *Lời nhắn*. Mở thẻ *Lời nhắn* của vườn mình → `POST /api/seen { what: 'board' }`; mở thẻ *Nhật ký* → `GET /api/log` rồi `POST /api/seen { what: 'log' }`; sau đó `online.pollNow()`. Thẻ ghi số mới: `Lời nhắn (2)`, `Nhật ký (4)` theo `notices` lúc mở.
- `scene.setBoardBadge(true)` ở vườn mình khi `messages + helps + steals > 0`; luôn `false` khi thăm.
- Lỗi gửi: `BOARD_ERROR_TEXT` ("Lời nhắn phải có 1–200 ký tự, không xuống dòng", "Bạn gửi nhanh quá, chờ vài giây nhé", …).
- Nội dung lời nhắn, tên, dòng nhật ký: chỉ `textContent`.

- [ ] **Step 1: Viết kiểm thử thất bại.** `text.test.ts`: `formatAgo(0) === 'vừa xong'`, `formatAgo(59_999) === 'vừa xong'`, `formatAgo(60_000) === '1 phút trước'`, `formatAgo(3_599_999) === '59 phút trước'`, `formatAgo(3_600_000) === '1 giờ trước'`, `formatAgo(86_399_999) === '23 giờ trước'`, `formatAgo(86_400_000) === 'hôm qua'`, `formatAgo(172_800_000) === '2 ngày trước'`, `formatAgo(-5) === 'vừa xong'`; `logLine` cho ba loại giúp và một lần trộm đúng các chuỗi ở trên. `layout.test.ts`: `isWalkable(BOARD) === false`, `isWalkable(BOARD_FRONT) === true`, `buildingAt(BOARD) === 'board'`, có đường đi từ `SPAWN` tới `BOARD_FRONT`, bảng không trùng ô đất hay đường đất. `boardText.test.ts` (môi trường jsdom, đầu file `// @vitest-environment jsdom`): dựng hộp thoại với api giả trả một lời có `text: '<img src=x onerror=alert(1)>'` → `container.querySelector('img') === null` và chữ hiển thị đúng chuỗi đó; lời có `canDelete: false` không có nút Xóa.
- [ ] **Step 2:** chạy → FAIL. **Step 3:** viết code. `npm test`, `npx tsc --noEmit`, `npm run build` → PASS.
- [ ] **Step 4: Chơi thử** hai cửa sổ: `minh` sang vườn `lan`, đi tới bảng tin, viết "Tưới giúp rồi nhé"; viết ngay lời nữa → báo gửi nhanh quá. Bên `lan` trong 60 giây bảng tin có dấu báo; mở ra thấy lời nhắn, thẻ `Nhật ký` liệt kê việc `minh` đã giúp và trộm; đóng lại thì dấu báo mất. `lan` trả lời trên bảng mình, `minh` sang đọc được. `lan` xóa lời của `minh`. Gửi `<b>đậm</b>` → hiện nguyên văn có dấu ngoặc nhọn. Đăng xuất rồi đăng nhập lại `lan` sau khi `minh` làm thêm việc → hiện dòng "Lúc bạn vắng: …".
- [ ] **Step 5:** Commit `Add message board and farm log`.

---

### Task 13: Kho dữ liệu Supabase

**Files:**
- Create: `supabase/schema.sql`, `src/server/supabaseStore.ts`, `tests-integration/supabaseStore.test.ts`, `vitest.integration.config.ts`
- Modify: `src/server/createStore.ts`, `package.json` (dependency `@supabase/supabase-js`; script `"test:supabase": "vitest run --config vitest.integration.config.ts"`), `.env.local` (bỏ `VUON_NHA_STORE=memory`)

**Interfaces:**
- Consumes: `Store` và `runStoreContract` (Task 2).
- Produces: `export class SupabaseStore implements Store { constructor(url: string, secretKey: string) }`.

Lược đồ (`supabase/schema.sql`, chạy lại nhiều lần được, toàn `create ... if not exists` / `create or replace`):

| Bảng | Cột |
|---|---|
| `vuon_nha_users` | `id uuid pk default gen_random_uuid()`, `username text unique not null`, `password_hash text not null`, `created_at bigint`, `failed_logins int default 0`, `locked_until bigint default 0`, `help_xp_day text default ''`, `help_xp_count int default 0`, `board_seen_at bigint`, `log_seen_at bigint`, `last_message_at bigint default 0` |
| `vuon_nha_sessions` | `token_hash text pk`, `user_id uuid references vuon_nha_users on delete cascade`, `expires_at bigint` |
| `vuon_nha_farms` | `user_id uuid pk references vuon_nha_users on delete cascade`, `state jsonb not null`, `rev int not null default 0`, `last_cmd_id text`, `updated_at timestamptz default now()` |
| `vuon_nha_friendships` | `user_a uuid`, `user_b uuid` (luôn `user_a < user_b`), `status text check in ('pending','friends')`, `requester_id uuid`, `created_at bigint`, `primary key (user_a, user_b)`; chỉ mục trên `user_b` |
| `vuon_nha_messages` | `id uuid pk default gen_random_uuid()`, `farm_owner_id uuid`, `author_id uuid`, `body text`, `at bigint`; chỉ mục `(farm_owner_id, at desc)` |
| `vuon_nha_log` | `id uuid pk default gen_random_uuid()`, `farm_owner_id uuid`, `actor_id uuid`, `kind text`, `plot int`, `crop_id text`, `qty int`, `incident text`, `at bigint`; chỉ mục `(farm_owner_id, at desc)` |

Hàm (`language plpgsql`, `security definer`, `set search_path = public`; `revoke all ... from public, anon, authenticated`; `grant execute ... to service_role`):
- `vuon_nha_register(p_username text, p_password_hash text, p_farm jsonb, p_now bigint) returns uuid` — thêm người và vườn trong một giao dịch; trùng tên trả `null`.
- `vuon_nha_commit_visit(p jsonb) returns boolean` — `select ... for update` các vườn theo thứ tự `user_id` tăng dần, so `rev`, lệch thì trả `false` không ghi gì; đúng thì cập nhật các vườn (`rev + 1`), cập nhật `help_xp_*` nếu có, thêm dòng nhật ký, xóa nhật ký cũ ngoài 100 dòng mới nhất của vườn đó.
- `vuon_nha_add_message(p_owner uuid, p_author uuid, p_body text, p_now bigint) returns vuon_nha_messages` — thêm rồi xóa lời cũ ngoài 200 lời mới nhất của bảng đó.

Mọi bảng `enable row level security`, không tạo chính sách nào. `saveFarm` là một lệnh `update ... eq('user_id').eq('rev', expectedRev)` rồi kiểm tra số dòng trả về. `searchUsers` dùng `like` với tiền tố đã thoát `%` và `_`. Client tạo với `auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false }`.

- [ ] **Step 1:** `npm i @supabase/supabase-js`. Viết `supabase/schema.sql`.
- [ ] **Step 2: Việc của người dùng.** Dừng lại và nhờ người dùng: mở Supabase Dashboard > SQL Editor của dự án trong `.env.local`, dán toàn bộ `supabase/schema.sql`, bấm Run. Xác nhận bằng lệnh sau (đọc khóa từ `.env.local`, không in khóa ra): gọi `GET $SUPABASE_URL/rest/v1/vuon_nha_users?select=id&limit=1` với header `apikey` → HTTP 200.
- [ ] **Step 3: Viết kiểm thử thất bại** `tests-integration/supabaseStore.test.ts`: đọc `.env.local`; thiếu biến thì `describe.skip` kèm lời nhắn. Gọi `runStoreContract('supabase', ...)` với mọi tên đăng nhập thử mang tiền tố `zz_test_<số ngẫu nhiên>_`; `afterAll` xóa mọi người dùng có `username like 'zz_test_%'` (các bảng khác xóa theo `on delete cascade` hoặc xóa tay theo id đã tạo). Thêm test riêng `hai lần commitVisit cùng lúc`: tạo chủ và hai khách, gọi **đồng thời** (`Promise.all`) hai `commitVisit` cùng `owner.rev` → đúng một lần trả `true`, vườn chủ `rev` tăng đúng 1, nhật ký có đúng 1 dòng.
- [ ] **Step 4:** `npm run test:supabase` → FAIL (chưa có `SupabaseStore`). Viết `supabaseStore.ts`, nối vào `createStore`.
- [ ] **Step 5:** `npm run test:supabase` → PASS; sau khi chạy, `vuon_nha_users` không còn dòng `zz_test_%`. `npm test` → PASS và không gọi mạng.
- [ ] **Step 6:** Bỏ `VUON_NHA_STORE=memory` khỏi `.env.local`, `npm run dev`, đăng ký một tài khoản, cuốc một ô, tắt và bật lại máy chủ dev, tải lại trang → vẫn đăng nhập và ô vẫn đã cuốc.
- [ ] **Step 7:** Commit `Add Supabase store and schema`.

---

### Task 14: Điểm vào Vercel, hướng dẫn, chơi thử trọn vòng

**Files:**
- Create: `api/index.ts`, `vercel.json`
- Modify: `README.md`, `package.json` (nếu cần script build cho hàm)

**Interfaces:**
- Consumes: `createAppFromEnv` (Task 7).

- [ ] **Step 1:** Đọc tài liệu hiện hành của Vercel về Functions (dạng handler chuẩn web `fetch`/`GET`/`POST`, cách viết `vercel.json` rewrites, giới hạn gói Hobby) trước khi viết; ghi vào README con số giới hạn đọc được. `api/index.ts` tạo app một lần ở phạm vi module bằng `createAppFromEnv(process.env)` và xuất handler chuẩn web. `vercel.json`: build bằng `npm run build`, thư mục ra `dist`, rewrite `/api/(.*)` → `/api`. Đường dẫn gốc mà app nhìn thấy phải vẫn là `/api/...` (nếu rewrite làm mất phần sau thì đọc lại từ header/URL gốc và ghi rõ cách làm trong code).
- [ ] **Step 2:** Rủi ro đã biết: hàm Vercel import TypeScript từ `../src/server` với đường dẫn không có đuôi file có thể không chạy được ở môi trường ESM. Nếu tài liệu hoặc `npx vercel build` cho thấy vậy, đổi sang đóng gói `src/server` thành một file bằng esbuild trong bước build và để `api/index` import file đó. Ghi cách đã chọn vào README.
- [ ] **Step 3:** Kiểm tra được trên máy: `npx tsc --noEmit` gồm cả `api/`; một kiểm thử nhỏ `tests/server/vercelEntry.test.ts` import handler từ `api/index.ts` với `VUON_NHA_STORE=memory`, gọi `new Request('http://x/api/me')` → 401 JSON. **Việc deploy thật không kiểm được ở đây** vì cần tài khoản Vercel của người dùng; nói rõ điều này khi báo cáo.
- [ ] **Step 4:** Viết lại `README.md`: phần 2 là gì; chạy trên máy (`.env.local`, dán `supabase/schema.sql`, `npm run dev`, chế độ bộ nhớ); các lệnh (`npm test`, `npm run test:supabase`); deploy từng bước (tạo dự án Vercel từ repo, đặt `SUPABASE_URL` và `SUPABASE_SECRET_KEY` ở Environment Variables, deploy, mở trang và đăng ký thử); cảnh báo khóa bí mật; cách chơi phần bạn bè; bảng cấu trúc thư mục mới; chỗ chỉnh con số (`src/rules/data.ts`, hằng số giới hạn trong `src/server/routes/`).
- [ ] **Step 5: Chơi thử trọn vòng với Supabase thật**, hai cửa sổ, hai tài khoản mới: đăng ký → kết bạn → sang thăm → giúp → trộm → viết lời nhắn → chủ vườn thấy thông báo, đọc, trả lời, xóa → hủy kết bạn. Ghi lại kết quả từng bước trong báo cáo cuối.
- [ ] **Step 6:** `npm test`, `npm run test:supabase`, `npm run build` → PASS. `git status --short` không có `.env.local`; `git grep -n "sb_secret"` không ra gì.
- [ ] **Step 7:** Commit `Add Vercel entry point and phase 2 README`.
