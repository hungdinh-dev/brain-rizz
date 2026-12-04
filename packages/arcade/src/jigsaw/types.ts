/**
 * Kiểu dữ liệu và hằng số game Arcade Ghép Tranh (CR-031, ADR 0022). Đặc tả:
 * `docs/01-product/arcade-jigsaw.md`.
 *
 * Mảnh đánh số 0..n−1 theo hàng của lưới: mảnh `i` ở hàng `⌊i/cols⌋`, cột `i mod cols`.
 *
 * **Đơn vị bàn** (mọi toạ độ của gói này, số nguyên): 1/100 bề rộng mảnh — mảnh rộng
 * `JIGSAW_UNIT` = 100, cao `pieceH` (≈ 100, để bảng ghép ra tỉ lệ 4:3). Trục x sang phải, y xuống
 * dưới (như màn hình). Con trỏ chơi chung (`surface: "table"`) thì theo **mảnh** = đơn vị bàn / 100.
 */

/** 8 bức tranh gốc (tỉ lệ 4:3, ui-designer vẽ, web tự tải theo id). Thứ tự = thứ tự hiện trên trang. */
export const JIGSAW_PICTURES = [
  "lantern-street",
  "floating-market",
  "cat-garden",
  "mascot-picnic",
  "coral-reef",
  "night-city",
  "space-trip",
  "mushroom-forest",
] as const;
export type JigsawPicture = (typeof JIGSAW_PICTURES)[number];

/** Độ khó 0..3 = Dễ / Vừa / Khó / Chuyên gia. */
export const JIGSAW_DIFFICULTIES = [0, 1, 2, 3] as const;
export type JigsawDifficulty = (typeof JIGSAW_DIFFICULTIES)[number];

/** Tên độ khó dùng trong `levelId` thống kê (`"cat-garden-easy"`…). Không phải chữ giao diện. */
export const JIGSAW_DIFFICULTY_SLUGS = ["easy", "medium", "hard", "expert"] as const;

/** Lưới cột × hàng theo độ khó: 12, 35, 70, 108 mảnh. */
export const JIGSAW_GRIDS = [
  { cols: 4, rows: 3 },
  { cols: 7, rows: 5 },
  { cols: 10, rows: 7 },
  { cols: 12, rows: 9 },
] as const satisfies readonly { cols: number; rows: number }[];

/** Bề rộng một mảnh theo đơn vị bàn. */
export const JIGSAW_UNIT = 100;

/** Số mảnh nhiều nhất (Chuyên gia 12×9). */
export const JIGSAW_MAX_PIECES = 108;

/**
 * Ngưỡng "hít" (đơn vị bàn): mảnh/nhóm cách đúng chỗ (trên bảng hoặc cạnh mảnh kề) không quá
 * 30 = 0,3 mảnh thì được kéo vào đúng chỗ.
 */
export const JIGSAW_SNAP = 30;

/** Tai mảnh nhô ra ngoài ô chữ nhật của mảnh tối đa ngần này (đơn vị bàn), mọi hướng. */
export const JIGSAW_TAB_EXTENT = 30;

/**
 * Giới hạn tuyệt đối của toạ độ (đơn vị bàn) trong hành động / tham số: |x|, |y| ≤ 6000 = 60 mảnh,
 * nằm trong giới hạn con trỏ chơi chung (`CURSOR_COORD_LIMIT` = 64 mảnh). Khung bàn thật của mỗi
 * độ khó (`jigsawLayout(d).table`) nhỏ hơn nhiều.
 */
export const JIGSAW_COORD_LIMIT = 6000;

/** Hình chữ nhật theo đơn vị bàn (`min` ≤ `max`). */
export interface JigsawBox {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

/**
 * Hình học bàn của một độ khó (không phụ thuộc seed). Bảng ghép nằm ở `[0, boardW] × [0, boardH]`;
 * mảnh `i` đúng chỗ khi gốc của nó ở `jigsawHome(layout, i)` và góc xoay 0.
 */
export interface JigsawLayout {
  difficulty: JigsawDifficulty;
  cols: number;
  rows: number;
  /** Số mảnh = cols × rows. */
  count: number;
  /** Bề rộng mảnh (= `JIGSAW_UNIT`). */
  pieceW: number;
  /** Chiều cao mảnh: `round(100 · 3·cols / (4·rows))` → 100 / 105 / 107 / 100. */
  pieceH: number;
  /** = cols × pieceW. */
  boardW: number;
  /** = rows × pieceH (bảng 4:3; riêng 10×7 lệch 0,13% vì làm tròn `pieceH`). */
  boardH: number;
  /** Chỉ Chuyên gia: mảnh bị xoay, phải xoay về 0° mới vào bảng. */
  rotates: boolean;
  /**
   * Khung mặt bàn: chứa bảng và mọi chỗ rải mảnh (kèm lề). Thân mảnh (ô chữ nhật, đã xoay) luôn nằm
   * trong khung này — reducer kẹp khi thả.
   */
  table: JigsawBox;
}

/** Một màn = tranh × độ khó (32 màn). */
export interface JigsawLevel {
  picture: JigsawPicture;
  difficulty: JigsawDifficulty;
  levelId: string;
}

/** Mã màn cho thống kê (khớp `^[a-z0-9-]{1,40}$`), vd. `"cat-garden-expert"`. */
export function jigsawLevelId(picture: JigsawPicture, difficulty: JigsawDifficulty): string {
  return `${picture}-${JIGSAW_DIFFICULTY_SLUGS[difficulty]}`;
}

/** 32 màn theo thứ tự tranh rồi độ khó (để web liệt kê). */
export const JIGSAW_LEVELS: readonly JigsawLevel[] = JIGSAW_PICTURES.flatMap((picture) =>
  JIGSAW_DIFFICULTIES.map((difficulty) => ({
    picture,
    difficulty,
    levelId: jigsawLevelId(picture, difficulty),
  })),
);

/** Độ khó có xoay mảnh không (chỉ Chuyên gia). */
export function jigsawRotates(difficulty: JigsawDifficulty): boolean {
  return difficulty === 3;
}
