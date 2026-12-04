/**
 * Kiểu dữ liệu game Arcade Sudoku (CR-030, ADR 0021). Đặc tả: `docs/01-product/arcade-sudoku.md`.
 *
 * Ô đánh số 0..80 theo hàng: ô `i` ở hàng `⌊i/9⌋`, cột `i mod 9`. Chữ số 1..9, `0` = ô trống.
 */

/** Chế độ: Cổ điển hoặc Killer (lồng có tổng, trong một lồng không lặp số). */
export const SUDOKU_MODES = ["classic", "killer"] as const;
export type SudokuMode = (typeof SUDOKU_MODES)[number];

/** Độ khó 0..3 = Dễ / Vừa / Khó / Chuyên gia (chấm bằng bộ giải kỹ thuật, xem `grader.ts`). */
export const SUDOKU_DIFFICULTIES = [0, 1, 2, 3] as const;
export type SudokuDifficulty = (typeof SUDOKU_DIFFICULTIES)[number];

/** Tên độ khó dùng trong `levelId` thống kê (`"classic-easy"`…). Không phải chữ giao diện. */
export const SUDOKU_DIFFICULTY_SLUGS = ["easy", "medium", "hard", "expert"] as const;

/** Một lồng Killer: các ô (tăng dần) và tổng của chúng. */
export interface SudokuCage {
  cells: number[];
  sum: number;
}

/** Một đề Sudoku đã sinh từ `(mode, difficulty, seed)`. */
export interface SudokuPuzzle {
  mode: SudokuMode;
  difficulty: SudokuDifficulty;
  seed: number;
  /** 81 ô; chữ số cho sẵn, `0` = ô trống. */
  givens: number[];
  /** 81 ô; lời giải duy nhất. */
  solution: number[];
  /** Lồng Killer (phủ đủ 81 ô, thứ tự theo ô đầu tiên của lồng); `[]` với Cổ điển. */
  cages: SudokuCage[];
}
