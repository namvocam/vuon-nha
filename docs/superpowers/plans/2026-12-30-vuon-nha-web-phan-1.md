# Vườn Nhà (web, phần 1: chơi một mình) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Game nông trại 2D chạy trong trình duyệt, người chơi điều khiển một nhân vật đi lại trong vườn để cuốc, gieo, chăm, hái, mua bán và lên cấp; lưu trong `localStorage`.

**Architecture:** Luật chơi là các hàm thuần trong `src/rules` (trạng thái + lệnh + thời điểm → trạng thái mới hoặc lý do từ chối), không biết gì về Phaser, DOM hay đồng hồ. `src/storage` đọc/ghi trạng thái. `src/game` gồm phần logic thuần kiểm thử được (bố cục, tìm đường, ánh xạ công cụ → lệnh, phiên chơi) và phần Phaser + HTML phủ lên trên chỉ để hiển thị và nhận thao tác.

**Tech Stack:** TypeScript (strict), Phaser (bản ổn định mới nhất), Vite, Vitest. Node 24, npm 11.

**Spec:** `docs/superpowers/specs/2026-12-30-vuon-nha-web-design.md`

## Global Constraints

- Thư mục dự án: `d:\my-project\nong-trai`. Khởi tạo git ở đây; không đụng dự án khác.
- `src/rules` không import Phaser, không dùng DOM, `Date.now()`, `Math.random()`. Thời điểm (`now`, mili giây từ 1970) và số ngẫu nhiên (`seed`) luôn do bên gọi truyền vào.
- Mọi chữ người chơi nhìn thấy là tiếng Việt có dấu, gom trong `src/game/text.ts`.
- Không dùng tên "Avatar", "TeaMobi", "Nông Trại Vui Vẻ"; không vẽ lại theo ảnh mẫu. Tên game `Vườn Nhà` chỉ khai báo ở `src/game/text.ts` (`GAME_TITLE`) và `index.html`.
- Hình chỉ lấy từ nguồn CC0 hoặc tạo bằng code; mỗi bộ hình ghi trong `CREDITS.md`.
- Không tải gì từ mạng ngoài lúc chạy (phông, hình, script đều đóng gói kèm).
- Số liệu game (bảng cây, công thức cấp, giá mở ô) nằm trong `src/rules/data.ts`, không viết cứng nơi khác.
- Khung game 960×540, co giãn giữ tỉ lệ.
- Viết kiểm thử trước cho mọi thứ trong `src/rules`, `src/storage` và các file logic thuần của `src/game`.

## Review Focus

1. **Dữ liệu lưu bị sửa tay hoặc hỏng** (sai kiểu, số âm, `NaN`, mã cây lạ, thiếu ô đất): coi là hỏng, sao lưu rồi tạo vườn mới, không văng lỗi. → Task 5.
2. **Đồng hồ máy lùi lại** (`now` nhỏ hơn `plantedAt`): cây ở giai đoạn 0, thời gian còn lại bằng đúng thời gian lớn, không âm, không `NaN`. → Task 2.
3. **Số lượng mua/bán vô lý** (0, âm, số lẻ, `1e12`, `NaN`): bị từ chối, vàng không bao giờ âm hay vượt `Number.MAX_SAFE_INTEGER`. → Task 4.
4. **Bấm vào chỗ không tới được** (ngoài bản đồ, trên hàng rào, mái chòi): nhân vật đứng yên hoặc đi tới ô gần nhất đi được, không kẹt, không lặp vô hạn. → Task 6.
5. **Trình duyệt không cho ghi `localStorage`** (chế độ riêng tư, đầy bộ nhớ): game vẫn chơi được trong phiên, hiện cảnh báo một lần. → Task 5 và Task 6.

---

## File Structure

```
index.html                    khung trang, canvas + lớp HTML phủ
src/main.ts                   khởi động: repository → session → Phaser → UI
src/rules/types.ts            kiểu dữ liệu trạng thái, lệnh, kết quả
src/rules/data.ts             bảng cây, công thức cấp, giá mở ô, hằng số
src/rules/rng.ts              bộ sinh số ngẫu nhiên tái lập được
src/rules/incidents.ts        lịch sự cố của một vụ
src/rules/view.ts             plotView: nhìn một ô tại thời điểm now
src/rules/commands.ts         newFarm, applyCommand
src/rules/index.ts            xuất lại API công khai của rules
src/storage/validate.ts       parseSave
src/storage/repository.ts     FarmRepository, LocalStorageRepository, MemoryRepository
src/game/text.ts              mọi chuỗi tiếng Việt
src/game/layout.ts            bản đồ ô vuông, vị trí ô đất, chòi, quầy
src/game/pathfinding.ts       tìm đường trên lưới
src/game/interaction.ts       công cụ + ô → lệnh
src/game/session.ts           giữ trạng thái, gửi lệnh, lưu, phát sự kiện
src/game/assets.ts            bảng tên hình → texture; tạo hình tạm
src/game/scenes/FarmScene.ts  cảnh Phaser: bản đồ, nhân vật, chó, ô đất
src/game/ui/hud.ts            tên, cấp, kinh nghiệm, vàng
src/game/ui/toolbar.ts        thanh công cụ + chọn hạt
src/game/ui/dialogs.ts        quầy hạt giống, kho, đặt tên, thông báo
src/game/ui/ui.css
tests/…                       cùng cấu trúc với src
```

---

### Task 1: Khung dự án, kiểu dữ liệu và số liệu

**Files:**
- Create: `package.json`, `tsconfig.json`, `vite.config.ts`, `.gitignore`, `index.html`, `src/main.ts`
- Create: `src/rules/types.ts`, `src/rules/data.ts`, `src/rules/rng.ts`
- Test: `tests/rules/data.test.ts`, `tests/rules/rng.test.ts`

**Interfaces — Produces:**

