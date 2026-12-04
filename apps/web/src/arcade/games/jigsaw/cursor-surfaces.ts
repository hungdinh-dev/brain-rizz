import { CURSOR_COORD_LIMIT, JIGSAW_COOP_SURFACES, JIGSAW_UNIT } from "@brain-rizz/arcade";
import { type Point, toBoard, toScreen, type View } from "./viewport";

/*
 * Con trỏ chơi chung của Ghép Tranh (ADR 0022 mục 3, `JIGSAW_COOP_SURFACES`): mỗi máy phóng / lướt
 * bàn khác nhau, nên con trỏ gửi theo toạ độ bàn tính bằng **mảnh** (= đơn vị bàn / 100), cùng gốc
 * với bảng. Hàm thuần, có test.
 */

export const [SURFACE_TABLE] = JIGSAW_COOP_SURFACES;

/** Khung chữ nhật trên màn hình (như `DOMRect`). */
export interface Rect {
  left: number;
  top: number;
  width: number;
  height: number;
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

export function inside(rect: Rect, x: number, y: number): boolean {
  return (
    x >= rect.left && x <= rect.left + rect.width && y >= rect.top && y <= rect.top + rect.height
  );
}

/**
 * Điểm màn hình (clientX/Y) → toạ độ con trỏ (mảnh) theo khung nhìn `view` của khung bàn `rect`.
 * Ngoài khung bàn → `null`. Kẹp trong giới hạn con trỏ của giao thức.
 */
export function toTableCursor(view: View, rect: Rect, cx: number, cy: number): Point | null {
  if (!inside(rect, cx, cy)) return null;
  const p = toBoard(view, cx - rect.left, cy - rect.top);
  const lim = CURSOR_COORD_LIMIT;
  return { x: clamp(p.x / JIGSAW_UNIT, -lim, lim), y: clamp(p.y / JIGSAW_UNIT, -lim, lim) };
}

/**
 * Toạ độ con trỏ (mảnh) → điểm màn hình của máy này, kẹp vào trong khung bàn (cách mép `edge` px):
 * con trỏ bạn ở chỗ mình đang không nhìn thì nằm sát mép, chỉ hướng.
 */
export function fromTableCursor(view: View, rect: Rect, x: number, y: number, edge = 6): Point {
  const p = toScreen(view, x * JIGSAW_UNIT, y * JIGSAW_UNIT);
  return {
    x: clamp(rect.left + p.x, rect.left + edge, rect.left + rect.width - edge),
    y: clamp(rect.top + p.y, rect.top + edge, rect.top + rect.height - edge),
  };
}
