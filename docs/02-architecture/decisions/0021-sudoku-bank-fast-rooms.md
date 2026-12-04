# ADR 0021: Sudoku Arcade — kho đề dựng sẵn + biến đổi theo seed, tin `focus` chung, khởi động server sớm

- Trạng thái: Đã chấp nhận
- Ngày: 2026-12-04

## Bối cảnh

CR-030 thêm game Arcade **Sudoku** (Cổ điển + Killer, 4 độ khó) chơi một mình hoặc chơi chung qua
phòng `arcade` ([ADR 0020](0020-arcade-coop-rooms.md)), và yêu cầu **tạo phòng nhanh**. Ràng buộc:

- Đề phải tất định theo seed (server và mọi máy trong phòng ra cùng một đề) và luôn **đúng một lời
  giải**. Sinh đề Sudoku khó bằng tìm kiếm + kiểm duy nhất tốn từ vài chục ms tới vài giây (Killer
  còn chậm hơn vì phải chia lồng và kiểm tổng) — không chấp nhận được trong `onCreate` của phòng trên
  Render Free (CPU yếu) và cũng làm trang chơi một mình giật.
- Độ khó phải đúng cảm nhận người chơi: đo bằng kỹ thuật suy luận cần dùng, không chỉ số ô cho sẵn.
- Chơi chung cần thấy **ô người khác đang chọn** (đặc biệt trên điện thoại, nơi không có con trỏ
  rê). Đưa ô đang chọn vào state đồng bộ thì mỗi lần di chuyển gửi lại cả `snapshot` cho cả phòng và
  ăn vào giới hạn 10 hành động/giây — có thể làm rơi lệnh điền số.
- Đo trên server live (2026-12-04): tạo phòng ~0,33 s và state đầu ~0,07 s khi server thức; khi
  Render Free đang ngủ, lần tạo phòng đầu chờ tới vài chục giây — đây là phần chậm chính.

## Quyết định

1. **Kho đề dựng sẵn + biến đổi theo seed.** Một script dựng kho đề ngoại tuyến (sinh, kiểm duy nhất,
   chấm độ khó bằng bộ giải kỹ thuật) ghi ra file dữ liệu gọn trong `packages/arcade/src/sudoku/`.
   Lúc chơi, `generate(mode, difficulty, seed)` chọn một đề trong kho theo seed rồi áp các phép biến
   đổi giữ lời giải và độ khó: hoán vị dải/chồng, hoán vị hàng trong dải và cột trong chồng, chuyển vị;
   riêng **Cổ điển** thêm đổi nhãn chữ số. **Killer không đổi nhãn chữ số** (tổng lồng sẽ đổi và mất
   tính duy nhất); lồng biến đổi cùng lưới. Chi phí O(1), không tìm kiếm.
2. **Độ khó theo kỹ thuật**: Dễ (chỉ đơn ẩn/đơn lộ), Vừa (thêm chỉ hướng, khối–hàng, cặp lộ/ẩn), Khó
   (thêm bộ ba/bộ bốn, X-Wing), Chuyên gia (cần Swordfish/XY-Wing trở lên; Killer: không ô cho sẵn nào
   — "ít gợi ý nhất"). Bảng ngưỡng đầy đủ ở [đặc tả](../../01-product/arcade-sudoku.md). Test kiểm mọi đề
   trong kho: đúng một lời giải, đúng bậc; và ≥ 10.000 seed mỗi chế độ (chia đều 4 độ khó): tất định,
   biến đổi vẫn đúng một lời giải.
3. **Tin `focus` chung cho mọi game Arcade**: client gửi `focus` `{ target: string | null }` (mã ngắn
   do game đặt, vd. `"c40"` = ô 40); server kiểm zod, chung giới hạn với con trỏ, chuyển cho người khác
   kèm `id`, nhớ giá trị cuối của từng người để gửi cho người vào sau, xoá khi rời phòng. **Không vào
   state.** Game sau (vd. nối thú chọn ô) dùng lại được.
4. **Số đã điền là state chung; ghi chú bút chì là của riêng từng người** (chỉ trên máy, lưu
   sessionStorage) — tránh bảng ghi chú chồng chéo và giảm dung lượng `snapshot`.
5. **Khởi động server sớm**: mọi trang game Arcade gọi `/healthz` của game server (không cần đọc kết
   quả, tối đa một lần mỗi vài phút) ngay khi mở trang, để thời gian Render thức dậy trùng với lúc người
   chơi đọc/chọn; tải trước chunk kết nối khi rê/chạm nút chơi chung; lấy token Supabase song song với
   tải chunk; trang Sudoku vẽ bảng ngay từ seed trong lúc phòng đang nối.

## Các phương án đã cân nhắc

| Phương án | Ưu | Nhược |
| --- | --- | --- |
| Kho đề dựng sẵn + biến đổi (chọn) | O(1), độ khó ổn định đã chấm sẵn, hàng triệu biến thể mỗi đề gốc | Dữ liệu kho tăng kích thước chunk Sudoku vài chục KiB; cần script dựng kho |
| Sinh đề lúc chạy (đào ô + kiểm duy nhất) | Không cần dữ liệu | Chậm và thất thường (nhất là Chuyên gia, Killer), chặn `onCreate` |
| Sinh đề lúc chạy trong Web Worker | Không chặn giao diện | Server vẫn phải sinh lại để làm trọng tài; vẫn chậm |
| Ô đang chọn trong state đồng bộ | Không thêm tin nhắn | Mỗi lần di chuyển gửi lại `snapshot` cho cả phòng; tranh giới hạn hành động với lệnh điền số |
| Giữ Render thức bằng cron ping 24/7 | Không bao giờ ngủ | Đốt giờ chạy Free của cả tháng cho mọi dịch vụ; không cần nếu đánh thức đúng lúc có người vào trang |

## Hệ quả

- Tạo phòng Sudoku không tốn CPU sinh đề; phần chờ còn lại là mạng (HTTP giữ chỗ + WebSocket) và
  Render thức dậy, đã được che bằng khởi động sớm.
- Có tin client → server mới (`focus`): **deploy server trước web** ([deployment](../../03-guides/deployment.md)).
- Thêm đề: chạy lại script dựng kho; test kho chặn đề sai. Nếu kho làm chunk Sudoku quá lớn (> ~60 KiB
  gzip) thì tách kho theo độ khó và tải lười.
- Xem lại nếu cần chế độ "đề trong ngày" chung cho mọi người (khi đó seed = ngày) hoặc chuyển khỏi
  Render Free (khi đó bỏ bước khởi động sớm).
- (Bổ sung 2026-12-04, QA CR-031) Tiến độ mang sang phòng có **sàn thời gian**: `elapsedMs` hiệu lực ≥
  `SUDOKU_CARRY_MS_PER_CELL` (1 s) × số ô điền đúng mang sang; `timeMs` kẹp 24 giờ. Chỉ chặn lối tắt ghi
  thống kê ảo qua phòng — thống kê chơi một mình vẫn do máy khách gửi qua RPC, chưa phải chống gian lận đầy đủ.