```ts
// types.ts
export type CropId = 'cai_trang'|'ca_rot'|'ngo'|'khoai_tay'|'ca_chua'|'dau_tay'|'bi_ngo'|'dua_hau';
export type IncidentKind = 'dry' | 'pest' | 'weed';
export interface Planting { cropId: CropId; plantedAt: number; seed: number; handled: IncidentKind[] }
export type PlotState =
  | { kind: 'locked' } | { kind: 'wild' } | { kind: 'tilled' }
  | { kind: 'planted'; planting: Planting };
export interface FarmState {
  version: 1; playerName: string; gold: number; xp: number;
  plots: PlotState[];                       // luôn đúng 36 phần tử
  seeds: Partial<Record<CropId, number>>;   // túi hạt
  produce: Partial<Record<CropId, number>>; // kho
}
export type Command =
  | { type: 'till'; plot: number }
  | { type: 'sow'; plot: number; cropId: CropId; seed: number }
  | { type: 'treat'; plot: number; kind: IncidentKind }
  | { type: 'harvest'; plot: number }
  | { type: 'unlockPlot'; plot: number }
  | { type: 'buySeeds'; cropId: CropId; qty: number }
  | { type: 'sellProduce'; cropId: CropId; qty: number }
  | { type: 'sellAll' }
  | { type: 'rename'; name: string };
export type RejectReason =
  | 'bad_plot' | 'wrong_state' | 'unknown_crop' | 'no_seed' | 'bad_seed'
  | 'no_incident' | 'level_too_low' | 'not_enough_gold' | 'not_next_plot'
  | 'bad_quantity' | 'not_enough_produce' | 'nothing_to_sell' | 'bad_name';
export type GameEvent =
  | { type: 'xp'; amount: number }
  | { type: 'gold'; delta: number }
  | { type: 'harvested'; cropId: CropId; qty: number; missed: number }
  | { type: 'levelUp'; level: number; unlockedCrops: CropId[] };
export type Result =
  | { ok: true; state: FarmState; events: GameEvent[] }
  | { ok: false; reason: RejectReason };

// data.ts
export interface CropDef { id: CropId; name: string; level: number; seedPrice: number;
  growMs: number; baseYield: number; sellPrice: number; xp: number }
export const CROPS: readonly CropDef[];
export function cropDef(id: string): CropDef | undefined;
export const PLOT_COUNT = 36; export const START_PLOTS = 6; export const START_GOLD = 500;
export const MISS_PENALTY_PCT = 15; export const TREAT_XP = 1; export const MAX_NAME_LEN = 16;
export const MAX_QTY = 9999;
export function xpForLevel(level: number): number;   // tổng xp cần để đạt cấp
export function levelForXp(xp: number): number;
export function plotUnlockLevel(plot: number): number;
export function plotUnlockCost(plot: number): number;

// rng.ts
export function mulberry32(seed: number): () => number; // trả số trong [0,1)
```

Giá trị cố định:

- `CROPS` đúng theo bảng trong spec, theo thứ tự đó. `growMs`: 60_000, 300_000, 900_000, 1_800_000, 3_600_000, 7_200_000, 14_400_000, 28_800_000. `name` là tên tiếng Việt trong spec.
- `xpForLevel(L) = 25 * (L - 1) * L` (cấp 1 → 0, cấp 2 → 50, cấp 3 → 150, cấp 12 → 3300). `levelForXp` là cấp lớn nhất có `xpForLevel(L) <= xp`.
- Với ô `i` từ 6 đến 35: `plotUnlockLevel(i) = 2 + Math.floor((i - 6) / 3)`, `plotUnlockCost(i) = 50 * (i - 5) * (i - 4)`. Ô 0–5 trả 1 và 0.

- [ ] **Step 1:** Tạo dự án Vite + TypeScript strict + Vitest bằng tay (không dùng trình tạo mẫu tương tác). Script: `dev`, `build` (`tsc --noEmit && vite build`), `test` (`vitest run`). Cài `phaser`, và dev: `typescript`, `vite`, `vitest`, `jsdom`. `git init`, `.gitignore` có `node_modules`, `dist`.
- [ ] **Step 2:** Viết kiểm thử thất bại trong `tests/rules/data.test.ts`:

```ts
test('bảng cây khớp spec', () => {
  expect(CROPS.map(c => c.id)).toEqual(['cai_trang','ca_rot','ngo','khoai_tay','ca_chua','dau_tay','bi_ngo','dua_hau']);
  expect(cropDef('cai_trang')).toMatchObject({ name: 'Cải trắng', level: 1, seedPrice: 10, growMs: 60_000, baseYield: 8, sellPrice: 3, xp: 2 });
  expect(cropDef('dua_hau')).toMatchObject({ level: 12, seedPrice: 1600, growMs: 28_800_000, baseYield: 22, sellPrice: 150, xp: 130 });
  expect(cropDef('khong_co')).toBeUndefined();
});
test('cấp', () => {
  expect([0, 49, 50, 149, 150, 3300].map(levelForXp)).toEqual([1, 1, 2, 2, 3, 12]);
  expect(xpForLevel(1)).toBe(0);
});
test('mở ô tăng dần', () => {
  expect(plotUnlockLevel(6)).toBe(2); expect(plotUnlockCost(6)).toBe(100);
  expect(plotUnlockLevel(35)).toBe(11);
  for (let i = 7; i < 36; i++) expect(plotUnlockCost(i)).toBeGreaterThan(plotUnlockCost(i - 1));
});
```

  và `tests/rules/rng.test.ts`: cùng seed cho cùng dãy 5 số; hai seed khác nhau cho dãy khác; mọi số trong `[0,1)`.
- [ ] **Step 3:** Chạy `npm test`. Expected: FAIL (chưa có module).
- [ ] **Step 4:** Viết `types.ts`, `data.ts`, `rng.ts` theo Interfaces. `index.html` có `<div id="game">` và `<div id="ui">`; `src/main.ts` tạm thời chỉ ghi tiêu đề.
- [ ] **Step 5:** Chạy `npm test` → PASS; `npm run build` → không lỗi kiểu.
- [ ] **Step 6:** Commit: `Scaffold project with rules types and data`.

