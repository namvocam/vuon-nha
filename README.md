# Vườn Nhà

Game nông trại 2D chạy trong trình duyệt. Bạn điều khiển một nhân vật đi lại trong vườn
để cuốc đất, gieo hạt, chăm cây, thu hoạch, bán nông sản và lên cấp. Cây lớn theo giờ thật,
kể cả khi bạn đã đóng trang.

Phần 2 thêm chơi cùng bạn bè: mỗi người có tài khoản, vườn lưu trên máy chủ, kết bạn,
sang thăm vườn bạn để giúp hoặc hái trộm, để lại lời nhắn trên bảng tin và xem nhật ký
những ai đã ghé vườn mình. Bạn bè không cần cùng có mặt: bạn sang vườn lúc chủ vắng,
chủ vườn thấy lại mọi thứ khi vào game.

## Chạy trên máy

Cần Node.js 22 trở lên.

```
npm install
npm run dev
```

Mở địa chỉ mà lệnh in ra (mặc định `http://localhost:5173`). Lệnh `npm run dev` chạy cả
trang game lẫn API (`/api/...`) trong cùng một máy chủ.

Dữ liệu được lưu ở một trong hai chỗ, tùy file `.env.local` ở thư mục gốc
(mẫu: `.env.example`):

| `.env.local` | Dữ liệu lưu ở đâu |
|---|---|
| Không có, hoặc để trống `SUPABASE_URL` và `SUPABASE_SECRET_KEY` | Trong bộ nhớ của máy chủ dev. Tắt máy chủ là mất hết. Đủ để chơi thử. |
| Có `SUPABASE_URL` và `SUPABASE_SECRET_KEY` | Trong dự án Supabase đó. |
| Thêm `VUON_NHA_STORE=memory` | Ép dùng bộ nhớ dù đã có hai biến Supabase. |

### Chuẩn bị Supabase (làm một lần)

