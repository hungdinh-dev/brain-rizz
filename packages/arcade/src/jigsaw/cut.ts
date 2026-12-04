import { createRng } from "@brain-rizz/shared";
import { jigsawHome, jigsawLayout } from "./layout";
import type { JigsawBox, JigsawDifficulty } from "./types";

/**
 * Cắt mảnh tất định theo seed (ADR 0022 mục 1). Mỗi **cạnh trong** của lưới có tai lồi/lõm và vài
 * tham số lệch hình nhỏ chọn bằng `createRng(seed)`; cạnh viền phẳng. Hình mảnh KHÔNG nằm trong
 * state: mọi máy sinh lại được từ `(difficulty, seed)`.
 *
 * Hình một cạnh (kiểu ghép hình cổ điển): 3 đường Bézier bậc ba qua 10 điểm điều khiển trong hệ
 * cạnh — `u` dọc cạnh (0 → L), `w` vuông góc (đơn vị S = 100 = một bề rộng mảnh, dương = phía tai):
 *
 * | điểm | u | w |
 * | --- | --- | --- |
 * | p0 | 0 | 0 |
 * | p1 | 0,2·L | a |
 * | p2 | L/2 + b + d | c − t |
 * | p3 | L/2 + b − t | c + t |
 * | p4 | L/2 + b − 2t − d | c + 3t |
 * | p5 | L/2 + b + 2t − d | c + 3t |
 * | p6 | L/2 + b + t | c + t |
 * | p7 | L/2 + b + d | c − t |
 * | p8 | 0,8·L | e |
 * | p9 | L | 0 |
 *
 * Tham số (phần nghìn của S, số nguyên): cỡ tai `t` ∈ [90, 105], lệch cổ `b` ∈ [−40, 40], lệch sâu
 * `c` ∈ [−20, 20], lệch đầu tai `d` ∈ [−20, 20], vai `a`, `e` ∈ [−25, 25]. Tai nhô tối đa
 * ≈ 2,5t + c ≤ 0,283 mảnh (< `JIGSAW_TAB_EXTENT`). Mọi điểm điều khiển là số nguyên theo **1/100 đơn
 * vị bàn** → hai mảnh kề dùng đúng cùng các số (ngược chiều), khớp tuyệt đối.
 */

/** Tham số một cạnh trong (phần nghìn bề rộng mảnh). */
export interface JigsawEdge {
  /** +1: tai lồi về phía mảnh dưới (cạnh ngang) / mảnh phải (cạnh dọc); −1: ngược lại. */
  sign: 1 | -1;
  t: number;
  a: number;
  b: number;
  c: number;
  d: number;
  e: number;
}

/** Cách cắt một ván: tham số mọi cạnh trong. */
export interface JigsawCut {
  difficulty: JigsawDifficulty;
  seed: number;
  cols: number;
  rows: number;
  pieceW: number;
  pieceH: number;
  /** Cạnh ngang giữa hàng `r−1` và `r` (r = 1..rows−1), cột `c`: chỉ số `(r−1)·cols + c`. */
  h: JigsawEdge[];
  /** Cạnh dọc giữa cột `c−1` và `c` (c = 1..cols−1), hàng `r`: chỉ số `r·(cols−1) + (c−1)`. */
  v: JigsawEdge[];
}

/** Bốn cạnh của mảnh theo thứ tự vẽ (thuận chiều kim đồng hồ từ góc trên-trái). */
export const JIGSAW_SIDES = ["top", "right", "bottom", "left"] as const;
export type JigsawSide = (typeof JIGSAW_SIDES)[number];

/** Dạng cạnh của mảnh: `0` phẳng (viền), `1` tai lồi ra ngoài mảnh, `-1` lõm vào trong mảnh. */
export type JigsawEdgeKind = -1 | 0 | 1;

