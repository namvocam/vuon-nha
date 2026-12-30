# Vườn Nhà — game nông trại web có nhân vật đi lại. Phần 1: chơi một mình

Ngày: 2026-12-30
Trạng thái: người dùng đã đồng ý hướng đi và thiết kế tóm tắt trong hội thoại

## Mục đích

Một game nông trại chạy trong trình duyệt, nhìn 2D từ trên xuống, người chơi
điều khiển một **nhân vật đi lại trong vườn** để trồng trọt. Gợi lại cảm giác
các game nông trại mạng xã hội Việt Nam khoảng 2009–2012: trồng cây theo giờ
thật, quay lại sau vài giờ để thu hoạch, lên cấp, mở rộng vườn.

Lộ trình, làm lần lượt, mỗi phần một bản thiết kế riêng:

1. **Phần 1 (tài liệu này):** chơi một mình trên web, lưu trong trình duyệt.
2. **Phần 2:** tài khoản và bạn bè theo kiểu **sang thăm vườn khi chủ vắng**
   (trộm rau, tưới giúp). Không có nhiều nhân vật đi lại cùng lúc.
3. **Phần 3:** bản desktop, bọc từ bản web.

## Người dùng đã quyết định

- Web làm trước, desktop sau.
- Có nhân vật đi lại trong vườn (theo ảnh mẫu thứ hai người dùng gửi), không
  phải kiểu bấm thẳng vào ô đất, cũng không phải kiểu bảng điều khiển.
- Nhiều người chơi theo kiểu sang thăm vườn ("hướng 2, cho đơn giản").
- Không dùng source PHP `avatar_nong_trai_v13.2` làm nền.

## Mục tiêu

- Nhân vật đi lại mượt bằng bàn phím và bằng chuột.
- Chơi được trọn một vòng: cuốc đất → gieo hạt → chăm sóc → thu hoạch → bán →
  mua hạt mới → lên cấp → mở thêm ô đất và giống cây.
- Cây lớn theo đồng hồ thật, kể cả khi đã đóng trình duyệt.
- Toàn bộ chữ trong game là tiếng Việt có dấu.
- Luật chơi tách khỏi phần hiển thị, để phần 2 chạy lại được trên máy chủ.

## Không làm trong phần 1

- Tài khoản, máy chủ, bạn bè, trộm rau, chat.
- Chăn nuôi, nhà bếp, thương nhân, nhiệm vụ hằng ngày.
- Âm thanh và nhạc.
- Điều khiển cảm ứng cho điện thoại (màn hình phải co giãn được, nhưng chưa
  cần nút ảo).
- Bản desktop.

## Điều phải tránh

- **Sao chép game có sẵn.** Người dùng lấy ảnh *Nông Trại Vui Vẻ* và ảnh game
  *Avatar* làm mẫu về thể loại và bố cục. Chỉ lấy thể loại: vườn 2D nhìn từ
  trên, nhân vật đi lại, luống cây, chòi, hàng rào. Tên game, nhân vật, hình
  vẽ, biểu tượng, cách trang trí cụ thể phải là của riêng. Không vẽ lại theo
  ảnh, không dùng tên "Avatar", "TeaMobi", "Nông Trại Vui Vẻ".
- **Dùng hình không rõ giấy phép.** Chỉ dùng hình CC0 hoặc tự tạo.
- **Luật chơi lẫn trong code hiển thị.**
- **Kết quả phụ thuộc ngẫu nhiên không tái lập được.**

## Ràng buộc

- Máy người dùng: Windows 11, có Node.js và npm, có Docker.
- Thư mục dự án: `d:\my-project\nong-trai`.
- Phần 1 là trang tĩnh, đặt được lên bất kỳ hosting tĩnh miễn phí nào. Chưa
  deploy trong phần 1; chạy bằng máy chủ phát triển trên máy.
- Nơi chạy máy chủ cho phần 2 sẽ quyết định lại ở phần 2 (trước đây chọn Render
  cho Java; nay code là TypeScript nên Vercel cũng dùng được).

## Các hướng đã cân nhắc

**Kiểu nhiều người chơi**

