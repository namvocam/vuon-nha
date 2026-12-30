# Vườn Nhà — phần 2: tài khoản, kết bạn, sang thăm vườn, lời nhắn

Ngày: 2026-12-30
Trạng thái: chờ người dùng duyệt
Nối tiếp: `2026-12-30-vuon-nha-web-design.md` (phần 1, đã xây xong)

## Mục đích

Người dùng muốn Vườn Nhà có cảm giác chơi cùng người thật: **kết bạn được, chơi
online, giao tiếp được với nhau**. Phần 1 chỉ chơi một mình, vườn nằm trong
trình duyệt, không ai thấy vườn của ai.

Phần này thêm tài khoản, máy chủ giữ vườn, danh sách bạn bè, sang thăm vườn bạn
lúc bạn ấy vắng (tưới giúp, trộm rau), và giao tiếp bằng **lời nhắn để lại**
trên bảng tin của vườn cùng nhật ký vườn.

## Người dùng đã quyết định

- Giao tiếp theo **kiểu A: để lại lời nhắn**, không phải gặp nhau trực tiếp
  ("tạm thời hãy chọn A"). Chữ "tạm thời" nghĩa là kiểu gặp nhau trực tiếp có
  thể được làm sau; phần này không làm nhưng không được chặn đường.
- Máy chủ theo **hướng 2: hàm chạy theo yêu cầu trên Vercel, kèm Postgres thuê
  ngoài**.
- Cơ sở dữ liệu là **dự án Supabase mà người dùng đã có**, đang dùng cho dự án
  `D:\my-project\nextjs-weekly-events`; lấy thông tin kết nối từ đó.
- Từ phần 1, vẫn giữ: nhiều người chơi theo kiểu sang thăm vườn khi chủ vắng;
  vườn phần 1 không mang sang, ai cũng bắt đầu vườn mới khi có tài khoản.

Mọi thứ còn lại trong tài liệu này là đề xuất của Claude. Người dùng đã đọc bản
tóm tắt (tài khoản, kết bạn, sang thăm, bảng tin, nhật ký, thông báo, an toàn)
và không phản đối, nhưng chưa duyệt từng con số.

## Mục tiêu

- Đăng ký, đăng nhập; vườn lưu trên máy chủ, mở máy nào cũng chơi tiếp được.
- Tìm người chơi theo tên đăng nhập, gửi lời mời, đồng ý hoặc từ chối, hủy kết
  bạn.
- Sang thăm vườn của bạn: nhân vật của mình đi lại trong vườn bạn, xử lý sự cố
  giúp hoặc hái trộm một phần nhỏ ở ô đã chín.
- Để lại lời nhắn trên bảng tin của vườn bạn; chủ vườn đọc và trả lời.
- Chủ vườn biết chuyện gì đã xảy ra lúc vắng qua nhật ký vườn và số thông báo.
- Máy chủ là nơi quyết định: mọi lệnh chạy lại bằng đúng luật trong
  `src/rules`, theo giờ máy chủ.

## Không làm trong phần này

- Nhiều nhân vật cùng đi lại trong một vườn, chat tức thời, biết bạn đang
  online hay không.
- Tin nhắn riêng giữa hai người (chỉ có bảng tin của vườn).
- Email, lấy lại mật khẩu, đổi mật khẩu, đăng nhập bằng Google/Facebook.
- Chặn người dùng, báo cáo vi phạm, bộ lọc từ ngữ, công cụ quản trị.
- Bảng xếp hạng, tặng quà, trao đổi vật phẩm.
- Chơi không cần mạng. Từ phần này game cần đăng nhập và cần máy chủ.
- Mang vườn `localStorage` của phần 1 lên tài khoản.
- Điều khiển cảm ứng, âm thanh, bản desktop.

## Điều phải tránh

- **Tin kết quả do trình duyệt gửi lên.** Trình duyệt chỉ gửi *lệnh*; trạng
  thái vườn, số hạt ngẫu nhiên lúc gieo và thời điểm đều do máy chủ quyết định.
- **Lưu mật khẩu hoặc mã phiên ở dạng đọc được.**
- **Lời nhắn chạy được như HTML.** Lời nhắn và tên chỉ được hiển thị như chữ
  thuần.
- **Chủ vườn mất trắng vì bị trộm.** Có trần cho tổng số bị trộm mỗi vụ.
- **Hai thao tác cùng lúc làm hỏng vườn** (chủ hái đúng lúc bạn trộm, hai bạn
  cùng trộm một ô). Mỗi thay đổi trên một vườn phải nguyên tử.