function edgeOf(rng: ReturnType<typeof createRng>): JigsawEdge {
  return {
    sign: rng.next() < 0.5 ? 1 : -1,
    t: rng.int(90, 105),
    a: rng.int(-25, 25),
    b: rng.int(-40, 40),
    c: rng.int(-20, 20),
    d: rng.int(-20, 20),
    e: rng.int(-25, 25),
  };
}

/**
 * Cách cắt tất định của `(difficulty, seed)`. Thứ tự gọi RNG cố định: cạnh ngang theo hàng rồi cột,
 * sau đó cạnh dọc theo hàng rồi cột; mỗi cạnh `sign, t, a, b, c, d, e`.
 */
export function jigsawCut(difficulty: JigsawDifficulty, seed: number): JigsawCut {
  const layout = jigsawLayout(difficulty);
  const { cols, rows } = layout;
  const rng = createRng(seed);
  const h: JigsawEdge[] = [];
  for (let r = 1; r < rows; r++) for (let c = 0; c < cols; c++) h.push(edgeOf(rng));
  const v: JigsawEdge[] = [];
  for (let r = 0; r < rows; r++) for (let c = 1; c < cols; c++) v.push(edgeOf(rng));
  return {
    difficulty,
    seed,
    cols,
    rows,
    pieceW: layout.pieceW,
    pieceH: layout.pieceH,
    h,
    v,
  };
}

/** Hệ số đổi phần nghìn mảnh → 1/100 đơn vị bàn (S = 100 đơn vị bàn = 10 000 phần trăm-đơn-vị). */
const MILLI = 10;

/** 10 điểm (u, w) của một cạnh trong, theo 1/100 đơn vị bàn; `len` = chiều dài cạnh (đơn vị bàn). */
function edgeFrame(edge: JigsawEdge, len: number): number[] {
  const mid = 50 * len;
  const { t, a, b, c, d, e } = edge;
  const s = edge.sign;
  return [
    0,
    0,
    20 * len,
    s * MILLI * a,
    mid + MILLI * (b + d),
    s * MILLI * (c - t),
    mid + MILLI * (b - t),
    s * MILLI * (c + t),
    mid + MILLI * (b - 2 * t - d),
    s * MILLI * (c + 3 * t),
    mid + MILLI * (b + 2 * t - d),
    s * MILLI * (c + 3 * t),
    mid + MILLI * (b + t),
    s * MILLI * (c + t),
    mid + MILLI * (b + d),
    s * MILLI * (c - t),
    80 * len,
    s * MILLI * e,
    100 * len,
    0,
  ];
}

/** Đảo thứ tự các điểm (x, y) của dãy phẳng. */
function reversePoints(flat: number[]): number[] {
  const out: number[] = [];
  for (let i = flat.length - 2; i >= 0; i -= 2) out.push(flat[i] ?? 0, flat[i + 1] ?? 0);
  return out;
}

/**
 * Điểm của cạnh `side` của mảnh `index`, **toạ độ tuyệt đối trên bảng theo 1/100 đơn vị bàn** (số
 * nguyên), theo chiều vẽ của mảnh (thuận chiều kim đồng hồ). Cạnh phẳng: 2 điểm (đầu, cuối). Cạnh
 * cong: 10 điểm = 3 đoạn Bézier bậc ba nối nhau (`p0, [p1 p2 p3], [p4 p5 p6], [p7 p8 p9]`).
 * Cạnh chung của hai mảnh kề: cùng dãy điểm, ngược thứ tự.
 */
