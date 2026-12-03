/**
 * Mặt chơi cho con trỏ chơi chung của Phá Án (ADR 0020 mục 2): quy đổi giữa điểm trên màn hình và
 * toạ độ mặt chơi, để con trỏ chỉ đúng ô / đúng thẻ trên mọi máy dù bố cục khác nhau.
 * - `board`: x = cột, y = hàng theo ĐƠN VỊ Ô có phần lẻ (2.5 = giữa ô thứ 3), ngoài bản đồ vẫn có
 *   toạ độ (âm hoặc vượt N).
 * - `tray`: khu thẻ nghi phạm — x = chỉ số thẻ (thứ tự quân của vụ) + phần ngang trong thẻ (0..<1),
 *   y = phần dọc trong thẻ (0..1).
 * Hàm thuần trên hình chữ nhật (có test); phần đọc DOM nằm ở `CoopCaseGame`.
 */

export const SURFACE_BOARD = "board";
export const SURFACE_TRAY = "tray";

/** Hình chữ nhật trên màn hình (như `DOMRect`). */
export interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface Point {
  x: number;
  y: number;
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

export function contains(box: Box, x: number, y: number): boolean {
  return x >= box.left && x <= box.left + box.width && y >= box.top && y <= box.top + box.height;
}

/** Kéo điểm vào trong hình chữ nhật (chừa `inset` px mỗi cạnh). */
export function clampInto(p: Point, box: Box, inset = 0): Point {
  const right = box.left + box.width - inset;
  const bottom = box.top + box.height - inset;
  return {
    x: clamp(p.x, box.left + inset, Math.max(box.left + inset, right)),
    y: clamp(p.y, box.top + inset, Math.max(box.top + inset, bottom)),
  };
}

/** Điểm màn hình → toạ độ ô theo khung lưới `grid` của bản đồ N×N. */
export function toBoard(grid: Box, n: number, cx: number, cy: number): Point {
  if (grid.width <= 0 || grid.height <= 0) return { x: 0, y: 0 };
  return { x: ((cx - grid.left) / grid.width) * n, y: ((cy - grid.top) / grid.height) * n };
}

/** Toạ độ ô → điểm màn hình theo khung lưới của máy này. */
export function fromBoard(grid: Box, n: number, x: number, y: number): Point {
  return { x: grid.left + (x / n) * grid.width, y: grid.top + (y / n) * grid.height };
}

/**
 * Điểm màn hình → toạ độ khu thẻ: chọn thẻ chứa điểm, không có thì thẻ gần nhất (khe giữa thẻ, mảnh
 * ghi chú đầu hàng), rồi lấy phần ngang / dọc trong thẻ đó. `cards[i]` = khung thẻ thứ i (`null` khi
 * không tìm thấy). Không có thẻ nào → `null`.
 */
export function toCards(cards: readonly (Box | null)[], cx: number, cy: number): Point | null {
  let best = -1;
  let bestDist = Number.POSITIVE_INFINITY;
  cards.forEach((b, i) => {
    if (!b) return;
    const dx = Math.max(b.left - cx, 0, cx - (b.left + b.width));
    const dy = Math.max(b.top - cy, 0, cy - (b.top + b.height));
    const dist = dx * dx + dy * dy;
    if (dist < bestDist) {
      bestDist = dist;
      best = i;
    }
  });
  const b = cards[best];
  if (!b || b.width <= 0 || b.height <= 0) return null;
  return {
    x: best + clamp((cx - b.left) / b.width, 0, 0.999),
    y: clamp((cy - b.top) / b.height, 0, 1),
  };
}

/** Chỉ số thẻ mà toạ độ `x` của mặt `tray` trỏ vào. */
export function cardIndex(x: number): number {
  return Math.floor(x);
}

/** Toạ độ khu thẻ → điểm màn hình trong khung thẻ `card` (thẻ thứ `cardIndex(x)` trên máy này). */
export function fromCard(card: Box, x: number, y: number): Point {
  const fx = clamp(x - cardIndex(x), 0, 1);
  return { x: card.left + fx * card.width, y: card.top + clamp(y, 0, 1) * card.height };
}
