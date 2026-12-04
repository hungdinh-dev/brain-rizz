import { createRng, deriveSeed } from "@brain-rizz/shared";
import {
  JIGSAW_DIFFICULTIES,
  JIGSAW_GRIDS,
  JIGSAW_UNIT,
  type JigsawBox,
  type JigsawDifficulty,
  type JigsawLayout,
  jigsawRotates,
} from "./types";

/**
 * Hình học mặt bàn Ghép Tranh (ADR 0022 mục 1): bảng, chỗ rải mảnh, khung bàn, và các phép tính
 * vị trí dùng chung cho reducer (server) và giao diện. Toạ độ theo đơn vị bàn (1/100 mảnh, số nguyên).
 *
 * **Tư thế một mảnh** = `(x, y, rot)`: `(x, y)` là **gốc** của mảnh — góc trên-trái ô chữ nhật
 * `pieceW × pieceH` khi chưa xoay; `rot` 0..3 = xoay 0/90/180/270° **theo chiều kim đồng hồ quanh tâm
 * ô** `(x + pieceW/2, y + pieceH/2)`. Vẽ trên web: `translate(x, y) rotate(rot·90deg)` với
 * `transform-origin` = tâm ô. Chỉ Chuyên gia xoay, và ở đó `pieceW = pieceH` nên ô đã xoay vẫn là
 * `[x, x+100] × [y, y+100]`.
 *
 * **Nhóm** cứng: mọi mảnh `m` của nhóm có mốc `a` (mảnh chỉ số nhỏ nhất) và cùng góc `rot` thoả
 * `gốc(m) = gốc(a) + R^rot(home(m) − home(a))`, với `R(dx, dy) = (−dy, dx)` (xoay 90° thuận chiều
 * kim đồng hồ trên màn hình).
 */

/** Khoảng hở giữa mép bảng và thân mảnh rải gần nhất (> tai mảnh + lệch ngẫu nhiên). */
const BOARD_GAP = 60;
/** Bước ô rải theo chiều ngang (thân 100 + hở 50). */
const PITCH_X = 150;
/** Hở dọc giữa hai hàng ô rải (bước dọc = pieceH + 50). */
const PITCH_GAP_Y = 50;
/** Lề khung bàn quanh vùng bảng + chỗ rải. */
const TABLE_MARGIN = 60;
/** Lệch ngẫu nhiên tối đa của mảnh quanh tâm ô rải (mỗi trục). */
const SCATTER_JITTER = 8;
/** Số cột ô rải mỗi bên bảng theo độ khó (phần còn lại rải phía dưới). */
const SIDE_COLUMNS = [1, 1, 2, 2] as const;
/** Muối seed cho dòng ngẫu nhiên của việc rải (cắt mảnh dùng `createRng(seed)` trực tiếp). */
const SCATTER_SALT = 0x5ca7;

interface SlotPlan {
  layout: JigsawLayout;
  /** Gốc các ô rải (bên trái, bên phải, rồi các hàng phía dưới, hàng gần bảng trước). */
  slots: { x: number; y: number }[];
  /** Chỉ số ô đầu tiên của hàng dưới cùng (chỉ hàng này có thể có ô trống). */
  lastRowStart: number;
}

