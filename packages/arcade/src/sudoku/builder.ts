import { createRng, deriveSeed, type Rng } from "@brain-rizz/shared";
import { type BankRecord, encodeRecord } from "./codec";
import { difficultyOf, gradeSudoku } from "./grader";
import { CELL_COUNT, colOf, rowOf } from "./grid";
import { countSolutions, solveSudoku } from "./solver";
import type { SudokuCage, SudokuDifficulty, SudokuMode } from "./types";

/**
 * Dựng kho đề Sudoku NGOẠI TUYẾN (ADR 0021): chỉ chạy trong script
 * `packages/arcade/scripts/build-sudoku-bank.mjs` và trong test nhỏ; KHÔNG dùng lúc chơi.
 * Tất định: mọi ngẫu nhiên đi qua `createRng` với seed cố định → chạy lại ra cùng kho.
 *
 * Cổ điển: lưới đầy ngẫu nhiên → đào ô theo thứ tự ngẫu nhiên, chỉ nhận bỏ ô khi đề vẫn giải hết
 * bằng kỹ thuật bậc ≤ mục tiêu (giải hết bằng suy luận chắc chắn ⇒ đúng một lời giải), dừng khi số
 * ô cho sẵn vào dải của độ khó và đề đạt đúng bậc.
 *
 * Killer: lưới đầy → chia lồng ngẫu nhiên (lồng liền cạnh, không lặp số) → đào ô cho sẵn như trên
 * với kỹ thuật Killer; Chuyên gia không có ô cho sẵn.
 */

/** Seed gốc của kho đề (đổi = kho khác hẳn). */
export const SUDOKU_BANK_SEED = 20261204;
/** Số đề gốc mỗi chế độ × độ khó. */
export const SUDOKU_BANK_COUNT = 60;

/** Seed gốc của từng chế độ khi dựng kho. */
export function bankBaseSeed(mode: SudokuMode): number {
  return deriveSeed(SUDOKU_BANK_SEED, mode === "classic" ? 0 : 1);
}

export interface DigSpec {
  /** Dải số ô cho sẵn chấp nhận [min, max]; đào tới một đích ngẫu nhiên trong dải. */
  minGivens: number;
  maxGivens: number;
  /** Killer: trọng số cỡ lồng 1..6 (chỉ số 0 = cỡ 1). */
  cageWeights?: readonly number[];
}

export const DIG_SPECS: Record<SudokuMode, readonly DigSpec[]> = {
  classic: [
    { minGivens: 36, maxGivens: 40 },
    { minGivens: 30, maxGivens: 35 },
    { minGivens: 25, maxGivens: 31 },
    { minGivens: 17, maxGivens: 28 },
  ],
  killer: [
    { minGivens: 6, maxGivens: 20, cageWeights: [0, 5, 4, 1, 0, 0] },
    { minGivens: 0, maxGivens: 8, cageWeights: [0, 4, 4, 2, 0, 0] },
    { minGivens: 1, maxGivens: 6, cageWeights: [0, 4, 4, 2, 1, 0] },
    { minGivens: 0, maxGivens: 0, cageWeights: [0, 3, 4, 3, 1, 0] },
  ],
};

/** Lưới đầy ngẫu nhiên: 3 khối chéo hoán vị ngẫu nhiên, phần còn lại giải với thứ tự chữ số ngẫu nhiên. */
export function randomSolution(rng: Rng): number[] {
  const givens = new Array<number>(CELL_COUNT).fill(0);
  for (const box of [0, 4, 8]) {
    const digits = rng.shuffle([1, 2, 3, 4, 5, 6, 7, 8, 9]);
    const r0 = 3 * Math.floor(box / 3);
    const c0 = 3 * (box % 3);
    for (let k = 0; k < 9; k++) {
      givens[(r0 + Math.floor(k / 3)) * 9 + c0 + (k % 3)] = digits[k] ?? 0;
    }
  }
  const sol = solveSudoku(givens, [], rng);
  if (!sol) throw new Error("randomSolution: không giải được (không thể xảy ra)");
  return sol;
}

const NEIGHBOURS: readonly (readonly number[])[] = Array.from({ length: CELL_COUNT }, (_, c) => {
  const out: number[] = [];
  const r = rowOf(c);
  const k = colOf(c);
  if (r > 0) out.push(c - 9);
  if (r < 8) out.push(c + 9);
  if (k > 0) out.push(c - 1);
  if (k < 8) out.push(c + 1);
  return out;
});

