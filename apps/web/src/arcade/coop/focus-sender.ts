/*
 * Ô / đối tượng MÌNH đang chọn (tin `focus`, ADR 0021 mục 3). File này nằm ở gói đầu (không kéo
 * Colyseus): game gọi `sendArcadeFocus` lúc nào cũng được, kể cả khi đang chơi một mình — giá trị
 * được nhớ và gửi khi vào phòng. Lớp kết nối (`room-connection.ts`, chunk lười) gắn hàm gửi thật qua
 * `restartFocus` mỗi lần vào phòng / nối lại.
 *
 * Giới hạn tần suất: server nhận tối đa 30 tin tạm/giây/người, CHUNG cho con trỏ (≤ 20/giây), ping
 * (5 tin lúc vào phòng) và focus. Focus gửi ngay lần đổi đầu, đổi liên tục (giữ phím mũi tên) thì gộp:
 * tối đa một tin mỗi `FOCUS_MIN_INTERVAL_MS`, luôn gửi giá trị CUỐI. Giá trị trùng với giá trị server
 * đang giữ thì không gửi.
 */

/** Khoảng cách tối thiểu giữa hai tin `focus` (≤ 5 tin/giây, chừa chỗ cho con trỏ + ping). */
export const FOCUS_MIN_INTERVAL_MS = 200;

/** Gửi một tin `focus`; `false` khi chưa gửi được (chưa ở phòng, đang nối lại). */
export type FocusTransport = (target: string | null) => boolean;

/** Giá trị game muốn (nhớ qua đổi phòng / rớt mạng). */
let wanted: string | null = null;
/** Giá trị server đang giữ cho mình ở kết nối hiện tại (`null` khi mới vào / vừa nối lại). */
let sent: string | null = null;
let transport: FocusTransport | null = null;
let lastSentAt = Number.NEGATIVE_INFINITY;
let timer: ReturnType<typeof setTimeout> | undefined;

const now = () => (typeof performance === "undefined" ? Date.now() : performance.now());

function flush() {
  if (timer !== undefined || wanted === sent || !transport) return;
  // Kẹp trong [0, khoảng tối thiểu]: đồng hồ có nhảy lùi cũng không treo tin.
  const wait = Math.min(FOCUS_MIN_INTERVAL_MS, lastSentAt + FOCUS_MIN_INTERVAL_MS - now());
  if (wait > 0) {
    timer = setTimeout(() => {
      timer = undefined;
      flush();
    }, wait);
    return;
  }
  const target = wanted;
  if (!transport(target)) return;
  sent = target;
  lastSentAt = now();
}

/**
 * Báo ô / đối tượng mình đang chọn cho người cùng phòng; `null` = bỏ chọn. `target`: mã ngắn do game
 * đặt, 1–24 ký tự a-z, 0-9, gạch ngang (`ArcadeFocusSchema`; sai thì server bỏ lặng lẽ). Gọi mỗi lần
 * đổi lựa chọn là đủ: trùng giá trị thì không gửi, đổi dồn dập thì gộp, rớt mạng / vào phòng khác
 * thì tự gửi lại giá trị cuối.
 */
export function sendArcadeFocus(target: string | null) {
  wanted = target;
  flush();
}

/** Giá trị cuối mình đã đặt (cho test / gỡ lỗi). */
export function ownArcadeFocus(): string | null {
  return wanted;
}

/**
 * Lớp kết nối gọi khi vừa vào phòng mới hoặc nối lại sau rớt mạng: server chưa giữ gì cho mình
 * (đã xoá lúc rớt), nên gửi lại giá trị đang chọn (nếu có) qua `send`.
 */
export function restartFocus(send: FocusTransport) {
  transport = send;
  sent = null;
  flush();
}
