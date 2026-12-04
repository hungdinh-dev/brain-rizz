# ADR 0020: Phòng chơi chung Arcade (khung dùng cho mọi game), con trỏ trực tiếp và thống kê theo tài khoản

- Trạng thái: Đã chấp nhận
- Ngày: 2026-12-03

## Bối cảnh

Chủ dự án muốn ([CR-029](../../00-tracking/change-requests.md#cr-029)):

1. Hai (hoặc vài) người đăng nhập vào **cùng một phòng** để cùng phá một vụ Phá Án.
2. Khung phòng phải **dùng lại được** cho các game Arcade sau (xếp hình, Pikachu nối thú, Sudoku…), không viết lại cho từng game.
3. Thấy **con trỏ của những người cùng phòng** di chuyển trực tiếp, kiểu Figma.
4. **Lưu thống kê** của người đăng nhập: chơi từ lúc nào, đã phá vụ nào, kỷ lục, số lần chơi.

Đã có sẵn: game server Colyseus (Render, ADR 0017), Supabase (đăng nhập, bảng, RPC — ADR 0011), Arcade là trang riêng, logic thuần ở `packages/arcade` (ADR 0019). Bất biến "server là trọng tài" vẫn áp dụng.

## Quyết định

Thêm **một loại phòng Colyseus chung `arcade`** (`apps/server/src/rooms/ArcadeRoom.ts`) chạy **mô-đun game co-op thuần** đăng ký trong `packages/arcade` (mỗi game một mô-đun `reducer` tất định, server dùng chính mô-đun đó để kiểm hành động); con trỏ là **tin nhắn tạm** (không vào state) gửi theo **toạ độ của mặt chơi** (board), server chỉ chuyển tiếp có giới hạn tần suất; thống kê nằm ở **2 bảng Supabase** ghi qua RPC (chơi một mình, client gọi) và qua server (chơi chung, server ghi bằng khoá secret).

### 1. Hợp đồng mô-đun game co-op (`packages/arcade/src/coop/`)

```ts
// packages/arcade/src/coop/types.ts
export interface CoopActor { id: string; index: number }          // sessionId + thứ tự vào phòng
export interface CoopContext { now: number }                       // server truyền vào; mô-đun KHÔNG gọi Date.now()
export type CoopApply<S> = { ok: true; state: S; event?: CoopEvent } | { ok: false; error: string };
export interface CoopEvent { kind: string; actor: string; data?: unknown } // phát cho cả phòng (hiệu ứng, toast)

export interface CoopGameModule<S, A, P> {
  id: string;                         // trùng id game Arcade (vd "chalk-detective")
  minPlayers: number; maxPlayers: number;   // ≤ 8
  paramsSchema: ZodType<P>;           // tham số ván (vd { caseId })
  actionSchema: ZodType<A>;           // hành động client gửi
  create(params: P, ctx: CoopContext): S;
  apply(state: S, action: A, actor: CoopActor, ctx: CoopContext): CoopApply<S>;
  /** Ván xong: trả kết quả để server ghi thống kê; chưa xong → null. */
  result(state: S): { levelId: string; timeMs: number } | null;
}
```

- `registry.ts`: `COOP_GAMES: Record<string, CoopGameModule<any, any, any>>` — thêm game mới = thêm một mô-đun + đăng ký, server không phải sửa.
- `protocol.ts` (zod, theo bất biến 3): tuỳ chọn vào phòng `{ gameId, params?, name, character, accessToken? }`; tin client → server: `start { params }` (chủ phòng chọn/đổi ván), `action { action }` (mô-đun tự validate payload), `cursor { x, y, surface }` (số hữu hạn, |x|,|y| ≤ 64), `cursor-hide`, `ping { clientTime }` (đo lệch giờ, như phòng party), `focus { target }` (ô/đối tượng đang chọn, thêm ở [ADR 0021](0021-sudoku-bank-fast-rooms.md): `target` 1–24 ký tự `a-z0-9-` do game đặt, `null` = bỏ chọn), `ping-cell`/biểu cảm để sau. Tin server → client: `cursor { id, x, y, surface }`, `cursor-hide { id }`, `focus { id, target }`, `event { … }`, `error { code }`, `pong { clientTime, serverTime }` (chỉ người hỏi).
- Mô-đun Phá Án (`chalk-detective/coop.ts`, 1–4 người: mở ván một mình rồi mời bạn vào giữa chừng): state `{ caseId, placement, marks, wrong, startedAt, solvedAt, solvedBy }`, action `place | remove | mark | unmark | reset | accuse`, dùng lại `checkPlacement`/`culpritOf` có sẵn; `result` trả `{ levelId: caseId, timeMs: solvedAt - startedAt }`.

### 2. Phòng `arcade` (server)

- Tên phòng `ARCADE_ROOM_NAME = "arcade"` (export từ `packages/arcade`). Mã phòng 4 ký tự như phòng party (dùng chung `generateRoomCode`), link mời `/arcade/<gameId>/?room=<MÃ>`.
- State Colyseus (Schema): `gameId`, `phase` (`lobby | playing | done`), `hostId`, `players` (MapSchema: `name`, `character`, `color` — màu con trỏ theo thứ tự vào phòng, `connected`), `snapshot` (chuỗi JSON state của mô-đun) + `version` (tăng mỗi lần đổi). Không đưa `userId` vào state.
- Mỗi tin `action`: zod của protocol → `actionSchema` của mô-đun → `apply` với `ctx.now = Date.now()` của server → cập nhật `snapshot`. Lỗi → gửi `error` cho người gửi, state không đổi. Tin `start` + `action` giới hạn **≤ 10 tin/giây/người** (`ARCADE_ACTION_MAX_PER_SECOND`, vượt thì bỏ im lặng) để một máy không spam bản vá state cho cả phòng.
- **Con trỏ:** không vào state. Server nhận `cursor`, kiểm zod, giới hạn **≤ 30 tin/giây/người** (vượt thì bỏ), `broadcast` cho mọi người **trừ người gửi** kèm `id` (sessionId). Rời phòng → `cursor-hide`. Client gửi tối đa ~20 Hz (throttle bằng rAF) và nội suy mượt bên nhận.
- **Ô đang chọn (`focus`, ADR 0021):** cũng là tin tạm, không vào state, chung bộ giới hạn 30 tin/giây với con trỏ và `ping`; sai schema thì bỏ lặng lẽ. Server chuyển cho mọi người trừ người gửi kèm `id` (không đổi thì không phát lại) và **nhớ giá trị cuối của từng người**: người vào sau và người nối lại nhận ngay một tin `focus` cho từng người khác đang chọn (gửi trong `onJoin`/`onReconnect`, Colyseus phát sau state đầu). Rớt mạng hoặc rời phòng → `focus { id, target: null }` và quên; nối lại thì client tự gửi lại ô của mình, và nên xoá hết focus đã nhớ lúc rớt vì server gửi lại toàn bộ.
- **Toạ độ con trỏ:** theo **mặt chơi** (`surface`), không theo pixel màn hình — mỗi máy có bố cục khác nhau (điện thoại/máy tính). Phá Án: `surface = "board"`, x/y tính **theo đơn vị ô** (0..N; ngoài bản đồ vẫn gửi, cho phép âm/vượt N) để con trỏ chỉ đúng ô trên mọi máy; `surface = "tray"` cho khay nhân vật (x = chỉ số thẻ + phần lẻ, y 0..1). Game sau tự định nghĩa mặt chơi của mình.
- **Đồng hồ chơi chung** tính từ `startedAt` (giờ server mở ván): web đo độ lệch giờ máy ↔ server bằng `ping`/`pong` (5 lần khi vào phòng / nối lại, 3 lần khi tab hiện lại; `estimateClock` của shared lấy mẫu RTT nhỏ nhất) rồi cộng vào `Date.now()`. Thời gian cuối (`solvedAt - startedAt`) do server tính nên kỷ lục không phụ thuộc giờ máy. `ping` chung giới hạn 30 tin/giây với con trỏ.
- Nối lại khi rớt mạng: `allowReconnection` 45 s như phòng party (`ARCADE_RECONNECT_WINDOW_S`); chủ phòng rời → chuyển chủ cho người vào sớm nhất. Phòng trống → tự huỷ.
- Kết quả: khi `result(state)` khác null lần đầu → `phase = done`, ghi thống kê cho mọi người chơi **có userId** (xác thực token như PartyRoom) qua `store.recordArcadeResult` (`coop` = phòng có từ 2 người).

### 3. Thống kê (Supabase)

Migration `supabase/migrations/20261203000000_arcade_stats.sql`:

- `arcade_stats` — một dòng mỗi (người, game): `first_played_at` (**chơi từ lúc nào**), `last_played_at`, `plays` (số lần mở một ván), `solves`, `coop_solves`, `total_play_ms`.
- `arcade_level_results` — một dòng mỗi (người, game, màn): `best_time_ms`, `solves`, `coop_solves`, `first_solved_at`, `last_solved_at`.
- RLS bật, không policy, `revoke all` (như `practice_favorites`): client chỉ đi qua RPC `security definer` theo `auth.uid()`:
  - `arcade_record_play(p_game_id)` — gọi khi bắt đầu một ván (tạo dòng + `first_played_at` lần đầu).
  - `arcade_record_solve(p_game_id, p_level_id, p_time_ms)` — chơi một mình phá xong (kiểm 1 s ≤ time ≤ 24 h, id dạng `^[a-z0-9-]{1,40}$`; client tự báo nên chỉ là số liệu cá nhân, không dùng cho bảng xếp hạng).
  - `arcade_my_stats(p_game_id)` — trả JSON `{ firstPlayedAt, lastPlayedAt, plays, solves, coopSolves, totalPlayMs, levels: { [levelId]: { bestTimeMs, solves, coopSolves } } }`.
- Chơi chung: server gọi `arcade_record_solve_server(p_user_id, p_game_id, p_level_id, p_time_ms, p_coop default true)` bằng khoá secret (grant chỉ cho `service_role`); `p_coop = true` thì cộng thêm `coop_solves` (`solves` luôn tính cả lần chơi chung), `false` cho phòng chỉ còn một người.
- "Xoá dữ liệu của tôi": cascade theo FK `auth.users`.
- Web gọi `arcade_record_play` **một lần mỗi ván**: chơi một mình khi mở / chơi lại một vụ; chơi chung theo khoá `<game>:<mã phòng>:<giờ mở ván>` nhớ trong sessionStorage (`claimArcadePlay`), nên F5 rồi tự nối lại cùng ván không tính thêm.
- Web: đã đăng nhập thì đọc `arcade_my_stats` khi mở game, **gộp với bản lưu trên máy** (lấy kỷ lục tốt hơn, hợp danh sách vụ đã phá) và hiện "Chơi từ …" ở trang game; chưa đăng nhập vẫn chỉ lưu trên máy như cũ.

## Các phương án đã cân nhắc

| Phương án | Ưu | Nhược |
| --- | --- | --- |
| **Một phòng Colyseus chung + mô-đun game thuần (chọn)** | Dùng lại server sẵn có, server là trọng tài, game mới chỉ thêm mô-đun; chung bất biến tất định với minigame | Phải deploy lại server khi thêm game co-op |
| Mỗi game một loại phòng Colyseus | Tự do cho từng game | Lặp lại phần người chơi/nối lại/con trỏ ở mỗi game |
| Supabase Realtime (broadcast + presence) cho phòng và con trỏ | Không cần server, presence có sẵn | Không có trọng tài (ai cũng sửa được state), lệch mô hình hiện có (ADR 0002); hạn mức tin nhắn Free dễ hết với con trỏ 20 Hz |
| Đưa con trỏ vào state Colyseus | Đơn giản | Mỗi lần di chuột là một bản vá state cho cả phòng, tốn băng thông, lẫn với dữ liệu thật |
| Con trỏ theo pixel/phần trăm màn hình | Dễ | Sai chỗ khi hai máy khác cỡ/bố cục — phải theo toạ độ mặt chơi |

## Hệ quả

- Game Arcade mới muốn chơi chung: viết `coop.ts` (reducer tất định + zod) và đăng ký; phần phòng, mời, con trỏ, nối lại, ghi thống kê có sẵn.
- Server giờ phụ thuộc `packages/arcade`: `render.yaml` (`buildFilter`) phải thêm `packages/arcade/**`, Dockerfile build theo `@brain-rizz/server...` nên tự kéo theo.
- Phòng chỉ nằm trong bộ nhớ một máy (như phòng party): deploy/khởi động lại server làm mất phòng đang chơi.
- Xem lại khi: nhiều phòng đồng thời làm server Free quá tải (con trỏ là phần tốn nhất — giảm tần suất hoặc chuyển sang máy trả phí), hoặc cần chơi đối kháng (cần đồng hồ/lượt phía server trong mô-đun).