- **Cày kinh nghiệm bằng cách hai tài khoản giúp nhau liên tục.** Có trần kinh
  nghiệm giúp mỗi ngày.
- **Hỏi máy chủ quá dày** làm vượt gói miễn phí.
- **Luật chơi lẫn vào code máy chủ hoặc code hiển thị.** Luật trộm và giúp nằm
  trong `src/rules`, vẫn là hàm thuần.
- Các điều phải tránh của phần 1 vẫn giữ nguyên (không sao chép game có sẵn,
  chỉ dùng hình CC0 hoặc tự tạo, chữ tiếng Việt có dấu).

## Ràng buộc

- Code hiện có: TypeScript, Phaser, Vite, Vitest. `src/rules` là hàm thuần,
  không phụ thuộc gì ngoài TypeScript chuẩn; phải giữ như vậy.
- Máy người dùng: Windows 11, có Node.js, npm và Docker.
- **Supabase dùng chung với dự án khác.** Dự án kia chỉ có `SUPABASE_URL` và
  `SUPABASE_SECRET_KEY` (trong `.env.local`), kết nối bằng `@supabase/supabase-js`
  từ phía máy chủ; không có chuỗi kết nối Postgres hay mật khẩu cơ sở dữ liệu.
  Vì vậy phần này cũng đi qua `supabase-js` với khóa bí mật, không mở kết nối
  Postgres trực tiếp.
- Cơ sở dữ liệu đó đã có bảng `public.accounts` và `public.event_progress` cùng
  hàm `increment_event_spin` của dự án kia. **Không được đụng tới chúng.** Mọi
  bảng và hàm của game mang tiền tố `vuon_nha_`.
- Khóa bí mật có toàn quyền trên cơ sở dữ liệu, kể cả dữ liệu của dự án kia. Nó
  chỉ được nằm trong biến môi trường phía máy chủ, không bao giờ vào gói code
  gửi cho trình duyệt, không vào git.
- Lúc viết tài liệu này, tên máy chủ trong `SUPABASE_URL` **không phân giải
  được** (DNS báo không tồn tại), nghĩa là dự án Supabase đang bị tạm dừng hoặc
  đã bị xóa. Người dùng phải khôi phục nó trong Supabase Dashboard, hoặc đưa
  thông tin của một dự án khác, trước khi lớp dữ liệu thật chạy được. Việc xây
  không bị chặn: mọi thứ trừ bước nối Supabase thật đều chạy với lớp dữ liệu
  trong bộ nhớ.
- Chạy thử trên máy người dùng: API chạy bằng một trình chạy cục bộ, nối tới
  cùng dự án Supabase đó. Không có cơ sở dữ liệu riêng cho việc thử, nên tài
  khoản tạo lúc thử nằm chung với tài khoản thật; chấp nhận ở giai đoạn này.
  Không cần Docker.
- Đưa lên mạng: Vercel (trang tĩnh và hàm API cùng một tên miền). Việc tạo tài
  khoản Vercel, đặt biến môi trường và bấm deploy là việc của người dùng; người
  xây viết hướng dẫn từng bước trong README và làm cho cấu hình sẵn sàng, không
  tự deploy.
- Gói miễn phí của Vercel giới hạn số hàm trong một lần deploy và thời gian
  chạy mỗi hàm; người xây phải kiểm tra con số hiện hành trên trang của Vercel.
  Để an toàn, toàn bộ API đi qua **một hàm duy nhất** tự phân đường bên trong.

## Các hướng đã cân nhắc

**Kiểu giao tiếp**

| Hướng | Được | Mất |
|---|---|---|
| A. Để lại lời nhắn, sang thăm lúc chủ vắng | Máy chủ đơn giản, hosting miễn phí được, đúng hướng đã chọn ở phần 1 | Không gặp nhau trực tiếp, lời nhắn tới chậm tối đa khoảng một phút |
| B. Gặp nhau trực tiếp, chat tức thời | Thấy nhau đi lại, nói chuyện ngay | Máy chủ giữ kết nối liên tục, khó hosting miễn phí, khối lượng gấp vài lần |

**Người dùng chọn A**, tạm thời.

**Cách dựng máy chủ**