1. Tạo một dự án tại [supabase.com](https://supabase.com).
2. Mở **SQL Editor**, dán toàn bộ nội dung file `supabase/schema.sql`, bấm **Run**.
   File này chạy lại nhiều lần được và không xóa dữ liệu đang có.
3. Mở **Project Settings > API Keys**, lấy địa chỉ dự án và **khóa bí mật** (`sb_secret_...`),
   ghi vào `.env.local`:

   ```
   SUPABASE_URL=https://<mã dự án>.supabase.co
   SUPABASE_SECRET_KEY=sb_secret_...
   ```

Game không dùng Supabase Auth và không nối thẳng vào Postgres: máy chủ của game gọi API
của Supabase bằng khóa bí mật. Mọi bảng và hàm mang tiền tố `vuon_nha_`, bật RLS và không
có chính sách nào, nên khóa công khai (`sb_publishable_...`) không đọc ghi được gì.

> **Khóa bí mật có toàn quyền trên dự án Supabase.** Chỉ đặt nó trong `.env.local` (đã nằm
> trong `.gitignore`) và trong Environment Variables của Vercel. Không commit, không dán vào
> code chạy trong trình duyệt, không gửi qua chat. Nếu lỡ lộ, vào Supabase tạo khóa mới và
> xóa khóa cũ.

### Các lệnh

| Lệnh | Việc |
|---|---|
| `npm run dev` | Chạy bản phát triển (trang game + API), tự tải lại khi sửa code |
| `npm test` | Chạy kiểm thử tự động. Không cần mạng. |
| `npm run test:supabase` | Chạy kiểm thử kho dữ liệu với Supabase thật trong `.env.local`. Tạo các tài khoản thử tên `zz_test_...` rồi tự xóa. |
| `npm run build` | Kiểm tra kiểu và đóng gói trang game ra `dist/` |
| `npm run build:api` | Đóng gói máy chủ thành `api/index.js` cho Vercel (xem dưới) |
| `npm run preview` | Chạy thử bản đã đóng gói (cũng có API) |

## Đưa lên mạng (Vercel)

Trang game là trang tĩnh trong `dist/`; API là một hàm Vercel duy nhất, `api/index.js`.

1. Đẩy repo lên GitHub (hoặc GitLab, Bitbucket).
2. Ở [vercel.com](https://vercel.com): **Add New > Project**, chọn repo. Vercel đọc
   `vercel.json`: build bằng `npm run build`, thư mục ra `dist`, mọi `/api/...` chuyển về
   hàm `api/index.js`.
3. Trong dự án Vercel, mở **Environment Variables**, thêm `SUPABASE_URL` và
   `SUPABASE_SECRET_KEY` (giá trị như trong `.env.local`).
4. Bấm **Deploy**. Sau này đổi biến môi trường thì phải deploy lại mới có hiệu lực.
5. Mở địa chỉ Vercel cấp, đăng ký một tài khoản, cuốc một ô, tải lại trang: vẫn đăng nhập
   và ô vẫn đã cuốc là xong.

Nếu thiếu hai biến Supabase, API trên Vercel chạy bằng bộ nhớ: tài khoản và vườn sẽ biến
mất bất cứ lúc nào. Đừng để vậy ở bản thật.

**Về `api/index.js`.** Đây là file sinh ra từ `src/server/` và `src/rules/` bằng
`npm run build:api`, được commit cùng mã nguồn. Gói thành một file để hàm trên Vercel
không phải tự tìm các file TypeScript khác trong `src/` (tài liệu Vercel không nói rõ
việc đó có chạy với dự án `"type": "module"` hay không). **Mỗi lần sửa `src/server` hoặc
`src/rules`, chạy lại `npm run build:api` rồi commit.** Quên thì `npm test` báo lỗi ở
`tests/server/vercelEntry.test.ts`.

**Giới hạn gói Hobby của Vercel** (đọc từ tài liệu Vercel ngày 30/12/2026, có thể đổi):
mỗi lần gọi hàm tối đa 300 giây (game tự đặt 15 giây trong `vercel.json`), 1.000.000 lần
gọi hàm mỗi tháng, 4 giờ CPU và 360 GB-giờ bộ nhớ mỗi tháng, thân yêu cầu tối đa 4,5 MB.
Mỗi người đang mở game gọi API khoảng một lần mỗi phút cộng một lần cho mỗi thao tác.

Bản này chưa được chạy thử trên Vercel thật (cần tài khoản Vercel của bạn).

## Cách chơi

- **Đi lại:** phím mũi tên hoặc W A S D, hoặc bấm chuột vào chỗ muốn tới.
- **Chọn công cụ:** bấm thanh công cụ ở dưới, hoặc phím 1–6
  (Cuốc, Hạt giống, Tưới, Bắt sâu, Nhổ cỏ, Hái).
- **Dùng công cụ:** bấm vào ô đất (nhân vật tự đi tới), hoặc đứng cạnh ô rồi nhấn phím cách.
- **Mua hạt:** đi tới quầy hạt giống. **Bán nông sản:** đi tới chòi.
- **Mở thêm đất:** bấm vào ô đất có biển giá khi đã đủ cấp và đủ vàng.

Một vụ: cuốc đất hoang → gieo hạt → xử lý khô đất, sâu, cỏ khi có biểu tượng trên ô → hái khi chín.
Sự cố phải xử lý trước khi cây chín; mỗi sự cố bỏ lỡ làm mất 15% sản lượng.

### Chơi cùng bạn bè

- **Tài khoản:** lần đầu vào game, chọn **Đăng ký**: tên đăng nhập (3–20 ký tự gồm chữ
  thường, số, gạch dưới), mật khẩu (từ 8 ký tự) và tên hiển thị. Không có cách lấy lại
  mật khẩu đã quên. Sai mật khẩu 5 lần thì tài khoản bị khóa 5 phút.
- **Kết bạn:** nút **Bạn bè** ở góc trên phải → thẻ **Tìm bạn**, gõ ít nhất 3 ký tự đầu
  của tên đăng nhập → **Kết bạn**. Người kia đồng ý ở thẻ **Lời mời**. Nút Bạn bè có chấm
  đỏ ghi số lời mời đang chờ. Tối đa 50 bạn.
- **Sang thăm:** thẻ **Bạn bè** → **Sang thăm**. Ở vườn bạn, bạn có bốn công cụ:
  Tưới, Bắt sâu, Nhổ cỏ và Hái trộm. Bấm **Về nhà** để quay lại vườn mình.
- **Giúp:** xử lý sự cố trên cây của bạn. Mỗi lần giúp bạn được 1 kinh nghiệm, tối đa 30
  mỗi ngày; quá số đó vẫn giúp được nhưng không thêm kinh nghiệm.
- **Hái trộm:** chỉ hái được cây đã chín. Mỗi lần lấy 10% sản lượng của ô (ít nhất 1 quả);
  mỗi người chỉ hái một lần mỗi ô mỗi vụ; cả vụ mất tối đa 30%. Quả hái được vào kho của bạn.
- **Bảng tin:** tấm bảng gỗ cạnh chòi. Chủ vườn và bạn của chủ vườn viết được lời nhắn
  (tối đa 200 ký tự, mỗi 10 giây một lời). Chủ vườn xóa được mọi lời trên bảng mình;
  người viết xóa được lời của mình.
- **Nhật ký:** trên bảng tin của vườn mình có thẻ **Nhật ký**, ghi ai đã giúp, ai đã hái trộm.
- **Thông báo:** bảng tin hiện dấu chấm than đỏ khi có lời nhắn hoặc nhật ký mới. Mỗi lần
  vào game, nếu có gì mới thì hiện một dòng "Lúc bạn vắng: ...".

Vườn lưu theo tài khoản, nên chơi được trên nhiều máy. Mở game ở hai thẻ cùng lúc cũng
được: thẻ nào lệch thì tự lấy lại vườn mới nhất từ máy chủ.

## Cấu trúc

```
src/rules/     Luật chơi: trạng thái vườn, lệnh, bảng cây, sự cố, cấp, giúp và hái trộm.
               Hàm thuần, không dùng Phaser, DOM, đồng hồ hay số ngẫu nhiên của máy.
               Chạy ở cả trình duyệt lẫn máy chủ.
src/shared/    Kiểu của mọi yêu cầu và câu trả lời API, dùng chung hai phía.
src/server/    Máy chủ: một hàm (Request) => Response, tự phân đường bên trong.
  routes/      Tài khoản, vườn, bạn bè, thăm vườn, bảng tin và nhật ký.
  store.ts     Giao diện kho dữ liệu; memoryStore.ts (bộ nhớ), supabaseStore.ts (Supabase).
src/net/       Phía trình duyệt: gọi API, đồng hồ theo giờ máy chủ, hàng đợi lệnh.
src/game/      Bản đồ, tìm đường, nhân vật, giao diện.
  scenes/      Cảnh Phaser.
  ui/          Đăng nhập, bảng thông tin, thanh công cụ, hộp thoại (HTML phủ lên canvas).
api/index.js   Máy chủ đóng gói cho Vercel (file sinh ra, xem phần Vercel).
supabase/      schema.sql: bảng và hàm trong Supabase.
tests/         Kiểm thử, cùng cấu trúc với src/.
tests-integration/  Kiểm thử chạy với Supabase thật.
docs/          Bản thiết kế và kế hoạch.
```

Mọi thao tác của người chơi là một lệnh. Ở vườn mình, trình duyệt áp lệnh ngay bằng
`applyCommand(state, cmd, now)` trong `src/rules` rồi gửi lên máy chủ; máy chủ chạy lại
đúng hàm đó với giờ của máy chủ và lấy kết quả của mình làm chuẩn. Ở vườn bạn, trình duyệt
gửi lệnh và chờ máy chủ trả lời. Trình duyệt không bao giờ tự gửi lên "vườn của tôi bây
giờ như thế này".

## Chỉnh game

- **Số liệu** (giá hạt, thời gian lớn, sản lượng, kinh nghiệm, công thức cấp, giá mở ô,
  phần trăm hái trộm, kinh nghiệm giúp mỗi ngày): `src/rules/data.ts`.
- **Giới hạn phía máy chủ:** số bạn, số lời mời, tìm bạn: `src/server/routes/friends.ts`;
  nhịp gửi lời nhắn và số lời hiện ra: `src/server/routes/board.ts`; độ dài lời nhắn:
  `src/server/validate.ts`; số lời nhắn và dòng nhật ký được giữ: `src/server/store.ts`
  (và hai con số 200, 100 trong `supabase/schema.sql`); phiên đăng nhập và khóa tài khoản:
  `src/server/auth.ts`.
- **Nhịp hỏi thông báo:** `src/game/online.ts`.
- **Bố cục vườn:** `src/game/layout.ts`.
- **Chữ hiển thị:** `src/game/text.ts`, `src/game/friendsText.ts`.
- **Hình:** xem `CREDITS.md` và phần đầu `src/game/assets.ts`.

Sửa `src/rules` hoặc `src/server` xong nhớ chạy `npm run build:api`.