| Hướng | Được | Mất |
|---|---|---|
| 1. Thấy nhau đi lại trực tiếp | Thế giới chung, gặp nhau | Máy chủ giữ kết nối liên tục, khó hosting miễn phí, khối lượng lớn |
| 2. Sang thăm vườn khi chủ vắng | Máy chủ đơn giản, hosting miễn phí dễ | Không gặp nhau trực tiếp |

**Người dùng chọn 2.** Phần 1 không được chặn đường nâng lên hướng 1 sau này:
vị trí nhân vật là dữ liệu hiển thị, không nằm trong luật chơi.

**Nền tảng**

| Hướng | Được | Mất |
|---|---|---|
| A. Java + libGDX, xuất web | Một ngôn ngữ, desktop có sẵn | Xuất web qua công cụ cộng đồng, nặng, khó dò lỗi, phông tiếng Việt phải xử lý riêng |
| B. TypeScript + Phaser | Chạy gốc trên web, có sẵn di chuyển nhân vật, bản đồ ô, va chạm; desktop bọc sau | Không còn Java |
| C. Sửa source PHP tải về | Có sẵn nhiều tính năng và tài khoản | Không có nhân vật, giao diện phải làm lại hết, không có giấy phép, ba lỗ hổng bảo mật |

Chọn B (Claude đề xuất, người dùng đồng ý).

**Hình vẽ**

| Hướng | Được | Mất |
|---|---|---|
| Bộ hình CC0 có sẵn | Đẹp ngay, sạch bản quyền | Phải tìm bộ hợp nhau, phong cách chung chung |
| Vẽ bằng code | Không phụ thuộc bên ngoài | Xấu, nhất là nhân vật |

Chọn bộ hình CC0, có hình tạo bằng code làm dự phòng (xem mục Hình ảnh).

## Thiết kế

### Tên

Tên tạm **Vườn Nhà** (Claude đặt, người dùng có thể đổi). Đặt ở một chỗ duy
nhất trong code.

### Màn hình

Khung game 960×540, co giãn theo cửa sổ và giữ tỉ lệ.

```
┌────────────────────────────────────────────────────────────┐
│ [Tên] Cấp 3 ▓▓▓░░ 120/200   Vàng: 1.250            [Kho][?]│
│ ~~~~~~~~~~~~~~~~~ trời, cây xa ~~~~~~~~~~~~~~~~~~~~~~~~~~~ │
│ ╫══╫══╫══╫══ hàng rào ══╫══╫══╫══╫══╫══╫══╫══╫══╫══╫══╫══╫ │
│  [chòi/kho]            ┌ luống A ───────┐ ┌ luống B ─────┐ │
│                        │ ▢ ▢ ▢ ▢ ▢ ▢    │ │ ▢ ▢ ▢ ▢ ▢ ▢  │ │
│ ░░░░░ đường đất ░░░░░░ │ ▢ ▢ ▢ ▢ ▢ ▢    │ │ ▢ ▢ ▢ ▢ ▢ ▢  │ │
│                        └────────────────┘ └──────────────┘ │
│   (chó)      ☺ nhân vật ┌ luống C ──────┐   [quầy hạt giống]│
│              [biển tên] │ ▢ ▢ ▢ ▢ ▢ ▢   │                  │
│ ░░░░░░░░░░░░░░░░░░░░░░░ │ ▢ ▢ ▢ ▢ ▢ ▢   │                  │
│ [Cuốc][Hạt ▾][Tưới][Bắt sâu][Nhổ cỏ][Hái]                  │
└────────────────────────────────────────────────────────────┘
```

- Bản đồ cố định, dựng từ các ô vuông (tile). Vừa một màn hình, không cuộn.
- Ba luống, mỗi luống 2×6 = 12 ô đất, tổng 36 ô.
- Chòi là **kho**. Quầy hạt giống là **cửa hàng**. Hàng rào, cây, chòi, quầy
  chặn đường đi; cỏ, đường đất và ô đất thì đi qua được.
- Một con chó đi theo nhân vật, chỉ để trang trí.
- Trên đầu nhân vật có biển tên. Tên người chơi nhập ở lần chơi đầu (mặc định
  "Nông dân"), đổi được.
- Ô đất đang có cây: rê chuột hoặc đứng cạnh thì hiện tên cây, thời gian còn
  lại, sự cố đang có. Sự cố hiện biểu tượng nhỏ trên ô.

### Điều khiển

