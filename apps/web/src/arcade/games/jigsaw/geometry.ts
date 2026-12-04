import {
  type JigsawLayout,
  type JigsawState,
  jigsawIsBorder,
  jigsawMemberOrigin,
  jigsawRotateVector,
} from "@brain-rizz/arcade";
import type { Point } from "./viewport";

/*
 * Hình học mảnh / nhóm phía giao diện Ghép Tranh (đặc tả "Ghi chú cho FE"): đổi điểm bàn sang toạ độ
 * cục bộ của mảnh (chạm theo đường viền), tư thế từng mảnh của nhóm, xoay điểm nắm khi xoay lúc kéo,
 * thông tin nhóm cho lọc "chỉ mảnh viền" và đọc màn hình. Hàm thuần, có test.
 */

/** Tư thế: gốc `(x, y)` (góc trên-trái ô khi chưa xoay) + góc `rot` 0..3. */
export interface Pose {
  x: number;
  y: number;
  rot: number;
}

const mod4 = (n: number) => ((n % 4) + 4) % 4;

/** Tâm ô (thân) của mảnh có gốc `(x, y)` — tâm xoay. */
export function cellCenter(layout: JigsawLayout, x: number, y: number): Point {
  return { x: x + layout.pieceW / 2, y: y + layout.pieceH / 2 };
}

/**
 * Điểm bàn `(bx, by)` → toạ độ cục bộ của mảnh ở tư thế `pose` (hệ của `jigsawPiecePath`: gốc = góc
 * trên-trái ô khi chưa xoay). Mảnh xoay quanh tâm ô nên phải xoay ngược điểm quanh tâm.
 */
export function toPieceLocal(layout: JigsawLayout, pose: Pose, bx: number, by: number): Point {
  const hw = layout.pieceW / 2;
  const hh = layout.pieceH / 2;
  const v = jigsawRotateVector(bx - (pose.x + hw), by - (pose.y + hh), mod4(4 - mod4(pose.rot)));
  return { x: v.x + hw, y: v.y + hh };
}

/** Tư thế mảnh `member` khi mảnh-mốc `anchor` của nhóm ở tư thế `pose`. */
export function memberPose(layout: JigsawLayout, anchor: number, member: number, pose: Pose): Pose {
  if (member === anchor) return pose;
  const o = jigsawMemberOrigin(layout, anchor, member, pose.x, pose.y, pose.rot);
  return { x: o.x, y: o.y, rot: pose.rot };
}

/**
 * Điểm nắm (tay − gốc mảnh-mốc) sau khi xoay nhóm `turns` × 90° thuận chiều kim đồng hồ QUANH TAY
 * (mảnh dưới ngón không chạy đi): nắm' = R(nắm − nửa ô) + nửa ô.
 */
export function rotateGrip(layout: JigsawLayout, grip: Point, turns: number): Point {
  const hw = layout.pieceW / 2;
  const hh = layout.pieceH / 2;
  const v = jigsawRotateVector(grip.x - hw, grip.y - hh, mod4(turns));
  return { x: v.x + hw, y: v.y + hh };
}

/** Gốc mảnh-mốc khi tay ở `hand` với điểm nắm `grip`, làm tròn thành số nguyên (hành động `drop`). */
export function dropOrigin(hand: Point, grip: Point): { x: number; y: number } {
  return { x: Math.round(hand.x - grip.x) + 0, y: Math.round(hand.y - grip.y) + 0 };
}

/** Một nhóm trên bàn. */
export interface GroupInfo {
  /** Mảnh-mốc (chỉ số nhỏ nhất). */
  anchor: number;
  members: number[];
  /** Có ít nhất một mảnh viền. */
  border: boolean;
  placed: boolean;
}

/** Các nhóm của state, theo mảnh-mốc (tăng dần). */
export function groupsOf(
  layout: JigsawLayout,
  state: Pick<JigsawState, "group" | "placed">,
): Map<number, GroupInfo> {
  const out = new Map<number, GroupInfo>();
  for (let i = 0; i < state.group.length; i++) {
    const g = state.group[i] ?? i;
    let info = out.get(g);
    if (!info) {
      info = { anchor: g, members: [], border: false, placed: state.placed[g] === true };
      out.set(g, info);
    }
    info.members.push(i);
    if (jigsawIsBorder(layout, i)) info.border = true;
  }
  return out;
}

/** Nhãn đọc màn hình của một nhóm rời (không đọc vị trí đúng: đó là lời giải). */
export type GroupKind =
  | { kind: "edge" }
  | { kind: "inner" }
  | { kind: "group"; count: number; border: boolean };

export function groupKind(info: Pick<GroupInfo, "members" | "border">): GroupKind {
  if (info.members.length > 1) {
    return { kind: "group", count: info.members.length, border: info.border };
  }
  return info.border ? { kind: "edge" } : { kind: "inner" };
}

/**
 * Thứ tự Tab giữa các nhóm rời: đọc trên → dưới, trái → phải theo tâm mảnh-mốc (cùng "hàng" khi
 * tâm lệch dọc dưới nửa mảnh). `skip` = nhóm không nhận Tab (bạn đang cầm, bị lọc ẩn).
 */
export function readingOrder(
  layout: JigsawLayout,
  state: Pick<JigsawState, "x" | "y" | "group" | "placed">,
  skip: (anchor: number) => boolean = () => false,
): number[] {
  const rows: { g: number; row: number; x: number }[] = [];
  for (let i = 0; i < state.group.length; i++) {
    if (state.group[i] !== i || state.placed[i] || skip(i)) continue;
    const c = cellCenter(layout, state.x[i] ?? 0, state.y[i] ?? 0);
    rows.push({ g: i, row: Math.round(c.y / layout.pieceH), x: c.x });
  }
  rows.sort((a, b) => a.row - b.row || a.x - b.x || a.g - b.g);
  return rows.map((r) => r.g);
}

/**
 * Chạm trúng mảnh nào: duyệt từ mảnh nằm trên cùng (`order`: chỉ số mảnh, dưới → trên) xuống,
 * mảnh đầu tiên mà `hits(i)` đúng (trên web: `isPointInPath` theo đường viền, nới vài px).
 */
export function topHit(order: readonly number[], hits: (i: number) => boolean): number | null {
  for (let k = order.length - 1; k >= 0; k--) {
    const i = order[k] as number;
    if (hits(i)) return i;
  }
  return null;
}
