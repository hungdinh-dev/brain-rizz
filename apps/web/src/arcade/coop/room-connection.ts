import {
  ARCADE_JOIN_ERRORS,
  ARCADE_ROOM_NAME,
  ArcadeClientMessage,
  type ArcadeCursorHidePayload,
  type ArcadeCursorInput,
  type ArcadeCursorPayload,
  type ArcadeErrorPayload,
  type ArcadeEventPayload,
  type ArcadeJoinOptions,
  type ArcadePongPayload,
  ArcadeServerMessage,
  type ArcadeStateView,
  CURSOR_COORD_LIMIT,
  parseSnapshot,
} from "@brain-rizz/arcade";
import { type CharacterId, type ClockSample, estimateClock } from "@brain-rizz/shared";
import { Client, type Room } from "@colyseus/sdk";
import { STORAGE_KEYS, safeSession } from "@/lib/storage";
import { hasStoredSession, loadSupabase, SUPABASE_CONFIGURED } from "@/lib/supabase";
import { closeRoom, stopFailedReconnect } from "@/net/room-close";
import { SERVER_URL } from "@/net/server-url";
import { cursorBus } from "./cursor-bus";
import {
  ArcadeJoinError,
  type ArcadeJoinFailure,
  type ArcadeRoomState,
  emitArcadeSignal,
  resetArcadeRoom,
  useArcadeRoom,
} from "./room-store";

/**
 * Lớp kết nối phòng chơi chung Arcade (ADR 0020, CR-029) — chunk TẢI LƯỜI: kéo theo Colyseus SDK
 * và giao thức zod của `@brain-rizz/arcade`, chỉ tải khi tạo / vào phòng (qua `./index.ts`). Giao
 * diện không gọi file này trực tiếp mà đọc `useArcadeRoom` và gọi hàm ở `./index.ts`.
 *
 * Mỗi lúc chỉ một phòng Arcade. Rời phòng = gửi LEAVE rồi tự đóng (`closeRoom`, ADR 0018). Rớt mạng
 * thì SDK tự nối lại (server giữ chỗ 45 s); tải lại trang thì nối lại bằng token trong
 * sessionStorage (`resumeRoom`). Thống kê chơi chung do server ghi, ở đây không gọi Supabase RPC.
 */

const client = new Client(SERVER_URL);
let room: Room | null = null;
/** Tăng mỗi lần bắt đầu vào phòng / rời phòng: lượt vào cũ xong muộn thì bỏ (người chơi đã đổi ý). */
let attempt = 0;
/** `version` đã đọc lần cuối (chỉ parse `snapshot` khi đổi). */
let lastVersion = -1;
let pendingTimer: ReturnType<typeof setTimeout> | undefined;

/** Chờ phiên Supabase tối đa ngần này (ms) rồi vào phòng không token (vẫn chơi được), như phòng party. */
const TOKEN_WAIT_MS = 3_000;
/** Lệnh gửi đi mà server không đổi gì (vd. gạch ô đã gạch) thì sau ngần này thôi báo "đang gửi". */
const PENDING_MAX_MS = 2_500;

interface Seat {
  gameId: string;
  name: string;
  character: CharacterId;
}

// ---------------------------------------------------------------- token phiên

function withTimeout<T>(promise: PromiseLike<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const id = setTimeout(() => reject(new Error("timeout")), ms);
    promise.then(
      (v) => {
        clearTimeout(id);
        resolve(v);
      },
      (e: unknown) => {
        clearTimeout(id);
        reject(e);
      },
    );
  });
}

/**
 * Token phiên Supabase ĐANG CÓ trên máy (khách hoặc Google) để server biết tài khoản: ghi thống kê
 * chơi chung, cho dùng thú đã mở khoá. Không tạo phiên khách mới (trang Arcade không ép tạo tài
 * khoản); chưa đăng nhập, lỗi hoặc chậm quá → vào phòng không token.
 */
async function sessionToken(): Promise<string | undefined> {
  if (!SUPABASE_CONFIGURED || !hasStoredSession()) return undefined;
  try {
    const sb = await withTimeout(loadSupabase(), TOKEN_WAIT_MS);
    if (!sb) return undefined;
    const { data } = await withTimeout(sb.auth.getSession(), TOKEN_WAIT_MS);
    return data.session?.access_token ?? undefined;
  } catch {
    return undefined;
  }
}

// ---------------------------------------------------------------- lỗi vào phòng

