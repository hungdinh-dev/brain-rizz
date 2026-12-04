// Phòng chơi chung Arcade (ADR 0020, CR-029): API cho các trang game. Import file này KHÔNG tải
// Colyseus SDK / zod: lớp kết nối (`room-connection.ts`) là chunk riêng, tải lúc tạo / vào phòng.
//
// Dùng trong một trang game (ADR 0021):
// - Nút "Chơi cùng bạn" / ô nhập mã: `onPointerEnter` + `onFocus` = `prepareArcadeRoom`.
// - Tạo / vào phòng: `createArcadeRoom`, `joinArcadeRoom`, `enterArcadeRoom` (link mời); đọc
//   `useArcadeRoom`; gửi `sendArcadeStart` / `sendArcadeAction`.
// - Ô đang chọn: gửi `sendArcadeFocus(target | null)` mỗi lần đổi (tự bỏ trùng, gộp, gửi lại sau
//   khi nối lại); đọc của người khác bằng `useArcadeFocus()` → `{ [sessionId]: target }`.
// - Khởi động sớm server: `bootArcade` đã gọi `startArcadeWarmup` (`@/arcade/shell/server-warmup`)
//   cho mọi trang Arcade, game không phải làm gì.

export { CursorLayer, type CursorPoint } from "./CursorLayer";
export { JoinRoomForm } from "./components/JoinRoomForm";
export { NameDialog } from "./components/NameDialog";
export { RoomChip } from "./components/RoomChip";
export { RoomDialog } from "./components/RoomDialog";
export { RoomPlayers, SeatAvatar, sortedPlayers } from "./components/RoomPlayers";
export { CURSOR_STALE_MS, cursorBus, type RemoteCursor } from "./cursor-bus";
export { type ArcadeFocusMap, focusBus, useArcadeFocus } from "./focus-bus";
export { inviteUrl, readInviteCode, withRoomParam } from "./invite";
export {
  type ArcadeSeat,
  createArcadeRoom,
  enterArcadeRoom,
  joinArcadeRoom,
  leaveArcadeRoom,
  preloadArcadeRoom,
  prepareArcadeRoom,
  sendArcadeAction,
  sendArcadeCursor,
  sendArcadeCursorHide,
  sendArcadeFocus,
  sendArcadeStart,
} from "./room-api";
export {
  type ArcadeConnection,
  ArcadeJoinError,
  type ArcadeJoinFailure,
  type ArcadeRoomSignal,
  type ArcadeRoomState,
  onArcadeSignal,
  selectIsHost,
  useArcadeRoom,
} from "./room-store";
export { type CursorSpot, useCursorSender } from "./use-cursor-sender";
