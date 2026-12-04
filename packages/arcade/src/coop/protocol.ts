import {
  CHARACTER_IDS,
  type CharacterId,
  EmptyPayloadSchema,
  MAX_ACCESS_TOKEN_LENGTH,
  MAX_NAME_LENGTH,
  PingSchema,
  type PongPayload,
} from "@brain-rizz/shared";
import { z } from "zod";
import type { CoopEvent } from "./types";

/**
 * Giao thức phòng chơi chung Arcade (ADR 0020 mục 1–2, CR-029). Server validate mọi tin client gửi
 * lên bằng các schema zod dưới đây (bất biến 3); phần payload riêng của từng game (`params`,
 * `action`) do `paramsSchema` / `actionSchema` của mô-đun kiểm tiếp.
 *
 * Pha phòng: `lobby` (chưa mở ván) → `playing` → `done` (phá xong) → `playing` (chủ phòng mở ván
 * mới bằng `start`, ở bất kỳ pha nào). Người vào được ở mọi pha (chơi chung, không phải đấu).
 */

/** Tên loại phòng Colyseus (`client.create(ARCADE_ROOM_NAME, …)`). */
export const ARCADE_ROOM_NAME = "arcade";

/** Số ghế tối đa mọi game co-op (mô-đun tự đặt `maxPlayers` ≤ số này). */
export const COOP_MAX_PLAYERS = 8;

/**
 * Giữ chỗ cho người rớt mạng (giây). Bằng phòng party (`RECONNECT_WINDOW_S` = 45): trên điện thoại,
 * rời tab để gửi link mời qua app chat dễ làm rớt kết nối quá 20 s.
 */
export const ARCADE_RECONNECT_WINDOW_S = 45;

/**
 * Server nhận tối đa ngần này tin tạm (`cursor` + `cursor-hide` + `ping` + `focus`, chung một bộ
 * đếm) mỗi giây mỗi người; dư thì bỏ. Con trỏ ~20 Hz nên còn chỗ cho `focus`/`ping`.
 */
export const CURSOR_MAX_PER_SECOND = 30;

/** Toạ độ con trỏ theo đơn vị mặt chơi, |x|, |y| ≤ số này. */
export const CURSOR_COORD_LIMIT = 64;

/** Id game / màn: chữ thường, số, gạch ngang (khớp kiểm tra của RPC thống kê). */
const slugField = z.string().regex(/^[a-z0-9-]{1,40}$/);

/** JWT phiên Supabase, tuỳ chọn; sai kiểu hoặc dài quá thì bỏ (coi như không gửi), như phòng party. */
const accessTokenField = z.string().min(1).max(MAX_ACCESS_TOKEN_LENGTH).optional().catch(undefined);

// ---------- Vào phòng ----------

/**
 * Tuỳ chọn `client.create(ARCADE_ROOM_NAME, opts)` và `client.joinById(mã, opts)`.
 * - `gameId`: game của phòng. Lúc tạo phải có trong `COOP_GAMES`; lúc vào phải trùng game của
 *   phòng, không thì bị từ chối (`ARCADE_JOIN_ERRORS.wrongGame`).
 * - `params`: chỉ dùng lúc **tạo** phòng — có thì mở ván ngay (khi mô-đun cho chơi từ 1 người),
 *   sai thì không tạo được phòng. Người vào sau gửi kèm cũng bị bỏ qua.
 * - `character`: thú khoá chưa mở (hoặc chưa có phiên hợp lệ) → server dùng `khoi`.
 */
export const ArcadeJoinOptionsSchema = z.object({
  gameId: slugField,
  params: z.unknown().optional(),
  name: z.string().trim().min(1).max(MAX_NAME_LENGTH),
  character: z.enum(CHARACTER_IDS).default("khoi"),
  accessToken: accessTokenField,
});
export type ArcadeJoinOptions = z.input<typeof ArcadeJoinOptionsSchema>;

/** Phần server đọc lúc tạo phòng (`onCreate`): cùng object với tuỳ chọn vào phòng của người tạo. */
export const ArcadeCreateOptionsSchema = ArcadeJoinOptionsSchema.pick({
  gameId: true,
  params: true,
});