function errorCode(err: unknown): unknown {
  return typeof err === "object" && err !== null ? (err as { code?: unknown }).code : undefined;
}

/**
 * Đổi lỗi Colyseus lúc tạo / vào phòng thành lý do giao diện hiểu được (hàm thuần, có test).
 * Lỗi do server từ chối mang `message` (vd. `arcade:wrong-game`) và `code` số; lỗi mạng mang mã
 * chuỗi (`ECONNREFUSED`) hoặc câu "Failed to fetch".
 */
export function joinFailure(err: unknown, kind: "create" | "join"): ArcadeJoinFailure {
  if (err instanceof ArcadeJoinError) return err.reason;
  const message = err instanceof Error ? err.message : String(err ?? "");
  const code = errorCode(err);
  if (message.includes(ARCADE_JOIN_ERRORS.wrongGame)) return "wrong-game";
  if (
    message.includes(ARCADE_JOIN_ERRORS.unknownGame) ||
    message.includes(ARCADE_JOIN_ERRORS.invalidParams)
  ) {
    return "create-failed";
  }
  if (/\blocked\b|\bfull\b|maxClients/i.test(message)) return "full";
  // 522 = MATCHMAKE_INVALID_ROOM_ID (mã không có phòng nào).
  if (kind === "join" && (code === 522 || /not found/i.test(message))) return "not-found";
  const network =
    typeof code === "string" ||
    /fetch|network|ECONN|timed? ?out|socket|abnormal/i.test(message) ||
    code === 1006;
  if (network) return "network";
  return kind === "create" ? "create-failed" : "join-failed";
}

// ---------------------------------------------------------------- vào / rời

function storeToken(r: Room) {
  safeSession.set(
    STORAGE_KEYS.arcadeReconnect,
    JSON.stringify({ code: r.roomId, token: r.reconnectionToken }),
  );
}

function readToken(): { code: string; token: string } | null {
  try {
    const raw = JSON.parse(safeSession.get(STORAGE_KEYS.arcadeReconnect) ?? "null") as unknown;
    if (typeof raw !== "object" || raw === null) return null;
    const { code, token } = raw as Record<string, unknown>;
    return typeof code === "string" && typeof token === "string" ? { code, token } : null;
  } catch {
    return null;
  }
}

function clearToken() {
  safeSession.remove(STORAGE_KEYS.arcadeReconnect);
}

/** Bỏ phòng hiện tại (không chờ mạng) trước khi vào phòng khác / khi rời. */
function dropCurrent() {
  const r = room;
  room = null;
  lastVersion = -1;
  clearTimeout(pendingTimer);
  cursorBus.clear();
  if (r) closeRoom(r);
}

/**
 * Bắt đầu một lượt vào phòng: rời phòng cũ, đặt trạng thái "đang vào". Trả số lượt để kiểm sau
 * mỗi bước chờ (người chơi rời / vào phòng khác giữa chừng thì lượt này bỏ).
 */
function begin(code: string | null): number {
  dropCurrent();
  resetArcadeRoom();
  useArcadeRoom.setState({ status: "connecting", code });
  attempt += 1;
  return attempt;
}

/** Lượt vào phòng `seq` thất bại: về chơi một mình (nếu vẫn là lượt mới nhất) rồi ném lỗi giao diện. */
function fail(seq: number, err: unknown, kind: "create" | "join"): never {
  if (seq !== attempt) throw new ArcadeJoinError("cancelled");
  if (room === null) resetArcadeRoom();
  const reason = joinFailure(err, kind);
  if (reason === "network" || reason === "create-failed" || reason === "join-failed") {
    console.warn("[arcade] Không vào được phòng:", err);
  }
  throw new ArcadeJoinError(reason, err instanceof Error ? err.message : undefined);
}

/** Phòng vừa vào xong nhưng lượt đã bị huỷ (rời giữa chừng): rời ngay, không gắn. */
function stale(seq: number, r: Room): boolean {
  if (seq === attempt) return false;
  closeRoom(r);
  return true;
}

function joinOptions(seat: Seat, accessToken: string | undefined): ArcadeJoinOptions {
  return {
    gameId: seat.gameId,
    name: seat.name,
    character: seat.character,
    ...(accessToken ? { accessToken } : {}),
  };
}

