# Arcade: Ghép Tranh (`jigsaw`)

- Yêu cầu: [CR-031](../00-tracking/change-requests.md#cr-031) · Quyết định kỹ thuật: [ADR 0022](../02-architecture/decisions/0022-jigsaw-pieces-drag-sync.md) (cắt mảnh theo seed, kéo mảnh chơi chung qua `focus` + con trỏ), [ADR 0020](../02-architecture/decisions/0020-arcade-coop-rooms.md) (phòng chơi chung)
- Logic + test: `packages/arcade/src/jigsaw/` · Giao diện: `apps/web/src/arcade/games/jigsaw/` (frontend-dev) · Tranh: ui-designer
- **8 tranh** × **4 độ khó** = 32 màn; chơi một mình hoặc chơi chung 1–4 người

## Cách chơi

Mảnh tranh rải quanh bảng. Kéo thả mảnh: thả **gần đúng chỗ** trên bảng thì mảnh **hít** vào và khoá lại;
thả mảnh **cạnh mảnh kề đúng** (đúng vị trí tương đối) thì hai mảnh dính thành **nhóm**, kéo cả nhóm đi
được. Ở **Chuyên gia**, mảnh bị xoay 90°/180°/270°: phải xoay về đúng chiều mới vào bảng, và hai mảnh chỉ
dính nhau khi cùng chiều. Mọi mảnh vào bảng là thắng. Không thua, không đếm ngược — đồng hồ đếm lên.

## Màn hướng dẫn

- **Cách chơi:** 1. Kéo mảnh lên bảng. 2. Gần đúng chỗ thì mảnh tự hít. 3. Ghép các mảnh kề thành nhóm.
  Chuyên gia thêm: 4. Chạm mảnh để xoay.
- **Điều khiển:** kéo thả bằng ngón tay / chuột; chụm hai ngón hoặc con lăn để phóng to; kéo nền để di
  chuyển bàn. Chuyên gia: chạm (không kéo) = xoay 90° thuận chiều kim đồng hồ; nhấn giữ / chuột phải =
  ngược chiều; phím `R` khi đang kéo.
- **Hình minh hoạ:** hai mảnh có tai lồi/lõm đang tiến lại gần nhau, mũi tên + vệt sáng ở chỗ hít.
- **Câu nhắc lúc đếm ngược:** "Ghép từ viền vào trong!"

## Hệ toạ độ mặt bàn

Mọi toạ độ của gói là **số nguyên theo đơn vị bàn = 1/100 bề rộng mảnh** (mảnh rộng `JIGSAW_UNIT` = 100).
Trục x sang phải, y xuống dưới. Chiều cao mảnh `pieceH = round(100·3·cols / (4·rows))` để bảng ghép ra
4:3 (riêng 10×7 lệch 0,13% vì làm tròn — không thấy được). Bảng nằm ở `[0, boardW] × [0, boardH]`; mảnh
`i` (hàng `⌊i/cols⌋`, cột `i mod cols`) đúng chỗ khi gốc ở `jigsawHome(layout, i)` và góc 0.

**Tư thế mảnh** `(x, y, rot)`: `(x, y)` = **gốc** = góc trên-trái ô chữ nhật của mảnh khi chưa xoay;
`rot` 0..3 = xoay 0/90/180/270° **thuận chiều kim đồng hồ quanh tâm ô**. **Nhóm cứng:** mọi mảnh `m` của
nhóm có mốc `a` (mảnh chỉ số nhỏ nhất) thoả `gốc(m) = gốc(a) + R^rot(home(m) − home(a))`,
`R(dx, dy) = (−dy, dx)` (`jigsawMemberOrigin`). Con trỏ chơi chung theo **mảnh** (= đơn vị bàn / 100).

| Độ khó | Lưới | Mảnh (w × h) | Bảng | Khung bàn `table` (minX, minY, maxX, maxY) | Khung (mảnh) | Chỗ rải |
| --- | --- | --- | --- | --- | --- | --- |
| Dễ (0) | 4×3 = 12 | 100 × 100 | 400 × 300 | −220, −60, 620, 670 | 8,4 × 7,3 | 1 cột mỗi bên (2 ô) + 2 hàng dưới × 5 |
| Vừa (1) | 7×5 = 35 | 100 × 105 | 700 × 525 | −220, −60, 920, 1370 | 11,4 × 14,3 | 1 cột mỗi bên (3 ô) + 5 hàng × 7 |
| Khó (2) | 10×7 = 70 | 100 × 107 | 1000 × 749 | −370, −60, 1370, 1604 | 17,4 × 16,6 | 2 cột mỗi bên (5 ô) + 5 hàng × 11 |
| Chuyên gia (3) | 12×9 = 108 | 100 × 100 | 1200 × 900 | −370, −60, 1570, 2020 | 19,4 × 20,8 | 2 cột mỗi bên (6 ô) + 7 hàng × 12 |

Mọi toạ độ ≤ 6000 (`JIGSAW_COORD_LIMIT` = 60 mảnh) — trong giới hạn con trỏ 64 mảnh. Thân mảnh (ô chữ nhật
đã xoay) luôn nằm trong `table`: reducer kẹp khi thả.

## Cắt mảnh (ADR 0022 mục 1)

`jigsawCut(difficulty, seed)` — tất định, chỉ `createRng(seed)`; thứ tự gọi RNG cố định: cạnh ngang theo
hàng rồi cột, rồi cạnh dọc; mỗi cạnh `sign, t, a, b, c, d, e`. Cạnh viền phẳng. Mỗi cạnh trong là 3 đường
Bézier bậc ba qua 10 điểm điều khiển kiểu ghép hình cổ điển (vai → cổ thắt → đầu tai tròn → cổ → vai):

| Tham số (phần nghìn bề rộng mảnh) | Khoảng | Ý nghĩa |
| --- | --- | --- |
| `sign` | ±1 | tai lồi về mảnh dưới/phải (+1) hay trên/trái (−1) |
| `t` | 90..105 | cỡ tai |
| `b` | −40..40 | cổ lệch dọc cạnh |
| `c` | −20..20 | tai sâu/nông |
| `d` | −20..20 | đầu tai lệch (bất đối xứng) |
| `a`, `e` | −25..25 | vai gợn hai đầu cạnh |

Tai nhô ra ngoài ô đúng 2,5·t + c (đỉnh đoạn Bézier giữa) ∈ [0,205; 0,283] mảnh; khung bao làm tròn lên
nên đo được tối đa 0,29 mảnh (< `JIGSAW_TAB_EXTENT` = 30).
Mọi điểm điều khiển là **số nguyên theo 1/100 đơn vị bàn** → hai mảnh kề dùng đúng cùng dãy số (ngược
chiều): khớp tuyệt đối, không có khe/đè do làm tròn.

- `jigsawPiecePath(cut, i)` → path SVG trong toạ độ cục bộ (gốc = góc trên-trái ô, đơn vị bàn, tối đa 2
  chữ số thập phân), thuận chiều kim đồng hồ từ `M0 0`, đóng `Z`. Trung bình 240–300 ký tự/mảnh.
- `jigsawPieceBounds(cut, i)` → khung bao kể cả tai (cục bộ, làm tròn ra ngoài), luôn trong
  `[−30, w+30] × [−30, h+30]`.
- `jigsawEdgeKinds(cut, i)` → `[trên, phải, dưới, trái]`: `0` phẳng, `1` lồi, `-1` lõm.
- `jigsawSidePoints(cut, i, side)` → điểm điều khiển tuyệt đối (1/100 đơn vị bàn) của một cạnh.

Đo được: cắt + path + khung bao cả ván ≤ 1 ms (0,13 ms Dễ → 0,94 ms Chuyên gia).

## Rải mảnh

`jigsawScatter(difficulty, seed)` — tất định (`createRng(deriveSeed(seed, 0, muối))`, dòng riêng với
cắt mảnh). Ô rải xếp **hai bên** bảng (căn theo chiều cao bảng) và **phía dưới** (điện thoại dọc nhiều
chỗ phía dưới), bước ngang 150, bước dọc `pieceH + 50`, cách mép bảng 60 (> tai 30 + lệch 8). Thiếu
mảnh cho hàng dưới cùng thì bỏ ngẫu nhiên vài ô hàng đó; xáo mảnh vào ô; mỗi mảnh lệch ±8 mỗi trục.
Chuyên gia: góc 0..3 ngẫu nhiên mỗi mảnh (đo được 75% mảnh lệch góc; bảo đảm không phải tất cả 0).
Hệ quả: không mảnh nào đè bảng (kể cả tai), thân mảnh không chồng nhau, không cặp mảnh kề nào nằm sẵn
trong ngưỡng hít (ván mới không tự dính).

## Độ khó

| Độ khó | Mảnh | Một mảnh / chiều rộng tranh | Mảnh viền | Xoay |
| --- | --- | --- | --- | --- |
| Dễ | 12 | 1/4 | 10 (83%) | không |
| Vừa | 35 | 1/7 | 20 (57%) | không |
| Khó | 70 | 1/10 | 30 (43%) | không |
| Chuyên gia | 108 | 1/12 | 38 (35%) | ~75% mảnh lệch góc, 4 chiều |

Độ khó tăng thật theo cả bốn thước đo: số mảnh (không gian tìm kiếm), mảnh càng nhỏ (ít chi tiết nhận
diện trên mỗi mảnh), tỉ lệ mảnh viền (mảnh "dễ đặt") giảm, và Chuyên gia thêm 4 chiều cho mỗi mảnh.

## Đảm bảo (test)

- `generate.test.ts`: **10 016 seed** (313 × 8 tranh × 4 độ khó) — cạnh kề khớp tuyệt đối (cùng dãy
  điểm, ngược chiều), viền phẳng, lồi ↔ lõm khớp, khung bao trong giới hạn tai, tai lồi nhô ≥ 0,2 mảnh;
  mảnh rải trong khung bàn, không đè bảng (kể cả tai), thân không chồng nhau, mỗi mảnh một nhóm; Chuyên gia
  có góc khác 0; lần hai theo thứ tự ngược ra cùng dấu vân tay (tất định). 500 seed mỗi độ khó cho 500
  cách cắt khác nhau. Không cặp kề nào sẵn trong ngưỡng hít (300 seed × 4). Đường viền không tự cắt (mẫu
  ngẫu nhiên + 256 tổ hợp tham số cực trị, có đối chứng). Đo độ khó tăng dần (bảng trên).
- `state.test.ts`: "đúng một đáp án" — 384 ván (8 tranh × 4 độ khó × 12 seed) thả từng mảnh đúng chỗ theo
  thứ tự ngẫu nhiên → xong; thả vào chỗ của mảnh khác (160 ván, nửa bàn đã khoá) → không khoá, không gộp,
  không đổi số mảnh khoá. Reducer: hít vào bảng / ngoài ngưỡng, gộp + căn, kéo cả nhóm, nhóm khoá kéo mảnh
  rời vào, kẹp khung (cả sau khi gộp ở mép), xoay (về 0 mới khoá, gộp chỉ khi cùng góc, quanh tâm nhóm,
  4 lần về chỗ cũ), reset, không đổi → cùng object, từ chối sau khi xong, `pieces` suy lại nhóm/khoá,
  tham số xấu, snapshot ≤ 3 KB. Bất biến (QA): 48 ván × 250 hành động ngẫu nhiên (thả gần/xa, xoay,
  gộp, reset) → toạ độ nguyên, thân trong khung, nhóm cứng, mốc = mảnh nhỏ nhất, khoá chỉ ở đúng chỗ;
  mang bàn dở sang phòng suy lại y hệt nhóm/khoá. Trường hợp xấu: 108 mảnh gần khớp → một lần thả gộp
  dây chuyền cả bàn (đo ≈ 0,2 ms trung vị). Bàn mang sang (QA): ca 108 mảnh lệch 1 đơn vị + `elapsedMs`
  0 → `timeMs` ≥ sàn 54 s; sàn đếm đúng mảnh có tiến độ, không hạ `elapsedMs` lớn hơn, bàn rải ban đầu
  không có sàn; `timeMs` kẹp 24 giờ; `pieces` dài bất thường chỉ ra đúng một lỗi độ dài.
- `coop.test.ts`: đăng ký, schema hành động (kể cả NaN/±Infinity), sự kiện kèm sessionId + nhóm, hai
  người thả hết → `result`, mã `focus`.
- `apps/server/test/ArcadeRoom.test.ts` "Ghép tranh chơi chung": phòng thật, tham số xấu không tạo phòng,
  bàn mang sang được suy nhóm/khoá, 2 người thả hết → `done`, thống kê `cat-garden-easy`, `coop: true`.

## Cách chấm và luật ván (reducer dùng chung)

`createJigsawState(params, now)` + `applyJigsaw(state, action, actorIndex, now)` → `{ ok: true, state,
event? } | { ok: false, error }`. Dùng y hệt cho chơi một mình (web) và chơi chung (server qua `jigsawCoop`).

| Hành động | Luật |
| --- | --- |
| `{ type: "drop", group, x, y, rot? }` | Đặt mảnh-mốc của nhóm `group` ở gốc `(x, y)`; `rot` (chỉ Chuyên gia) = góc mới của cả nhóm (xoay trong lúc kéo). Kẹp vào khung bàn, rồi hít. Thả lại đúng chỗ cũ → trả chính state cũ. `moves + 1` khi có thay đổi. |
| `{ type: "rotate", group, turns? }` | Chỉ Chuyên gia (`no-rotate` ở độ khó khác): xoay nhóm `turns` (1..3, mặc định 1) × 90° thuận chiều kim đồng hồ quanh tâm khung thân của nhóm (mảnh lẻ xoay tại chỗ), rồi kẹp + hít. Không tính `moves`. |
| `{ type: "reset" }` | Rải lại như đầu (bỏ hết nhóm, khoá); giữ đồng hồ và `moves`; sự kiện `reset`. Đã như đầu → không đổi. Chơi chung: **ai trong phòng cũng rải lại được** (giao diện hỏi lại trước), như Sudoku và Phá Án. |

**Hít** (ngưỡng `JIGSAW_SNAP` = 30 = 0,3 mảnh, khoảng cách Euclid), lặp tới khi hết:
1. **Vào bảng:** nhóm góc 0, mốc cách đúng chỗ ≤ ngưỡng → đặt chính xác, **khoá** cả nhóm.
2. **Gộp:** một mảnh của nhóm có mảnh kề theo lưới ở nhóm khác, cùng góc, đúng vị trí tương đối (đã xoay)
   trong ngưỡng → nhóm vừa thả căn chính xác theo nhóm kia (nhóm kia đã khoá → nhóm mới khoá; nhóm vừa thả
   đã khoá → nhóm kia được kéo vào), nhóm mới = chỉ số nhỏ nhất. Duyệt mảnh tăng dần, kề theo thứ tự trên,
   phải, dưới, trái → tất định.
3. Gộp làm nhóm lố khung (tối đa 0,3 mảnh ở mép) → kẹp cả nhóm vào lại.

Sự kiện (một mỗi hành động, ưu tiên): `solved` (mọi mảnh khoá, `solvedAt = now`) > `place` (thêm mảnh khoá)
> `snap` (có gộp) — kèm `group` = nhóm kết quả. Sau khi xong mọi hành động bị từ chối `solved`.

**Lỗi** (`JIGSAW_ERRORS`): `solved`, `no-group` (chỉ số không phải mảnh-mốc — nhóm vừa bị gộp), `placed`
(nhóm đã khoá), `no-rotate`, `invalid` (chỉ khi gọi không qua zod).

**Mỗi màn đúng một đáp án:** mảnh chỉ khoá ở đúng chỗ của nó (chỗ của mảnh khác cách ≥ 1 mảnh > ngưỡng);
gộp chỉ giữa mảnh kề theo lưới đúng vị trí tương đối.

**Kết quả** (`jigsawResult` / `jigsawCoop.result`): `{ levelId, timeMs = solvedAt − startedAt }`, `timeMs`
kẹp tối đa 24 giờ (`JIGSAW_MAX_ELAPSED_MS`: phòng mở quá lâu vẫn ghi thống kê 24 giờ thay vì bị RPC từ
chối), `levelId = jigsawLevelId(picture, difficulty)` = `<tranh>-<easy|medium|hard|expert>` (vd.
`cat-garden-expert`, dài nhất 22 ký tự, khớp `^[a-z0-9-]{1,40}$`). `JIGSAW_LEVELS` liệt kê 32 màn.

## Chơi chung

- Mô-đun `jigsawCoop` (id `"jigsaw"`, 1–4 người, mở ván một mình rồi mời bạn được), đăng ký ở
  `packages/arcade/src/coop/registry.ts`; phòng `arcade` của server không phải sửa.
- **Tham số** (`JigsawParamsSchema`): `{ picture, difficulty, seed: 0..2³¹−1, pieces?, elapsedMs?, moves? }`.
  `pieces` = `[x, y, rot][]` **đủ** số mảnh (`jigsawCarryPieces(state)`), thân mảnh trong khung bàn, góc 0
  nếu độ khó không xoay, không nhận bàn đã xong (mã lỗi `JIGSAW_PARAMS_ISSUES`). Server **không nhận
  nhóm/khoá** từ máy khách: tự suy lại (mảnh kề khớp **chính xác** → cùng nhóm; đúng chỗ, góc 0 → khoá).
  Độ dài `pieces` (≤ 108) được kiểm trước khi duyệt từng phần tử. `elapsedMs` ≤ 24 giờ, `moves` ≤ 99 999.
- **Sàn thời gian cho bàn mang sang** (chặn lối tắt ghi thống kê ảo, ca QA: mang 108 mảnh lệch 1 đơn vị +
  `elapsedMs: 0`, thả một lần là xong → `timeMs` 1 s): `elapsedMs` hiệu lực =
  `max(elapsedMs, JIGSAW_CARRY_MS_PER_PIECE × số mảnh đã có tiến độ)`, kẹp 24 giờ. Mảnh **có tiến độ** (tính
  sau khi suy lại): đã khoá, trong nhóm ≥ 2 mảnh, hoặc đang trong ngưỡng hít của chỗ đúng (góc 0) hay của
  một mảnh kề (cùng góc). `JIGSAW_CARRY_MS_PER_PIECE` = **500 ms**: thấp hơn nhiều tốc độ người thật (≈ 8–15
  s/mảnh, mục Cân bằng) nên không bao giờ phạt người chơi thật; ca QA giờ ra ≥ 54 s. Bàn rải ban đầu → sàn 0.
  Đây chỉ chặn lối tắt **qua phòng**: thống kê chơi một mình vẫn do máy khách gửi qua RPC, chưa phải chống
  gian lận đầy đủ.
- **State** (JSON thuần): `picture, difficulty, seed`, mảng song song theo mảnh `x, y, rot, group, placed`,
  `moves`, `lastBy` (ghế người đổi gần nhất), `startedAt`, `solvedAt`. Không có hình mảnh, không có chỗ rải
  ban đầu (sinh lại từ seed). **Đo được: lớn nhất 2,3 KB** (108 mảnh); Dễ 0,4 KB, Vừa 0,8 KB, Khó 1,5 KB.
- **Sự kiện phòng:** `snap` / `place` / `solved` kèm `data: { group }`, `reset` không kèm dữ liệu.
- **Đang kéo** (ADR 0022 mục 3): lúc nhấc nhóm gửi `focus` = `jigsawFocusTarget(group, dx, dy, rot?)` — mã
  `g<nhóm>-<dx+2000>-<dy+2000>[-r<góc>]` (≤ 17 ký tự), `(dx, dy)` = vị trí tay − gốc mảnh-mốc (đơn vị bàn,
  kẹp ±2000); con trỏ mặt `"table"` (`JIGSAW_COOP_SURFACES`) mang vị trí tay theo mảnh; thả thì gửi `drop`
  rồi `focus` `null`. Máy khác đọc bằng `parseJigsawFocus` và đặt mảnh-mốc ở `con trỏ·100 − (dx, dy)`.
  Hậu tố `-r<góc>` (mở rộng nhỏ so với ADR, tuỳ chọn) khi xoay trong lúc kéo.
- Hai người thả cùng nhóm cùng lúc: server áp lần lượt, người sau thắng; người có nhóm vừa bị gộp mất mốc
  nhận `no-group`.

## Cân bằng

| Mức | Một mình — thời gian dự kiến | 2 người | Thả dự kiến (`moves`) |
| --- | --- | --- | --- |
| Dễ (12) | 1–3 phút | 1–2 phút | 12–25 |
| Vừa (35) | 4–8 phút | 3–5 phút | 40–80 |
| Khó (70) | 10–20 phút | 6–12 phút | 80–160 |
| Chuyên gia (108 + xoay) | 25–45 phút | 15–28 phút | 120–250 + ~80 lần xoay |

Ước lượng: thời gian mỗi mảnh tăng theo số mảnh rời phải dò (≈ 8 s/mảnh ở Dễ → ≈ 15 s/mảnh ở Chuyên gia),
Chuyên gia cộng ~1 lần xoay cho 3/4 số mảnh (có cả xoay ngược chiều, `turns: 3`). Các khoảng không chồng
nhau. Xem lại khi `arcade_stats` có ≥ 50 ván mỗi `levelId` (so trung vị `timeMs`).

## API cho giao diện (`@brain-rizz/arcade`)

- Hằng & kiểu: `JIGSAW_PICTURES`, `JigsawPicture`, `JIGSAW_DIFFICULTIES`, `JigsawDifficulty`,
  `JIGSAW_DIFFICULTY_SLUGS`, `JIGSAW_GRIDS`, `JIGSAW_LEVELS`, `JigsawLevel`, `JIGSAW_UNIT`, `JIGSAW_SNAP`,
  `JIGSAW_TAB_EXTENT`, `JIGSAW_COORD_LIMIT`, `JIGSAW_MAX_PIECES`, `JigsawBox`, `JigsawLayout`,
  `jigsawLevelId(picture, difficulty)`, `jigsawRotates(difficulty)`.
- Bàn: `jigsawLayout(difficulty)`, `jigsawHome(layout, i)`, `jigsawMemberOrigin(layout, anchor, member, ax,
  ay, rot)`, `jigsawRotateVector(dx, dy, rot)`, `jigsawBodyBox(layout, x, y, rot)`, `jigsawNeighbors(layout,
  i)`, `jigsawIsBorder(layout, i)`, `jigsawScatter(difficulty, seed)`.
- Mảnh: `jigsawCut(difficulty, seed)` → `JigsawCut`; `jigsawPiecePath(cut, i)`, `jigsawPieceBounds(cut, i)`,
  `jigsawEdgeKinds(cut, i)`, `jigsawSidePoints(cut, i, side)`, `JIGSAW_SIDES`.
- Reducer: `createJigsawState(params, now)`, `applyJigsaw(state, action, actorIndex, now)`,
  `jigsawResult(state)`, `JigsawParamsSchema`, `JigsawActionSchema`, `JigsawState`, `JigsawAction`,
  `JigsawParams`, `JigsawPiecePose`, `JigsawEvent`, `JIGSAW_ERRORS`, `JIGSAW_EVENTS`,
  `JIGSAW_PARAMS_ISSUES`, `JIGSAW_MAX_ELAPSED_MS`, `JIGSAW_MAX_MOVES`, `JIGSAW_CARRY_MS_PER_PIECE`; tiện
  ích `jigsawGroupMembers(state,
  g)`, `jigsawGroupBox(state, g)`, `jigsawPlacedCount(state)`, `jigsawCarryPieces(state)`.
- Co-op: `jigsawCoop`, `JIGSAW_COOP_SURFACES`, `JIGSAW_FOCUS_BIAS`, `jigsawFocusTarget`, `parseJigsawFocus`,
  `JigsawFocus`.

## Ghi chú cho FE

- **Vẽ mảnh:** vẽ tranh SVG 4:3 một lần vào bitmap phủ đúng `[0, boardW] × [0, boardH]`. Mỗi mảnh một
  canvas 2D cỡ `jigsawPieceBounds` (hoặc đồng loạt `±JIGSAW_TAB_EXTENT` cho gọn), `clip(new
  Path2D(jigsawPiecePath(cut, i)))` sau khi dời gốc `−bounds.min`, rồi `drawImage` tranh dời `−home(i)`;
  thêm viền sáng/bóng nổi. Một lần lúc mở ván (mỗi ván ≤ 1 ms tính hình + thời gian vẽ bitmap).
- **Đặt mảnh:** phần tử mảnh `transform: translate(x·s, y·s) rotate(rot·90deg)` với `s` = px / đơn vị bàn,
  `transform-origin` = tâm ô (`pieceW/2 − bounds.minX`, `pieceH/2 − bounds.minY` theo đơn vị bàn × s, trong
  hệ của canvas). Khung bàn `transform` riêng để phóng/kéo nền (ADR 0022 mục 4).
- **Lớp:** mảnh đã khoá nằm dưới cùng (không nhận chạm); mảnh vừa thả/đang kéo lên trên cùng. Chạm trúng
  mảnh theo đường viền (`isPointInPath`), không theo hình chữ nhật, để tai mảnh dưới vẫn nhấc được.
- **Kéo:** nhấc nhóm `g = state.group[i]` → điểm nắm `(dx, dy)` = tay − gốc mốc; vẽ mọi mảnh của nhóm theo
  `jigsawMemberOrigin`. Thả → `drop { group: g, x: round(tay.x − dx), y: round(tay.y − dy) }` (kèm `rot`
  nếu đã xoay khi kéo). Chơi một mình áp ngay bằng `applyJigsaw`; chơi chung chờ snapshot (có thể vẽ trước
  chỗ thả để không giật).
- **Xoay (Chuyên gia):** chạm không kéo = `rotate { group }`; nhấn giữ / chuột phải = `turns: 3`; đang kéo
  bấm `R` / chạm ngón thứ hai → xoay tại chỗ trên máy rồi gửi `drop` kèm `rot`. Hiệu ứng quay 150 ms.
- **Phản hồi:** `place` → mảnh nháy sáng + tiếng "cạch"; `snap` → tiếng "tách" nhỏ; `solved` → màn thắng
  hiện cả bức tranh, thời gian (`timeMs`), số lần thả. Không báo sai (không có "sai", chỉ không hít).
- **Tiện ích:** tranh mờ trên bảng (bật/tắt), xem tranh mẫu, lọc "chỉ mảnh viền" (`jigsawIsBorder`), đếm
  `jigsawPlacedCount / count`, nút "Rải lại" (`reset`, luôn hỏi xác nhận; khi chơi chung **ai trong phòng
  cũng bấm được**, như Sudoku/Phá Án — cả phòng nhận sự kiện `reset` để biết ai đã rải lại).
- **Màn ban đầu:** điện thoại dọc → vừa bề rộng bảng + thấy hàng mảnh đầu phía dưới; ngang → vừa cả khung
  bàn. Chuyên gia vừa bề rộng bảng trên 375 px chỉ ~28 px/mảnh → mở ở mức phóng để mảnh ≥ 40 px, cho kéo
  nền. Vùng chạm thực của mảnh ≥ 40 px khi đang chơi; nút công cụ ≥ 44 px.
- **Chơi chung:** nhóm bạn đang cầm (`parseJigsawFocus` trên tin `focus`) bám con trỏ `"table"` của bạn,
  viền màu ghế, máy mình không cho nhấc nhóm đó. Lỗi `no-group` / `placed` lúc thả → bỏ qua lặng lẽ, vẽ lại
  từ snapshot. "Chơi cùng bạn" giữa ván: gửi `pieces: jigsawCarryPieces(state)`, `elapsedMs` (kẹp
  `JIGSAW_MAX_ELAPSED_MS`), `moves`. Đồng hồ phòng lấy từ `startedAt` của snapshot (có thể nhích lên sàn
  thời gian nếu `elapsedMs` gửi lên thấp bất thường), không lấy lại đồng hồ trên máy.
- **Lưu ván dở** (theo tranh × độ khó, trên máy): lưu `seed`, `jigsawCarryPieces(state)`, `elapsedMs`,
  `moves`; mở lại bằng `createJigsawState({ …, pieces })` — nhóm/khoá suy lại y như server.

[← Sản phẩm](README.md) · [Mục lục tài liệu](../README.md)
