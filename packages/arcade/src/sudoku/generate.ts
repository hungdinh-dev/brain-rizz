import { createRng, type Rng } from "@brain-rizz/shared";
import { CLASSIC_BANK, KILLER_BANK } from "./bank-data";
import { decodeRecord } from "./codec";
import { CELL_COUNT } from "./grid";
import {
  SUDOKU_DIFFICULTIES,
  SUDOKU_DIFFICULTY_SLUGS,
  SUDOKU_MODES,
  type SudokuCage,
  type SudokuDifficulty,
  type SudokuMode,
  type SudokuPuzzle,
} from "./types";

/**
 * Sinh đề lúc chơi (ADR 0021 mục 1): chọn một đề gốc trong kho dựng sẵn theo seed rồi áp phép biến
 * đổi giữ lời giải và độ khó. O(1), không tìm kiếm; tất định: chỉ dùng `createRng(seed)`.
 *
 * Phép biến đổi (thứ tự gọi RNG cố định — đổi thứ tự là đổi mọi đề của mọi seed):
 * 1. chỉ số đề gốc; 2. hoán vị 3 dải, rồi hàng trong từng dải; 3. hoán vị 3 chồng, rồi cột trong
 * từng chồng; 4. chuyển vị (½); 5. chỉ Cổ điển: đổi nhãn chữ số. Killer KHÔNG đổi nhãn (tổng lồng
 * sẽ đổi); lồng đi theo ô nên tổng giữ nguyên.
 */

const BANKS: Record<SudokuMode, readonly (readonly string[])[]> = {
  classic: CLASSIC_BANK,
  killer: KILLER_BANK,
};

/** Số đề gốc trong kho của `(mode, difficulty)`. */
export function sudokuBankSize(mode: SudokuMode, difficulty: SudokuDifficulty): number {
  return BANKS[mode]?.[difficulty]?.length ?? 0;
}

/** Mã màn cho thống kê (`levelId` khớp `^[a-z0-9-]{1,40}$`), vd. `"classic-easy"`, `"killer-expert"`. */
export function sudokuLevelId(mode: SudokuMode, difficulty: SudokuDifficulty): string {
  return `${mode}-${SUDOKU_DIFFICULTY_SLUGS[difficulty]}`;
}

/** Hoán vị 9 hàng (hoặc cột): dải theo thứ tự ngẫu nhiên, trong mỗi dải hàng theo thứ tự ngẫu nhiên. */
function linePermutation(rng: Rng): number[] {
  const out: number[] = [];
  for (const band of rng.shuffle([0, 1, 2])) {
    for (const r of rng.shuffle([0, 1, 2])) out.push(3 * band + r);
  }
  return out;
}

/** Bảng ô mới → ô của đề gốc. */
function cellMap(rng: Rng): number[] {
  const rows = linePermutation(rng);
  const cols = linePermutation(rng);
  const transpose = rng.next() < 0.5;
  const map = new Array<number>(CELL_COUNT);
  for (let r = 0; r < 9; r++) {
    for (let c = 0; c < 9; c++) {
      map[r * 9 + c] = transpose
        ? (rows[c] ?? 0) * 9 + (cols[r] ?? 0)
        : (rows[r] ?? 0) * 9 + (cols[c] ?? 0);
    }
  }
  return map;
}

/**
 * Đề Sudoku tất định của `(mode, difficulty, seed)`: cùng bộ ba → cùng đề trên mọi máy (server
 * làm trọng tài sinh lại đúng đề này). Luôn đúng một lời giải. Mỗi lần gọi trả mảng mới.
 */
export function generateSudoku(
  mode: SudokuMode,
  difficulty: SudokuDifficulty,
  seed: number,
): SudokuPuzzle {
  if (!SUDOKU_MODES.includes(mode)) throw new Error(`generateSudoku: chế độ lạ ${String(mode)}`);
  if (!SUDOKU_DIFFICULTIES.includes(difficulty)) {
    throw new Error(`generateSudoku: độ khó lạ ${String(difficulty)}`);
  }
  const list = BANKS[mode][difficulty] ?? [];
  if (list.length === 0) throw new Error(`generateSudoku: kho rỗng ${mode}/${difficulty}`);
  const rng = createRng(seed);
  const rec = decodeRecord(list[rng.int(0, list.length - 1)] ?? "");
  const map = cellMap(rng);
  const relabel = mode === "classic" ? [0, ...rng.shuffle([1, 2, 3, 4, 5, 6, 7, 8, 9])] : null;
  const givens = new Array<number>(CELL_COUNT);
  const solution = new Array<number>(CELL_COUNT);
  for (let i = 0; i < CELL_COUNT; i++) {
    const src = map[i] ?? 0;
    const d = rec.solution[src] ?? 0;
    const v = relabel ? (relabel[d] ?? 0) : d;
    solution[i] = v;
    givens[i] = rec.givens[src] ? v : 0;
  }
  const cages: SudokuCage[] = [];
  if (rec.cageIds) {
    // Đánh số lồng theo ô đầu tiên trong lưới mới; ô duyệt tăng dần nên `cells` đã tăng dần.
    const index = new Map<number, number>();
    for (let i = 0; i < CELL_COUNT; i++) {
      const id = rec.cageIds[map[i] ?? 0] ?? 0;
      let k = index.get(id);
      if (k === undefined) {
        k = cages.length;
        index.set(id, k);
        cages.push({ cells: [], sum: 0 });
      }
      const cage = cages[k] as SudokuCage;
      cage.cells.push(i);
      cage.sum += solution[i] ?? 0;
    }
  }
  return { mode, difficulty, seed, givens, solution, cages };
}
