import {
  ALL_DIGITS,
  CELL_COUNT,
  comboUnionOf,
  digitBit,
  digitsOf,
  PEERS,
  POPCOUNT,
  UNITS,
} from "./grid";
import type { SudokuCage, SudokuPuzzle } from "./types";

/**
 * Tiện ích cho giao diện Sudoku (ghi chú tự động, viền lồng, gợi ý). Thuần, không chữ giao diện.
 * `values`: 81 ô đang hiện trên bảng (gồm ô cho sẵn), `0` = trống.
 */

export { boxOf, colOf, rowOf } from "./grid";

/** 20 ô cùng hàng/cột/khối với `cell` (không gồm chính nó), tăng dần. Mảng mới mỗi lần gọi. */
export function peersOf(cell: number): number[] {
  return [...(PEERS[cell] ?? [])];
}

/** Ô → chỉ số lồng trong `puzzle.cages` (để vẽ viền nét đứt và tổng ở ô đầu lồng); `-1` nếu Cổ điển. */
export function cageOf(puzzle: Pick<SudokuPuzzle, "cages">): number[] {
  const out = new Array<number>(CELL_COUNT).fill(-1);
  puzzle.cages.forEach((cage, k) => {
    for (const c of cage.cells) out[c] = k;
  });
  return out;
}

function candidateMask(
  values: readonly number[],
  cell: number,
  cages: readonly SudokuCage[] | undefined,
): number {
  let mask = ALL_DIGITS;
  for (const p of PEERS[cell] ?? []) {
    const v = values[p] ?? 0;
    if (v >= 1 && v <= 9) mask &= ~digitBit(v);
  }
  const cage = cages?.find((c) => c.cells.includes(cell));
  if (cage) {
    let used = 0;
    let rem = cage.sum;
    let empty = 0;
    for (const c of cage.cells) {
      const v = c === cell ? 0 : (values[c] ?? 0);
      if (v >= 1 && v <= 9) {
        used |= digitBit(v);
        rem -= v;
      } else empty += 1;
    }
    mask &= ~used & comboUnionOf(empty, rem, used);
  }
  return mask;
}

/**
 * Ứng viên của ô (cho ghi chú tự động): chữ số chưa có ở hàng/cột/khối; Killer (truyền `cages`)
 * còn loại chữ số đã có trong lồng và chữ số không nằm trong tổ hợp nào đủ tổng còn thiếu của lồng.
 * Bỏ qua giá trị của chính ô `cell`. Tăng dần.
 */
export function candidatesOf(
  values: readonly number[],
  cell: number,
  cages?: readonly SudokuCage[],
): number[] {
  if (!Number.isInteger(cell) || cell < 0 || cell >= CELL_COUNT) return [];
  return digitsOf(candidateMask(values, cell, cages));
}

/** Bảng đã điền đủ và khớp lời giải. */
export function isSolved(values: readonly number[], solution: readonly number[]): boolean {
  if (values.length !== CELL_COUNT || solution.length !== CELL_COUNT) return false;
  for (let i = 0; i < CELL_COUNT; i++) if (values[i] !== solution[i]) return false;
  return true;
}

/**
 * Ô nên gợi ý tiếp theo, hoặc `null` nếu bảng đã đúng hết:
 * 1. ô đang điền sai (sửa lỗi trước, ô có chỉ số nhỏ nhất);
 * 2. ô suy ra được bằng kỹ thuật đơn giản nhất trên các số đúng hiện có, theo thứ tự: ô cuối của
 *    hàng/cột/khối (hoặc của lồng Killer) → đơn ẩn trong khối → đơn ẩn trong hàng/cột → đơn lộ;
 * 3. không có thì ô trống ít ứng viên nhất (hoà → ô đầu tiên).
 * Trong cùng một mức, chọn ô có chỉ số nhỏ nhất (tất định).
 */
export function nextHintCell(
  puzzle: Pick<SudokuPuzzle, "solution" | "cages">,
  values: readonly number[],
): number | null {
  const { solution, cages } = puzzle;
  for (let i = 0; i < CELL_COUNT; i++) {
    const v = values[i] ?? 0;
    if (v !== 0 && v !== solution[i]) return i;
  }
  const board = solution.map((d, i) => (values[i] === d ? d : 0));
  const empties = board.flatMap((v, i) => (v === 0 ? [i] : []));
  if (empties.length === 0) return null;

  const pickMin = (cells: Iterable<number>): number | null => {
    let best: number | null = null;
    for (const c of cells) if (best === null || c < best) best = c;
    return best;
  };

  // 1. Ô cuối của đơn vị hoặc của lồng.
  const lastOf = (cells: readonly number[]) => {
    const open = cells.filter((c) => board[c] === 0);
    return open.length === 1 ? open : [];
  };
  const fullHouse = [
    ...UNITS.flatMap((u) => lastOf(u)),
    ...(cages ?? []).flatMap((cage) => lastOf(cage.cells)),
  ];
  const r1 = pickMin(fullHouse);
  if (r1 !== null) return r1;

  const masks = new Map<number, number>();
  for (const c of empties) masks.set(c, candidateMask(board, c, cages));

  // 2–3. Đơn ẩn: khối trước, rồi hàng/cột.
  const hiddenIn = (units: readonly (readonly number[])[]) => {
    const found: number[] = [];
    for (const unit of units) {
      for (let d = 1; d <= 9; d++) {
        const bit = digitBit(d);
        const spots = unit.filter((c) => board[c] === 0 && (masks.get(c) ?? 0) & bit);
        if (spots.length === 1 && !unit.some((c) => board[c] === d)) found.push(spots[0] ?? 0);
      }
    }
    return found;
  };
  const r2 = pickMin(hiddenIn(UNITS.slice(18)));
  if (r2 !== null) return r2;
  const r3 = pickMin(hiddenIn(UNITS.slice(0, 18)));
  if (r3 !== null) return r3;

  // 4. Đơn lộ.
  const r4 = pickMin(empties.filter((c) => POPCOUNT[masks.get(c) ?? 0] === 1));
  if (r4 !== null) return r4;

  // 5. Ô ít ứng viên nhất.
  let best = empties[0] ?? null;
  let bestCount = 10;
  for (const c of empties) {
    const n = POPCOUNT[masks.get(c) ?? 0] ?? 0;
    if (n > 0 && n < bestCount) {
      best = c;
      bestCount = n;
    }
  }
  return best;
}