function planOf(difficulty: JigsawDifficulty): SlotPlan {
  const { cols, rows } = JIGSAW_GRIDS[difficulty];
  const pieceW = JIGSAW_UNIT;
  const pieceH = Math.round((JIGSAW_UNIT * 3 * cols) / (4 * rows));
  const boardW = cols * pieceW;
  const boardH = rows * pieceH;
  const count = cols * rows;
  const side = SIDE_COLUMNS[difficulty];
  const pitchY = pieceH + PITCH_GAP_Y;
  const slots: { x: number; y: number }[] = [];

  // Hai bên bảng: `side` cột mỗi bên, các ô căn giữa theo chiều cao bảng.
  const sideRows = Math.floor((boardH - pieceH) / pitchY) + 1;
  const sideTop = Math.floor((boardH - ((sideRows - 1) * pitchY + pieceH)) / 2);
  for (let i = 0; i < side; i++) {
    const left = -BOARD_GAP - pieceW - i * PITCH_X;
    const right = boardW + BOARD_GAP + i * PITCH_X;
    for (let j = 0; j < sideRows; j++) {
      slots.push({ x: left, y: sideTop + j * pitchY });
      slots.push({ x: right, y: sideTop + j * pitchY });
    }
  }

  // Phía dưới: dải rộng bằng bảng + hai bên, đủ hàng cho số mảnh còn lại.
  const bandLeft = -BOARD_GAP - pieceW - (side - 1) * PITCH_X;
  const bandRight = boardW + BOARD_GAP + (side - 1) * PITCH_X + pieceW;
  const perRow = Math.floor((bandRight - bandLeft - pieceW) / PITCH_X) + 1;
  const rowLeft =
    bandLeft + Math.floor((bandRight - bandLeft - ((perRow - 1) * PITCH_X + pieceW)) / 2);
  const bottomRows = Math.max(1, Math.ceil((count - slots.length) / perRow));
  let lastRowStart = slots.length;
  for (let j = 0; j < bottomRows; j++) {
    lastRowStart = slots.length;
    for (let q = 0; q < perRow; q++) {
      slots.push({ x: rowLeft + q * PITCH_X, y: boardH + BOARD_GAP + j * pitchY });
    }
  }

  const table: JigsawBox = {
    minX: bandLeft - TABLE_MARGIN,
    minY: -TABLE_MARGIN,
    maxX: bandRight + TABLE_MARGIN,
    maxY: boardH + BOARD_GAP + (bottomRows - 1) * pitchY + pieceH + TABLE_MARGIN,
  };
  const layout: JigsawLayout = Object.freeze({
    difficulty,
    cols,
    rows,
    count,
    pieceW,
    pieceH,
    boardW,
    boardH,
    rotates: jigsawRotates(difficulty),
    table: Object.freeze(table),
  });
  return { layout, slots, lastRowStart };
}

const PLANS: readonly SlotPlan[] = JIGSAW_DIFFICULTIES.map(planOf);

function plan(difficulty: JigsawDifficulty): SlotPlan {
  const p = PLANS[difficulty];
  if (!p) throw new Error(`jigsaw: độ khó lạ ${String(difficulty)}`);
  return p;
}

/** Hình học bàn của độ khó (object dùng chung, đã đóng băng). */
export function jigsawLayout(difficulty: JigsawDifficulty): JigsawLayout {
  return plan(difficulty).layout;
}

/** Gốc đúng chỗ của mảnh `index` trên bảng (góc trên-trái ô của nó). */
export function jigsawHome(layout: JigsawLayout, index: number): { x: number; y: number } {
  return {
    x: (index % layout.cols) * layout.pieceW,
    y: Math.floor(index / layout.cols) * layout.pieceH,
  };
}

/** Xoay vector `(dx, dy)` `rot` lần 90° thuận chiều kim đồng hồ (trên màn hình, y xuống dưới). */
export function jigsawRotateVector(dx: number, dy: number, rot: number): { x: number; y: number } {
  switch (((rot % 4) + 4) % 4) {
    case 1:
      return { x: -dy + 0, y: dx + 0 };
    case 2:
      return { x: -dx + 0, y: -dy + 0 };
    case 3:
      return { x: dy + 0, y: -dx + 0 };
    default:
      return { x: dx, y: dy };
  }
}

/**
 * Gốc của mảnh `member` khi nhóm chứa nó có mảnh `anchor` ở gốc `(ax, ay)` và góc `rot` (web dùng khi
 * kéo cả nhóm theo tay).
 */
export function jigsawMemberOrigin(
  layout: JigsawLayout,
  anchor: number,
  member: number,
  ax: number,
  ay: number,
  rot: number,
): { x: number; y: number } {
  const h = jigsawHome(layout, member);
  const a = jigsawHome(layout, anchor);
  const off = jigsawRotateVector(h.x - a.x, h.y - a.y, rot);
  return { x: ax + off.x, y: ay + off.y };
}

