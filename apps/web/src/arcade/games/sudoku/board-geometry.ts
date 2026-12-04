/*
 * Hình học + tô sáng của bảng Sudoku (CR-030, ui-ux 6.14). Hàm thuần, có test; dùng chung cho màn
 * chơi (Board) và bộ hình (`art.tsx`).
 */

/** Một ô theo (hàng, cột). */
export type GridCell = readonly [row: number, col: number];

/** Ô `i` → (hàng, cột). */
export const cellRC = (i: number): GridCell => [Math.floor(i / 9), i % 9];

/**
 * Đường viền lồng Killer thụt vào trong `inset` (đơn vị SVG): lần theo các cạnh ô giáp ô ngoài
 * lồng (theo chiều kim đồng hồ, phía trong ở bên phải), gộp cạnh thẳng hàng, rồi dời mỗi đỉnh vào
 * trong theo pháp tuyến của hai cạnh kề (đúng cho cả góc lồi lẫn góc lõm). Lồng phải liền cạnh.
 * `size` = cạnh ô, `(ox, oy)` = gốc lưới.
 */
export function cageOutline(
  cells: readonly GridCell[],
  size: number,
  ox: number,
  oy: number,
  inset: number,
): string {
  const has = new Set(cells.map(([r, c]) => `${r},${c}`));
  const inCage = (r: number, c: number) => has.has(`${r},${c}`);
  // Cạnh có hướng [x1, y1, x2, y2] theo toạ độ lưới (x = cột, y = hàng)
  const edges: [number, number, number, number][] = [];
  for (const [r, c] of cells) {
    if (!inCage(r - 1, c)) edges.push([c, r, c + 1, r]);
    if (!inCage(r, c + 1)) edges.push([c + 1, r, c + 1, r + 1]);
    if (!inCage(r + 1, c)) edges.push([c + 1, r + 1, c, r + 1]);
    if (!inCage(r, c - 1)) edges.push([c, r + 1, c, r]);
  }
  const from = new Map(edges.map((e) => [`${e[0]},${e[1]}`, e]));
  const first = edges[0];
  if (!first) return "";
  // Nối thành vòng, gộp các cạnh cùng hướng liên tiếp
  const loop: [number, number, number, number][] = [];
  let e = first;
  for (let guard = 0; guard < edges.length; guard++) {
    const last = loop.at(-1);
    const dir = [Math.sign(e[2] - e[0]), Math.sign(e[3] - e[1])];
    if (
      last &&
      Math.sign(last[2] - last[0]) === dir[0] &&
      Math.sign(last[3] - last[1]) === dir[1]
    ) {
      last[2] = e[2];
      last[3] = e[3];
    } else {
      loop.push([...e]);
    }
    const next = from.get(`${e[2]},${e[3]}`);
    if (!next || next === first) break;
    e = next;
  }
  // Cạnh đầu và cạnh cuối cùng hướng (vòng bắt đầu giữa một cạnh dài): gộp lại
  const head = loop[0];
  const tail = loop.at(-1);
  if (head && tail && loop.length > 1) {
    const same =
      Math.sign(head[2] - head[0]) === Math.sign(tail[2] - tail[0]) &&
      Math.sign(head[3] - head[1]) === Math.sign(tail[3] - tail[1]);
    if (same) {
      head[0] = tail[0];
      head[1] = tail[1];
      loop.pop();
    }
  }
  // Pháp tuyến hướng vào trong = bên phải hướng đi (trục y hướng xuống): (−dy, dx)
  const normal = (s: readonly number[]) => {
    const dx = Math.sign((s[2] ?? 0) - (s[0] ?? 0));
    const dy = Math.sign((s[3] ?? 0) - (s[1] ?? 0));
    return [-dy, dx] as const;
  };
  const pts = loop.map((seg, i) => {
    const prev = loop[(i + loop.length - 1) % loop.length] ?? seg;
    const [ax, ay] = normal(prev);
    const [bx, by] = normal(seg);
    const x = ox + seg[0] * size + (ax + bx) * inset;
    const y = oy + seg[1] * size + (ay + by) * inset;
    return `${Math.round(x * 10) / 10} ${Math.round(y * 10) / 10}`;
  });
  return `M${pts.join("L")}Z`;
}

/**
 * Nền một ô theo ưu tiên của đặc tả (chọn > sai > cùng số > cùng hàng/cột/khối/lồng):
 * - `selected`: ô đang chọn;
 * - `wrong`: ô điền sai;
 * - `same`: cùng chữ số với ô đang chọn;
 * - `peer`: cùng hàng / cột / khối với ô đang chọn (Killer: cả lồng của ô chọn);
 * - `plain`: còn lại.
 */
export type CellTone = "selected" | "wrong" | "same" | "peer" | "plain";

export interface ToneInput {
  values: readonly number[];
  solution: readonly number[];
  selected: number | null;
  /** Ô → chỉ số lồng (`cageOf`), `-1` = không lồng (Cổ điển). */
  cageIds?: readonly number[];
}

