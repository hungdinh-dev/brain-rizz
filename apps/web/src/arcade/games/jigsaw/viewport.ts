import type { JigsawBox, JigsawLayout } from "@brain-rizz/arcade";

/*
 * Khung nhìn bàn Ghép Tranh (ui-ux 6.15 "Khung nhìn ban đầu", ADR 0022 mục 4): phóng / lướt bằng
 * `transform` của lớp bàn. Hàm thuần, có test.
 *
 * `View`: điểm màn hình (px, gốc = góc trên-trái khung bàn) = điểm bàn (đơn vị bàn) · `z` + `(tx, ty)`.
 * `z` = px màn hình / đơn vị bàn; mảnh rộng 100 đơn vị nên một mảnh rộng `100·z` px. "100 %" = `z` 1.
 */

export interface View {
  z: number;
  tx: number;
  ty: number;
}

export interface Size {
  width: number;
  height: number;
}

export interface Point {
  x: number;
  y: number;
}

/** Mức phóng: 12 %–200 %. */
export const ZOOM_MIN = 0.12;
export const ZOOM_MAX = 2;
/** Mỗi lần bấm nút phóng / thu: ×1,25. */
export const ZOOM_STEP = 1.25;
/** Chụm hai ngón không thu nhỏ quá 36 px / mảnh (trừ khi đang nhỏ hơn sẵn sau "Vừa màn"). */
export const PINCH_MIN_PIECE_PX = 36;
/** Điện thoại: mở ván với mảnh ít nhất 36 px (Chuyên gia 40 px). */
const PHONE_MIN_PIECE_PX = [36, 36, 36, 40] as const;
/** Chừa phía trên bàn cho viên đếm mảnh / đồng hồ (điện thoại) và lề (máy tính). */
const PHONE_TOP = 52;
const DESKTOP_TOP = 64;
/**
 * Máy tính: thanh công cụ nổi (cao 62 px, cách đáy bàn 12 px) che hẳn dải đáy này của khung bàn.
 * Mở ván và đếm chip mép đều tính trên phần còn thấy phía trên dải (`visibleArea`).
 */
export const DESKTOP_TOOLBAR_BAND = 74;
/** Khe giữa đáy hàng mảnh rời đầu tiên và thanh công cụ / đáy khung (px). */
const ROW_GAP = 8;
/**
 * Từ mép dưới bảng tới đáy hàng mảnh rời đầu tiên, trừ chiều cao mảnh (đơn vị bàn): khe bảng 60
 * (`BOARD_GAP` của bố cục) + lệch ngẫu nhiên 8. Test kiểm lại theo chỗ rải thật.
 */
const FIRST_ROW_EXTRA = 68;
/** Tai mảnh nhô khỏi thân (đơn vị bàn, lớn nhất 29): hàng mảnh rời đầu tiên thấy trọn cả tai dưới. */
const FIRST_ROW_TAB = 30;
/**
 * Máy tính: nếu thu nhỏ thêm không quá ngần này (tỉ lệ so với mức vừa bảng + hàng đầu) mà thấy hết
 * mọi hàng mảnh rời thì thu luôn (ván ít mảnh mở ra không mảnh nào nằm khuất).
 */
const SHOW_ALL_MIN_RATIO = 0.7;
/** Bàn không được lướt ra khỏi khung quá: luôn còn ít nhất ngần này px của khung bàn trong khung nhìn. */
const KEEP_PX = 80;

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

export function clampZoom(z: number, min = ZOOM_MIN): number {
  return clamp(z, Math.min(min, ZOOM_MAX), ZOOM_MAX);
}

/** Điểm màn hình → điểm bàn. */
export function toBoard(v: View, sx: number, sy: number): Point {
  return { x: (sx - v.tx) / v.z, y: (sy - v.ty) / v.z };
}

/** Điểm bàn → điểm màn hình. */
export function toScreen(v: View, bx: number, by: number): Point {
  return { x: bx * v.z + v.tx, y: by * v.z + v.ty };
}