| Hướng | Được | Mất |
|---|---|---|
| 1. Một máy chủ Node riêng + SQLite | Chạy cục bộ bằng một lệnh, nâng lên kiểu B ngay trên máy chủ đó | Hosting miễn phí thường không giữ ổ đĩa |
| 2. Hàm trên Vercel + Postgres thuê ngoài | Hosting miễn phí ổn định, không lo máy chủ ngủ | Hai dịch vụ phải cấu hình, chạy thử cục bộ rườm rà hơn, lên kiểu B sau này phải thêm một dịch vụ giữ kết nối |
| 3. Trình duyệt ghi thẳng vào Firebase/Supabase | Ít code máy chủ nhất | Luật chơi không chạy phía máy chủ, trộm và giúp dễ bị gian lận |

Claude đề xuất 1. **Người dùng chọn 2.**

Để không chặn đường lên kiểu B: phần xử lý yêu cầu viết thành các hàm nhận
`Request` trả `Response` theo chuẩn web, không dính vào Vercel; lớp dữ liệu nằm
sau một giao diện. Sau này chạy chính các hàm đó trong một máy chủ thường trực
được.

**Trình duyệt chờ máy chủ hay làm trước**

| Hướng | Được | Mất |
|---|---|---|
| Chờ máy chủ trả lời rồi mới đổi màn hình | Đơn giản, không bao giờ lệch | Mỗi nhát cuốc trễ vài trăm mili giây, tệ hơn lúc hàm khởi động nguội |
| Làm ngay trên trình duyệt, gửi lệnh theo hàng đợi, lấy trạng thái máy chủ làm chuẩn | Vẫn mượt như phần 1 | Phải xử lý lúc hai bên lệch nhau |

Claude chọn cách thứ hai cho vườn của mình, cách thứ nhất cho thao tác trong
vườn bạn (trộm, giúp), vì ở đó kết quả phụ thuộc vào người khác.

## Thiết kế

### Hành trình người chơi

1. Mở game → màn hình **Đăng nhập / Đăng ký**. Đăng ký cần tên đăng nhập, mật
   khẩu và tên hiển thị (tên trên biển của nhân vật).
2. Vào vườn của mình, chơi như phần 1. Góc trên có nút **Bạn bè** kèm chấm đỏ
   ghi số việc mới.
3. Bấm **Bạn bè** → bảng có ba mục: *Bạn bè*, *Lời mời*, *Tìm bạn*.
4. Tìm theo tên đăng nhập → **Kết bạn**. Bên kia thấy lời mời ở lần hỏi máy
   chủ kế tiếp, bấm **Đồng ý** hoặc **Từ chối**.
5. Trong danh sách bạn, bấm **Sang thăm** → cảnh đổi sang vườn của bạn, nhân
   vật của mình đứng trước chòi của họ.
6. Trong vườn bạn: tưới, bắt sâu, nhổ cỏ giúp; hái trộm ở ô đã chín; đi tới
   **bảng tin** để đọc và viết lời nhắn. Bấm **Về nhà** để quay lại.
7. Chủ vườn vào game: chấm đỏ báo có việc mới. Mở **bảng tin** ở vườn mình để
   đọc lời nhắn và trả lời; mở **nhật ký** để xem ai đã giúp, ai đã trộm.

### Tài khoản

- **Tên đăng nhập:** 3–20 ký tự, chỉ `a–z`, `0–9`, `_`; lưu chữ thường; duy
  nhất; không đổi được. Đây là thứ dùng để tìm bạn.
- **Mật khẩu:** 8–72 ký tự. Lưu dạng băm có muối bằng thuật toán băm mật khẩu
  chuẩn (scrypt của Node hoặc tương đương).
- **Tên hiển thị:** chính là `playerName` của vườn, theo luật đặt tên đang có;
  đổi được như phần 1; không cần duy nhất.
- **Phiên đăng nhập:** mã ngẫu nhiên đủ dài, gửi cho trình duyệt trong cookie
  `HttpOnly`, `SameSite=Lax`, `Secure` khi chạy trên mạng; máy chủ chỉ lưu bản
  băm của mã. Hết hạn sau 30 ngày không dùng. Đăng xuất xóa phiên.
- Trang và API cùng tên miền, nên không cần mở CORS. Yêu cầu làm thay đổi dữ
  liệu chỉ nhận `POST`/`DELETE` với thân JSON.
- **Chống dò mật khẩu:** sai 5 lần liên tiếp cho một tên đăng nhập thì khóa
  đăng nhập tên đó 5 phút.
- Đăng ký xong là có ngay một vườn mới (`newFarm`), không cần xác nhận gì.
- Quên mật khẩu thì mất tài khoản; màn hình đăng ký nói rõ điều này.

### Vườn trên máy chủ

- Mỗi tài khoản một vườn, lưu nguyên `FarmState` dạng JSON kèm một số phiên bản
  tăng dần mỗi lần đổi.