/** Lý do từ chối vào phòng (chuỗi `message` của lỗi Colyseus khi `joinById`/`create` thất bại). */
export const ARCADE_JOIN_ERRORS = {
  /** `gameId` không có mô-đun co-op (lúc tạo phòng). */
  unknownGame: "arcade:unknown-game",
  /** `params` lúc tạo phòng không hợp lệ. */
  invalidParams: "arcade:invalid-params",
  /** Mã phòng thuộc game khác. */
  wrongGame: "arcade:wrong-game",
} as const;

// ---------- Client → Server ----------

export const ArcadeClientMessage = {
  /** Chủ phòng, mọi pha: mở (hoặc đổi) ván với `params` của game. Cần ≥ `minPlayers` người đang kết nối. */
  Start: "start",
  /** Mọi người, pha `playing`: một hành động của game (`actionSchema` của mô-đun kiểm). */
  Action: "action",
  /** Mọi người, mọi pha: vị trí con trỏ trên mặt chơi. Không vào state; server chuyển cho người khác. */
  Cursor: "cursor",
  /** Mọi người: con trỏ rời mặt chơi (chuột ra ngoài, ẩn tab). */
  CursorHide: "cursor-hide",
  /**
   * Mọi người: đo lệch giờ máy ↔ server (`ArcadePingSchema`, như phòng party) để đồng hồ chơi chung
   * tính từ giờ server mở ván. Server trả `pong` cho riêng người gửi.
   */
  Ping: "ping",
  /**
   * Mọi người, mọi pha: ô/đối tượng đang chọn (`ArcadeFocusSchema`, ADR 0021 mục 3), `null` = bỏ
   * chọn. Tin tạm như con trỏ (KHÔNG vào state, chung giới hạn tần suất với con trỏ); server chuyển
   * cho người khác và nhớ giá trị cuối để gửi cho người vào sau. Chỉ gửi khi đổi; nối lại sau rớt
   * mạng thì gửi lại (server đã xoá khi rớt).
   */
  Focus: "focus",
} as const;

export const ArcadeStartSchema = z.object({ params: z.unknown() });
export type ArcadeStartPayload = z.input<typeof ArcadeStartSchema>;

export const ArcadeActionSchema = z.object({ action: z.unknown() });
export type ArcadeActionPayload = z.input<typeof ArcadeActionSchema>;

const cursorCoord = z.number().min(-CURSOR_COORD_LIMIT).max(CURSOR_COORD_LIMIT);

/**
 * Con trỏ theo **toạ độ mặt chơi** (không theo pixel): mỗi game tự định nghĩa `surface` và đơn vị
 * x/y (vd. Phá Án: `"board"` theo đơn vị ô, `"tray"` theo chỉ số thẻ). `surface`: 1–16 ký tự a-z,
 * 0-9, gạch ngang.
 */
export const ArcadeCursorSchema = z.object({
  x: cursorCoord,
  y: cursorCoord,
  surface: z.string().regex(/^[a-z0-9-]{1,16}$/),
});
export type ArcadeCursorInput = z.input<typeof ArcadeCursorSchema>;

export const ArcadeCursorHideSchema = EmptyPayloadSchema;

/** `ping { clientTime }` — dùng chung schema với phòng party. */
export const ArcadePingSchema = PingSchema;

/**
 * `focus { target }`: mã ngắn do game đặt cho thứ đang chọn (vd. Sudoku `"c40"` = ô 40), 1–24 ký tự
 * a-z, 0-9, gạch ngang; `null` = bỏ chọn. Game tự định nghĩa và tự kiểm ý nghĩa của mã khi nhận.
 */
export const ArcadeFocusSchema = z.object({
  target: z
    .string()
    .regex(/^[a-z0-9-]{1,24}$/)
    .nullable(),
});
export type ArcadeFocusInput = z.input<typeof ArcadeFocusSchema>;

// ---------- Server → Client ----------

