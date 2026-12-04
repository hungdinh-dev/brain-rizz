import { type CharacterId, normalizeRoomCode } from "@brain-rizz/shared";
import { preconnectArcadeServer, warmArcadeServer } from "@/arcade/shell/server-warmup";
import { ArcadeJoinError } from "./room-store";
import { arcadeSessionToken, preloadArcadeSession } from "./session-token";

/*
 * Cửa vào lớp kết nối phòng Arcade: `room-connection.ts` (Colyseus SDK + giao thức zod) là chunk
 * riêng, chỉ tải khi tạo / vào phòng. Các hàm gửi tin không làm gì khi chưa ở phòng nào.
 *
 * Nhanh hơn (ADR 0021 mục 5): token phiên Supabase được lấy NGAY lúc bấm, song song với tải chunk
 * (không chờ chunk xong mới lấy); kết nối tới server mở sẵn khi rê / chạm nút (`prepareArcadeRoom`).
 */

type Connection = typeof import("./room-connection");

let loaded: Connection | null = null;
let loading: Promise<Connection> | null = null;

/** Tải chunk kết nối (một lần). Lỗi tải (mất mạng, bản deploy mới) → lỗi `network`, lần sau thử lại. */
function loadConnection(): Promise<Connection> {
  if (loaded) return Promise.resolve(loaded);
  loading ??= import("./room-connection")
    .then((m) => {
      loaded = m;
      return m;
    })
    .catch((err: unknown) => {
      loading = null;
      throw new ArcadeJoinError("network", err instanceof Error ? err.message : undefined);
    });
  return loading;
}

/** Tải trước chunk kết nối lúc rảnh, không báo lỗi. Game nên gọi `prepareArcadeRoom` thay hàm này. */
export function preloadArcadeRoom() {
  void loadConnection().catch(() => {});
}

/**
 * Chuẩn bị vào phòng — gọi khi người chơi CÓ THỂ sắp tạo / vào phòng: rê chuột, chạm, focus nút
 * "Chơi cùng bạn" hoặc ô nhập mã phòng. Gọi bao nhiêu lần cũng được (mỗi việc tự giới hạn):
 * mở sẵn kết nối tới game server (`preconnect`), đánh thức server nếu tab đã lâu chưa gọi, tải trước
 * supabase-js (khi máy có phiên) và chunk kết nối.
 *
 * @example
 * <Button onPointerEnter={prepareArcadeRoom} onFocus={prepareArcadeRoom} onClick={create}>…</Button>
 */
export function prepareArcadeRoom() {
  preconnectArcadeServer();
  warmArcadeServer();
  preloadArcadeSession();
  preloadArcadeRoom();
}

export interface ArcadeSeat {
  gameId: string;
  /** Tên hiện cho cả phòng (hồ sơ Brain Rizz trên máy). */
  name: string;
  character: CharacterId;
}

/** Tạo phòng và mở ván ngay với `params`. Trả mã phòng. Lỗi → `ArcadeJoinError`. */
export async function createArcadeRoom(seat: ArcadeSeat, params: unknown): Promise<string> {
  preconnectArcadeServer();
  // Bắt đầu lấy token trước khi chờ chunk: hai việc chạy song song.
  const token = arcadeSessionToken();
  return (await loadConnection()).createRoom(seat, params, token);
}

/** Vào phòng bằng mã (chuẩn hoá chữ hoa, bỏ ký tự lạ). Lỗi → `ArcadeJoinError`. */
export async function joinArcadeRoom(code: string, seat: ArcadeSeat): Promise<void> {
  preconnectArcadeServer();
  const token = arcadeSessionToken();
  return (await loadConnection()).joinRoom(normalizeRoomCode(code), seat, token);
}

let entering: { code: string; promise: Promise<void> } | null = null;

/**
 * Mở link mời / tải lại trang khi đang ở phòng `code`: nối lại ghế cũ nếu tab này vừa ở phòng đó
 * (token trong sessionStorage), không thì vào như người mới. Gọi lại với cùng mã khi lần trước chưa
 * xong (StrictMode chạy effect hai lần) thì dùng chung lời gọi đó.
 */
export function enterArcadeRoom(code: string, seat: ArcadeSeat): Promise<void> {
  const normalized = normalizeRoomCode(code);
  if (entering?.code === normalized) return entering.promise;
  preconnectArcadeServer();
  const promise = (async () => {
    // Token chỉ cần khi nối lại thất bại, nhưng lấy song song luôn để khỏi chờ thêm lúc đó.
    const token = arcadeSessionToken();
    const conn = await loadConnection();
    if (await conn.resumeRoom(normalized)) return;
    await conn.joinRoom(normalized, seat, token);
  })().finally(() => {
    if (entering?.promise === promise) entering = null;
  });
  entering = { code: normalized, promise };
  return promise;
}

/** Rời phòng, về chơi một mình ngay (không chờ mạng). */
export function leaveArcadeRoom() {
  entering = null;
  loaded?.leaveRoom();
}

/** Chủ phòng mở / đổi ván với `params` của game. */
export function sendArcadeStart(params: unknown) {
  loaded?.sendStart(params);
}

/** Gửi một hành động của game. Không sửa state trên máy: chờ server gửi state mới. */
export function sendArcadeAction(action: unknown) {
  loaded?.sendAction(action);
}

export function sendArcadeCursor(x: number, y: number, surface: string) {
  loaded?.sendCursor(x, y, surface);
}

export function sendArcadeCursorHide() {
  loaded?.sendCursorHide();
}

// Ô / đối tượng mình đang chọn (tin `focus`): nằm ở gói đầu, gọi được cả khi chưa vào phòng.
export { sendArcadeFocus } from "./focus-sender";