/** Ô sai: có số mà khác lời giải. */
export const isWrongAt = (values: readonly number[], solution: readonly number[], i: number) =>
  (values[i] ?? 0) !== 0 && values[i] !== solution[i];

export function cellTones({ values, solution, selected, cageIds }: ToneInput): CellTone[] {
  const sel = selected !== null && selected >= 0 && selected < 81 ? selected : null;
  const [sr, sc] = sel === null ? [-9, -9] : cellRC(sel);
  const selDigit = sel === null ? 0 : (values[sel] ?? 0);
  const selCage = sel === null ? -1 : (cageIds?.[sel] ?? -1);
  return values.map((v, i) => {
    if (i === sel) return "selected";
    if (isWrongAt(values, solution, i)) return "wrong";
    if (selDigit !== 0 && v === selDigit) return "same";
    if (sel === null) return "plain";
    const [r, c] = cellRC(i);
    const sameBox =
      Math.floor(r / 3) === Math.floor(sr / 3) && Math.floor(c / 3) === Math.floor(sc / 3);
    const sameCage = selCage >= 0 && cageIds?.[i] === selCage;
    return r === sr || c === sc || sameBox || sameCage ? "peer" : "plain";
  });
}

/** Số ô còn thiếu của từng chữ số (chỉ số 1..9; chỉ đếm ô đã điền ĐÚNG). */
export function digitsLeft(values: readonly number[], solution: readonly number[]): number[] {
  const left = [0, 9, 9, 9, 9, 9, 9, 9, 9, 9];
  for (let i = 0; i < 81; i++) {
    const v = values[i] ?? 0;
    if (v !== 0 && v === solution[i]) left[v] = Math.max(0, (left[v] ?? 0) - 1);
  }
  return left;
}

/** Số ô còn trống. */
export const emptyCount = (values: readonly number[]) => values.filter((v) => v === 0).length;

/** Ô kế theo phím mũi tên (vòng sang mép đối diện). */
export function moveCell(cell: number | null, key: string): number | null {
  const [r, c] = cell === null ? [4, 4] : cellRC(cell);
  if (cell === null) return r * 9 + c;
  switch (key) {
    case "ArrowUp":
      return ((r + 8) % 9) * 9 + c;
    case "ArrowDown":
      return ((r + 1) % 9) * 9 + c;
    case "ArrowLeft":
      return r * 9 + ((c + 8) % 9);
    case "ArrowRight":
      return r * 9 + ((c + 1) % 9);
    default:
      return cell;
  }
}

/**
 * Cỡ ô (px nguyên) cho khung `width` × `height`: bảng = 9 ô + viền 2 × `border`, vừa khung, kẹp trong
 * [`min`, `max`].
 */
export function cellSizeFor(
  width: number,
  height: number,
  { border = 3.5, min = 24, max = 76 } = {},
): number {
  const room = Math.min(width, height) - 2 * border;
  if (!Number.isFinite(room) || room <= 0) return min;
  return Math.max(min, Math.min(max, Math.floor(room / 9)));
}

/** Cỡ chữ / nét của bảng theo cỡ ô (px), nội suy giữa hai mốc bản mẫu: ô 38 (điện thoại) và 68. */
export interface BoardMetrics {
  cell: number;
  /** Cạnh bảng gồm viền ngoài. */
  board: number;
  digit: number;
  note: number;
  sum: number;
  /** Lùi nét lồng vào trong ô. */
  inset: number;
  dot: number;
  /** Vạch khối 3 × 3. */
  boxLine: number;
  radius: number;
  dash: string;
  /** Killer: tâm số ở 56 % chiều cao ô; ghi chú bắt đầu từ 30–32 %. */
  digitTop: number;
  noteTop: number;
}

/** Viền ngoài bảng (px). */
export const BOARD_BORDER = 3.5;

export function boardMetrics(cell: number, killer: boolean): BoardMetrics {
  // 0 ở ô 38, 1 ở ô 68 (không kẹp trên: ô 76 to thêm chút)
  const k = Math.max(-0.3, (cell - 38) / 30);
  const lerp = (a: number, b: number) => Math.round((a + (b - a) * k) * 2) / 2;
  const wide = cell >= 56;
  return {
    cell,
    board: cell * 9 + BOARD_BORDER * 2,
    digit: killer ? lerp(22, 38) : lerp(24, 40),
    note: killer ? lerp(9, 14) : lerp(10, 15),
    sum: lerp(9.5, 13),
    inset: lerp(3, 5),
    dot: lerp(10, 12),
    boxLine: wide ? 3 : 2.5,
    radius: wide ? 18 : 14,
    dash: wide ? "6 4" : "4 3",
    digitTop: killer ? 0.56 : 0.5,
    noteTop: killer ? (wide ? 0.3 : 0.32) : 0.04,
  };
}