export function jigsawSidePoints(cut: JigsawCut, index: number, side: JigsawSide): number[] {
  const { cols, rows, pieceW, pieceH } = cut;
  const c = index % cols;
  const r = Math.floor(index / cols);
  const x0 = c * pieceW * 100;
  const y0 = r * pieceH * 100;
  const x1 = x0 + pieceW * 100;
  const y1 = y0 + pieceH * 100;

  /** Cạnh ngang ở hàng-đường `line` (đỉnh của hàng `line`), cột c, chiều trái → phải. */
  const horizontal = (line: number): number[] => {
    const edge = cut.h[(line - 1) * cols + c];
    const ox = x0;
    const oy = line * pieceH * 100;
    if (!edge) return [ox, oy, ox + pieceW * 100, oy];
    const f = edgeFrame(edge, pieceW);
    const out: number[] = [];
    for (let i = 0; i < f.length; i += 2) out.push(ox + (f[i] ?? 0), oy + (f[i + 1] ?? 0));
    return out;
  };
  /** Cạnh dọc ở cột-đường `line` (mép trái của cột `line`), hàng r, chiều trên → dưới. */
  const vertical = (line: number): number[] => {
    const edge = cut.v[r * (cols - 1) + (line - 1)];
    const ox = line * pieceW * 100;
    const oy = y0;
    if (!edge) return [ox, oy, ox, oy + pieceH * 100];
    const f = edgeFrame(edge, pieceH);
    const out: number[] = [];
    for (let i = 0; i < f.length; i += 2) out.push(ox + (f[i + 1] ?? 0), oy + (f[i] ?? 0));
    return out;
  };

  switch (side) {
    case "top":
      return r === 0 ? [x0, y0, x1, y0] : horizontal(r);
    case "right":
      return c === cols - 1 ? [x1, y0, x1, y1] : vertical(c + 1);
    case "bottom":
      return r === rows - 1 ? [x1, y1, x0, y1] : reversePoints(horizontal(r + 1));
    case "left":
      return c === 0 ? [x0, y1, x0, y0] : reversePoints(vertical(c));
  }
}

/**
 * Dạng 4 cạnh của mảnh `[trên, phải, dưới, trái]`: `0` phẳng, `1` lồi ra ngoài, `-1` lõm vào
 * (web dùng cho bộ lọc / gợi ý).
 */
export function jigsawEdgeKinds(cut: JigsawCut, index: number): JigsawEdgeKind[] {
  const { cols, rows } = cut;
  const c = index % cols;
  const r = Math.floor(index / cols);
  // sign +1 ở cạnh ngang = tai lồi xuống (mảnh trên lồi, mảnh dưới lõm); cạnh dọc: lồi sang phải.
  const hs = (line: number) => cut.h[(line - 1) * cols + c]?.sign ?? 0;
  const vs = (line: number) => cut.v[r * (cols - 1) + (line - 1)]?.sign ?? 0;
  const kind = (n: number): JigsawEdgeKind => (n > 0 ? 1 : n < 0 ? -1 : 0);
  return [
    r === 0 ? 0 : kind(-hs(r)),
    c === cols - 1 ? 0 : kind(vs(c + 1)),
    r === rows - 1 ? 0 : kind(hs(r + 1)),
    c === 0 ? 0 : kind(-vs(c)),
  ];
}

/** Số 1/100 đơn vị bàn → chuỗi đơn vị bàn ngắn nhất, chính xác (vd. 4567 → "45.67", −120 → "-1.2"). */
function fmt(n: number): string {
  return String(n / 100 + 0);
}

/** Toạ độ cục bộ (trừ gốc ô của mảnh) của mọi cạnh, theo 1/100 đơn vị bàn. */
function localSides(cut: JigsawCut, index: number): number[][] {
  const layout = jigsawLayout(cut.difficulty);
  const home = jigsawHome(layout, index);
  const ox = home.x * 100;
  const oy = home.y * 100;
  return JIGSAW_SIDES.map((side) =>
    jigsawSidePoints(cut, index, side).map((n, i) => n - (i % 2 === 0 ? ox : oy)),
  );
}