/** Tạo phòng và mở ván ngay với `params` (vd. `{ caseId }`). Trả mã phòng. */
export async function createRoom(seat: Seat, params: unknown): Promise<string> {
  const seq = begin(null);
  try {
    const token = await sessionToken();
    if (seq !== attempt) throw new ArcadeJoinError("cancelled");
    const r = await client.create(ARCADE_ROOM_NAME, { ...joinOptions(seat, token), params });
    if (stale(seq, r)) throw new ArcadeJoinError("cancelled");
    attach(r);
    return r.roomId;
  } catch (err) {
    fail(seq, err, "create");
  }
}

/** Vào phòng bằng mã. Mã của phòng party / game khác → `wrong-game`. */
export async function joinRoom(code: string, seat: Seat): Promise<void> {
  const seq = begin(code);
  try {
    const token = await sessionToken();
    if (seq !== attempt) throw new ArcadeJoinError("cancelled");
    const r = await client.joinById(code, joinOptions(seat, token));
    if (stale(seq, r)) throw new ArcadeJoinError("cancelled");
    // Server party cũng từ chối tuỳ chọn có `gameId`, nhưng kiểm thêm loại phòng cho chắc.
    if (r.name !== ARCADE_ROOM_NAME) {
      closeRoom(r);
      throw new ArcadeJoinError("wrong-game");
    }
    attach(r);
  } catch (err) {
    fail(seq, err, "join");
  }
}

/**
 * Tải lại trang khi đang ở phòng `code`: nối lại đúng ghế cũ bằng token trong sessionStorage
 * (server giữ chỗ 45 s). Không có token của phòng này hoặc nối lại thất bại → `false` (nơi gọi vào
 * phòng như người mới).
 */
export async function resumeRoom(code: string): Promise<boolean> {
  const stored = readToken();
  if (!stored || stored.code !== code) return false;
  const seq = begin(code);
  try {
    const r = await client.reconnect(stored.token);
    if (stale(seq, r)) return false;
    if (r.name !== ARCADE_ROOM_NAME) {
      closeRoom(r);
      clearToken();
      if (seq === attempt) resetArcadeRoom();
      return false;
    }
    attach(r);
    return true;
  } catch {
    if (readToken()?.token === stored.token) clearToken();
    if (seq === attempt && room === null) resetArcadeRoom();
    return false;
  }
}

/** Rời phòng và về chơi một mình ngay (không chờ mạng). */
export function leaveRoom() {
  attempt += 1;
  clearToken();
  dropCurrent();
  resetArcadeRoom();
}

// ---------------------------------------------------------------- gửi

function sendable(): Room | null {
  const r = room;
  return r?.connection?.isOpen && !r.reconnection.isReconnecting ? r : null;
}

function markPending() {
  clearTimeout(pendingTimer);
  useArcadeRoom.setState({ pending: true });
  pendingTimer = setTimeout(() => useArcadeRoom.setState({ pending: false }), PENDING_MAX_MS);
}

/** Chủ phòng mở / đổi ván. */
export function sendStart(params: unknown) {
  const r = sendable();
  if (!r) return;
  r.send(ArcadeClientMessage.Start, { params });
  markPending();
}

/** Một hành động của game (server kiểm bằng `actionSchema` của mô-đun). */
export function sendAction(action: unknown) {
  const r = sendable();
  if (!r) return;
  r.send(ArcadeClientMessage.Action, { action });
  markPending();
}

const clampCoord = (v: number) =>
  Math.round(Math.min(CURSOR_COORD_LIMIT, Math.max(-CURSOR_COORD_LIMIT, v)) * 1000) / 1000;

/** Vị trí con trỏ của mình trên mặt chơi (nơi gọi tự giới hạn ~20 lần/giây). */
export function sendCursor(x: number, y: number, surface: string) {
  const r = sendable();
  if (!r || !Number.isFinite(x) || !Number.isFinite(y)) return;
  const payload: ArcadeCursorInput = { x: clampCoord(x), y: clampCoord(y), surface };
  r.send(ArcadeClientMessage.Cursor, payload);
}

export function sendCursorHide() {
  sendable()?.send(ArcadeClientMessage.CursorHide, {});
}

// ---------------------------------------------------------------- gắn phòng

function whileCurrent<A extends unknown[]>(r: Room, handler: (...args: A) => void) {
  return (...args: A) => {
    if (room === r) handler(...args);
  };
}

function readState(view: ArcadeStateView): Partial<ArcadeRoomState> {
  const patch: Partial<ArcadeRoomState> = {
    gameId: view.gameId,
    phase: view.phase,
    hostId: view.hostId,
    players: view.players ?? {},
  };
  if (view.version !== lastVersion) {
    lastVersion = view.version;
    let game: unknown = null;
    try {
      game = parseSnapshot<unknown>(view.snapshot);
    } catch {
      game = null;
    }
    patch.game = game;
    patch.version = view.version;
    patch.pending = false;
    clearTimeout(pendingTimer);
  }
  return patch;
}