---

### Task 2: Vòng đời ô đất và thời gian

**Files:**
- Create: `src/rules/view.ts`, `src/rules/commands.ts`, `src/rules/index.ts`
- Test: `tests/rules/plots.test.ts`

**Interfaces:**
- Consumes: mọi thứ của Task 1.
- Produces:

```ts
// view.ts
export interface PlotView {
  status: 'locked' | 'wild' | 'tilled' | 'growing' | 'ripe';
  cropId?: CropId;
  stage?: 0 | 1 | 2 | 3;            // hạt, mầm, cây non, chín
  remainingMs?: number;             // 0 khi chín
  activeIncidents: IncidentKind[];  // Task 3 điền; Task 2 trả []
  missedIncidents: number;          // Task 3 điền; Task 2 trả 0
}
export function plotView(plot: PlotState, now: number): PlotView;
// commands.ts
export function newFarm(playerName: string): FarmState;
export function applyCommand(state: FarmState, cmd: Command, now: number): Result;
```

Quy tắc:

- `newFarm`: `gold` 500, `xp` 0, 6 ô đầu `wild`, 30 ô sau `locked`, túi hạt và kho rỗng.
- `applyCommand` không sửa `state` truyền vào; trả đối tượng mới.
- Tiến độ `f = clamp((now - plantedAt) / growMs, 0, 1)`. `stage`: `f < 1/3` → 0, `< 2/3` → 1, `< 1` → 2, `= 1` → 3 và `status` là `ripe`. `remainingMs = max(0, plantedAt + growMs - max(now, plantedAt))`.
- `plot` không phải số nguyên trong 0..35 → `bad_plot`.
- `till`: chỉ từ `wild`, ngược lại `wrong_state`.
- `sow`: ô phải `tilled` (`wrong_state`); `cropId` phải có trong bảng (`unknown_crop`); cấp đủ (`level_too_low`); túi có ít nhất 1 hạt (`no_seed`); `seed` là số nguyên trong `0..2**32-1` (`bad_seed`). Kiểm theo đúng thứ tự này. Trừ 1 hạt.
- `harvest`: ô phải `ripe` tại `now` (`wrong_state`). Task 2: sản lượng = `baseYield`. Cộng vào kho, cộng `xp` của cây, ô về `wild`. Sự kiện: `harvested`, `xp`, và `levelUp` nếu qua cấp (với `unlockedCrops` là các cây có `level` nằm trong khoảng cấp vừa vượt).
- `unlockPlot`: ô phải `locked` (`wrong_state`); phải là ô `locked` có chỉ số nhỏ nhất (`not_next_plot`); đủ cấp (`level_too_low`); đủ vàng (`not_enough_gold`). Trừ vàng, ô thành `wild`.
- Lệnh chưa làm ở task này (`treat`, `buySeeds`, `sellProduce`, `sellAll`, `rename`) tạm trả `wrong_state`.

- [ ] **Step 1:** Viết kiểm thử thất bại. Dùng hàm trợ giúp `withSeeds(state, cropId, n)` trong file test. Các ca bắt buộc:

```ts
test('vườn mới', () => { const f = newFarm('An');
  expect(f.gold).toBe(500); expect(f.plots).toHaveLength(36);
  expect(f.plots.slice(0, 6).every(p => p.kind === 'wild')).toBe(true);
  expect(f.plots.slice(6).every(p => p.kind === 'locked')).toBe(true); });
test('cuốc → gieo → chín → hái', () => {
  let s = withSeeds(newFarm('An'), 'cai_trang', 1);
  s = ok(applyCommand(s, { type: 'till', plot: 0 }, 1000)).state;
  s = ok(applyCommand(s, { type: 'sow', plot: 0, cropId: 'cai_trang', seed: 7 }, 1000)).state;
  expect(s.seeds.cai_trang).toBe(0);
  expect(plotView(s.plots[0], 1000)).toMatchObject({ status: 'growing', stage: 0, remainingMs: 60_000 });
  expect(plotView(s.plots[0], 1000 + 20_000).stage).toBe(1);
  expect(plotView(s.plots[0], 1000 + 40_000).stage).toBe(2);
  expect(applyCommand(s, { type: 'harvest', plot: 0 }, 1000 + 59_999)).toEqual({ ok: false, reason: 'wrong_state' });
  const r = ok(applyCommand(s, { type: 'harvest', plot: 0 }, 1000 + 60_000));
  expect(r.state.produce.cai_trang).toBe(8); expect(r.state.xp).toBe(2);
  expect(r.state.plots[0]).toEqual({ kind: 'wild' }); });
test('đồng hồ lùi', () => { /* gieo lúc 100_000, xem lúc 50_000 */
  expect(v).toMatchObject({ status: 'growing', stage: 0, remainingMs: 60_000 }); });
test('không sửa state đầu vào', () => { /* Object.freeze sâu rồi applyCommand không ném lỗi */ });
```

  Thêm mỗi lý do từ chối một ca: `bad_plot` (−1, 36, 1.5, `NaN`), `wrong_state` (cuốc ô đã cuốc, gieo ô hoang), `unknown_crop`, `level_too_low` (gieo `ngo` ở cấp 1 dù có hạt), `no_seed`, `bad_seed` (−1, 1.5, `2**32`), `not_next_plot` (mở ô 7 khi ô 6 còn khóa), `not_enough_gold`. Thêm ca mở ô 6 thành công: cấp 2, vàng 500 → còn 400, ô 6 `wild`. Thêm ca hái làm lên cấp: `xp` 48 + hái cải trắng → sự kiện `levelUp` với `level: 2, unlockedCrops: ['ngo']`.
