import {
  ARCADE_JOIN_ERRORS,
  ARCADE_RECONNECT_WINDOW_S,
  ARCADE_ROOM_NAME,
  ArcadeClientMessage,
  type ArcadeCursorHidePayload,
  type ArcadeCursorInput,
  type ArcadeCursorPayload,
  type ArcadeErrorPayload,
  type ArcadeEventPayload,
  type ArcadeFocusInput,
  type ArcadeFocusPayload,
  ArcadeFocusSchema,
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
import { closeRoom, stopFailedReconnect } from "@/net/room-close";
import { SERVER_URL } from "@/net/server-url";
import { cursorBus } from "./cursor-bus";
import { focusBus } from "./focus-bus";
import { restartFocus } from "./focus-sender";
import {
  ArcadeJoinError,
  type ArcadeJoinFailure,
  type ArcadeRoomState,
  emitArcadeSignal,
  resetArcadeRoom,
  useArcadeRoom,
} from "./room-store";
import { arcadeSessionToken } from "./session-token";

/**
 * Lớp kết nối phòng chơi chung Arcade (ADR 0020, CR-029) — chunk TẢI LƯỜI: kéo theo Colyseus SDK
 * và giao thức zod của `@brain-rizz/arcade`, chỉ tải khi tạo / vào phòng (qua `./index.ts`). Giao
 * diện không gọi file này trực tiếp mà đọc `useArcadeRoom` và gọi hàm ở `./index.ts`.
 *
 * Mỗi lúc chỉ một phòng Arcade. Rời phòng = gửi LEAVE rồi tự đóng (`closeRoom`, ADR 0018). Rớt mạng
 * thì SDK tự nối lại (server giữ chỗ 45 s; quá 50 s chưa nối lại thì báo mất phòng); tải lại trang thì nối lại bằng token trong
 * sessionStorage (`resumeRoom`). Thống kê chơi chung do server ghi, ở đây không gọi Supabase RPC.
 * Con trỏ (`cursor-bus`) và ô đang chọn (`focus-bus`, `focus-sender`) là tin tạm, không vào state.
 */

const client = new Client(SERVER_URL);
let room: Room | null = null;
/** Tăng mỗi lần bắt đầu vào phòng / rời phòng: lượt vào cũ xong muộn thì bỏ (người chơi đã đổi ý). */
let attempt = 0;
/** `version` đã đọc lần cuối (chỉ parse `snapshot` khi đổi). */
let lastVersion = -1;
let pendingTimer: ReturnType<typeof setTimeout> | undefined;
/** Đồng hồ canh từ lần rớt mạng đầu (`RECONNECT_GIVE_UP_MS`); `undefined` = không canh. */
let giveUpTimer: ReturnType<typeof setTimeout> | undefined;

function stopGiveUp() {
  clearTimeout(giveUpTimer);
  giveUpTimer = undefined;
}

/** Lệnh gửi đi mà server không đổi gì (vd. gạch ô đã gạch) thì sau ngần này thôi báo "đang gửi". */
const PENDING_MAX_MS = 2_500;

/**
 * Rớt mạng quá ngần này mà chưa nối lại được thì coi như mất phòng. SDK tự thử tới 15 lần (~55 s),
 * lâu hơn khung server giữ ghế (`ARCADE_RECONNECT_WINDOW_S`): quá khung đó ghế đã bị bỏ, thử tiếp chỉ
 * bắt người chơi chờ "đang nối lại" vô ích. Cộng 5 s cho lần thử đang chạy dở.
 */
export const RECONNECT_GIVE_UP_MS = (ARCADE_RECONNECT_WINDOW_S + 5) * 1000;

interface Seat {
  gameId: string;
  name: string;
  character: CharacterId;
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
  stopGiveUp();
  cursorBus.clear();
  focusBus.clear();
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

/**
 * Tạo phòng và mở ván ngay với `params` (vd. `{ caseId }`). Trả mã phòng. `token`: lời gọi lấy token
 * phiên đã bắt đầu từ trước (`room-api` gọi song song với tải chunk này); không truyền thì lấy ở đây.
 */
export async function createRoom(
  seat: Seat,
  params: unknown,
  token: Promise<string | undefined> = arcadeSessionToken(),
): Promise<string> {
  const seq = begin(null);
  try {
    const accessToken = await token;
    if (seq !== attempt) throw new ArcadeJoinError("cancelled");
    const r = await client.create(ARCADE_ROOM_NAME, { ...joinOptions(seat, accessToken), params });
    if (stale(seq, r)) throw new ArcadeJoinError("cancelled");
    attach(r);
    return r.roomId;
  } catch (err) {
    fail(seq, err, "create");
  }
}

/** Vào phòng bằng mã. Mã của phòng party / game khác → `wrong-game`. `token`: như `createRoom`. */
export async function joinRoom(
  code: string,
  seat: Seat,
  token: Promise<string | undefined> = arcadeSessionToken(),
): Promise<void> {
  const seq = begin(code);
  try {
    const accessToken = await token;
    if (seq !== attempt) throw new ArcadeJoinError("cancelled");
    const r = await client.joinById(code, joinOptions(seat, accessToken));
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

/**
 * Ô đang chọn của mình (`focus-sender` gọi, đã gộp / bỏ trùng). `false` khi chưa gửi được (chưa ở
 * phòng, đang nối lại): `focus-sender` giữ giá trị và gửi lại lúc vào / nối lại.
 */
export function sendFocus(target: string | null): boolean {
  const r = sendable();
  if (!r) return false;
  const payload: ArcadeFocusInput = { target };
  r.send(ArcadeClientMessage.Focus, payload);
  return true;
}

// ---------------------------------------------------------------- gắn phòng

function whileCurrent<A extends unknown[]>(r: Room, handler: (...args: A) => void) {
  return (...args: A) => {
    if (room === r) handler(...args);
  };
}

function readState(view: ArcadeStateView): Partial<ArcadeRoomState> {
  const players = view.players ?? {};
  const patch: Partial<ArcadeRoomState> = {
    gameId: view.gameId,
    phase: view.phase,
    hostId: view.hostId,
    players,
  };
  // Người đã rời phòng: bỏ ô họ đang chọn (server cũng gửi `focus null`, đây là lưới an toàn).
  focusBus.retain(Object.keys(players));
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
    ArcadeServerMessage.Focus,
    whileCurrent(r, (msg: ArcadeFocusPayload) => {
      if (!msg || typeof msg.id !== "string" || msg.id === r.sessionId) return;
      const parsed = ArcadeFocusSchema.safeParse({ target: msg.target });
      if (parsed.success) focusBus.set(msg.id, parsed.data.target);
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
  // Phòng mới chưa biết mình chọn gì: gửi lại ô đang chọn (nếu có).
  restartFocus(sendFocus);

  r.onError((code: number | undefined) => stopFailedReconnect(r, code));
  r.onDrop(
    whileCurrent(r, () => {
      cursorBus.clear();
      // Server gửi lại toàn bộ ô người khác đang chọn khi nối lại.
      focusBus.clear();
      useArcadeRoom.setState({ status: "reconnecting" });
      // SDK gọi onDrop ở MỖI lần thử nối lại thất bại: chỉ hẹn giờ ở lần rớt đầu, không đặt lại.
      giveUpTimer ??= setTimeout(() => giveUp(r), RECONNECT_GIVE_UP_MS);
    }),
  );
  r.onReconnect(
    whileCurrent(r, () => {
      stopGiveUp();
      storeToken(r);
      useArcadeRoom.setState({ status: "online" });
      syncClock(r);
      // Server đã xoá ô đang chọn của mình lúc rớt mạng: gửi lại.
      restartFocus(sendFocus);
    }),
  );
  // Phòng đóng ngoài ý muốn (server khởi động lại, hết 45 s giữ chỗ, nối lại thất bại). `leaveRoom`
  // bỏ `room` trước nên tự rời không tới đây.
  r.onLeave(whileCurrent(r, () => lose(r)));
}

/** Mất phòng `r` (đang là phòng hiện tại): dọn sạch, về chơi một mình, phát tín hiệu `lost`. */
function lose(r: Room) {
  room = null;
  lastVersion = -1;
  clearTimeout(pendingTimer);
  stopGiveUp();
  clearToken();
  cursorBus.clear();
  focusBus.clear();
  resetArcadeRoom();
  emitArcadeSignal({ type: "lost", code: r.roomId });
}

/**
 * Rớt mạng quá `RECONNECT_GIVE_UP_MS`: thôi nối lại và báo mất phòng ngay, khỏi chờ SDK thử hết lượt.
 * Lần thử đang chạy dở mà nối được thì `closeRoom` rời + đóng ngay (server không giữ "người chơi ma").
 */
function giveUp(r: Room) {
  if (room !== r) return;
  // Lần hẹn thử kế tiếp của SDK thấy hết lượt thì dừng (gọi `onLeave`, lúc đó đã không còn là phòng
  // hiện tại nên bỏ qua).
  r.reconnection.maxRetries = r.reconnection.retryCount;
  lose(r);
  closeRoom(r);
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