- Trình duyệt gửi `Command`; máy chủ nạp vườn, gọi `applyCommand(state, cmd,
  giờ máy chủ)`, lưu, trả về vườn mới, các sự kiện và giờ máy chủ.
- Lệnh `sow`: máy chủ **bỏ số ngẫu nhiên trình duyệt gửi, tự sinh số của mình**.
- Mỗi lần đổi một vườn phải nguyên tử. Vì đi qua `supabase-js` nên không có
  giao dịch nhiều bước từ phía Node: ghi một vườn bằng một lệnh cập nhật có
  điều kiện "số phiên bản vẫn là N", không khớp thì nạp lại và thử lại. Thao
  tác đụng hai vườn (trộm) ghi cả hai trong **một hàm Postgres** gọi qua RPC,
  hàm đó kiểm tra số phiên bản của cả hai vườn và ghi nhật ký trong cùng một
  giao dịch. Luật chơi vẫn chạy bằng TypeScript; hàm SQL chỉ ghi kết quả đã
  tính, không chứa luật.
- `FarmState` lên `version: 2` vì có thêm trường cho việc trộm (xem dưới). Dữ
  liệu `version: 1` chỉ tồn tại trong `localStorage` phần 1 và không được nạp.

**Phía trình duyệt, vườn của mình:**

- Áp lệnh ngay bằng `applyCommand` với giờ đã chỉnh theo máy chủ, để màn hình
  phản hồi tức thì như phần 1; đồng thời xếp lệnh vào hàng đợi gửi lên máy chủ
  theo đúng thứ tự, từng lệnh một.
- Khi hàng đợi rỗng và máy chủ trả lời lệnh cuối, lấy **vườn của máy chủ** thay
  cho vườn đang hiện. Thường hai bên giống nhau, trừ lịch sự cố của ô vừa gieo
  (do số ngẫu nhiên của máy chủ) và những gì bạn bè đã làm trong lúc đó.
- Nếu máy chủ từ chối một lệnh: bỏ các lệnh còn chờ, lấy vườn của máy chủ, hiện
  thông báo ngắn "Vườn vừa được cập nhật lại".
- Mất mạng hoặc máy chủ lỗi: thử lại vài lần; vẫn không được thì hiện thông báo
  chặn màn hình "Mất kết nối" với nút **Thử lại**, không cho thao tác tiếp để
  người chơi không làm việc sẽ bị mất.
- **Gửi lại không được áp hai lần** (Claude tự quyết): mỗi lệnh kèm số phiên
  bản vườn mà trình duyệt đang dựa vào, hoặc một số thứ tự. Nếu máy chủ đã áp
  lệnh đó mà câu trả lời bị mất, lần gửi lại không được mua, bán hay hái thêm
  lần nữa.
- **Cùng tài khoản mở ở hai thẻ hoặc hai máy** (Claude tự quyết): không xử lý
  riêng. Thẻ nào lệch thì bị máy chủ từ chối và lấy lại vườn của máy chủ như
  trên; lần hỏi thông báo mỗi 60 giây cũng kéo vườn về đúng.
- Phiên hết hạn: quay về màn hình đăng nhập.
- **Giờ:** mỗi câu trả lời của máy chủ kèm giờ máy chủ; trình duyệt giữ độ lệch
  và dùng `Date.now() + độ lệch` cho mọi hiển thị và mọi lần áp lệnh trước.

### Bạn bè

- **Tìm:** gõ tên đăng nhập, tìm theo phần đầu của tên, tối đa 10 kết quả, mỗi
  kết quả hiện tên đăng nhập, tên hiển thị, cấp. Phải gõ ít nhất 3 ký tự.
- **Lời mời:** gửi cho người chưa là bạn và chưa có lời mời đang chờ giữa hai
  người. Nếu bên kia đã gửi lời mời cho mình trước thì gửi lời mời nghĩa là
  đồng ý luôn. Mỗi người có tối đa 20 lời mời đi đang chờ.
- **Trả lời:** đồng ý thì thành bạn hai chiều; từ chối thì xóa lời mời, người
  gửi không được báo.
- **Hủy kết bạn:** một bên bấm là xong cho cả hai, không báo cho bên kia. Lời
  nhắn cũ vẫn nằm trên bảng tin cho tới khi chủ vườn xóa.
- Tối đa **50 bạn** mỗi người.
- **Danh sách bạn** hiện mỗi người: tên hiển thị, tên đăng nhập, cấp, số ô đang
  chín, số ô đang có sự cố, nút **Sang thăm**, nút **Hủy kết bạn** (có hỏi
  lại). Sắp theo số ô đang chín giảm dần, rồi theo tên.