- **Bàn phím:** mũi tên hoặc WASD để đi 4 hướng. Phím cách (Space) dùng công cụ
  đang chọn lên ô đất nhân vật đang đứng hoặc đang quay mặt vào. Phím 1–6 chọn
  công cụ.
- **Chuột:** bấm vào chỗ trống thì nhân vật đi tới đó. Bấm vào ô đất thì nhân
  vật đi tới ô rồi dùng công cụ đang chọn. Bấm vào chòi hoặc quầy thì đi tới
  rồi mở hộp thoại.
- Không có hành động nào thực hiện được từ xa: luôn phải đi tới nơi. Đây là
  điểm khác biệt chính so với kiểu bấm thẳng vào ô.
- Mỗi hành động có một hoạt ảnh ngắn (dưới nửa giây); trong lúc đó không nhận
  hành động khác.
- Công cụ **Hạt** có danh sách chọn loại hạt đang có trong túi.
- Hành động bị từ chối (thiếu vàng, chưa đủ cấp, ô sai trạng thái, hết hạt)
  hiện một dòng thông báo ngắn trên đầu nhân vật.

### Ô đất

| Trạng thái | Chuyển sang bằng |
|---|---|
| Chưa mở | Trả vàng và đủ cấp → Đất hoang |
| Đất hoang | Cuốc → Đất trống |
| Đất trống | Gieo hạt → Đang trồng |
| Đang trồng | Đủ thời gian → Chín |
| Chín | Hái → Đất hoang (phải cuốc lại) |

Mở sẵn 6 ô đầu của luống A. Các ô sau mở theo thứ tự cố định, mỗi ô cần cấp và
vàng tăng dần. Ô chưa mở hiện biển giá; mở bằng cách đi tới và bấm.

### Cây trồng

Cây có 4 hình: hạt, mầm, cây non, chín. Bảng khởi đầu (số liệu của Claude, sẽ
chỉnh khi chơi thử; đặt trong một file dữ liệu):

| Cây | Cấp mở | Giá hạt | Thời gian | Sản lượng | Giá bán/quả | Kinh nghiệm mỗi lần hái |
|---|---|---|---|---|---|---|
| Cải trắng | 1 | 10 | 1 phút | 8 | 3 | 2 |
| Cà rốt | 1 | 25 | 5 phút | 10 | 6 | 5 |
| Ngô | 2 | 60 | 15 phút | 12 | 12 | 10 |
| Khoai tây | 3 | 120 | 30 phút | 14 | 20 | 18 |
| Cà chua | 5 | 250 | 1 giờ | 16 | 35 | 30 |
| Dâu tây | 7 | 500 | 2 giờ | 18 | 60 | 50 |
| Bí ngô | 9 | 900 | 4 giờ | 20 | 95 | 80 |
| Dưa hấu | 12 | 1.600 | 8 giờ | 22 | 150 | 130 |

Vàng ban đầu: 500. Kinh nghiệm tính cho mỗi lần hái một ô, không theo số quả và
không bị trừ vì sự cố.

### Chăm sóc

Ba loại sự cố trong lúc cây lớn: **khô đất**, **sâu**, **cỏ**.

- Lúc gieo, ô nhận một số ngẫu nhiên do bên gọi truyền vào và được lưu lại. Từ
  số đó tính ra lịch sự cố của cả vụ. Cùng số thì luôn ra cùng lịch.
- Mỗi vụ có 0–3 sự cố, nhiều nhất một sự cố mỗi loại, xuất hiện trong khoảng
  10%–90% thời gian lớn.
- Xử lý bằng công cụ tương ứng, mỗi lần được 1 kinh nghiệm.
- Chỉ xử lý được khi cây chưa chín. Cây chín rồi thì sự cố còn lại là bỏ lỡ.
- Lúc hái, mỗi sự cố bỏ lỡ trừ 15% sản lượng (làm tròn xuống, tối thiểu 1 quả).
  Sự cố không làm cây chết, không làm chậm cây.

### Kho, cửa hàng, cấp

- Hạt giống là vật phẩm có số lượng: mua ở quầy, nằm trong túi hạt, mỗi ô gieo
  trừ một hạt. Mua và gieo là hai lệnh riêng.