- [ ] **Step 2:** `npm test` → FAIL.
- [ ] **Step 3:** Viết `view.ts`, `commands.ts`, `index.ts` (xuất lại `types`, `data`, `plotView`, `newFarm`, `applyCommand`).
- [ ] **Step 4:** `npm test` → PASS.
- [ ] **Step 5:** Commit: `Add plot lifecycle rules`.

---

### Task 3: Sự cố và chăm sóc

**Files:**
- Create: `src/rules/incidents.ts`
- Modify: `src/rules/view.ts`, `src/rules/commands.ts`, `src/rules/index.ts`
- Test: `tests/rules/incidents.test.ts`

**Interfaces — Produces:**

```ts
export interface ScheduledIncident { kind: IncidentKind; atFraction: number } // 0.1 ≤ atFraction ≤ 0.9
export function incidentSchedule(seed: number): ScheduledIncident[]; // 0–3 phần tử, mỗi loại nhiều nhất một
```

Thuật toán (cố định, vì máy chủ phần 2 phải ra cùng kết quả):

```ts
const r = mulberry32(seed); const out = [];
for (const kind of ['dry', 'pest', 'weed'] as const) {
  const present = r() < 0.5; const at = 0.1 + 0.8 * r();   // luôn gọi r() hai lần mỗi loại
  if (present) out.push({ kind, atFraction: at });
}
return out;
```

Quy tắc:

- Sự cố "đã xuất hiện" khi `now >= plantedAt + atFraction * growMs`.
- `activeIncidents`: đã xuất hiện, chưa nằm trong `handled`, và ô chưa `ripe`. Khi `ripe` trả `[]`.
- `missedIncidents`: khi `ripe`, số sự cố trong lịch không nằm trong `handled`; khi chưa chín trả 0.
- `treat`: ô phải `growing` (`wrong_state`, kể cả khi đã chín); `kind` phải nằm trong `activeIncidents` (`no_incident`). Thêm `kind` vào `handled`, cộng 1 xp, sự kiện `xp` (và `levelUp` nếu có).
- `harvest`: `qty = max(1, floor(baseYield * (100 - 15 * missed) / 100))`; sự kiện `harvested` mang `missed`. Kinh nghiệm hái không đổi theo `missed`.

- [ ] **Step 1:** Viết kiểm thử thất bại:
  - `incidentSchedule` tái lập được: gọi hai lần cùng seed cho kết quả `toEqual`.
  - Với seed 0..999: độ dài 0–3, không trùng loại, mọi `atFraction` trong `[0.1, 0.9]`; có ít nhất một seed ra 0 sự cố và một seed ra 3.
  - Tìm trong vòng lặp một seed có đủ 3 sự cố (gọi là `S3`) rồi dùng nó: trước thời điểm sớm nhất `activeIncidents` rỗng; sau thời điểm muộn nhất (chưa chín) có đủ 3; `treat` từng loại làm nó biến mất và `xp` tăng 1; `treat` lần hai cùng loại → `no_incident`; `treat` loại chưa xuất hiện → `no_incident`.
  - Chín với 3 sự cố bỏ lỡ, cải trắng: `missedIncidents` 3, `activeIncidents` `[]`, `treat` → `wrong_state`, hái được `floor(8 * 55 / 100) = 4`, `xp` vẫn cộng 2.
  - Chín với 1 bỏ lỡ: hái được `floor(8 * 85 / 100) = 6`. Xử lý hết cả 3: hái được 8.
  - Sàn tối thiểu: kiểm trực tiếp công thức với `baseYield` 1 và `missed` 3 ra 1 (xuất hàm `yieldFor(baseYield: number, missed: number): number` từ `commands.ts`).
- [ ] **Step 2:** `npm test` → FAIL.
- [ ] **Step 3:** Viết `incidents.ts`; sửa `plotView` và nhánh `treat`, `harvest`.
- [ ] **Step 4:** `npm test` → PASS (cả các test của Task 2; test hái ở Task 2 dùng seed 7, nếu seed đó có sự cố thì đổi test sang một seed không có sự cố tìm bằng vòng lặp).
- [ ] **Step 5:** Commit: `Add incidents and care rules`.

---

### Task 4: Mua bán và đổi tên

**Files:**
- Modify: `src/rules/commands.ts`
- Test: `tests/rules/economy.test.ts`

Quy tắc:

- Số lượng hợp lệ: số nguyên, `1 <= qty <= MAX_QTY` (9999). Ngược lại `bad_quantity`.
- `buySeeds`: `unknown_crop` → `bad_quantity` → `level_too_low` → `not_enough_gold` (theo thứ tự). Trừ `seedPrice * qty`, cộng hạt. Sự kiện `gold` với `delta` âm.
- `sellProduce`: `unknown_crop` → `bad_quantity` → `not_enough_produce`. Cộng `sellPrice * qty`. Sự kiện `gold`.
- `sellAll`: bán toàn bộ kho; kho rỗng → `nothing_to_sell`. Một sự kiện `gold` với tổng.
- `rename`: cắt khoảng trắng hai đầu; rỗng hoặc dài hơn 16 ký tự → `bad_name`.
- Bán không cho kinh nghiệm.

- [ ] **Step 1:** Viết kiểm thử thất bại: mua 5 cải trắng với 500 vàng → 450 vàng, 5 hạt; mua khi thiếu vàng; mua cây chưa đủ cấp; bán 3 trong 8 cải trắng → +9 vàng, còn 5; bán quá số có; `sellAll` với kho có 8 cải trắng và 10 cà rốt → +84 vàng, kho hết; `sellAll` kho rỗng; `rename` hợp lệ, rỗng, 17 ký tự, `'  An  '` → `'An'`. Với mỗi giá trị trong `[0, -1, 1.5, NaN, Infinity, 1e12, 10000]`: `buySeeds` và `sellProduce` đều trả `bad_quantity` và vàng không đổi. Sau mọi lệnh thành công trong file test: `Number.isSafeInteger(state.gold) && state.gold >= 0`.
- [ ] **Step 2:** `npm test` → FAIL.
- [ ] **Step 3:** Viết các nhánh lệnh còn lại.
- [ ] **Step 4:** `npm test` → PASS.
- [ ] **Step 5:** Commit: `Add shop, barn and rename rules`.