function weightedPick(rng: Rng, weights: readonly number[]): number {
  const total = weights.reduce((a, b) => a + b, 0);
  let x = rng.next() * total;
  for (let i = 0; i < weights.length; i++) {
    x -= weights[i] ?? 0;
    if (x < 0) return i;
  }
  return weights.length - 1;
}

/**
 * Chia lồng ngẫu nhiên: lồng liền cạnh, trong lồng không lặp số của lời giải. Bắt đầu từ ô còn ít
 * hàng xóm trống nhất để hạn chế ô lẻ; ô lẻ (lồng 1 ô) được gộp vào lồng kề nếu được.
 */
export function randomCages(rng: Rng, solution: readonly number[], weights: readonly number[]) {
  const cageOf = new Array<number>(CELL_COUNT).fill(-1);
  const cages: number[][] = [];
  const freeNeighbours = (c: number) => NEIGHBOURS[c]?.filter((n) => cageOf[n] === -1).length ?? 0;
  for (;;) {
    let start = -1;
    let bestFree = 9;
    const order = rng.shuffle(Array.from({ length: CELL_COUNT }, (_, i) => i));
    for (const c of order) {
      if (cageOf[c] !== -1) continue;
      const f = freeNeighbours(c);
      if (f < bestFree) {
        bestFree = f;
        start = c;
      }
    }
    if (start < 0) break;
    const size = weightedPick(rng, weights) + 1;
    const cells = [start];
    let used = 1 << (solution[start] ?? 0);
    cageOf[start] = cages.length;
    while (cells.length < size) {
      const frontier: number[] = [];
      for (const c of cells) {
        for (const n of NEIGHBOURS[c] ?? []) {
          if (cageOf[n] === -1 && !(used & (1 << (solution[n] ?? 0))) && !frontier.includes(n)) {
            frontier.push(n);
          }
        }
      }
      if (frontier.length === 0) break;
      frontier.sort((a, b) => a - b);
      const next = rng.pick(frontier);
      cells.push(next);
      cageOf[next] = cages.length;
      used |= 1 << (solution[next] ?? 0);
    }
    cages.push(cells);
  }
  // Gộp lồng 1 ô vào lồng kề nhỏ nhất không trùng số (tối đa 6 ô).
  for (let k = 0; k < cages.length; k++) {
    const cells = cages[k] as number[];
    if (cells.length !== 1) continue;
    const c = cells[0] ?? 0;
    let target = -1;
    for (const n of NEIGHBOURS[c] ?? []) {
      const other = cageOf[n] ?? -1;
      const otherCells = cages[other] as number[];
      if (other === k || otherCells.length === 0 || otherCells.length >= 6) continue;
      if (otherCells.some((x) => solution[x] === solution[c])) continue;
      if (target === -1 || otherCells.length < (cages[target]?.length ?? 0)) target = other;
    }
    if (target === -1) continue;
    (cages[target] as number[]).push(c);
    cageOf[c] = target;
    cages[k] = [];
  }
  const list: SudokuCage[] = cages
    .filter((cells) => cells.length > 0)
    .map((cells) => {
      const sorted = cells.slice().sort((a, b) => a - b);
      return { cells: sorted, sum: sorted.reduce((s, c) => s + (solution[c] ?? 0), 0) };
    })
    .sort((a, b) => (a.cells[0] ?? 0) - (b.cells[0] ?? 0));
  const ids = new Array<number>(CELL_COUNT).fill(-1);
  list.forEach((cage, k) => {
    for (const c of cage.cells) ids[c] = k;
  });
  return { cages: list, ids };
}

/**
 * Đào ô cho sẵn. Trả lưới ô cho sẵn đạt đúng `target` và nằm trong dải, hoặc `null`.
 * `startFull` = bắt đầu từ lưới đầy (đào dần); ô bỏ được khi đề vẫn giải hết bằng bậc ≤ `target`.
 */