- Quầy hiện mờ các hạt chưa đủ cấp kèm cấp yêu cầu.
- Hái xong nông sản vào kho, không giới hạn. Ở chòi bán từng loại hoặc bán hết.
- Lên cấp: kinh nghiệm cần tăng dần; hiện thông báo kèm những gì vừa mở.

### Thời gian

- Mọi mốc thời gian là thời điểm thật (mili giây từ 1970).
- Luật chơi không tự đọc đồng hồ; thời điểm hiện tại được truyền vào.
- Mở lại game: trạng thái tính lại theo giờ hiện tại.
- Phần 1 chấp nhận việc chỉnh đồng hồ máy để gian lận.

### Lưu game

- Lưu JSON trong `localStorage` của trình duyệt, có số phiên bản.
- Tự lưu sau mỗi thao tác làm đổi trạng thái.
- Dữ liệu hỏng: chép sang một khóa dự phòng, bắt đầu vườn mới, có thông báo.
- Vị trí nhân vật không lưu; mỗi lần vào game nhân vật đứng trước chòi.
- Vườn phần 1 không mang sang phần 2: khi có tài khoản, mọi người bắt đầu vườn
  mới. Vì vậy không cần lưu nhật ký thao tác.
- Đọc/ghi đi qua một giao diện lưu trữ; phần 2 thêm bản gọi máy chủ.

### Cấu trúc

TypeScript, Phaser, Vite; kiểm thử bằng Vitest.

| Phần | Chứa gì | Được phụ thuộc vào |
|---|---|---|
| `src/rules` | Trạng thái vườn, lệnh, bảng cây, lịch sự cố, cấp | Không gì ngoài TypeScript chuẩn. Không Phaser, không DOM, không `Date.now()`, không `Math.random()` |
| `src/storage` | Giao diện lưu trữ và bản dùng `localStorage` | `rules` |
| `src/game` | Cảnh Phaser, bản đồ, nhân vật, chó, điều khiển, hộp thoại, thanh công cụ | `rules`, `storage`, Phaser |

Mọi hành động của người chơi (cuốc, gieo, tưới, bắt sâu, nhổ cỏ, hái, mua, bán,
mở ô) là một lệnh gửi vào `rules`, nhận lại trạng thái mới hoặc lý do từ chối.
Việc nhân vật phải đứng cạnh ô mới làm được là quy tắc của phần hiển thị, không
nằm trong `rules`.

### Hình ảnh và chữ

- Dùng bộ hình **CC0** (ví dụ các bộ của Kenney) cho nhân vật, chó, cây, đất,
  chòi, hàng rào. Ghi nguồn và giấy phép từng bộ trong `CREDITS.md`. Người xây
  phải tự kiểm tra giấy phép trên trang nguồn trước khi đưa vào.
- Mọi hình đi qua một bảng tra tên → hình, để thay hình mà không sửa code game.
- Nếu không lấy được bộ hình phù hợp, tạo hình tạm bằng code để game vẫn chơi
  được, và nói rõ với người dùng.
- Chữ dùng phông của trình duyệt hoặc một phông web giấy phép mở có đủ dấu
  tiếng Việt, đóng gói kèm chứ không tải từ mạng ngoài lúc chạy.

### Kiểm thử

- `rules`: kiểm thử tự động, viết kiểm thử trước. Chuyển trạng thái ô, cây chín
  đúng giờ, lịch sự cố tái lập được, hạn xử lý sự cố, trừ sản lượng, mua, gieo,
  bán, lên cấp, mở ô, các trường hợp bị từ chối.
- `storage`: lưu rồi đọc lại ra đúng trạng thái; dữ liệu hỏng.
- `game`: chạy trong trình duyệt và chơi thử trọn một vòng.

## Để người xây quyết định

- Phiên bản Phaser, Vite, Vitest (bản ổn định mới nhất).
- Kích thước ô vuông, tốc độ đi, cách tìm đường khi bấm chuột.
- Công thức kinh nghiệm lên cấp và giá mở từng ô, miễn tăng dần và nằm trong
  file dữ liệu.
- Hộp thoại và thanh công cụ vẽ bằng Phaser hay bằng HTML phủ lên trên.
- Bộ hình CC0 cụ thể, màu sắc, hoạt ảnh.
- Tên file, tên lớp, cách chia nhỏ trong từng phần.
