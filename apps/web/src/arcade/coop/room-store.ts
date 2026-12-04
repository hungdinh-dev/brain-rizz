import type {
  ArcadeErrorPayload,
  ArcadeEventPayload,
  ArcadePhase,
  ArcadePlayerView,
} from "@brain-rizz/arcade";
import { create } from "zustand";

/*
 * State phía máy của phòng chơi chung Arcade (ADR 0020, CR-029). File này KHÔNG import Colyseus SDK
 * hay giá trị nào của `@brain-rizz/arcade` (zod): trang game import nó ngay từ đầu, còn lớp kết nối
 * (`room-connection.ts`) tải lười lúc tạo / vào phòng mới ghi vào đây.
 */

/**
 * - `idle`: không ở phòng nào (chơi một mình).
 * - `connecting`: đang tạo / vào / nối lại sau khi tải trang.
 * - `online`: đã vào phòng.
 * - `reconnecting`: rớt mạng, SDK đang tự nối lại (server giữ chỗ 45 s).
 */
export type ArcadeConnection = "idle" | "connecting" | "online" | "reconnecting";

export interface ArcadeRoomState {
  status: ArcadeConnection;
  /** Mã phòng (4 ký tự) khi đang vào / đã vào. */
  code: string | null;
  /** sessionId của mình trong phòng. */
  sessionId: string | null;
  gameId: string;
  phase: ArcadePhase;
  hostId: string;
  /** sessionId → người chơi (thứ tự vào phòng). */
  players: Record<string, ArcadePlayerView>;
  /** State ván của mô-đun game (đã `JSON.parse` từ `snapshot`), `null` khi chưa mở ván. */
  game: unknown;
  /** Tăng mỗi lần `snapshot` đổi (theo server). */
  version: number;
  /** Đã gửi một lệnh, đang chờ server áp dụng (hết khi `version` đổi, có lỗi, hoặc quá lâu). */
  pending: boolean;
  /**
   * Độ lệch giờ: giờ server ≈ `Date.now() + clockOffset` (đo bằng ping/pong lúc vào phòng, nối lại,
   * hiện lại tab). Đồng hồ chơi chung tính từ giờ server mở ván nên phải cộng vào.
   */
  clockOffset: number;
}

const INITIAL: ArcadeRoomState = {
  status: "idle",
  code: null,
  sessionId: null,
  gameId: "",
  phase: "lobby",
  hostId: "",
  players: {},
  game: null,
  version: 0,
  pending: false,
  clockOffset: 0,
};

export const useArcadeRoom = create<ArcadeRoomState>(() => ({ ...INITIAL }));

/** Về trạng thái không ở phòng nào. */
export function resetArcadeRoom() {
  // Lệch giờ là của máy này, không của phòng: giữ lại cho phòng sau (đo lại khi vào).
  useArcadeRoom.setState({ ...INITIAL, clockOffset: useArcadeRoom.getState().clockOffset });
}

/** Mình là chủ phòng (đổi vụ, mở ván mới). */
export function selectIsHost(s: ArcadeRoomState): boolean {
  return s.sessionId !== null && s.sessionId === s.hostId;
}

// ---------------------------------------------------------------- sự kiện

/**
 * Tin một lần từ phòng cho giao diện (toast, âm thanh), không nằm trong state:
 * - `event`: sự kiện của ván (`start`, `reset`, `accuse-wrong`, `solved`…) cho cả phòng.
 * - `error`: lệnh của mình bị server từ chối.
 * - `lost`: mất phòng ngoài ý muốn (server khởi động lại, nối lại thất bại) — đã về chơi một mình.
 */
export type ArcadeRoomSignal =
  | { type: "event"; event: ArcadeEventPayload }
  | { type: "error"; error: ArcadeErrorPayload }
  | { type: "lost"; code: string | null };

type SignalListener = (signal: ArcadeRoomSignal) => void;
const signalListeners = new Set<SignalListener>();

/** Nghe tin một lần của phòng; trả hàm huỷ. */
export function onArcadeSignal(listener: SignalListener): () => void {
  signalListeners.add(listener);
  return () => {
    signalListeners.delete(listener);
  };
}

export function emitArcadeSignal(signal: ArcadeRoomSignal) {
  for (const listener of [...signalListeners]) listener(signal);
}

// ---------------------------------------------------------------- lỗi vào phòng

/**
 * Lý do không tạo / vào được phòng (giao diện dịch theo mã):
 * - `not-found`: mã không có phòng nào (hoặc phòng đã đóng).
 * - `wrong-game`: mã là phòng party hoặc phòng game Arcade khác.
 * - `full`: phòng đủ người.
 * - `create-failed`: server không tạo được phòng (game / tham số sai, lỗi server).
 * - `join-failed`: server từ chối vì lý do khác (tên sai…).
 * - `network`: không kết nối được game server.
 * - `cancelled`: người chơi đã rời / vào phòng khác trong lúc chờ (giao diện bỏ qua, không báo lỗi).
 */
export type ArcadeJoinFailure =
  | "not-found"
  | "wrong-game"
  | "full"
  | "create-failed"
  | "join-failed"
  | "network"
  | "cancelled";

export class ArcadeJoinError extends Error {
  readonly reason: ArcadeJoinFailure;
  constructor(reason: ArcadeJoinFailure, message?: string) {
    super(message ?? reason);
    this.name = "ArcadeJoinError";
    this.reason = reason;
  }
}
