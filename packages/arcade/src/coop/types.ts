import type { ZodType } from "zod";

/**
 * Hợp đồng mô-đun game chơi chung (co-op) của khu Arcade (ADR 0020 mục 1, CR-029).
 *
 * Mỗi game Arcade muốn chơi chung viết một mô-đun `CoopGameModule` (reducer thuần + schema zod) rồi
 * đăng ký ở `registry.ts`. Phòng `arcade` của server (`apps/server/src/rooms/ArcadeRoom.ts`) chạy
 * đúng mô-đun đó làm trọng tài: kiểm hành động, áp dụng, đồng bộ state cho cả phòng, ghi thống kê
 * khi ván xong. Web dùng lại cùng mô-đun để biết hình dạng state (`snapshot`) và hành động.
 *
 * Quy tắc cho mọi mô-đun:
 * - **Tất định:** không `Date.now()`, không `Math.random()`. Giờ lấy từ `ctx.now` (server truyền).
 * - **Bất biến:** `apply` không sửa `state` cũ; có thay đổi thì trả object mới.
 * - **Không đổi gì** (vd. bỏ gạch ô chưa gạch, hai người cùng cất một quân) → trả `ok: true` với
 *   **chính** object `state` cũ: server so sánh tham chiếu, không tăng `version`, không gửi bản vá.
 * - **State là JSON thuần** (object, mảng, chuỗi, số, boolean, `null`): server gửi xuống bằng
 *   `JSON.stringify` vào trường `snapshot`. Không dùng `Map`/`Set`/`undefined`/`Date`.
 * - **Không chữ giao diện:** lỗi và sự kiện là mã (`"not-ready"`, `"solved"`…), web tự dịch.
 */

/** Người thực hiện hành động: `id` = sessionId Colyseus, `index` = ghế (cũng là chỉ số màu) trong phòng. */
export interface CoopActor {
  id: string;
  index: number;
}

/** Ngữ cảnh server truyền vào mỗi lần gọi. Mô-đun KHÔNG tự gọi `Date.now()`. */
export interface CoopContext {
  /** Giờ server (ms epoch). */
  now: number;
}

/**
 * Sự kiện phát cho cả phòng (hiệu ứng, toast), không nằm trong state. `kind` là mã do mô-đun đặt
 * (vd. `"solved"`, `"accuse-wrong"`); phòng cũng phát `"start"` khi chủ phòng mở ván mới.
 */
export interface CoopEvent {
  kind: string;
  /** sessionId người gây ra sự kiện. */
  actor: string;
  data?: unknown;
}

/** Kết quả `apply`: state mới (+ sự kiện nếu có), hoặc mã lỗi (state giữ nguyên). */
export type CoopApply<S> = { ok: true; state: S; event?: CoopEvent } | { ok: false; error: string };

/** Ván xong: dữ liệu server ghi thống kê (`levelId` khớp mẫu `^[a-z0-9-]{1,40}$` của RPC). */
export interface CoopResult {
  levelId: string;
  timeMs: number;
}

export interface CoopGameModule<S, A, P> {
  /** Trùng id game Arcade (vd. `"chalk-detective"`). */
  id: string;
  /** Số người tối thiểu để chủ phòng mở ván (`start`). */
  minPlayers: number;
  /** Số ghế tối đa của phòng (≤ `COOP_MAX_PLAYERS`). */
  maxPlayers: number;
  /** Tham số ván (vd. `{ caseId }`), kiểm ở `start` và ở tuỳ chọn tạo phòng. */
  paramsSchema: ZodType<P>;
  /** Hành động client gửi trong tin `action` (server kiểm trước khi gọi `apply`). */
  actionSchema: ZodType<A>;
  create(params: P, ctx: CoopContext): S;
  apply(state: S, action: A, actor: CoopActor, ctx: CoopContext): CoopApply<S>;
  /** Ván xong: trả kết quả để server ghi thống kê; chưa xong → `null`. */
  result(state: S): CoopResult | null;
}

/** Mô-đun đã xoá kiểu, dùng trong registry (mỗi game một kiểu state/hành động/tham số khác nhau). */
// biome-ignore lint/suspicious/noExplicitAny: registry chứa nhiều kiểu state/hành động khác nhau
export type AnyCoopGameModule = CoopGameModule<any, any, any>;
