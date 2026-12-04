# ADR 0022: Ghép Tranh Arcade — mảnh cắt theo seed, kéo mảnh chơi chung qua `focus` + con trỏ, vẽ bằng DOM + canvas 2D

- Trạng thái: Đã chấp nhận
- Ngày: 2026-12-04

## Bối cảnh

CR-031 thêm game Arcade thứ ba **Ghép Tranh** (jigsaw): 8 bức tranh gốc × 4 độ khó (12 → 108 mảnh,
Chuyên gia thêm xoay mảnh), chơi một mình hoặc chơi chung qua phòng `arcade`
([ADR 0020](0020-arcade-coop-rooms.md)). Ràng buộc:

- Máy chủ là trọng tài (bất biến 2): vị trí mảnh, nhóm mảnh đã dính nhau, mảnh đã vào bảng phải là
  state chung do server quyết; mọi máy trong phòng phải ra cùng hình mảnh và cùng chỗ rải mảnh.
- Chơi chung phải **thấy bạn đang kéo mảnh nào, kéo tới đâu** theo thời gian thực. Gửi vị trí mảnh
  bằng `action` mỗi khung hình sẽ vượt giới hạn 10 hành động/giây và gửi lại `snapshot` (vài KB với
  108 mảnh) cho cả phòng ở mỗi bước.
- Chỉ một canvas WebGL mỗi lúc (bất biến 4, ADR 0010) — không dùng WebGL/Phaser cho trang Arcade.
- Phải chơi được trên điện thoại 375 px: 108 mảnh trên bảng rộng 12 mảnh chỉ còn ~28 px/mảnh.
- Tranh là tài sản tự vẽ (không ảnh chụp, không lấy tài sản của ai); tải riêng từng bức khi chọn.

## Quyết định

1. **Mảnh cắt tất định theo seed** trong `packages/arcade/src/jigsaw/`: lưới `cols × rows` theo độ
   khó; mỗi cạnh trong có lồi/lõm và độ lệch hình chọn bằng `createRng(seed)` của `@brain-rizz/shared`; cạnh
   viền phẳng. Hàm thuần trả đường viền mảnh (chuỗi path SVG theo đơn vị mảnh) để mọi máy vẽ giống
   nhau. Chỗ rải mảnh ban đầu (và góc xoay ở Chuyên gia) cũng tất định theo seed. Không lưu hình mảnh
   trong state: ai cũng sinh lại được từ `(picture, difficulty, seed)`.
2. **State chung chỉ ghi kết quả thả mảnh**: hành động `drop` (nhóm, toạ độ mới, góc xoay) và
   `rotate`. Server kiểm "hít": gần đúng chỗ trên bảng (cùng góc 0) → mảnh/nhóm **khoá vào bảng**;
   gần đúng chỗ cạnh một nhóm khác (cùng góc) → **gộp nhóm**. Toạ độ mặt bàn là **số nguyên, đơn vị
   1/100 bề rộng mảnh** (mảnh rộng 100, cao 100–107 tuỳ độ khó để bảng gần đúng 4:3; bảng nằm ở
   `[0, boardW] × [0, boardH]`, mảnh rời rải hai bên và phía dưới bảng, mọi toạ độ trong ±21 mảnh).
   Bảng toạ độ đầy đủ ở [đặc tả](../../01-product/arcade-jigsaw.md).
3. **Đang kéo thì đi bằng tin tạm sẵn có**, không thêm loại tin mới: lúc nhấc nhóm, client gửi
   `focus` mã `g<nhóm>-<dx>-<dy>` (điểm nắm trong nhóm, đơn vị 1/100 mảnh, cộng bù để không âm; thêm
   `-r<góc>` khi xoay trong lúc kéo); con trỏ mặt `table` (đơn vị mảnh, ≤ 30 tin/giây sẵn có) mang
   vị trí. Máy khác vẽ nhóm đó bám con trỏ người kéo, viền
   màu ghế; thả thì gửi `drop` rồi `focus` `null`. Nhóm bạn đang cầm thì máy mình không cho nhấc; hai
   người thả cùng lúc thì server áp lần lượt (người sau thắng) — chấp nhận được, không thêm khoá vào
   state.
4. **Vẽ bằng DOM + canvas 2D**: tranh SVG (chuỗi, tự chứa, 4:3) được vẽ ra bitmap một lần; mỗi mảnh
   là một phần tử có canvas 2D nhỏ cắt sẵn theo đường viền (bóng, viền nổi), di chuyển bằng CSS
   `transform` (GPU, mượt khi kéo). Mặt bàn phóng to/thu nhỏ và kéo nền bằng `transform` của khung
   bàn (chụm hai ngón, con lăn, nút). Không WebGL.
5. **Tranh tải lười theo từng bức** (`import()` riêng), không nằm trong chunk trang và không nằm ở
   server (server không cần tranh để làm trọng tài).

## Các phương án đã cân nhắc

| Phương án | Ưu | Nhược |
| --- | --- | --- |
| `focus` + con trỏ cho mảnh đang kéo (chọn) | Không thêm loại tin, không đổi thứ tự deploy giao thức; mượt ~20 Hz; không tốn giới hạn hành động | Hai người nhấc cùng nhóm cùng lúc có thể "giật" một lần (người sau thắng) |
| Gửi vị trí kéo bằng `action` | Server biết mọi bước | Vượt 10 hành động/giây; gửi lại snapshot cho cả phòng mỗi bước |
| Tin `drag` mới | Rõ nghĩa | Thêm tin client → server (deploy server trước web, sửa `ArcadeRoom`) cho việc `focus` + con trỏ đã làm được |
| Khoá nhóm trong state khi nhấc | Không bao giờ tranh nhau | Phải nhả khoá khi rớt mạng/rời phòng → cần móc `onLeave` mới trong `CoopGameModule` + server |
| Một canvas 2D vẽ cả bàn | Ít phần tử DOM | Vẽ lại cả bàn mỗi khung khi kéo; con trỏ/viền bạn phải tự vẽ; khó trợ năng |
| Phaser/WebGL | Hiệu năng cao | Phá bất biến 4 (một canvas WebGL), nặng cho trang Arcade |

## Hệ quả

- Server chỉ cần mô-đun co-op mới trong `COOP_GAMES` (không sửa `ArcadeRoom`). Vẫn deploy server
  trước web để phòng `jigsaw` có sẵn khi web mới gọi tạo phòng.
- `snapshot` lớn nhất (108 mảnh) đo được 2,3 KB, chỉ gửi khi thả/xoay — trong giới hạn hành động
  hiện có.
- Mã `focus` dài tối đa 24 ký tự: đủ cho `g107-2150-1980-r3`.
- Xem lại nếu thêm tải ảnh riêng (cần lưu trữ + chia ảnh cho cả phòng) hoặc tăng quá ~200 mảnh
  (khi đó cân nhắc một canvas cho mảnh rời).
- Bàn mang sang phòng có **sàn thời gian**: `elapsedMs` hiệu lực ≥ `JIGSAW_CARRY_MS_PER_PIECE` (500 ms) ×
  số mảnh đã có tiến độ (khoá, trong nhóm, hoặc trong ngưỡng hít); `timeMs` kẹp 24 giờ. Chỉ chặn lối tắt
  ghi thống kê ảo qua phòng — thống kê chơi một mình vẫn do máy khách gửi qua RPC, chưa phải chống gian
  lận đầy đủ.