/** Phóng tới mức `z` (đã kẹp) mà điểm màn hình `(sx, sy)` vẫn chỉ đúng điểm bàn cũ. */
export function zoomAt(v: View, z: number, sx: number, sy: number, min = ZOOM_MIN): View {
  const nz = clampZoom(z, min);
  const p = toBoard(v, sx, sy);
  return { z: nz, tx: sx - p.x * nz, ty: sy - p.y * nz };
}

/** Lướt bàn `(dx, dy)` px màn hình. */
export function panBy(v: View, dx: number, dy: number): View {
  return { z: v.z, tx: v.tx + dx, ty: v.ty + dy };
}

/**
 * Giữ khung bàn (`layout.table`) không trôi hẳn ra ngoài: mỗi chiều luôn còn ít nhất `KEEP_PX` px
 * (hoặc cả khung bàn nếu nó nhỏ hơn) nằm trong khung nhìn.
 */
export function clampView(v: View, layout: JigsawLayout, size: Size): View {
  const t = layout.table;
  const left = t.minX * v.z;
  const right = t.maxX * v.z;
  const top = t.minY * v.z;
  const bottom = t.maxY * v.z;
  const keepX = Math.min(KEEP_PX, right - left, size.width);
  const keepY = Math.min(KEEP_PX, bottom - top, size.height);
  // tx + right ≥ keepX và tx + left ≤ width − keepX
  const tx = clamp(v.tx, keepX - right, size.width - keepX - left);
  const ty = clamp(v.ty, keepY - bottom, size.height - keepY - top);
  return tx === v.tx && ty === v.ty ? v : { z: v.z, tx, ty };
}

/** Vừa khung `box` (đơn vị bàn) vào khung nhìn, chừa `pad` px mỗi phía, tối đa `max`. */
export function fitBox(box: JigsawBox, size: Size, pad = 12, max = 1): View {
  const w = Math.max(1, size.width - 2 * pad);
  const h = Math.max(1, size.height - 2 * pad);
  const z = clampZoom(Math.min(max, w / (box.maxX - box.minX), h / (box.maxY - box.minY)));
  return {
    z,
    tx: (size.width - (box.maxX + box.minX) * z) / 2,
    ty: (size.height - (box.maxY + box.minY) * z) / 2,
  };
}

/** Cả khung bàn (bảng + mọi chỗ rải) vừa khung `size`. */
export function fitTable(layout: JigsawLayout, size: Size): View {
  return fitBox(layout.table, size, 8);
}

/** Nút "Vừa màn": cả khung bàn vừa phần còn thấy (máy tính: phía trên thanh công cụ nổi). */
export function fitView(layout: JigsawLayout, size: Size, compact: boolean): View {
  return fitTable(layout, visibleArea(size, compact));
}

/**
 * Phần khung bàn không bị lớp nổi che: máy tính bỏ dải thanh công cụ ở đáy; điện thoại hàng công cụ
 * nằm ngoài bàn nên thấy cả khung. Viên nổi phía trên (đếm mảnh, đồng hồ, người chơi) không che chỗ
 * rải: bảng mở ra đã chừa lề trên, và bàn không rải mảnh phía trên bảng.
 */
export function visibleArea(size: Size, compact: boolean): Size {
  if (compact) return size;
  return { width: size.width, height: Math.max(1, size.height - DESKTOP_TOOLBAR_BAND) };
}