/** Khung thân (ô chữ nhật đã xoay, không tính tai) của mảnh có gốc `(x, y)`, góc `rot`. */
export function jigsawBodyBox(layout: JigsawLayout, x: number, y: number, rot: number): JigsawBox {
  const cx = x + layout.pieceW / 2;
  const cy = y + layout.pieceH / 2;
  const odd = rot % 2 === 1;
  const hw = (odd ? layout.pieceH : layout.pieceW) / 2;
  const hh = (odd ? layout.pieceW : layout.pieceH) / 2;
  return { minX: cx - hw, minY: cy - hh, maxX: cx + hw, maxY: cy + hh };
}

/** Mảnh kề theo lưới của `index`: trên, phải, dưới, trái (bỏ phía ngoài lưới). */
export function jigsawNeighbors(layout: JigsawLayout, index: number): number[] {
  const { cols, count } = layout;
  const c = index % cols;
  const out: number[] = [];
  if (index - cols >= 0) out.push(index - cols);
  if (c < cols - 1) out.push(index + 1);
  if (index + cols < count) out.push(index + cols);
  if (c > 0) out.push(index - 1);
  return out;
}

/** Mảnh viền (có ít nhất một cạnh phẳng) — cho bộ lọc "chỉ mảnh viền". */
export function jigsawIsBorder(layout: JigsawLayout, index: number): boolean {
  const c = index % layout.cols;
  const r = Math.floor(index / layout.cols);
  return r === 0 || c === 0 || r === layout.rows - 1 || c === layout.cols - 1;
}

/** Chỗ rải ban đầu của mọi mảnh (gốc + góc xoay), tất định theo seed. */
export interface JigsawScatter {
  x: number[];
  y: number[];
  rot: number[];
}

/**
 * Rải mảnh ban đầu, tất định theo `(difficulty, seed)` (chỉ dùng `createRng`):
 * 1. ô rải xếp quanh bảng — `SIDE_COLUMNS` cột mỗi bên (căn theo chiều cao bảng) và các hàng phía
 *    dưới (điện thoại dọc có nhiều chỗ phía dưới); không ô nào đè lên bảng (kể cả tai mảnh);
 * 2. thiếu mảnh cho hàng dưới cùng thì bỏ ngẫu nhiên vài ô của hàng đó;
 * 3. xáo mảnh vào ô; mỗi mảnh lệch ngẫu nhiên ±8 mỗi trục quanh ô (thân mảnh không chồng nhau);
 * 4. Chuyên gia: góc xoay ngẫu nhiên 0..3 mỗi mảnh (bảo đảm không phải tất cả 0).
 *
 * Thứ tự gọi RNG cố định: xáo hàng cuối (chọn ô bỏ), xáo mảnh → ô, rồi theo mảnh 0..n−1: lệch x,
 * lệch y, (góc). Đổi thứ tự là đổi chỗ rải của mọi seed.
 */
export function jigsawScatter(difficulty: JigsawDifficulty, seed: number): JigsawScatter {
  const { layout, slots, lastRowStart } = plan(difficulty);
  const rng = createRng(deriveSeed(seed, 0, SCATTER_SALT));
  const count = layout.count;
  const lastRow: number[] = [];
  for (let i = lastRowStart; i < slots.length; i++) lastRow.push(i);
  const dropped = new Set(rng.shuffle(lastRow).slice(0, slots.length - count));
  const used = slots.filter((_, i) => !dropped.has(i));
  const order = rng.shuffle(used.map((_, i) => i));
  const x: number[] = [];
  const y: number[] = [];
  const rot: number[] = [];
  for (let i = 0; i < count; i++) {
    const slot = used[order[i] ?? 0] ?? { x: 0, y: 0 };
    x.push(slot.x + rng.int(-SCATTER_JITTER, SCATTER_JITTER));
    y.push(slot.y + rng.int(-SCATTER_JITTER, SCATTER_JITTER));
    rot.push(layout.rotates ? rng.int(0, 3) : 0);
  }
  if (layout.rotates && !rot.some((r) => r !== 0)) rot[0] = 1;
  return { x, y, rot };
}
