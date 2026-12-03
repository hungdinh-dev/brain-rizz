import type { CharacterId } from "@brain-rizz/shared";

/**
 * Phá Án (tên làm việc cũ "Thám tử Phấn") — game suy luận trên lưới (khu Arcade, CR-028).
 *
 * Mỗi vụ án là một bản đồ N×N chia thành nhiều phòng, có đồ vật. Có N "quân": N−1 nghi phạm (các
 * bạn đồng hành của Brain Rizz) và 1 tang vật (món bị ăn vụng / lấy mất). Luật:
 *  1. Mỗi hàng và mỗi cột có đúng một quân (nghi phạm hoặc tang vật).
 *  2. Không quân nào đứng trên ô có đồ vật chắn (`BLOCKING_ITEMS`); đồ vật khác thì đứng lên được.
 *  3. Mỗi quân thoả mọi manh mối của mình.
 *  4. Thủ phạm là nghi phạm DUY NHẤT ở cùng phòng với tang vật.
 * Mỗi vụ có đúng một cách xếp thoả mãn (test bằng bộ giải).
 *
 * File này là hợp đồng dữ liệu giữa logic (packages/arcade) và giao diện (apps/web/src/arcade).
 * Không chứa chữ hiển thị: tên phòng, đồ vật, manh mối do web dịch qua i18n.
 */

/** Đồ vật trên ô. */
export const ITEM_KINDS = [
  // Đứng lên / đứng cạnh được
  "rug", // thảm
  "chair", // ghế
  "bed", // giường
  "sofa", // ghế sofa
  "window", // ô sát cửa sổ
  // Chắn: không ai đứng được
  "table", // bàn
  "plant", // cây cảnh
  "shelf", // kệ sách
  "piano", // đàn piano
] as const;
export type ItemKind = (typeof ITEM_KINDS)[number];

export const BLOCKING_ITEMS: readonly ItemKind[] = ["table", "plant", "shelf", "piano"];

/** Loại phòng (web dịch thành tên phòng). Hai phòng cùng loại trong một vụ thì không được. */
export const ROOM_KINDS = [
  "living", // phòng khách
  "kitchen", // bếp
  "bedroom", // phòng ngủ
  "bathroom", // phòng tắm
  "garden", // vườn
  "classroom", // lớp học
  "library", // thư viện
  "hall", // sảnh
  "dining", // phòng ăn
  "music", // phòng nhạc
  // Thêm cho vụ lưới lớn (8×8 → 12×12, nhiều phòng hơn)
  "attic", // gác mái
  "playroom", // phòng đồ chơi
  "office", // phòng làm việc
  "balcony", // ban công
  "garage", // nhà để xe
  "art", // phòng vẽ
] as const;
export type RoomKind = (typeof ROOM_KINDS)[number];

/** Món tang vật của vụ án (web dịch + vẽ). */
export const TARGET_KINDS = ["cake", "cookie-jar", "trophy", "chalk-box", "pudding"] as const;
export type TargetKind = (typeof TARGET_KINDS)[number];

/** Mã quân: một nhân vật Brain Rizz, hoặc "target" cho tang vật. */
export type PieceId = CharacterId | "target";

/** Hướng so với quân khác: north = hàng nhỏ hơn (phía trên bản đồ), west = cột nhỏ hơn. */
export type Direction = "north" | "south" | "east" | "west";

/** Manh mối của một quân. Hàng/cột đánh số từ 0 trong dữ liệu; web hiển thị từ 1. */
export type Clue =
  | { type: "inRoom"; room: RoomKind }
  | { type: "notInRoom"; room: RoomKind }
  /** Đứng trên ô có đồ vật này (chỉ đồ vật không chắn). */
  | { type: "onItem"; item: ItemKind }
  /** Kề cạnh (trên/dưới/trái/phải) ít nhất một ô có đồ vật này. */
  | { type: "besideItem"; item: ItemKind }
  | { type: "inRow"; row: number }
  | { type: "inCol"; col: number }
  /** Không có quân nào khác (kể cả tang vật) trong cùng phòng. */
  | { type: "alone" }
  | { type: "sameRoomAs"; piece: PieceId }
  /** Đứng hẳn về phía `dir` của quân `of` (vd. north: hàng < hàng của `of`). */
  | { type: "direction"; dir: Direction; of: PieceId }
  /** Ở ô sát mép bản đồ / ở góc bản đồ. */
  | { type: "edge" }
  | { type: "corner" }
  // ── Manh mối nâng cao (vụ 11+) ──
  /** Không kề cạnh (trên/dưới/trái/phải) ô nào có đồ vật này. */
  | { type: "notBesideItem"; item: ItemKind }
  /** Không ở cùng phòng với quân `piece`. */
  | { type: "notSameRoomAs"; piece: PieceId }
  /** Đứng ở ô kề chéo (đúng một bước chéo) với quân `piece`. */
  | { type: "diagonalTo"; piece: PieceId }
  /** Đứng nằm giữa hai quân `a` và `b` theo `axis` (row: hàng nằm giữa hai hàng; col: cột nằm giữa). */
  | { type: "between"; a: PieceId; b: PieceId; axis: "row" | "col" }
  /** Ở một trong các phòng này (2–3 phòng). */
  | { type: "inRoomOneOf"; rooms: RoomKind[] }
  /** Không ở ô sát mép bản đồ. */
  | { type: "notEdge" };