/**
 * Khung nhìn lúc mở ván (ui-ux 6.15). "Hàng đầu" = bảng + khe + hàng mảnh rời đầu tiên phía dưới,
 * kể cả tai mảnh.
 * - điện thoại (`compact`): vừa bề ngang bảng nhưng mảnh không nhỏ hơn 36 px (Chuyên gia 40 px),
 *   rồi thu thêm nếu khung thấp tới mức không thấy hàng đầu (ưu tiên thấy hàng đầu hơn mức sàn 36 px);
 *   bảng căn giữa ngang, sát trên (chừa 52 px cho viên đếm); mảnh ngoài khung thì chip mép báo;
 * - máy tính: vừa bề ngang cả dải rải và hàng đầu **phía trên thanh công cụ nổi**, tối đa 100 %,
 *   bảng căn giữa ngang. Nếu thu thêm một chút (≥ 70 % mức đó) là thấy hết các hàng mảnh rời phía
 *   dưới thì thu luôn.
 */
export function initialView(layout: JigsawLayout, size: Size, compact: boolean): View {
  const firstRow = layout.boardH + FIRST_ROW_EXTRA + layout.pieceH + FIRST_ROW_TAB;
  if (compact) {
    const minZ = PHONE_MIN_PIECE_PX[layout.difficulty] / layout.pieceW;
    const width = Math.max((size.width - 16) / layout.boardW, minZ);
    const row = (size.height - PHONE_TOP - ROW_GAP) / firstRow;
    const z = clampZoom(Math.min(width, row));
    return { z, tx: (size.width - layout.boardW * z) / 2, ty: PHONE_TOP };
  }
  const room = visibleArea(size, false).height - DESKTOP_TOP;
  const tableW = layout.table.maxX - layout.table.minX;
  const fit = Math.min(1, (size.width - 64) / tableW, (room - ROW_GAP) / firstRow);
  // Cả khung bàn tới hàng mảnh cuối (kèm lề dưới) vừa phần còn thấy.
  const all = room / layout.table.maxY;
  const z = clampZoom(all < fit && all >= fit * SHOW_ALL_MIN_RATIO ? all : fit);
  return { z, tx: (size.width - layout.boardW * z) / 2, ty: DESKTOP_TOP };
}

/** Khung bàn: cỡ + bố cục (điện thoại `compact` / máy tính có thanh công cụ nổi). */
export interface ViewFrame {
  size: Size;
  compact: boolean;
}

/**
 * Khung nhìn đang theo gì: `initial` = khung nhìn đầu (mở ván), `fit` = vừa màn (sau nút "Vừa màn"),
 * `manual` = người chơi tự lướt / phóng (kể cả chip mép, focus phím kéo bàn theo).
 */
export type ViewMode = "initial" | "fit" | "manual";

/**
 * Đổi cỡ "đáng kể" khi một chiều lệch ít nhất ngần này px so với lúc tính khung nhìn đầu. Nhỏ hơn
 * (thanh địa chỉ điện thoại hiện / ẩn, thanh cuộn) thì chỉ dời và kẹp, khỏi bàn nhảy.
 */
export const REFIT_MIN_PX = 48;

/**
 * Khung bàn đổi cỡ (xoay máy, kéo cửa sổ, điện thoại ⇄ máy tính), `v` đang đặt cho khung `from`.
 * - `initial`: khung đổi đáng kể so với `basis` (khung lúc tính khung nhìn đầu) hoặc đổi bố cục →
 *   tính lại khung nhìn đầu cho khung `to` (`refit`).
 * - `fit`: vừa màn lại cho khung `to` (`refit`).
 * - Còn lại (`manual`, `initial` đổi nhỏ): giữ mức phóng và giữ điểm bàn ở giữa phần còn thấy
 *   (`visibleArea`) vẫn nằm giữa, rồi kẹp để bàn không trôi hẳn ra ngoài. Không đổi gì thì trả đúng `v`.
 */