### Sang thăm vườn bạn

- Chỉ sang được vườn của người đang là bạn.
- Cảnh là cùng bản đồ, vẽ theo vườn của bạn. Nhân vật và chó là của mình. Một
  dải chữ trên cùng ghi "Vườn của *tên hiển thị*" và nút **Về nhà**.
- Không thấy nhân vật của chủ vườn hay của khách khác.
- Thanh công cụ chỉ còn bốn món: **Tưới, Bắt sâu, Nhổ cỏ, Hái trộm**. Chòi và
  quầy hạt giống không mở được; ô chưa mở không bấm được.
- Vẫn phải đi tới ô rồi mới làm được, như phần 1.
- Mỗi thao tác gửi lên máy chủ, **chờ trả lời** rồi mới đổi màn hình (nhân vật
  làm hoạt ảnh trong lúc chờ). Câu trả lời kèm vườn mới nhất của bạn, nên màn
  hình luôn theo kịp những gì chủ vườn hoặc khách khác vừa làm.
- Vườn bạn cũng được nạp lại mỗi 60 giây khi đang thăm.
- Rê chuột hoặc đứng cạnh ô vẫn hiện tên cây, thời gian còn lại, sự cố; thêm
  dòng "Đã bị hái trộm N quả" nếu có.

**Giúp:** dùng đúng công cụ lên ô đang lớn có sự cố tương ứng.

- Sự cố được tính là đã xử lý cho chủ vườn (chủ không bị trừ sản lượng).
- Khách được 1 kinh nghiệm mỗi lần, **tối đa 30 kinh nghiệm giúp mỗi ngày**
  (ngày tính theo giờ Việt Nam). Quá trần vẫn giúp được, chỉ không được kinh
  nghiệm, và chữ nổi lên ghi "Đã giúp (hết lượt nhận kinh nghiệm hôm nay)".
- Chủ vườn không được kinh nghiệm cho sự cố do khách xử lý.

**Trộm:** dùng **Hái trộm** lên ô đã chín.

- Gọi *sản lượng vụ* là sản lượng sau khi trừ sự cố bị bỏ lỡ (con số chủ sẽ
  nhận nếu không ai trộm). Khi cây đã chín con số này không đổi nữa.
- Mỗi lần trộm lấy `max(1, làm tròn xuống 10% sản lượng vụ)` quả.
- **Trần mỗi vụ:** tổng bị trộm không quá `max(1, làm tròn xuống 30% sản lượng
  vụ)` quả. Lần trộm cuối chỉ lấy phần còn lại dưới trần.
- Mỗi khách trộm **một lần mỗi vụ** trên mỗi ô.
- Quả trộm được vào kho của khách. Trộm không được kinh nghiệm.
- Khi chủ hái: nhận sản lượng vụ trừ số đã bị trộm; kinh nghiệm hái không đổi.
- Cây không tự mất; ô chín nằm đó cho tới khi chủ hái.
- Bị từ chối thì hiện chữ nổi: "Cây chưa chín", "Bạn đã hái ở ô này rồi", "Ô
  này không còn gì để hái trộm".

Ví dụ: cải trắng sản lượng 8 → mỗi lần trộm 1 quả, trần 2 quả, chủ còn ít nhất
6. Dưa hấu sản lượng 22 → mỗi lần 2 quả, trần 6 quả, chủ còn ít nhất 16.

**Thay đổi trong `src/rules`:**

- `Planting` thêm `stolen: number` (tổng đã bị trộm) và `thieves: string[]`
  (mã tài khoản đã trộm vụ này). Vụ mới bắt đầu bằng `0` và `[]`.
- `harvest` trừ `stolen` khỏi số quả chủ nhận; sự kiện `harvested` thêm số bị
  trộm để màn hình ghi "(bị hái trộm N)".
- Hai hàm thuần mới, tách khỏi `applyCommand` vì chúng đụng tới vườn người
  khác:
  - giúp: nhận vườn chủ, ô, loại sự cố, giờ → vườn chủ mới, hoặc lý do từ chối.
    Dùng chung phần kiểm tra với `treat`.
  - trộm: nhận vườn chủ, vườn khách, mã khách, ô, giờ → hai vườn mới và số quả,
    hoặc lý do từ chối.
