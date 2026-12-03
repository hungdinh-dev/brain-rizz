import { CloseCode, type Room } from "@colyseus/sdk";

/*
 * Rời / đóng một phòng Colyseus mà không chờ khung đóng của server (ADR 0018). Dùng chung cho phòng
 * party (`connection.ts`) và phòng chơi chung Arcade (`arcade/coop/room-connection.ts`); tách riêng
 * để lớp kết nối Arcade không phải kéo theo cả lớp kết nối party (store trận, chat…).
 */

/**
 * Rời phòng `r` mà không chờ server đóng kết nối: gửi LEAVE_ROOM (server dọn ghế ngay) rồi trình
 * duyệt tự đóng bằng mã CONSENTED. Lý do: qua Render/Cloudflare, khung đóng do server gửi bị giữ lại
 * nên `room.leave()` chờ mãi, 20 giây sau thành 1006 và SDK tưởng rớt mạng, cố nối lại vào phòng đã
 * rời. Khung đóng do client gửi thì đi qua ngay.
 */
export function closeRoom(r: Room) {
  // Rớt mạng sau khi đã rời thì không nối lại (SDK gọi thẳng `onLeave`).
  r.reconnection.enabled = false;
  // SDK có thể đã hẹn một lần nối lại trước đó (lần này vẫn chạy dù đã tắt): nối được thì rời + đóng
  // ngay, để server không giữ "người chơi ma" trong phòng.
  r.onReconnect(() => sendLeaveAndClose(r));
  sendLeaveAndClose(r);
}

function sendLeaveAndClose(r: Room) {
  try {
    // Đang giữa lúc nối lại: socket chưa mở, hoặc đã mở nhưng server chưa gửi JOIN_ROOM (server chưa
    // nghe tin nên LEAVE bị mất). Chờ `onReconnect` ở trên (SDK đã đặt `isReconnecting = false`), hoặc
    // nối lại thất bại thì SDK tự gọi `onLeave` vì đã tắt nối lại.
    if (!r.connection?.isOpen || r.reconnection.isReconnecting) return;
    // Không chờ promise: nó chỉ xong khi kết nối đóng.
    void r.leave(true).catch(() => {});
    // Thứ tự khung trên một socket được giữ nên server nhận LEAVE trước khung đóng.
    r.connection.close(CloseCode.CONSENTED);
  } catch {
    /* kết nối đã đóng */
  }
}

/** Đóng kết nối phía client, bỏ qua lỗi khi socket đã đóng / chưa mở. */
export function closeConnection(r: Room, code: number) {
  try {
    r.connection.close(code);
  } catch {
    /* kết nối đã đóng */
  }
}

/**
 * Lỗi của phòng `r`. Lần nối lại bị server từ chối (phòng không còn, token hết hạn): server gửi
 * Protocol.ERROR (tới được) rồi đóng 4003, nhưng khung đóng bị Render nuốt nên mỗi lần thử treo 20 giây
 * rồi thành 1006, SDK thử lại tới 15 lần. Lỗi có mã số khi đang nối lại → thôi nối lại, tự đóng 4003
 * để `onLeave` chạy ngay. Lỗi socket (sự kiện `error`, không có mã, vd. mất mạng giữa lần thử) để SDK
 * thử tiếp như rớt mạng thường; lỗi khi không nối lại thì bỏ qua như cũ.
 */
export function stopFailedReconnect(r: Room, code: number | undefined) {
  if (typeof code !== "number" || !r.reconnection.isReconnecting) return;
  r.reconnection.enabled = false;
  closeConnection(r, CloseCode.FAILED_TO_RECONNECT);
}
