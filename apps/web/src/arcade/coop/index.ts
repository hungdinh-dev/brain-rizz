// Phòng chơi chung Arcade (ADR 0020, CR-029): API cho các trang game. Import file này KHÔNG tải
// Colyseus SDK / zod: lớp kết nối (`room-connection.ts`) là chunk riêng, tải lúc tạo / vào phòng.

export { CursorLayer, type CursorPoint } from "./CursorLayer";
export { JoinRoomForm } from "./components/JoinRoomForm";
export { NameDialog } from "./components/NameDialog";
export { RoomChip } from "./components/RoomChip";
export { RoomDialog } from "./components/RoomDialog";
export { RoomPlayers, SeatAvatar, sortedPlayers } from "./components/RoomPlayers";
export { CURSOR_STALE_MS, cursorBus, type RemoteCursor } from "./cursor-bus";
export { inviteUrl, readInviteCode, withRoomParam } from "./invite";
export {
  type ArcadeSeat,
  createArcadeRoom,
  enterArcadeRoom,
  joinArcadeRoom,
  leaveArcadeRoom,
  preloadArcadeRoom,
  sendArcadeAction,
  sendArcadeCursor,
  sendArcadeCursorHide,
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