export function viewAfterResize(
  v: View,
  layout: JigsawLayout,
  from: ViewFrame,
  to: ViewFrame,
  basis: ViewFrame,
  mode: ViewMode,
): { view: View; refit: boolean } {
  if (mode === "fit") {
    return { view: clampView(fitView(layout, to.size, to.compact), layout, to.size), refit: true };
  }
  const big =
    to.compact !== basis.compact ||
    Math.abs(to.size.width - basis.size.width) >= REFIT_MIN_PX ||
    Math.abs(to.size.height - basis.size.height) >= REFIT_MIN_PX;
  if (mode === "initial" && big) {
    return {
      view: clampView(initialView(layout, to.size, to.compact), layout, to.size),
      refit: true,
    };
  }
  const a = visibleArea(from.size, from.compact);
  const b = visibleArea(to.size, to.compact);
  const dx = (b.width - a.width) / 2;
  const dy = (b.height - a.height) / 2;
  const kept = dx === 0 && dy === 0 ? v : { z: v.z, tx: v.tx + dx, ty: v.ty + dy };
  return { view: clampView(kept, layout, to.size), refit: false };
}

/** Mức thu nhỏ thấp nhất của cử chỉ chụm: 36 px / mảnh, hoặc mức hiện tại nếu đã nhỏ hơn. */
export function pinchMinZoom(layout: JigsawLayout, current: number): number {
  return Math.min(current, PINCH_MIN_PIECE_PX / layout.pieceW);
}

/** Chip mép: số mảnh nằm ngoài khung nhìn ở bên trái / phải / phía dưới. */
export interface Offscreen {
  left: number;
  right: number;
  below: number;
}

export const NO_OFFSCREEN: Offscreen = Object.freeze({ left: 0, right: 0, below: 0 });

/**
 * Đếm mảnh ngoài khung nhìn theo tâm mảnh `centers` (đơn vị bàn): tâm lệch trái → trái, lệch phải
 * → phải, còn lại nằm dưới mép dưới → dưới (mảnh phía trên không đếm: bàn không rải mảnh ở trên).
 * `size` là phần còn thấy (`visibleArea`): mảnh khuất dưới thanh công cụ nổi cũng tính là dưới.
 */
export function countOffscreen(v: View, size: Size, centers: readonly Point[]): Offscreen {
  let left = 0;
  let right = 0;
  let below = 0;
  for (const c of centers) {
    const p = toScreen(v, c.x, c.y);
    if (p.x < 0) left++;
    else if (p.x > size.width) right++;
    else if (p.y > size.height) below++;
  }
  return { left, right, below };
}

export function sameOffscreen(a: Offscreen, b: Offscreen): boolean {
  return a.left === b.left && a.right === b.right && a.below === b.below;
}

/**
 * Lướt bàn khi đang kéo mảnh sát mép: trong dải `band` px sát mép, tốc độ tăng dần tới `max` px/s
 * (trả độ dời px cho khung hình dài `dtMs`; dương = bàn dời sang phải / xuống, tức nhìn sang trái / lên).
 */
export function edgeScroll(
  p: Point,
  size: Size,
  dtMs: number,
  band = 40,
  max = 600,
): { dx: number; dy: number } {
  const speed = (d: number) => (d >= band ? 0 : (max * (band - Math.max(0, d))) / band);
  const dt = Math.min(dtMs, 50) / 1000;
  const dx = speed(p.x) * dt - speed(size.width - p.x) * dt;
  const dy = speed(p.y) * dt - speed(size.height - p.y) * dt;
  return { dx, dy };
}

/**
 * Lướt cho điểm bàn `(bx, by)` (vd. tâm nhóm đang focus bằng phím) vào trong khung nhìn, chừa `pad`
 * px; đã trong khung thì giữ nguyên.
 */
export function revealPoint(v: View, size: Size, bx: number, by: number, pad = 60): View {
  const p = toScreen(v, bx, by);
  const padX = Math.min(pad, size.width / 2);
  const padY = Math.min(pad, size.height / 2);
  const dx = p.x < padX ? padX - p.x : p.x > size.width - padX ? size.width - padX - p.x : 0;
  const dy = p.y < padY ? padY - p.y : p.y > size.height - padY ? size.height - padY - p.y : 0;
  return dx === 0 && dy === 0 ? v : panBy(v, dx, dy);
}
