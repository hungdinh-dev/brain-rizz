# Arcade: Sudoku (`sudoku`)

- Yêu cầu: [CR-030](../00-tracking/change-requests.md#cr-030) · Quyết định kỹ thuật: [ADR 0021](../02-architecture/decisions/0021-sudoku-bank-fast-rooms.md) (kho đề + biến đổi, tin `focus`), [ADR 0020](../02-architecture/decisions/0020-arcade-coop-rooms.md) (phòng chơi chung)
- Logic + test: `packages/arcade/src/sudoku/` · Script dựng kho: `packages/arcade/scripts/build-sudoku-bank.mjs`
- Giao diện: `apps/web/src/arcade/games/sudoku/` (frontend-dev)
- Chế độ: **Cổ điển** và **Killer**; độ khó: **Dễ / Vừa / Khó / Chuyên gia** (`0..3`); chơi một mình hoặc chơi chung 1–4 người

## Cách chơi

Điền chữ số 1–9 vào lưới 9×9 sao cho mỗi hàng, mỗi cột và mỗi khối 3×3 có đủ 1–9, không lặp.

- **Cổ điển:** có sẵn một số ô.
- **Killer:** lưới chia thành các **lồng** (viền nét đứt) ghi tổng ở góc. Các số trong một lồng cộng lại
  đúng bằng tổng đó và **không lặp** trong lồng. Ít hoặc không có ô cho sẵn.

Không thua vì điền sai: số sai hiện đỏ và được đếm (`mistakes`). Ván xong khi cả bảng đúng.

## Màn hướng dẫn

- **Cách chơi** (Cổ điển): 1. Chọn một ô trống. 2. Điền số 1–9 không lặp. 3. Đủ hàng, cột, khối là thắng.
- **Cách chơi** (Killer): 1. Số trong lồng cộng đúng tổng. 2. Trong lồng không lặp số. 3. Luật hàng, cột, khối vẫn giữ.
- **Điều khiển:** Chạm ô rồi chạm phím số (điện thoại) · Click ô rồi bấm phím `1`–`9` (máy tính). Phím tắt
  gợi ý cho FE: mũi tên di chuyển ô, `Backspace`/`Delete` xoá, `N` bật/tắt ghi chú, `H` gợi ý, `Ctrl+Z` hoàn tác.
- **Hình minh hoạ:** Cổ điển — một hàng thiếu đúng một số, mũi tên chỉ ô trống và số còn thiếu. Killer —
  lồng 2 ô tổng 3 với hai ô ghi chú `1 2`.
- **Câu nhắc lúc đếm ngược:** "Mỗi hàng, cột, khối: đủ 1–9!" · Killer: "Lồng cộng đúng tổng!"

## Câu đố

`generateSudoku(mode, difficulty, seed)` trả `SudokuPuzzle`:

| Trường | Ý nghĩa |
| --- | --- |
| `givens` | 81 ô (đánh số theo hàng, ô `i` ở hàng `⌊i/9⌋`, cột `i mod 9`); chữ số cho sẵn, `0` = trống |
| `solution` | 81 ô, lời giải duy nhất |
| `cages` | Killer: danh sách `{ cells, sum }` phủ đủ 81 ô, mỗi lồng 2–6 ô liền cạnh, xếp theo ô đầu tiên; Cổ điển: `[]` |

## Cách sinh câu đố (ADR 0021)

**Ngoại tuyến — script dựng kho** (`pnpm --filter @brain-rizz/arcade sudoku-bank`, ~25 giây, tất định với
seed `20261204`; chạy lại cùng mã nguồn ra đúng từng byte):

1. Lưới đầy ngẫu nhiên: 3 khối chéo hoán vị ngẫu nhiên, phần còn lại giải với thứ tự chữ số ngẫu nhiên.
2. Killer: chia lồng ngẫu nhiên — bắt đầu từ ô còn ít hàng xóm trống nhất, mọc lồng liền cạnh tới cỡ
   bốc theo trọng số của độ khó, không cho hai ô cùng số; lồng 1 ô được gộp vào lồng kề, còn sót thì bỏ cả cách chia.
3. Đào ô cho sẵn theo thứ tự ngẫu nhiên: chỉ bỏ một ô khi đề **vẫn giải hết bằng bộ kỹ thuật bậc ≤ mục
   tiêu** (giải hết chỉ bằng suy luận chắc chắn ⇒ đúng một lời giải); dừng khi số ô cho sẵn vào dải của độ
   khó và đề đạt đúng bậc. Killer Chuyên gia: không đào, đề không có ô cho sẵn nào.
4. Kiểm chéo bằng **bộ đếm nghiệm vét cạn độc lập** (mặt nạ bit, dừng ở 2): đúng một lời giải, trùng lời
   giải gốc; chấm lại đủ bộ kỹ thuật ra đúng độ khó. Đạt thì mã hoá vào `src/sudoku/bank-data.ts`.

**Lúc chơi — O(1), không tìm kiếm:** `createRng(seed)` chọn một đề gốc trong kho của `(mode, difficulty)`,
rồi áp theo thứ tự cố định: hoán vị 3 dải + hàng trong từng dải, hoán vị 3 chồng + cột trong từng chồng,
chuyển vị (½), và **chỉ Cổ điển** đổi nhãn chữ số (9!). **Killer không đổi nhãn** (tổng lồng sẽ đổi); lồng
đi theo ô nên tổng giữ nguyên. Các phép này giữ lời giải duy nhất và giữ độ khó (bộ chấm chỉ dùng kỹ thuật
và vùng bất biến qua các phép đó — xem dưới). Mỗi đề gốc cho tới 6⁸ × 2 ≈ 3,4 triệu biến thể hình học (× 9! = 362 880 cách đổi nhãn ở Cổ điển).

**Mã hoá kho:** mỗi đề một chuỗi ASCII — lưới 81 ký tự (`1`–`9` = ô cho sẵn, `a`–`i` = ô trống có lời
giải 1–9, một chuỗi mang cả lời giải lẫn mặt nạ); Killer thêm 81 ký tự chỉ số lồng (tổng lồng tính lại từ
lời giải).

| Kho | Số đề gốc | Thô | gzip |
| --- | --- | --- | --- |
| Cổ điển | 4 × 60 = 240 | 21,4 KiB | |
| Killer | 4 × 60 = 240 | 39,9 KiB | |
| Cả kho (`bank-data.ts`) | 480 | 61,3 KiB | 30,6 KiB (mục tiêu ADR ≤ ~60 KiB) |

Kho chỉ nằm trong chunk trang Sudoku và server (gói `sideEffects: false`, web không import registry).

## Độ khó — bộ chấm kỹ thuật

Bộ chấm (`grader.ts`) giải như người: mỗi bước dùng kỹ thuật **đơn giản nhất** còn tiến được; **bậc** của đề
= bậc cao nhất từng phải dùng. Đề không giải hết bằng bộ kỹ thuật dưới đây (cần đoán) bị loại khỏi kho.

| Bậc | Kỹ thuật Cổ điển | Kỹ thuật thêm cho Killer |
| --- | --- | --- |
| 0 | Đơn ẩn, đơn lộ | Số học lồng: tổ hợp theo tổng/số ô còn trống/số đã dùng (gồm "ô cuối của lồng") |
| 1 | Chỉ hướng (pointing), khối–hàng (claiming), cặp lộ, cặp ẩn | Tổ hợp lồng theo ứng viên hiện tại; tương tác lồng–đơn vị (chữ số bắt buộc của lồng nằm gọn một hàng/cột/khối, hoặc mọi chỗ của một chữ số trong đơn vị nằm trong một lồng); quy tắc 45 một hàng/cột/khối còn **1** ô trong/ngoài |
| 2 | Bộ ba/bộ bốn lộ và ẩn, X-Wing | Quy tắc 45 với nhóm 2–3 ô trong/ngoài, hoặc trên vùng gộp 2 hàng cùng dải / cả dải (tương tự cột trong chồng) |
| 3 | Swordfish, Jellyfish, XY-Wing, XYZ-Wing | — |

Vùng gộp của quy tắc 45 chỉ gồm "2 hàng cùng dải" và "cả dải" (không phải "2 hàng liền nhau bất kỳ") để
giữ nguyên dạng qua phép hoán vị hàng/dải → độ khó không đổi theo seed.

**Ngưỡng đã chốt** (`difficultyOf`):

| Độ khó | Cổ điển | Killer |
| --- | --- | --- |
| Dễ (0) | bậc 0, 36–40 ô cho sẵn | bậc 0, có ô cho sẵn (7–20), lồng nhỏ (hầu hết 2–3 ô, tối đa 5) |
| Vừa (1) | bậc 1, 30–35 ô cho sẵn | bậc 1, 0–8 ô cho sẵn (đo được 1–8), lồng 2–4 ô (tối đa 5) |
| Khó (2) | bậc 2, 25–31 ô cho sẵn | bậc 2 **và có** ô cho sẵn (1–6), lồng 2–6 ô |
| Chuyên gia (3) | bậc 3 (cần Swordfish/XY-Wing…), dải đào 17–28 ô (đo được 23–28) | **không ô cho sẵn nào** và bậc ≥ 2 (hoặc bậc 3), lồng 2–5 ô, nhiều lồng 4–5 ô hơn |

Killer Chuyên gia dùng điều kiện "ít gợi ý nhất" (0 ô cho sẵn): với 0 ô cho sẵn, đề cần kỹ thuật bậc 3
cổ điển rất hiếm (~1/400 cách chia), trong khi bỏ hết ô cho sẵn đã buộc dùng nhiều tổ hợp lồng và quy tắc 45.

### Số liệu đo trên kho (trung bình mỗi đề)

| Chế độ / độ khó | Ô cho sẵn | Bước suy luận | Kỹ thuật bậc cao nhất dùng mỗi đề | Lần thử / đề đạt |
| --- | --- | --- | --- | --- |
| Cổ điển Dễ | 38,0 (36–40) | 43 | chỉ đơn ẩn | 1 |
| Cổ điển Vừa | 31,1 (30–35) | 51 | 1,5 lần bậc 1 (chỉ hướng 0,87, cặp lộ 0,33, khối–hàng 0,22) | 15 |
| Cổ điển Khó | 26,4 (25–31) | 58 | 1,1 lần bậc 2 (bộ ba 0,6, X-Wing 0,47) + 2,5 lần bậc 1 | 82 |
| Cổ điển Chuyên gia | 25,3 (23–28) | 59 | 1,2 lần bậc 3 (XY-Wing 1,05, XYZ-Wing 0,12, Swordfish 0,03) | 7 |
| Killer Dễ | 13,6 (7–20) | 71 | số học lồng 3,9 | 1 |
| Killer Vừa | 4,2 (1–8) | 95 | tổ hợp lồng 4,9, chỉ hướng 3,7, quy tắc 45 0,13 | 1 |
| Killer Khó | 2,8 (1–6) | 105 | quy tắc 45 nhóm 1,1, tổ hợp lồng 8,0 | 2 |
| Killer Chuyên gia | 0 | 115 | quy tắc 45 nhóm 1,5 + một ô 0,9, tổ hợp lồng 10,4 | 29 |

Độ khó tăng thật theo cả ba thước đo: số ô cho sẵn giảm, số bước suy luận tăng, bậc kỹ thuật bắt buộc tăng.
Cổ điển Khó và Chuyên gia có số ô cho sẵn gần nhau — khác nhau ở kỹ thuật bắt buộc (bậc 2 so với bậc 3).

## Đảm bảo khi sinh câu đố (test)

- `bank.test.ts`: **mọi** đề trong kho — đúng một lời giải (bộ đếm vét cạn), bộ chấm giải ra đúng lời giải
  và đúng độ khó, số ô cho sẵn đúng dải; Killer: lồng phủ 81 ô, 2–6 ô liền cạnh, không lặp số, tổng khớp;
  mã hoá ↔ giải mã giữ nguyên; script dựng lại đề đầu mỗi nhóm ra đúng chuỗi trong kho (tất định).
- `generate.test.ts`: **10 000 seed mỗi chế độ** (2 500 × 4 độ khó) — gọi lại theo thứ tự ngược ra giống
  hệt, đúng một lời giải sau biến đổi, ô cho sẵn khớp lời giải, lồng hợp lệ; chấm lại 100 seed mỗi nhóm ra
  đúng độ khó; tốc độ trung bình < 20 ms (đo được ~2 µs Cổ điển, ~4 µs Killer).
- `solver.test.ts`: bộ đếm nghiệm khớp bộ giải ngây thơ (quay lui thuần) trên 80 đề ngẫu nhiên.
- `grader.test.ts`: từng kỹ thuật trên bảng dựng tay; suy luận không bao giờ điền sai trên 120 đề ngẫu nhiên.
- `state.test.ts`, `coop.test.ts`: luật reducer, schema zod từ chối dữ liệu xấu, không sửa state cũ.

## Cách chấm và luật ván (reducer dùng chung)

`createSudokuState(params, now)` + `applySudoku(state, action, actorIndex, now)` → `{ ok: true, state,
event? } | { ok: false, error }`. Dùng y hệt cho chơi một mình (web) và chơi chung (server qua `sudokuCoop`).

| Hành động | Luật |
| --- | --- |
| `{ type: "set", cell, value }` | Ô cho sẵn → lỗi `given`. Ô đã điền **đúng** → khoá, lỗi `locked` (chơi chung không phá nhau). Điền lại đúng số đang có → trả chính state cũ. Số đúng → điền, không sự kiện. Số sai → vẫn nằm trên bảng, `mistakes + 1`, sự kiện `mistake { cell, value }`; ai cũng ghi đè/xoá được. |
| `{ type: "erase", cell }` | Chỉ xoá được số sai; ô trống → không đổi; ô đúng → `locked`; ô cho sẵn → `given`. |
| `{ type: "hint", cell? }` | Điền đúng số vào ô chỉ định, hoặc ô `nextHintCell` (sửa ô sai trước; rồi ô suy ra được bằng kỹ thuật đơn giản nhất; không có thì ô ít ứng viên nhất). `hints + 1`, sự kiện `hint { cell, value }`. |
| `{ type: "reset" }` | Xoá mọi ô không cho sẵn; giữ đồng hồ, `mistakes`, `hints`; sự kiện `reset`. Bảng đã sạch → không đổi. |

Điền đủ đúng (kể cả bằng gợi ý) → `solvedAt = now`, sự kiện `solved { cell, value }`; sau đó mọi hành động
bị từ chối `solved`. Lỗi `invalid` khi hành động sai hình dạng (chỉ xảy ra nếu gọi không qua zod).

**Kết quả** (`sudokuResult` / `sudokuCoop.result`): `{ levelId, timeMs = solvedAt − startedAt }` (`timeMs` kẹp
tối đa 24 giờ = `SUDOKU_MAX_ELAPSED_MS`: phòng mở quá lâu vẫn ghi thống kê 24 giờ thay vì bị RPC từ chối), `levelId` =
`sudokuLevelId(mode, difficulty)` ∈ `classic-easy`, `classic-medium`, `classic-hard`, `classic-expert`,
`killer-easy`, … `killer-expert` (khớp `^[a-z0-9-]{1,40}$` của RPC `arcade_stats`). `mistakes`/`hints` để
hiện, chưa vào thống kê.

## Chơi chung

- Mô-đun `sudokuCoop` (id `"sudoku"`, 1–4 người, mở ván một mình rồi mời bạn được), đăng ký ở
  `packages/arcade/src/coop/registry.ts`; phòng `arcade` của server không phải sửa.
- **Tham số** (`SudokuParamsSchema`): `{ mode, difficulty, seed: 0..2³¹−1, entries?, elapsedMs?, mistakes?, hints? }`.
  `entries` = 81 ký tự `0-9`, tiến độ mang từ ván một mình ("Chơi cùng bạn" giữa chừng): ô cho sẵn phải
  trùng số của đề hoặc `0`, ô khác nhận mọi chữ số (số sai mang sang vẫn hiện đỏ); bảng đã giải xong bị từ
  chối. `elapsedMs` (≤ 24 giờ, tuỳ chọn): đồng hồ phòng chạy tiếp (`startedAt = now − elapsedMs`).
  `mistakes`, `hints` (số nguyên 0..`SUDOKU_MAX_COUNTER` = 9999, tuỳ chọn, mặc định 0): số lỗi / số gợi ý
  của ván một mình; bộ đếm của phòng bắt đầu từ đó rồi đếm tiếp. Số âm, số lẻ, chuỗi hay vượt 9999 bị từ chối.
- **Sàn thời gian cho tiến độ mang sang** (QA CR-031, chặn lối tắt: mang bảng còn một ô + `elapsedMs: 0`,
  điền một ô → thống kê vài giây): `elapsedMs` hiệu lực = `max(elapsedMs, SUDOKU_CARRY_MS_PER_CELL × số ô
  điền đúng nhận từ entries)` (không tính ô cho sẵn, ô sai, ô trống), kẹp 24 giờ. `SUDOKU_CARRY_MS_PER_CELL`
  = **1000 ms**: thấp hơn nhiều tốc độ người thật (Dễ ≈ 5–10 s/ô) nên không phạt người chơi thật. Đây chỉ
  chặn lối tắt **qua phòng**: thống kê chơi một mình vẫn do máy khách gửi qua RPC, chưa phải chống gian lận
  đầy đủ. `entries` là chuỗi: regex `^[0-9]{81}$` và vòng kiểm đều dừng ở 81 ký tự (không có mảng dài để duyệt).
- **State** (JSON thuần, ~0,6 KB): `mode, difficulty, seed, values[81]` (gồm ô cho sẵn), `by[81]` (ghế người
  điền; `null` = cho sẵn, trống hoặc số mang sang), `mistakes`, `hints`, `startedAt`, `solvedAt`. **Không** có
  lời giải (máy khách tự sinh lại từ seed) và **không** có ghi chú bút chì (của riêng từng người, ADR 0021 mục 4).
- **Sự kiện phòng:** `mistake` / `hint` / `solved` kèm `data: { cell, value }`, `reset` không kèm dữ liệu;
  `actor` = sessionId người gây ra.
- **Ô đang chọn:** tin `focus` với mã `sudokuFocusTarget(cell)` = `"c<ô>"` (vd. `"c40"`); đọc lại bằng
  `sudokuFocusCell(target)`. Không vào state.
- **Con trỏ:** mặt chơi `"board"` (x = cột, y = hàng theo đơn vị ô, 0..9) và `"pad"` (bàn phím số, x = chỉ
  số phím + phần lẻ, y 0..1) — `SUDOKU_COOP_SURFACES`.

## Cân bằng

| Mức | Cổ điển — thời gian giải dự kiến | Killer — thời gian giải dự kiến | Lỗi dự kiến |
| --- | --- | --- | --- |
| Dễ | 4–8 phút | 8–15 phút | 0–2 |
| Vừa | 8–15 phút | 15–25 phút | 1–3 |
| Khó | 15–30 phút | 25–40 phút | 2–5 |
| Chuyên gia | 25–50 phút | 35–70 phút | 3–8 |

Ước lượng cho người chơi quen Sudoku, dựa trên số bước suy luận (43 → 115) và độ khó kỹ thuật; khoảng giữa các
mức tách nhau ở trung vị. Xem lại khi `arcade_stats` có ≥ 50 ván mỗi `levelId` (so trung vị `timeMs`).

## API cho giao diện (`@brain-rizz/arcade`)

- Kiểu & hằng: `SudokuMode`, `SUDOKU_MODES`, `SudokuDifficulty`, `SUDOKU_DIFFICULTIES`, `SudokuCage`,
  `SudokuPuzzle`, `SudokuState`, `SudokuAction`, `SudokuParams`, `SudokuEvent`, `SUDOKU_ERRORS`,
  `SUDOKU_EVENTS`, `SUDOKU_PARAMS_ISSUES`, `SUDOKU_MAX_ELAPSED_MS`, `SUDOKU_CARRY_MS_PER_CELL`, `SUDOKU_MAX_COUNTER`,
  `SUDOKU_COOP_SURFACES`.
- Sinh đề: `generateSudoku(mode, difficulty, seed)`, `sudokuLevelId(mode, difficulty)`, `sudokuBankSize(mode, difficulty)`.
- Reducer: `createSudokuState(params, now)`, `applySudoku(state, action, actorIndex, now)`, `sudokuResult(state)`,
  `SudokuParamsSchema`, `SudokuActionSchema`; co-op: `sudokuCoop`, `sudokuFocusTarget`, `sudokuFocusCell`.
- Tiện ích: `rowOf`, `colOf`, `boxOf`, `peersOf(cell)`, `candidatesOf(values, cell, cages?)`,
  `isSolved(values, solution)`, `cageOf(puzzle)` (ô → chỉ số lồng, `-1` với Cổ điển), `nextHintCell(puzzle, values)`.

## Ghi chú cho FE

- **Bố cục:** bảng vuông chiếm tối đa chiều ngang điện thoại; viền khối 3×3 đậm hơn viền ô. Dưới bảng: bàn
  phím số 1–9 (mỗi phím hiện số lần còn thiếu của chữ số đó, ẩn/mờ khi đủ 9), hàng nút Hoàn tác · Xoá · Ghi
  chú (bật/tắt) · Gợi ý. Trên bảng: đồng hồ, số lỗi, độ khó. Vùng chạm mỗi ô ≥ 36 px; phím số ≥ 44 px.
- **Killer:** vẽ lồng bằng viền nét đứt **bên trong** ô (thụt vào ~3 px) dựa trên `cageOf(puzzle)`: cạnh giữa
  hai ô khác lồng thì vẽ nét; tổng lồng chữ nhỏ ở góc trên trái của ô đầu lồng (`cages[k].cells[0]`).
- **Tô sáng:** ô đang chọn; hàng/cột/khối của nó (nhạt); mọi ô cùng chữ số với ô đang chọn; Killer tô nhẹ
  cả lồng của ô đang chọn.
- **Phản hồi:** số đúng → khoá (màu chữ người điền, `by[cell]` → màu ghế khi chơi chung); số sai → chữ đỏ +
  rung nhẹ ô (sự kiện `mistake`). Đề không báo đúng/sai bằng cách khác (người chơi tự thấy đỏ).
- **Ghi chú bút chì:** chỉ trên máy (sessionStorage), lưới 3×3 chữ nhỏ trong ô; "Ghi chú tự động" dùng
  `candidatesOf(values, cell, cages)`. Khi điền một số đúng, xoá ghi chú chữ số đó ở các ô `peersOf(cell)` (và
  cùng lồng). Ô đã có số thì ẩn ghi chú.
- **Gợi ý:** gửi `{ type: "hint" }` (không ô) để reducer tự chọn, hoặc `{ type: "hint", cell }` khi người
  chơi đang chọn một ô chưa đúng. Hiệu ứng: ô gợi ý nháy nhẹ.
- **Hoàn tác** (chỉ chơi một mình): FE giữ ngăn xếp `values`/`by` + ghi chú trước mỗi thao tác và khôi phục
  trên máy (không qua reducer); giữ nguyên `mistakes`, `hints`, `startedAt` của state hiện tại để Hoàn tác
  không "xoá lỗi". Khi chơi chung ẩn nút Hoàn tác (như Phá Án: lịch sử chung dễ gây nhầm).
- **Phím tắt máy tính:** `1`–`9` điền, mũi tên di chuyển, `Backspace`/`Delete`/`0` xoá, `N` ghi chú, `H` gợi ý.
- **Chơi chung:** ô đang chọn của người khác = viền màu ghế (tin `focus`, mã `"c<ô>"`); con trỏ trực tiếp
  theo mặt chơi `"board"`/`"pad"`. Vẽ bảng ngay từ seed khi phòng đang nối (ADR 0021 mục 5). "Chơi cùng bạn"
  giữa chừng: gửi `entries` = `values.join("")` của ván một mình (bỏ ô cho sẵn cũng được), `elapsedMs`
  (kẹp `SUDOKU_MAX_ELAPSED_MS`), `mistakes` và `hints` (kẹp `SUDOKU_MAX_COUNTER`) để màn thắng của phòng
  cộng dồn cả phần đã chơi một mình.
- **Lỗi** (`SUDOKU_ERRORS`): `given`, `locked` → bỏ qua lặng lẽ hoặc rung ô; `solved` → không hiện gì.
- **Xong ván:** màn thắng hiện thời gian (`timeMs`), số lỗi, số gợi ý; thống kê ghi theo `sudokuLevelId`.

[← Sản phẩm](README.md) · [Mục lục tài liệu](../README.md)