/**
 * Đường viền mảnh `index` dạng **path SVG** trong toạ độ cục bộ của mảnh: gốc = góc trên-trái ô chữ
 * nhật của mảnh, đơn vị bàn (mảnh rộng 100, cao `pieceH`); tai nhô ra ngoài ô tối đa
 * `JIGSAW_TAB_EXTENT`. Đi thuận chiều kim đồng hồ từ `(0, 0)`, đóng bằng `Z`. Dùng được cho
 * `new Path2D(path)` hoặc `<path d>`.
 */
export function jigsawPiecePath(cut: JigsawCut, index: number): string {
  const sides = localSides(cut, index);
  const parts: string[] = ["M0 0"];
  for (const pts of sides) {
    if (pts.length === 4) {
      parts.push(`L${fmt(pts[2] ?? 0)} ${fmt(pts[3] ?? 0)}`);
      continue;
    }
    for (let k = 2; k < pts.length; k += 6) {
      const seg = pts.slice(k, k + 6).map(fmt);
      parts.push(`C${seg[0]} ${seg[1]} ${seg[2]} ${seg[3]} ${seg[4]} ${seg[5]}`);
    }
  }
  parts.push("Z");
  return parts.join("");
}

/** Cực trị trên [0, 1] của một toạ độ Bézier bậc ba (p0..p3): trả [min, max]. */
function cubicRange(p0: number, p1: number, p2: number, p3: number): [number, number] {
  let lo = Math.min(p0, p3);
  let hi = Math.max(p0, p3);
  // B'(s)/3 = A s² + B s + C
  const A = -p0 + 3 * p1 - 3 * p2 + p3;
  const B = 2 * (p0 - 2 * p1 + p2);
  const C = p1 - p0;
  const roots: number[] = [];
  if (Math.abs(A) < 1e-12) {
    if (Math.abs(B) > 1e-12) roots.push(-C / B);
  } else {
    const disc = B * B - 4 * A * C;
    if (disc >= 0) {
      const sq = Math.sqrt(disc);
      roots.push((-B + sq) / (2 * A), (-B - sq) / (2 * A));
    }
  }
  for (const s of roots) {
    if (s <= 0 || s >= 1) continue;
    const m = 1 - s;
    const v = m * m * m * p0 + 3 * m * m * s * p1 + 3 * m * s * s * p2 + s * s * s * p3;
    lo = Math.min(lo, v);
    hi = Math.max(hi, v);
  }
  return [lo, hi];
}

/**
 * Khung bao của mảnh kể cả tai, toạ độ cục bộ (như `jigsawPiecePath`), làm tròn ra ngoài tới số
 * nguyên đơn vị bàn. Luôn nằm trong `[−JIGSAW_TAB_EXTENT, pieceW + JIGSAW_TAB_EXTENT] ×
 * [−JIGSAW_TAB_EXTENT, pieceH + JIGSAW_TAB_EXTENT]`. Web dùng để cắt bitmap từng mảnh.
 */
export function jigsawPieceBounds(cut: JigsawCut, index: number): JigsawBox {
  let minX = 0;
  let minY = 0;
  let maxX = cut.pieceW * 100;
  let maxY = cut.pieceH * 100;
  for (const pts of localSides(cut, index)) {
    if (pts.length === 4) continue;
    for (let k = 0; k + 7 < pts.length; k += 6) {
      const xs = cubicRange(pts[k] ?? 0, pts[k + 2] ?? 0, pts[k + 4] ?? 0, pts[k + 6] ?? 0);
      const ys = cubicRange(pts[k + 1] ?? 0, pts[k + 3] ?? 0, pts[k + 5] ?? 0, pts[k + 7] ?? 0);
      minX = Math.min(minX, xs[0]);
      maxX = Math.max(maxX, xs[1]);
      minY = Math.min(minY, ys[0]);
      maxY = Math.max(maxY, ys[1]);
    }
  }
  return {
    minX: Math.floor(minX / 100) + 0,
    minY: Math.floor(minY / 100) + 0,
    maxX: Math.ceil(maxX / 100) + 0,
    maxY: Math.ceil(maxY / 100) + 0,
  };
}
