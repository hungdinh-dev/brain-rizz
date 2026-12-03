import { type SchemaType, schema, t } from "@colyseus/schema";

/**
 * State đồng bộ của phòng chơi chung Arcade (ADR 0020). Hình dạng phải khớp `ArcadeStateView` /
 * `ArcadePlayerView` trong `@brain-rizz/arcade` (test "state khớp ArcadeStateView" trong
 * test/ArcadeRoom.test.ts kiểm). Không có `userId` hay token.
 */
export const ArcadePlayer = schema(
  {
    name: t.string(),
    /** CharacterId đã kiểm sở hữu (thú khoá chưa mở → `khoi`). */
    character: t.string().default("khoi"),
    /** Chỉ số màu con trỏ (`AVATAR_COLORS`) = ghế: số nhỏ nhất còn trống lúc vào phòng. */
    color: t.uint8().default(0),
    connected: t.boolean().default(true),
  },
  "ArcadePlayer",
);
export type ArcadePlayer = SchemaType<typeof ArcadePlayer>;

export const ArcadeState = schema(
  {
    gameId: t.string().default(""),
    /** ArcadePhase: "lobby" | "playing" | "done". */
    phase: t.string().default("lobby"),
    hostId: t.string().default(""),
    /** sessionId → người chơi, theo thứ tự vào phòng. */
    players: t.map(ArcadePlayer),
    /** `JSON.stringify` state của mô-đun game; `""` khi chưa mở ván. */
    snapshot: t.string().default(""),
    /** Tăng 1 mỗi lần `snapshot` đổi. */
    version: t.uint32().default(0),
  },
  "ArcadeState",
);
export type ArcadeState = SchemaType<typeof ArcadeState>;