/**
 * Dữ kiện chung của vụ án (không gắn với quân nào), cũng phải thoả. Đếm cả tang vật như một quân.
 * - roomCount: phòng `room` có đúng `count` quân (count = 0 nghĩa là phòng trống).
 */
export type Fact = { type: "roomCount"; room: RoomKind; count: number };

/** Độ khó hiển thị của vụ: 1 Nhập môn · 2 Dễ · 3 Vừa · 4 Khó · 5 Rất khó · 6 Siêu khó (lưới ≥ 10×10). */
export type CaseTier = 1 | 2 | 3 | 4 | 5 | 6;

export interface PieceDef {
  id: PieceId;
  /** Có thể rỗng: quân không có manh mối (thường là "ô còn lại cuối cùng"). */
  clues: Clue[];
}

export type Cell = readonly [row: number, col: number];

export interface CaseDef {
  /** "case-01" … (web dùng làm khoá tiêu đề + lời dẫn của vụ trong i18n). */
  id: string;
  /** Kích thước N (4–12). Từ 8×8 dùng thêm 6 bạn đồng hành pin, op, thong, gai, may, lua làm nghi phạm. */
  size: number;
  /** Độ khó hiển thị. */
  tier: CaseTier;
  /** Dữ kiện chung (tuỳ chọn). */
  facts?: readonly Fact[];
  target: TargetKind;
  /** Khoá phòng (1 ký tự trong `layout`) → loại phòng. */
  rooms: Record<string, RoomKind>;
  /** N chuỗi dài N: ký tự phòng của từng ô. Mỗi phòng là một vùng liền nhau. */
  layout: readonly string[];
  /**
   * N chuỗi dài N: "." = trống, hoặc ký tự đồ vật theo `ITEM_CODES`.
   */
  items: readonly string[];
  /** N quân: N−1 nghi phạm + đúng một `target`. Thứ tự = thứ tự hiện trong danh sách manh mối. */
  pieces: readonly PieceDef[];
  /** Lời giải (bộ giải xác nhận duy nhất trong test). */
  solution: Readonly<Partial<Record<PieceId, Cell>>>;
  /** Thủ phạm (suy ra được từ lời giải, test kiểm khớp). */
  culprit: CharacterId;
}

/** Ký tự đồ vật trong `CaseDef.items`. */
export const ITEM_CODES: Readonly<Record<string, ItemKind>> = {
  r: "rug",
  c: "chair",
  b: "bed",
  s: "sofa",
  w: "window",
  T: "table",
  P: "plant",
  S: "shelf",
  A: "piano",
};

/** Cách xếp hiện tại của người chơi: quân → ô (chưa đặt thì không có khoá). */
export type Placement = Partial<Record<PieceId, Cell>>;

/** Trạng thái một manh mối với cách xếp hiện tại (để web đánh ✓ / ✗). */
export type ClueStatus = "ok" | "violated" | "unknown";

export type Conflict =
  | { kind: "row"; row: number; pieces: PieceId[] }
  | { kind: "col"; col: number; pieces: PieceId[] }
  | { kind: "blocked"; piece: PieceId }
  | { kind: "clue"; piece: PieceId; clueIndex: number }
  | { kind: "fact"; factIndex: number };

export interface CheckResult {
  conflicts: Conflict[];
  /** Mọi quân đã đặt. */
  complete: boolean;
  /** complete + không xung đột (khi đó cách xếp chính là lời giải duy nhất). */
  solved: boolean;
}

export type Hint =
  /** Quân này đang đặt sai chỗ (khác lời giải). */
  | { type: "wrong"; piece: PieceId }
  /** Đặt quân này vào ô này (bước suy luận dễ nhất còn lại). */
  | { type: "place"; piece: PieceId; cell: Cell }
  | { type: "none" };