function dig(
  rng: Rng,
  mode: SudokuMode,
  solution: readonly number[],
  cages: readonly SudokuCage[],
  target: SudokuDifficulty,
  spec: DigSpec,
): number[] | null {
  const givens = solution.slice();
  const goal = rng.int(spec.minGivens, spec.maxGivens);
  let count = CELL_COUNT;
  let reached: number | null = 0;
  for (const cell of rng.shuffle(Array.from({ length: CELL_COUNT }, (_, i) => i))) {
    if (count <= goal && reached === target) break;
    if (count <= spec.minGivens) break;
    const keep = givens[cell] ?? 0;
    givens[cell] = 0;
    const g = gradeSudoku(givens, cages, target);
    const d = difficultyOf(mode, g, count - 1);
    if (d === null || d > target) {
      givens[cell] = keep;
      continue;
    }
    count -= 1;
    reached = d;
  }
  if (reached !== target || count < spec.minGivens || count > spec.maxGivens) return null;
  return givens;
}

export interface BuiltPuzzle {
  record: BankRecord;
  cages: SudokuCage[];
  level: number;
  givens: number;
  steps: number;
  uses: Record<string, number>;
}

/** Một lần thử sinh đề `(mode, target)` từ `seed`; `null` nếu không đạt (thử seed khác). */
export function tryBuild(
  mode: SudokuMode,
  target: SudokuDifficulty,
  seed: number,
  spec: DigSpec = DIG_SPECS[mode][target] as DigSpec,
): BuiltPuzzle | null {
  const rng = createRng(seed);
  const solution = randomSolution(rng);
  let cages: SudokuCage[] = [];
  let ids: number[] | null = null;
  if (mode === "killer") {
    const made = randomCages(rng, solution, spec.cageWeights ?? [0, 1]);
    // Lồng 1 ô chẳng khác ô cho sẵn: bỏ cách chia này.
    if (made.cages.some((c) => c.cells.length < 2)) return null;
    cages = made.cages;
    ids = made.ids;
  }
  let givens: number[] | null;
  if (spec.maxGivens === 0) {
    givens = new Array<number>(CELL_COUNT).fill(0);
    if (difficultyOf(mode, gradeSudoku(givens, cages, 3), 0) !== target) givens = null;
  } else {
    givens = dig(rng, mode, solution, cages, target, spec);
  }
  if (!givens) return null;
  // Kiểm chéo bằng bộ giải vét cạn độc lập: đúng một lời giải và trùng lời giải gốc.
  if (countSolutions(givens, cages, 2) !== 1) return null;
  const g = gradeSudoku(givens, cages, 3);
  const givenCount = givens.filter((v) => v !== 0).length;
  if (difficultyOf(mode, g, givenCount) !== target) return null;
  if (g.values.some((v, i) => v !== solution[i])) return null;
  return {
    record: { givens, solution, cageIds: ids },
    cages,
    level: g.level,
    givens: givenCount,
    steps: g.steps,
    uses: g.uses,
  };
}

export interface BuildStats {
  tries: number;
  accepted: number;
  givens: number[];
  steps: number[];
  uses: Record<string, number>;
}

/**
 * Sinh `count` đề cho `(mode, target)`: thử lần lượt seed `deriveSeed(baseSeed, i)`, i = 0, 1, …
 * cho tới đủ (bỏ đề trùng). Trả chuỗi mã hoá + thống kê.
 */
export function buildEntries(
  mode: SudokuMode,
  target: SudokuDifficulty,
  count: number,
  baseSeed: number,
  onAccept?: (n: number, tries: number) => void,
): { codes: string[]; stats: BuildStats } {
  const codes: string[] = [];
  const stats: BuildStats = { tries: 0, accepted: 0, givens: [], steps: [], uses: {} };
  const seen = new Set<string>();
  for (let i = 0; codes.length < count; i++) {
    stats.tries += 1;
    const built = tryBuild(mode, target, deriveSeed(baseSeed, i, 1 + target));
    if (!built) continue;
    const code = encodeRecord(built.record);
    if (seen.has(code)) continue;
    seen.add(code);
    codes.push(code);
    stats.accepted += 1;
    stats.givens.push(built.givens);
    stats.steps.push(built.steps);
    for (const [id, n] of Object.entries(built.uses)) stats.uses[id] = (stats.uses[id] ?? 0) + n;
    onAccept?.(codes.length, stats.tries);
  }
  return { codes, stats };
}