- Trần kinh nghiệm giúp mỗi ngày do máy chủ đếm (cần biết ngày), rồi mới cộng
  kinh nghiệm cho khách bằng một hàm của `rules`, để việc lên cấp vẫn đi qua
  cùng một chỗ.
- Các con số (10%, 30%, 30 kinh nghiệm/ngày) nằm trong `src/rules/data.ts`.

### Bảng tin

- Mỗi vườn có một **bảng tin**: một vật mới trên bản đồ, đứng cạnh chòi, chặn
  đường đi như chòi. Bấm vào thì nhân vật đi tới rồi mở hộp thoại. Vị trí cụ
  thể do người xây chọn, miễn không che luống và đường đi.
- Ai viết được: **chủ vườn và bạn của chủ vườn**. Ai đọc được: cũng những
  người đó.
- Lời nhắn: 1–200 ký tự sau khi cắt khoảng trắng đầu cuối, chữ thuần, giữ
  nguyên dấu tiếng Việt, không xuống dòng.
- Hộp thoại hiện 50 lời nhắn mới nhất, mới nhất ở trên, mỗi dòng: tên hiển thị
  người viết (lấy lúc xem, không phải lúc viết), thời gian tương đối ("5 phút
  trước"), nội dung. Dưới cùng là ô nhập và nút **Gửi**.
- Chủ vườn trả lời bằng cách viết lên bảng tin của chính mình; không có luồng
  trả lời riêng. Muốn nói với một người cụ thể thì sang bảng tin vườn họ.
- **Xóa:** chủ vườn xóa được mọi lời nhắn trên bảng của mình; người viết xóa
  được lời nhắn của mình.
- **Giới hạn:** mỗi người gửi nhiều nhất 1 lời nhắn mỗi 10 giây; mỗi bảng giữ
  200 lời nhắn mới nhất, cũ hơn tự xóa.

```
┌ Bảng tin — Vườn của Lan ─────────────────────── [×] ┐
│ Minh · 5 phút trước                            [Xóa] │
│   Tưới giúp rồi nhé, nhớ sang hái dâu!               │
│ Lan · 1 giờ trước                              [Xóa] │
│   Cảm ơn mọi người đã ghé                            │
│ Hoa · hôm qua                                  [Xóa] │
│   Xin 2 quả cà chua nha :)                           │
│ ...                                                  │
│ [ Viết lời nhắn...                         ] [ Gửi ] │
└──────────────────────────────────────────────────────┘
```

(Nút **Xóa** chỉ hiện ở những dòng người đang xem được phép xóa.)

### Nhật ký vườn

- Chỉ chủ vườn xem được, mở từ một nút trong hộp thoại bảng tin của vườn mình
  (hai thẻ: *Lời nhắn*, *Nhật ký*).
- Mỗi dòng là một việc khách đã làm: "Minh tưới giúp ô 4", "Hoa hái trộm 2 quả
  Cà chua ở ô 7", kèm thời gian tương đối.
- Giữ 100 dòng mới nhất mỗi vườn.

### Thông báo

- Trình duyệt hỏi máy chủ **khi vào game và mỗi 60 giây**, chỉ khi thẻ trình
  duyệt đang được nhìn thấy. Câu trả lời gồm: số lời mời đang chờ, số lời nhắn
  mới trên bảng của mình, số dòng nhật ký mới, và vườn mới nhất của mình (để
  thấy ô bị trộm, sự cố được giúp).
- Vườn mới nhất chỉ được lấy thay cho vườn đang hiện khi hàng đợi lệnh rỗng.
- "Mới" nghĩa là sau lần cuối chủ vườn mở thẻ tương ứng (*Lời nhắn*, *Nhật
  ký*); mở thẻ thì máy chủ ghi lại mốc đã xem. Lời nhắn do chính mình viết
  không tính là mới.
- Nút **Bạn bè** mang chấm đỏ ghi số lời mời. Bảng tin trong vườn mình có biểu
  tượng nhỏ khi có lời nhắn hoặc nhật ký mới. Lần hỏi đầu tiên sau khi vào
  game, nếu có gì mới thì hiện một dòng tóm tắt: "Lúc bạn vắng: 2 lời nhắn, 3
  lượt giúp, 1 lượt hái trộm".

### Màn hình

```
┌────────────────────────────────────────────────────────────┐
│ [Lan] Cấp 3 ▓▓▓░░ 120/200  Vàng: 1.250   [Bạn bè ②][Kho][?]│
│ ...                                                        │
│  [chòi] [bảng tin •]                                       │
```

```
┌ Bạn bè ──────────────────────────────────────── [×] ┐
│ [ Bạn bè (4) ] [ Lời mời (2) ] [ Tìm bạn ]           │
│ Minh  @minh92    Cấp 5  chín: 3  sự cố: 1 [Sang thăm]│
│ Hoa   @hoa_xinh  Cấp 2  chín: 0  sự cố: 2 [Sang thăm]│
│ ...                                                  │
└──────────────────────────────────────────────────────┘
```

Khi đang thăm:

```
┌────────────────────────────────────────────────────────────┐
│ Vườn của Minh (@minh92) · Cấp 5                  [Về nhà]  │
│ ...                                                        │
│ [Tưới][Bắt sâu][Nhổ cỏ][Hái trộm]                          │
└────────────────────────────────────────────────────────────┘
```

Hộp thoại và nút dùng cùng kiểu HTML phủ lên canvas như phần 1.

### API

Tất cả dưới `/api`, thân và trả lời là JSON, mọi trả lời kèm giờ máy chủ. Lỗi
trả mã HTTP phù hợp và một mã lý do ngắn; chữ hiển thị tiếng Việt nằm ở trình
duyệt. Danh sách này là hình dạng dự kiến; người xây được đổi tên và gộp tách.

| Việc | Ai gọi được |
|---|---|
| Đăng ký, đăng nhập, đăng xuất | Ai cũng được / người đã đăng nhập |
| Lấy tài khoản và vườn của mình | Đã đăng nhập |
| Gửi một lệnh lên vườn của mình | Đã đăng nhập |
| Hỏi thông báo (kèm vườn của mình) | Đã đăng nhập |
| Tìm người theo tên đăng nhập | Đã đăng nhập |
| Danh sách bạn và lời mời; gửi, đồng ý, từ chối lời mời; hủy kết bạn | Đã đăng nhập |
| Lấy vườn của một người | Bạn của người đó |
| Giúp, trộm trên vườn của một người | Bạn của người đó |
| Đọc bảng tin, viết lời nhắn | Chủ vườn và bạn của chủ vườn |
| Xóa lời nhắn | Chủ vườn hoặc người viết |
| Đọc nhật ký, ghi mốc đã xem | Chủ vườn |

Khi trả vườn của người khác, máy chủ chỉ gửi những gì cần để vẽ: tên hiển thị,
tên đăng nhập, cấp, các ô đất, và với mỗi ô là khách hiện tại đã trộm hay chưa.
Không gửi vàng, túi hạt, kho, danh sách mã tài khoản đã trộm.

### Dữ liệu

Postgres của Supabase, truy cập qua `supabase-js` bằng khóa bí mật. Các bảng dự
kiến, tên thật mang tiền tố `vuon_nha_` (người xây quyết định cột và chỉ mục):

| Bảng | Chứa |
|---|---|
| Tài khoản | mã, tên đăng nhập, băm mật khẩu, ngày tạo, số lần sai và hạn khóa, số kinh nghiệm giúp hôm nay và ngày tương ứng, mốc đã xem lời nhắn, mốc đã xem nhật ký |
| Phiên | băm mã phiên, tài khoản, hạn |
| Vườn | tài khoản, `FarmState` dạng JSON, số phiên bản, giờ cập nhật |
| Quan hệ bạn bè | hai tài khoản, trạng thái (đang chờ / là bạn), ai gửi, ngày |
| Lời nhắn | mã, vườn của ai, người viết, nội dung, giờ |
| Nhật ký | mã, vườn của ai, ai làm, loại việc, ô, cây, số quả, giờ |

Lược đồ nằm trong một file SQL chạy lại được nhiều lần (`create ... if not
exists`), người dùng dán vào **Supabase Dashboard > SQL Editor**, giống cách dự
án kia đang làm. Mọi bảng bật RLS và không có chính sách nào, các hàm RPC chỉ
cấp quyền cho `service_role`, để khóa công khai không đọc ghi được gì. Tài khoản
và phiên đăng nhập là của game tự quản lý trong các bảng này; không dùng
Supabase Auth.

### Cấu trúc code

| Phần | Chứa gì | Được phụ thuộc vào |
|---|---|---|
| `src/rules` | Như phần 1, thêm luật giúp và trộm | Không gì ngoài TypeScript chuẩn |
| `src/server` | Xử lý yêu cầu (hàm `Request` → `Response`), xác thực, phân quyền bạn bè, giới hạn tần suất, giao diện lớp dữ liệu, bản Supabase và bản trong bộ nhớ | `rules`, `@supabase/supabase-js` |
| `supabase/` | File SQL tạo bảng và hàm | — |
| `api/` | Điểm vào cho Vercel: một hàm duy nhất gọi sang `src/server` | `src/server` |
| `src/net` | Phía trình duyệt: gọi API, hàng đợi lệnh, độ lệch giờ, hỏi thông báo | `rules` |
| `src/game` | Như phần 1, thêm màn hình đăng nhập, bảng Bạn bè, chế độ thăm vườn, bảng tin, nhật ký | `rules`, `net`, Phaser |
| `src/storage` | Không còn dùng lúc chạy; người xây quyết định xóa hay giữ | — |

`src/server` không được nhập gì từ `src/game` hay Phaser. `Session` hiện đang
áp lệnh rồi lưu đồng bộ; nó được đổi để áp lệnh rồi đẩy vào hàng đợi mạng, và
nhận vườn từ máy chủ. Cảnh vườn nhận thêm một chế độ "đang thăm" với vườn chỉ
đọc và bộ công cụ rút gọn.

### Chạy trên máy và đưa lên mạng

- **Trên máy:** chép `SUPABASE_URL` và `SUPABASE_SECRET_KEY` từ
  `D:\my-project\nextjs-weekly-events\.env.local` sang `.env.local` của dự án
  này; dán file SQL vào SQL Editor một lần; `npm run dev` chạy cả trang và API
  (Vite chuyển tiếp `/api` sang trình chạy API cục bộ).
- Có thêm chế độ chạy API với lớp dữ liệu trong bộ nhớ (một biến môi trường),
  để chơi thử được khi chưa có Supabase; dữ liệu mất khi tắt.
- **Trên mạng:** README có hướng dẫn từng bước: đặt hai biến môi trường trên
  Vercel, deploy.
- Bí mật chỉ nằm trong biến môi trường; có file mẫu `.env.example`; `.env` và
  `.env.local` được thêm vào `.gitignore` (hiện chưa có).

### Kiểm thử

- `rules`: viết kiểm thử trước cho giúp và trộm — số quả mỗi lần, trần mỗi vụ,
  một lần mỗi khách, lần trộm cuối lấy phần còn lại, chủ hái sau khi bị trộm,
  giúp tính là đã xử lý, mọi trường hợp bị từ chối, vụ mới xóa dấu vết trộm.
- `server`: kiểm thử các hàm xử lý với lớp dữ liệu trong bộ nhớ — đăng ký
  trùng tên, sai mật khẩu và khóa, phiên hết hạn, người lạ không xem được vườn
  và bảng tin, lời mời hai chiều, trần bạn bè, số ngẫu nhiên của trình duyệt bị
  bỏ, trần kinh nghiệm giúp theo ngày, giới hạn gửi lời nhắn, quyền xóa, lời
  nhắn chứa thẻ HTML được trả về nguyên văn dạng chữ.
- Lớp dữ liệu Supabase: một bộ kiểm thử chạy với dự án Supabase thật, gồm cả
  trường hợp hai lệnh trộm cùng lúc trên một ô không vượt trần. Bộ này chạy
  bằng lệnh riêng, chỉ tạo và dọn các tài khoản thử có tên bắt đầu bằng một
  tiền tố riêng, không đụng bảng của dự án kia. `npm test` không cần mạng.
- `net`: hàng đợi lệnh giữ thứ tự, lấy vườn máy chủ khi rỗng, xử lý bị từ chối.
- `game`: chơi thử trong trình duyệt với **hai tài khoản** trọn vòng: đăng ký,
  kết bạn, sang thăm, giúp, trộm, viết lời nhắn, chủ vườn thấy thông báo, đọc,
  trả lời, xóa.

## Để người xây quyết định

- Thư viện băm mật khẩu, cách chạy API cục bộ, cách phân đường trong hàm duy
  nhất.
- Việc nào ghi bằng lệnh cập nhật có điều kiện, việc nào cần hàm RPC.
- Tên đường dẫn API, tên bảng, cột, chỉ mục, tên file và lớp.
- Vị trí bảng tin trên bản đồ, hình của nó (CC0 hoặc tạo bằng code, ghi vào
  `CREDITS.md`), bố cục chi tiết các hộp thoại.
- Số lần thử lại và khoảng chờ khi mất mạng.
- Giữ hay xóa `src/storage`.
- Chia phần này thành mấy đợt xây. Gợi ý: (1) tài khoản và vườn trên máy chủ,
  (2) bạn bè và sang thăm với giúp và trộm, (3) bảng tin, nhật ký, thông báo,
  (4) cấu hình deploy và hướng dẫn.