---

### Task 5: Lưu trữ

**Files:**
- Create: `src/storage/validate.ts`, `src/storage/repository.ts`
- Test: `tests/storage/validate.test.ts`, `tests/storage/repository.test.ts`

**Interfaces — Produces:**

```ts
export function parseSave(raw: string): FarmState | null;
export type LoadResult = { kind: 'none' } | { kind: 'ok'; state: FarmState } | { kind: 'corrupt' };
export interface FarmRepository { load(now: number): LoadResult; save(state: FarmState): boolean } // false = không ghi được
export const SAVE_KEY = 'vuon-nha.save.v1';
export class LocalStorageRepository implements FarmRepository { constructor(storage: Storage) }
export class MemoryRepository implements FarmRepository {}
```

Quy tắc:

- `parseSave` trả `null` nếu: không phải JSON; `version !== 1`; `playerName` không qua được quy tắc `rename`; `gold` hoặc `xp` không phải số nguyên an toàn không âm; `plots` không đủ 36 phần tử hoặc có phần tử sai dạng; ô `planted` có `cropId` lạ, `plantedAt`/`seed` không hợp lệ, `handled` chứa giá trị lạ hoặc trùng; `seeds`/`produce` có khóa lạ hoặc giá trị không phải số nguyên không âm. Khóa thừa ở cấp cao nhất bị bỏ qua (không giữ lại).
- `load`: không có khóa → `none`. Đọc được → `ok`. `parseSave` trả `null` → chép chuỗi gốc sang khóa `vuon-nha.save.corrupt.<now>`, xóa khóa chính, trả `corrupt`.
- `save` và `load` bắt mọi ngoại lệ của `Storage`: `save` trả `false`; `load` trả `none`.

- [ ] **Step 1:** Viết kiểm thử thất bại:
  - Khứ hồi: một vườn có ô đang trồng, hạt và nông sản → `JSON.stringify` → `parseSave` → `toEqual` bản gốc.
  - Bảng các ca hỏng, mỗi ca phải ra `null`: `'{'`, `'null'`, `'[]'`, `version: 2`, `gold: -1`, `gold: 1.5`, `gold: '500'`, `gold: null` (từ `NaN`), `xp: 1e400`, 35 ô, ô `{ kind: 'lava' }`, ô trồng `cropId: 'xoai'`, `seed: -1`, `handled: ['dry','dry']`, `handled: ['fire']`, `seeds: { xoai: 1 }`, `produce: { ca_rot: -3 }`, `playerName: ''`.
  - `LocalStorageRepository` với `Storage` giả (Map): `load` khi trống → `none`; `save` rồi `load` → `ok` và `toEqual`; ghi rác vào khóa chính rồi `load(123)` → `corrupt`, khóa `vuon-nha.save.corrupt.123` chứa đúng chuỗi rác, khóa chính đã bị xóa, `load` lần nữa → `none`.
  - `Storage` giả ném lỗi ở `setItem` → `save` trả `false`, không ném. Ném ở `getItem` → `load` trả `none`.
- [ ] **Step 2:** `npm test` → FAIL.
- [ ] **Step 3:** Viết `validate.ts` (kiểm tay, không thêm thư viện) và `repository.ts`.
- [ ] **Step 4:** `npm test` → PASS.
- [ ] **Step 5:** Commit: `Add save validation and localStorage repository`.

---

### Task 6: Logic thuần của phần game

**Files:**
- Create: `src/game/layout.ts`, `src/game/pathfinding.ts`, `src/game/interaction.ts`, `src/game/session.ts`, `src/game/text.ts`
- Test: `tests/game/layout.test.ts`, `tests/game/pathfinding.test.ts`, `tests/game/interaction.test.ts`, `tests/game/session.test.ts`

**Interfaces — Produces:**

```ts
// layout.ts — lưới 30 cột × 17 hàng, ô vuông 32 px
export const TILE = 32; export const COLS = 30; export const ROWS = 17;
export type TileKind = 'sky' | 'fence' | 'grass' | 'path' | 'soil' | 'barn' | 'stall' | 'tree';
export interface Cell { col: number; row: number }
export const MAP: readonly (readonly TileKind[])[];      // [row][col]
export function isWalkable(c: Cell): boolean;            // grass, path, soil
export function plotCell(plot: number): Cell;            // ô đất 0..35
export function plotAt(c: Cell): number | null;
export const BARN_DOOR: Cell; export const STALL_FRONT: Cell; export const SPAWN: Cell; // đều đi được
export function buildingAt(c: Cell): 'barn' | 'stall' | null;

// pathfinding.ts
export function findPath(from: Cell, to: Cell, walkable: (c: Cell) => boolean): Cell[] | null; // 4 hướng, gồm cả ô đích, không gồm ô xuất phát; from == to → []
export function nearestWalkable(target: Cell, walkable: (c: Cell) => boolean): Cell | null;

// interaction.ts
export type Tool = 'hoe' | 'seed' | 'water' | 'bug' | 'weed' | 'hand';
export const TOOLS: readonly Tool[];                      // theo đúng thứ tự phím 1–6
export function commandFor(tool: Tool, plot: number, view: PlotView, selectedCrop: CropId | null, seed: number): Command | null;

// session.ts
export type SessionEvent =
  | { type: 'changed' } | { type: 'rejected'; reason: RejectReason }
  | { type: 'game'; event: GameEvent } | { type: 'saveFailed' };
export class Session {
  constructor(repo: FarmRepository, clock: () => number, randomSeed: () => number);
  readonly startedFresh: boolean;   // true nếu chưa có dữ liệu lưu → UI hỏi tên
  readonly recoveredFromCorrupt: boolean;
  get state(): FarmState;
  now(): number;
  nextSeed(): number;
  dispatch(cmd: Command): boolean;  // true nếu lệnh được chấp nhận
  on(listener: (e: SessionEvent) => void): () => void;
}

// text.ts
export const GAME_TITLE = 'Vườn Nhà';
export const REJECT_TEXT: Record<RejectReason, string>;
export const TOOL_NAME: Record<Tool, string>;             // Cuốc, Hạt giống, Tưới, Bắt sâu, Nhổ cỏ, Hái
export const INCIDENT_NAME: Record<IncidentKind, string>; // Khô đất, Sâu, Cỏ
export function formatDuration(ms: number): string;       // '45 giây', '4 phút 05 giây', '1 giờ 30 phút'
export function formatGold(n: number): string;            // dấu chấm ngăn nghìn: '1.250'
```