export const ArcadeServerMessage = {
  /** Con trỏ của người khác (`ArcadeCursorPayload`). Không gửi lại cho chính người gửi. */
  Cursor: "cursor",
  /** Ẩn con trỏ của `id` (`ArcadeCursorHidePayload`): họ gửi `cursor-hide`, rớt mạng hoặc rời phòng. */
  CursorHide: "cursor-hide",
  /** Sự kiện của ván cho cả phòng (`ArcadeEventPayload`), kể cả người gây ra. */
  Event: "event",
  /** Lệnh bị từ chối (`ArcadeErrorPayload`), chỉ gửi cho người gửi lệnh; state không đổi. */
  Error: "error",
  /** Trả lời `ping` (`ArcadePongPayload`), chỉ gửi cho người hỏi. */
  Pong: "pong",
  /**
   * Ô/đối tượng người khác đang chọn (`ArcadeFocusPayload`). Không gửi lại người gửi. Ngay khi vào
   * phòng (và khi nối lại) mỗi người nhận một tin cho từng người khác đang chọn gì đó. `target: null`
   * khi họ bỏ chọn, rớt mạng hoặc rời phòng. Rớt mạng rồi nối lại: nên xoá hết focus đã nhớ lúc rớt
   * vì server gửi lại toàn bộ (chỉ các `target` khác `null`).
   */
  Focus: "focus",
} as const;

/** `pong { clientTime, serverTime }` — như phòng party (`estimateClock` của shared). */
export type ArcadePongPayload = PongPayload;

export interface ArcadeCursorPayload {
  /** sessionId chủ con trỏ (khoá trong `players`). */
  id: string;
  x: number;
  y: number;
  surface: string;
}

export interface ArcadeCursorHidePayload {
  id: string;
}

export interface ArcadeFocusPayload {
  /** sessionId người đang chọn (khoá trong `players`). */
  id: string;
  /** Mã do game đặt (đã qua `ArcadeFocusSchema`), `null` = bỏ chọn / rời phòng. */
  target: string | null;
}

/** `kind: "start"` do phòng phát khi chủ phòng mở ván; các `kind` khác do mô-đun game đặt. */
export type ArcadeEventPayload = CoopEvent;

export const ARCADE_ERROR_CODES = [
  /** Sai schema (protocol, `params` hoặc `action` của mô-đun). */
  "invalid",
  /** Chỉ chủ phòng làm được. */
  "not-host",
  /** Sai pha (vd. `action` khi chưa mở ván hoặc đã phá xong). */
  "bad-phase",
  /** Chưa đủ `minPlayers` người đang kết nối để mở ván. */
  "too-few-players",
  /** Mô-đun từ chối hành động; mã cụ thể ở `reason` (vd. `"not-ready"`). */
  "rejected",
] as const;
export type ArcadeErrorCode = (typeof ARCADE_ERROR_CODES)[number];

export interface ArcadeErrorPayload {
  code: ArcadeErrorCode;
  /** Lệnh bị từ chối. */
  source: "start" | "action";
  /** Mã lỗi của mô-đun khi `code = "rejected"`. */
  reason?: string;
}

// ---------- State đồng bộ ----------

export type ArcadePhase = "lobby" | "playing" | "done";

export interface ArcadePlayerView {
  name: string;
  /** Nhân vật đã kiểm sở hữu (thú khoá chưa mở → `khoi`). */
  character: CharacterId;
  /** Chỉ số màu con trỏ (`AVATAR_COLORS`), cũng là ghế: số nhỏ nhất còn trống lúc vào phòng. */
  color: number;
  connected: boolean;
}

/**
 * Hình dạng state phòng `arcade` (Colyseus Schema ở `apps/server/src/rooms/schema/ArcadeState.ts`
 * phải khớp — test server kiểm). Không có `userId`/token.
 */
export interface ArcadeStateView {
  gameId: string;
  phase: ArcadePhase;
  hostId: string;
  /** sessionId → người chơi, theo thứ tự vào phòng. */
  players: Record<string, ArcadePlayerView>;
  /** `JSON.stringify` state của mô-đun game; `""` khi chưa mở ván (`lobby`). */
  snapshot: string;
  /** Tăng 1 mỗi lần `snapshot` đổi (mở ván, hành động có thay đổi). */
  version: number;
}

/** Đọc `snapshot` thành state của mô-đun (`null` khi chưa mở ván). Không kiểm hình dạng. */
export function parseSnapshot<S>(snapshot: string): S | null {
  if (!snapshot) return null;
  return JSON.parse(snapshot) as S;
}