function attach(r: Room) {
  room = r;
  lastVersion = -1;
  storeToken(r);
  useArcadeRoom.setState({ status: "online", code: r.roomId, sessionId: r.sessionId });

  r.onStateChange(
    whileCurrent(r, (state: { toJSON(): unknown }) => {
      useArcadeRoom.setState(readState(state.toJSON() as ArcadeStateView));
    }),
  );
  // State đầu có thể đã về trước khi gắn handler.
  const initial = (r as { state?: { toJSON?: () => unknown } }).state;
  if (initial?.toJSON) useArcadeRoom.setState(readState(initial.toJSON() as ArcadeStateView));

  r.onMessage(
    ArcadeServerMessage.Cursor,
    whileCurrent(r, (msg: ArcadeCursorPayload) => {
      if (!msg || typeof msg.id !== "string" || msg.id === r.sessionId) return;
      if (!Number.isFinite(msg.x) || !Number.isFinite(msg.y) || typeof msg.surface !== "string") {
        return;
      }
      cursorBus.update(msg.id, msg.x, msg.y, msg.surface);
    }),
  );
  r.onMessage(
    ArcadeServerMessage.CursorHide,
    whileCurrent(r, (msg: ArcadeCursorHidePayload) => {
      if (msg && typeof msg.id === "string") cursorBus.hide(msg.id);
    }),
  );
  r.onMessage(
    ArcadeServerMessage.Event,
    whileCurrent(r, (event: ArcadeEventPayload) => {
      if (event && typeof event.kind === "string") emitArcadeSignal({ type: "event", event });
    }),
  );
  r.onMessage(
    ArcadeServerMessage.Error,
    whileCurrent(r, (error: ArcadeErrorPayload) => {
      clearTimeout(pendingTimer);
      useArcadeRoom.setState({ pending: false });
      if (error && typeof error.code === "string") emitArcadeSignal({ type: "error", error });
    }),
  );

  r.onMessage(ArcadeServerMessage.Pong, whileCurrent(r, onPong));
  syncClock(r);

  r.onError((code: number | undefined) => stopFailedReconnect(r, code));
  r.onDrop(
    whileCurrent(r, () => {
      cursorBus.clear();
      useArcadeRoom.setState({ status: "reconnecting" });
    }),
  );
  r.onReconnect(
    whileCurrent(r, () => {
      storeToken(r);
      useArcadeRoom.setState({ status: "online" });
      syncClock(r);
    }),
  );
  // Phòng đóng ngoài ý muốn (server khởi động lại, hết 45 s giữ chỗ, nối lại thất bại). `leaveRoom`
  // bỏ `room` trước nên tự rời không tới đây.
  r.onLeave(
    whileCurrent(r, () => {
      const code = r.roomId;
      room = null;
      lastVersion = -1;
      clearTimeout(pendingTimer);
      clearToken();
      cursorBus.clear();
      resetArcadeRoom();
      emitArcadeSignal({ type: "lost", code });
    }),
  );
}

// ---------------------------------------------------------------- đồng bộ giờ

/** Mẫu ping/pong của lượt đo gần nhất (như phòng party, `estimateClock` lấy mẫu RTT nhỏ nhất). */
const clockSamples: ClockSample[] = [];

/** Gửi `count` ping cách nhau 150 ms; mỗi pong cập nhật `clockOffset`. */
function syncClock(r: Room, count = 5) {
  clockSamples.length = 0;
  for (let i = 0; i < count; i++) {
    setTimeout(() => {
      if (room === r && r.connection?.isOpen) {
        r.send(ArcadeClientMessage.Ping, { clientTime: Date.now() });
      }
    }, i * 150);
  }
}

function onPong(msg: ArcadePongPayload) {
  if (!msg || !Number.isFinite(msg.clientTime) || !Number.isFinite(msg.serverTime)) return;
  clockSamples.push({ t0: msg.clientTime, t1: Date.now(), serverTime: msg.serverTime });
  useArcadeRoom.setState({ clockOffset: estimateClock(clockSamples).offset });
}

// Tab ẩn rồi hiện lại (điện thoại chuyển app, máy ngủ) → đo lại độ lệch giờ.
if (typeof document !== "undefined") {
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible" && room) syncClock(room, 3);
  });
}