Bố cục bản đồ (cố định):

- Hàng 0–2 `sky` (không đi được). Hàng 3 `fence` suốt chiều ngang.
- Chòi (`barn`): cột 2–5, hàng 4–6. `BARN_DOOR` = cột 3, hàng 7. `SPAWN` = cột 4, hàng 8.
- Luống A: ô đất 0–11, cột 12–17, hàng 5–6 (ô 0–5 hàng 5, ô 6–11 hàng 6).
- Luống B: ô đất 12–23, cột 21–26, hàng 5–6.
- Luống C: ô đất 24–35, cột 12–17, hàng 10–11.
- Quầy (`stall`): cột 22–24, hàng 10–11. `STALL_FRONT` = cột 23, hàng 12.
- Đường đất (`path`): hàng 8 và hàng 13 suốt chiều ngang; cột 9 từ hàng 4 đến 15.
- Cây (`tree`): (0,4), (28,4), (28,14), (1,15).
- Còn lại là `grass`.

`commandFor`:

| Trạng thái ô | Kết quả |
|---|---|
| `locked` | `unlockPlot` với mọi công cụ |
| `wild` + `hoe` | `till` |
| `tilled` + `seed` + có `selectedCrop` | `sow` (dùng `seed` truyền vào) |
| `growing` + `water`/`bug`/`weed` | `treat` `dry`/`pest`/`weed` |
| `ripe` + `hand` | `harvest` |
| còn lại | `null` |

`Session`:

- Khởi tạo: `repo.load(clock())`. `none` → `newFarm('Nông dân')`, `startedFresh = true`. `corrupt` → vườn mới, `recoveredFromCorrupt = true`, `startedFresh = true`.
- `dispatch`: `applyCommand(state, cmd, clock())`. Bị từ chối → phát `rejected`, trả `false`. Thành công → thay `state`, phát từng `game`, phát `changed`, gọi `repo.save`; lần đầu tiên `save` trả `false` thì phát `saveFailed` (chỉ một lần trong đời đối tượng).
- `nextSeed()` trả `randomSeed()` ép về số nguyên trong `0..2**32-1`.

- [ ] **Step 1:** Viết kiểm thử thất bại:
  - **layout:** `MAP` có 17 hàng × 30 cột; 36 `plotCell` khác nhau, đều là `soil` và đi được; `plotAt(plotCell(i)) === i`; `plotCell(0)` = (12,5), `plotCell(11)` = (17,6), `plotCell(12)` = (21,5), `plotCell(35)` = (17,11); `BARN_DOOR`, `STALL_FRONT`, `SPAWN` đi được; từ `SPAWN` có đường tới cả 36 ô đất, `BARN_DOOR` và `STALL_FRONT` (dùng `findPath`).
  - **pathfinding:** lưới nhỏ tự dựng trong test: đường thẳng có độ dài đúng; vòng qua tường; đích bị tường vây kín → `null`; đích ngoài lưới → `null`; `from == to` → `[]`; mỗi bước liền kề 4 hướng. `nearestWalkable` của một ô `fence` trả ô đi được cách 1 ô; của ô ngoài bản đồ (−5, −5) và (100, 100) trả ô đi được, không ném; lưới không có ô đi được → `null`. Bản đồ thật: `findPath(SPAWN, {col:0,row:0}, isWalkable)` là `null` và trả về ngay (đặt `timeout` test 200 ms).
  - **interaction:** mỗi dòng của bảng một ca; `seed` + ô `tilled` + `selectedCrop` null → `null`; `hoe` trên ô `growing` → `null`; `hand` trên ô `growing` → `null`; lệnh `sow` mang đúng `seed` truyền vào.
  - **session:** với `MemoryRepository` trống → `startedFresh`, tên `Nông dân`; `dispatch(till 0)` → `true`, nghe được `changed`, repo có bản lưu; `dispatch(till 0)` lần hai → `false`, nghe được `rejected` với `wrong_state`, repo không ghi thêm; tạo `Session` thứ hai trên cùng repo → `startedFresh` false, ô 0 là `tilled`; repo có `load` trả `corrupt` → `recoveredFromCorrupt`; repo có `save` luôn trả `false` → sau 3 lệnh thành công chỉ nghe đúng 1 `saveFailed` và `state` vẫn cập nhật; `nextSeed` với `randomSeed` trả 1.5, −3, `2**40` đều cho số nguyên hợp lệ.
  - **text:** `REJECT_TEXT` có đủ mọi `RejectReason` và không chuỗi rỗng; `formatDuration(45_000)` = `'45 giây'`, `(245_000)` = `'4 phút 05 giây'`, `(5_400_000)` = `'1 giờ 30 phút'`, `(0)` = `'0 giây'`; `formatGold(1250)` = `'1.250'`, `(500)` = `'500'`.
- [ ] **Step 2:** `npm test` → FAIL.
- [ ] **Step 3:** Viết năm file. `findPath` dùng tìm theo chiều rộng (lưới 510 ô, không cần A*).
- [ ] **Step 4:** `npm test` → PASS.
- [ ] **Step 5:** Commit: `Add layout, pathfinding, tool mapping and session`.

