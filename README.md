# Vườn Nhà

Game nông trại 2D chạy trong trình duyệt. Bạn điều khiển một nhân vật đi lại trong vườn
để cuốc đất, gieo hạt, chăm cây, thu hoạch, bán nông sản và lên cấp. Cây lớn theo giờ thật,
kể cả khi bạn đã đóng trang.

Đây là phần 1: chơi một mình, vườn lưu ngay trong trình duyệt (`localStorage`).

## Chạy game

Cần Node.js 20 trở lên.

```
npm install
npm run dev
```

Mở địa chỉ mà lệnh in ra (mặc định `http://localhost:5173`).

| Lệnh | Việc |
|---|---|
| `npm run dev` | Chạy bản phát triển, tự tải lại khi sửa code |
| `npm test` | Chạy kiểm thử tự động |
| `npm run build` | Kiểm tra kiểu và đóng gói ra thư mục `dist/` |
| `npm run preview` | Chạy thử bản đã đóng gói |

Thư mục `dist/` là trang tĩnh, đặt lên hosting tĩnh nào cũng được.

## Cách chơi

- **Đi lại:** phím mũi tên hoặc W A S D, hoặc bấm chuột vào chỗ muốn tới.
- **Chọn công cụ:** bấm thanh công cụ ở dưới, hoặc phím 1–6
  (Cuốc, Hạt giống, Tưới, Bắt sâu, Nhổ cỏ, Hái).
- **Dùng công cụ:** bấm vào ô đất (nhân vật tự đi tới), hoặc đứng cạnh ô rồi nhấn phím cách.
- **Mua hạt:** đi tới quầy hạt giống. **Bán nông sản:** đi tới chòi.
- **Mở thêm đất:** bấm vào ô đất có biển giá khi đã đủ cấp và đủ vàng.

Một vụ: cuốc đất hoang → gieo hạt → xử lý khô đất, sâu, cỏ khi có biểu tượng trên ô → hái khi chín.
Sự cố phải xử lý trước khi cây chín; mỗi sự cố bỏ lỡ làm mất 15% sản lượng.

Muốn chơi lại từ đầu: xóa khóa `vuon-nha.save.v1` trong `localStorage` của trang.

## Cấu trúc

```
src/rules/     Luật chơi: trạng thái vườn, lệnh, bảng cây, sự cố, cấp.
               Hàm thuần, không dùng Phaser, DOM, đồng hồ hay số ngẫu nhiên của máy.
src/storage/   Đọc/ghi vườn (localStorage) và kiểm tra dữ liệu lưu.
src/game/      Bản đồ, tìm đường, nhân vật, giao diện.
  scenes/      Cảnh Phaser.
  ui/          Bảng thông tin, thanh công cụ, hộp thoại (HTML phủ lên canvas).
tests/         Kiểm thử, cùng cấu trúc với src/.
docs/          Bản thiết kế và kế hoạch.
```

Mọi thao tác của người chơi là một lệnh gửi vào `applyCommand(state, cmd, now)` trong
`src/rules`, trả về trạng thái mới hoặc lý do từ chối. Phần 2 (tài khoản, sang thăm vườn
bạn bè) sẽ chạy lại đúng các hàm này trên máy chủ.

## Chỉnh game

- **Số liệu** (giá hạt, thời gian lớn, sản lượng, kinh nghiệm, công thức cấp, giá mở ô):
  `src/rules/data.ts`.
- **Bố cục vườn:** `src/game/layout.ts`.
- **Chữ hiển thị:** `src/game/text.ts` và các file trong `src/game/ui/`.
- **Hình:** xem `CREDITS.md` và phần đầu `src/game/assets.ts`.
