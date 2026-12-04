import { SUDOKU_COOP_SURFACES } from "@brain-rizz/arcade";

/*
 * Toạ độ con trỏ chơi chung của Sudoku (ADR 0020 mục 2, `SUDOKU_COOP_SURFACES`): mỗi máy bố cục khác
 * nhau (điện thoại phím 5 + 4, máy tính 3 × 3), nên con trỏ gửi theo toạ độ của mặt chơi:
 * - `board`: x = cột, y = hàng theo đơn vị ô (0..9, phần lẻ = vị trí trong ô);
 * - `pad`: x = chỉ số phím (0 = số 1 … 8 = số 9) + phần lẻ trong phím, y = 0..1 trong phím.
 * Hàm thuần, có test.
 */

export const [SURFACE_BOARD, SURFACE_PAD] = SUDOKU_COOP_SURFACES;

/** Khung chữ nhật trên màn hình (như `DOMRect`). */
export interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

export function contains(box: Box, x: number, y: number): boolean {
  return x >= box.left && x <= box.left + box.width && y >= box.top && y <= box.top + box.height;
}

/** Điểm màn hình → toạ độ bảng (đơn vị ô, kẹp trong 0..9). */
export function toBoard(grid: Box, cx: number, cy: number): { x: number; y: number } {
  const cell = grid.width / 9 || 1;
  const row = grid.height / 9 || 1;
  return {
    x: clamp((cx - grid.left) / cell, 0, 9),
    y: clamp((cy - grid.top) / row, 0, 9),
  };
}

/** Toạ độ bảng → điểm màn hình của máy này. */
export function fromBoard(grid: Box, x: number, y: number): { x: number; y: number } {
  return {
    x: grid.left + (clamp(x, 0, 9) * grid.width) / 9,
    y: grid.top + (clamp(y, 0, 9) * grid.height) / 9,
  };
}

/**
 * Điểm màn hình → toạ độ bàn phím số. Nằm trong một phím thì theo phím đó; rơi vào khe giữa các
 * phím thì theo phím gần nhất (kẹp vào mép phím). `keys[i]` = khung phím số `i + 1` (`null` = không
 * thấy). Không có phím nào → `null`.
 */
export function toPad(
  keys: readonly (Box | null)[],
  cx: number,
  cy: number,
): { x: number; y: number } | null {
  let best: { i: number; box: Box; d: number } | null = null;
  keys.forEach((box, i) => {
    if (!box) return;
    const dx = Math.max(box.left - cx, 0, cx - (box.left + box.width));
    const dy = Math.max(box.top - cy, 0, cy - (box.top + box.height));
    const d = dx * dx + dy * dy;
    if (!best || d < best.d) best = { i, box, d };
  });
  if (!best) return null;
  const { i, box } = best as { i: number; box: Box };
  const fx = clamp((cx - box.left) / (box.width || 1), 0, 0.999);
  const fy = clamp((cy - box.top) / (box.height || 1), 0, 1);
  return { x: i + fx, y: fy };
}

/** Toạ độ bàn phím số → điểm màn hình của máy này; phím không thấy → `null`. */
export function fromPad(
  keys: readonly (Box | null)[],
  x: number,
  y: number,
): { x: number; y: number } | null {
  const i = clamp(Math.floor(x), 0, 8);
  const box = keys[i];
  if (!box) return null;
  const fx = clamp(x - i, 0, 1);
  return { x: box.left + fx * box.width, y: box.top + clamp(y, 0, 1) * box.height };
}
