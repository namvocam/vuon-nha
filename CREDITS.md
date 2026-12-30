# Nguồn hình

Toàn bộ hình trong game hiện được **vẽ bằng code** lúc khởi động
(`src/game/assets.ts`), là hình tự tạo cho dự án này. Game không dùng file hình,
phông chữ hay thư viện hình nào từ bên ngoài, và không tải gì từ mạng lúc chạy.

| Nhóm hình | Tên trong code (`AssetKey`) | Nguồn |
|---|---|---|
| Nền: cỏ, đường đất, hàng rào, trời | `tile_grass`, `tile_path`, `tile_fence`, `tile_sky` | Vẽ bằng code |
| Cây bóng mát, chòi, quầy | `tile_tree`, `barn`, `stall` | Vẽ bằng code |
| Bảng tin và dấu báo tin mới | `board`, `board_badge` | Vẽ bằng code |
| Ô đất | `soil_wild`, `soil_tilled`, `soil_locked` | Vẽ bằng code |
| Cây trồng, 8 loại × 4 giai đoạn | `crop_<mã cây>_<0..3>` | Vẽ bằng code |
| Biểu tượng sự cố | `incident_dry`, `incident_pest`, `incident_weed` | Vẽ bằng code |
| Nhân vật, chó | `player`, `dog` | Vẽ bằng code |

## Thay bằng hình khác

1. Đặt file hình vào `public/assets/`.
2. Khai báo trong bảng `ASSET_FILES` ở `src/game/assets.ts`: tên `AssetKey` → đường dẫn file.
   Hình nào có khai báo thì dùng file; hình nào không có thì vẫn vẽ bằng code.
3. Giữ đúng kích thước và điểm neo ghi ở đầu `src/game/assets.ts`.
4. Ghi vào bảng trên: tên bộ hình, tác giả, địa chỉ trang nguồn, giấy phép, ngày tải.

Chỉ dùng hình CC0 / public domain hoặc hình tự vẽ. Trước khi đưa một bộ hình vào,
mở trang nguồn và đọc giấy phép của chính bộ đó.

## Thư viện

- [Phaser](https://phaser.io) — giấy phép MIT.