---

### Task 7: Cảnh game: bản đồ, nhân vật, chó

**Files:**
- Create: `src/game/assets.ts`, `src/game/scenes/FarmScene.ts`
- Modify: `src/main.ts`, `index.html`

**Interfaces:**
- Consumes: `layout`, `pathfinding`, `Session`.
- Produces:

```ts
// assets.ts
export type AssetKey =
  | `tile_${TileKind}` | 'soil_wild' | 'soil_tilled' | 'soil_locked'
  | `crop_${CropId}_${0 | 1 | 2 | 3}` | `incident_${IncidentKind}`
  | 'player' | 'dog' | 'barn' | 'stall';
export function registerPlaceholderTextures(scene: Phaser.Scene): void; // tạo mọi AssetKey bằng Graphics
// FarmScene.ts
export class FarmScene extends Phaser.Scene {
  constructor(session: Session);
  onPlotClicked?: (plot: number) => void;        // Task 8 gắn vào
  onBuildingReached?: (b: 'barn' | 'stall') => void;
  onArrivedAtPlot?: (plot: number) => void;
  walkToPlot(plot: number): void; walkToBuilding(b: 'barn' | 'stall'): void;
  facingPlot(): number | null;                   // ô đất nhân vật đang đứng trên hoặc quay mặt vào
  showFloatingText(text: string): void;          // chữ nổi trên đầu nhân vật
  setBusy(ms: number): void;                     // khóa di chuyển và hành động trong lúc hoạt ảnh
}
```

Hành vi:

- Phaser: 960×540, `Scale.FIT` + `CENTER_BOTH`, `pixelArt: true`, gắn vào `#game`. Camera nhìn phần trên của bản đồ 960×544.
- Hình tạm: mỗi loại ô một màu khác nhau rõ ràng; nhân vật là hình người đơn giản có đánh dấu hướng mặt; cây 4 giai đoạn khác nhau về kích thước và màu theo từng loại; ba biểu tượng sự cố khác nhau.
- Nhân vật xuất hiện ở `SPAWN`. Đi bằng mũi tên/WASD với tốc độ 140 px/giây, không đi vào ô không đi được, không ra khỏi bản đồ; nhớ hướng mặt cuối cùng.
- Bấm chuột: đổi toạ độ ra ô; nếu ô không đi được thì dùng `nearestWalkable`; `findPath` rồi đi lần lượt qua tâm các ô. Bấm phím đi trong lúc đang đi theo đường thì hủy đường. Không có đường → đứng yên.
- Bấm vào ô đất → gọi `onPlotClicked` nếu có, mặc định `walkToPlot`. Đi tới nơi → `onArrivedAtPlot`. Bấm vào chòi/quầy → đi tới `BARN_DOOR`/`STALL_FRONT` rồi gọi `onBuildingReached`.
- Chó: đi theo nhân vật, giữ khoảng cách chừng 1,5 ô, đứng yên khi nhân vật đứng yên; chỉ trang trí, không chặn đường.
- Biển tên trên đầu nhân vật lấy từ `session.state.playerName`, cập nhật khi có `changed`.
- Thứ tự vẽ theo toạ độ y để nhân vật đi sau chòi thì bị che.

- [ ] **Step 1:** Viết `assets.ts` và `FarmScene.ts` theo hành vi trên; `main.ts` tạo `LocalStorageRepository(window.localStorage)`, `Session(repo, Date.now, () => Math.floor(Math.random() * 2 ** 32))`, rồi khởi động Phaser.
- [ ] **Step 2:** `npm run build` → không lỗi kiểu. `npm test` → PASS.
- [ ] **Step 3:** Chạy `npm run dev`, mở trong trình duyệt và kiểm tra tận mắt (dùng kỹ năng `run` hoặc công cụ trình duyệt nếu có): bản đồ hiện đúng bố cục; đi 4 hướng bằng phím; không đi xuyên hàng rào, chòi, quầy, cây; bấm chuột vào cỏ thì đi tới; bấm vào mái chòi thì đi tới cửa chòi; bấm lên trời thì không kẹt; chó đi theo; đổi kích thước cửa sổ thì khung co giãn giữ tỉ lệ; console không có lỗi. Ghi lại điều đã kiểm và điều chưa kiểm được.
- [ ] **Step 4:** Commit: `Add farm scene with walking character and dog`.

---

### Task 8: Trồng trọt trong cảnh, HUD, thanh công cụ, hộp thoại

**Files:**
- Create: `src/game/ui/hud.ts`, `src/game/ui/toolbar.ts`, `src/game/ui/dialogs.ts`, `src/game/ui/ui.css`
- Modify: `src/game/scenes/FarmScene.ts`, `src/main.ts`, `index.html`

**Interfaces — Produces:**

```ts
export function mountHud(root: HTMLElement, session: Session): void;
export interface ToolbarApi { tool(): Tool; selectedCrop(): CropId | null; select(tool: Tool): void }
export function mountToolbar(root: HTMLElement, session: Session): ToolbarApi;
export function openStall(session: Session): void;      // quầy hạt giống
export function openBarn(session: Session): void;       // kho
export function openNamePrompt(session: Session): void; // đặt/đổi tên
export function toast(text: string): void;
export function isDialogOpen(): boolean;
```

Hành vi:

