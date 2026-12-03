import { type CharacterId, normalizeRoomCode } from "@brain-rizz/shared";
import { ArcadeJoinError } from "./room-store";

/*
 * Cửa vào lớp kết nối phòng Arcade: `room-connection.ts` (Colyseus SDK + giao thức zod) là chunk
 * riêng, chỉ tải khi tạo / vào phòng. Các hàm gửi tin không làm gì khi chưa ở phòng nào.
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

/** Tải trước chunk kết nối lúc rảnh (vd. rê chuột lên nút "Chơi cùng bạn"), không báo lỗi. */
export function preloadArcadeRoom() {
  void loadConnection().catch(() => {});
}

export interface ArcadeSeat {
  gameId: string;
  /** Tên hiện cho cả phòng (hồ sơ Brain Rizz trên máy). */
  name: string;
  character: CharacterId;
}

/** Tạo phòng và mở ván ngay với `params`. Trả mã phòng. Lỗi → `ArcadeJoinError`. */
export async function createArcadeRoom(seat: ArcadeSeat, params: unknown): Promise<string> {
  return (await loadConnection()).createRoom(seat, params);
}

/** Vào phòng bằng mã (chuẩn hoá chữ hoa, bỏ ký tự lạ). Lỗi → `ArcadeJoinError`. */
export async function joinArcadeRoom(code: string, seat: ArcadeSeat): Promise<void> {
  return (await loadConnection()).joinRoom(normalizeRoomCode(code), seat);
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
  const promise = (async () => {
    const conn = await loadConnection();
    if (await conn.resumeRoom(normalized)) return;
    await conn.joinRoom(normalized, seat);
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