- UI là HTML trong `#ui`, phủ lên canvas và co giãn cùng tỉ lệ với khung game. Chữ dùng phông hệ thống (`system-ui`), không tải phông ngoài.
- **Ô đất trong cảnh:** mỗi khung hình vẽ lại theo `plotView(plot, session.now())`: nền đất theo trạng thái, hình cây theo `stage`, biểu tượng cho từng sự cố đang có. Ô `locked` là ô khóa kế tiếp thì hiện biển giá (`plotUnlockCost`, và cấp yêu cầu nếu chưa đủ).
- **Thông tin ô:** rê chuột vào ô đất, hoặc `facingPlot()` khác null, hiện khung nhỏ: tên cây, `formatDuration(remainingMs)` hoặc "Đã chín", tên các sự cố đang có.
- **Hành động:** bấm ô đất → nhân vật đi tới → khi tới nơi lấy `commandFor(toolbar.tool(), plot, view, toolbar.selectedCrop(), session.nextSeed())`. `null` → không làm gì. Có lệnh → `setBusy(350)`, `session.dispatch`. Phím Space làm đúng như vậy với `facingPlot()`. Trong lúc `busy` hoặc `isDialogOpen()` thì bỏ qua mọi thao tác di chuyển và hành động.
- **Phản hồi:** `rejected` → `showFloatingText(REJECT_TEXT[reason])`. `harvested` → chữ nổi `+{qty} {tên cây}`, thêm "(mất {missed} sự cố)" nếu `missed > 0`. `gold` → chữ nổi `+/-{formatGold}`. `levelUp` → `toast` "Lên cấp {level}!" kèm tên các cây vừa mở. `saveFailed` → `toast` "Trình duyệt không cho lưu. Vườn sẽ mất khi đóng trang."
- **HUD:** tên (bấm vào để đổi), cấp, thanh kinh nghiệm `xp - xpForLevel(level)` / `xpForLevel(level+1) - xpForLevel(level)`, vàng. Cập nhật khi `changed`.
- **Thanh công cụ:** 6 nút theo `TOOLS`, phím 1–6 chọn. Nút Hạt giống có danh sách các hạt đang có trong túi kèm số lượng; hết loại đang chọn thì bỏ chọn.
- **Quầy:** liệt kê cả 8 cây: tên, giá, thời gian lớn, số đang có; cây chưa đủ cấp hiện mờ kèm "Cần cấp N"; nút mua 1 và mua 10; nút tắt khi không đủ vàng. Đóng bằng nút hoặc phím Esc.
- **Kho:** liệt kê nông sản đang có: tên, số lượng, giá bán, nút bán 1, bán hết loại đó; nút "Bán tất cả"; kho rỗng hiện "Kho đang trống".
- **Lần chơi đầu** (`session.startedFresh`): mở `openNamePrompt`. `recoveredFromCorrupt` → `toast` "Dữ liệu lưu bị hỏng, đã bắt đầu vườn mới."
- Tới `BARN_DOOR` mở kho, tới `STALL_FRONT` mở quầy.

- [ ] **Step 1:** Viết UI và nối vào `FarmScene`, `main.ts`.
- [ ] **Step 2:** `npm run build` → không lỗi kiểu. `npm test` → PASS.
- [ ] **Step 3:** Chơi thử trong trình duyệt trọn một vòng, bắt đầu từ `localStorage` trống: đặt tên → đi tới quầy mua 6 cải trắng → cuốc 6 ô → gieo → chờ 1 phút, xử lý sự cố nếu hiện → hái → đi tới chòi bán hết → mua tiếp cho đến khi lên cấp 2 → mở ô số 7. Kiểm thêm: tải lại trang giữa vụ thì cây vẫn đúng tiến độ và nhân vật về trước chòi; dùng sai công cụ không gây lỗi; bấm liên tục vào một ô chín chỉ hái một lần; sửa tay `localStorage` thành rác rồi tải lại thì có thông báo và vườn mới; console không có lỗi. Ghi lại điều đã kiểm và điều chưa kiểm được.
- [ ] **Step 4:** Commit: `Add farming interactions, HUD, toolbar and dialogs`.

---

### Task 9: Hình CC0 và tài liệu

**Files:**
- Create: `public/assets/…`, `CREDITS.md`, `README.md`
- Modify: `src/game/assets.ts`, `src/game/scenes/FarmScene.ts`

**Interfaces — Produces:**

```ts
export function preloadAssets(scene: Phaser.Scene): void;          // nạp file trong public/assets
export function registerMissingAsPlaceholders(scene: Phaser.Scene): void; // key nào chưa có texture thì tạo hình tạm
```

- [ ] **Step 1:** Tìm bộ hình CC0 phù hợp (nhân vật 4 hướng có hoạt ảnh đi, chó, cỏ, đất, hàng rào, nhà, cây trồng theo giai đoạn). Mở trang nguồn của từng bộ và đọc giấy phép; chỉ dùng nếu trang ghi rõ CC0 / public domain. Không lấy được bộ nào phù hợp cho một nhóm hình thì giữ hình tạm cho nhóm đó.
- [ ] **Step 2:** Chép các file cần dùng vào `public/assets/`, viết `CREDITS.md`: tên bộ, tác giả, URL trang nguồn, giấy phép, ngày tải, danh sách `AssetKey` dùng từ bộ đó, và danh sách `AssetKey` còn là hình tạm.
- [ ] **Step 3:** Đổi `FarmScene` sang `preloadAssets` + `registerMissingAsPlaceholders`; thêm hoạt ảnh đi cho nhân vật nếu bộ hình có. Không đổi `AssetKey` nào và không sửa gì ngoài `assets.ts` và phần nạp/hoạt ảnh trong `FarmScene.ts`.
- [ ] **Step 4:** Viết `README.md` bằng tiếng Việt: game là gì, cách chạy (`npm install`, `npm run dev`), cách chơi (phím, chuột), cách chạy kiểm thử, cấu trúc thư mục ba phần, nơi chỉnh số liệu (`src/rules/data.ts`), nơi thay hình.
- [ ] **Step 5:** `npm test` → PASS; `npm run build` → thành công; mở bản build bằng `npx vite preview` và chơi lại vòng ở Task 8 Step 3; kiểm tab Network không có yêu cầu nào ra ngoài `localhost`.
- [ ] **Step 6:** Commit: `Add CC0 art, credits and README`.
