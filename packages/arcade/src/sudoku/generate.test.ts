import { deriveSeed } from "@brain-rizz/shared";
import { describe, expect, it } from "vitest";
import { generateSudoku, sudokuBankSize, sudokuLevelId } from "./generate";
import { difficultyOf, gradeSudoku } from "./grader";
import { UNITS } from "./grid";
import { countSolutions } from "./solver";
import { SUDOKU_DIFFICULTIES, SUDOKU_MODES, type SudokuPuzzle } from "./types";

/** ≥ 10.000 seed mỗi chế độ, chia đều 4 độ khó. */
const SEEDS_PER_DIFFICULTY = 2_500;
const seedAt = (i: number) => deriveSeed(0x5d0c, i) & 0x7fffffff;

/** Lỗi hình dạng đề đầu tiên tìm thấy, hoặc `null` (một `expect` mỗi đề để test chạy nhanh). */
function shapeError(p: SudokuPuzzle): string | null {
  if (p.givens.length !== 81 || p.solution.length !== 81) return "độ dài";
  for (const u of UNITS) if (new Set(u.map((c) => p.solution[c])).size !== 9) return "lời giải";
  for (let i = 0; i < 81; i++) {
    const g = p.givens[i] ?? 0;
    if (g !== 0 && g !== p.solution[i]) return `ô cho sẵn ${i}`;
  }
  if (p.mode === "classic") return p.cages.length === 0 ? null : "cổ điển có lồng";
  const seen = new Set<number>();
  let first = -1;
  for (const cage of p.cages) {
    // Lồng xếp theo ô đầu tiên, ô trong lồng tăng dần, không lặp số, tổng khớp lời giải.
    if ((cage.cells[0] ?? -1) <= first) return "thứ tự lồng";
    first = cage.cells[0] ?? 0;
    for (let j = 1; j < cage.cells.length; j++) {
      if ((cage.cells[j] ?? 0) <= (cage.cells[j - 1] ?? 0)) return "thứ tự ô trong lồng";
    }
    const digits = cage.cells.map((c) => p.solution[c] ?? 0);
    if (new Set(digits).size !== digits.length) return "lặp số trong lồng";
    if (cage.sum !== digits.reduce((x, y) => x + y, 0)) return "tổng lồng";
    for (const c of cage.cells) seen.add(c);
  }
  return seen.size === 81 ? null : "lồng không phủ đủ";
}

describe("generateSudoku: 10.000 seed mỗi chế độ", { timeout: 180_000 }, () => {
  for (const mode of SUDOKU_MODES) {
    it(`${mode}: tất định, đúng một lời giải sau biến đổi, ô cho sẵn khớp lời giải`, () => {
      const firstPass: string[] = [];
      for (const difficulty of SUDOKU_DIFFICULTIES) {
        for (let i = 0; i < SEEDS_PER_DIFFICULTY; i++) {
          const seed = seedAt(i);
          const p = generateSudoku(mode, difficulty, seed);
          const ok =
            p.mode === mode &&
            p.difficulty === difficulty &&
            p.seed === seed &&
            shapeError(p) === null &&
            countSolutions(p.givens, p.cages, 2) === 1;
          if (!ok) {
            const why = shapeError(p) ?? `số nghiệm ${countSolutions(p.givens, p.cages, 3)}`;
            expect.fail(`${mode}/${difficulty}/seed ${seed}: ${why}`);
          }
          firstPass.push(JSON.stringify(p));
        }
      }
      expect(firstPass).toHaveLength(4 * SEEDS_PER_DIFFICULTY);
      // Gọi lại theo thứ tự ngược: ra giống hệt (không phụ thuộc thứ tự gọi, không trạng thái ẩn).
      let k = firstPass.length - 1;
      for (const difficulty of [...SUDOKU_DIFFICULTIES].reverse()) {
        for (let i = SEEDS_PER_DIFFICULTY - 1; i >= 0; i--) {
          const again = JSON.stringify(generateSudoku(mode, difficulty, seedAt(i)));
          if (again !== firstPass[k]) expect(again).toBe(firstPass[k]);
          k--;
        }
      }
    });
  }

  it("biến đổi giữ nguyên độ khó (chấm lại 100 seed mỗi chế độ × độ khó)", () => {
    for (const mode of SUDOKU_MODES) {
      for (const difficulty of SUDOKU_DIFFICULTIES) {
        for (let i = 0; i < 100; i++) {
          const p = generateSudoku(mode, difficulty, seedAt(50_000 + i));
          const grade = gradeSudoku(p.givens, p.cages);
          expect(grade.values).toEqual(p.solution);
          const givens = p.givens.filter((g) => g !== 0).length;
          expect(difficultyOf(mode, grade, givens)).toBe(difficulty);
        }
      }
    }
  });

  it("seed khác → đề khác; mỗi lần gọi trả mảng mới", () => {
    for (const mode of SUDOKU_MODES) {
      const seen = new Set<string>();
      for (let i = 0; i < 1_000; i++) {
        const p = generateSudoku(mode, 2, seedAt(i));
        seen.add(JSON.stringify([p.givens, p.cages]));
      }
      expect(seen.size).toBeGreaterThan(990);
    }
    const a = generateSudoku("killer", 1, 42);
    a.givens[0] = 99;
    a.solution[0] = 99;
    (a.cages[0] as { sum: number }).sum = -1;
    const b = generateSudoku("killer", 1, 42);
    expect(b.givens[0]).not.toBe(99);
    expect(b.solution[0]).not.toBe(99);
    expect(b.cages[0]?.sum).toBeGreaterThan(0);
  });

  it("Killer không đổi nhãn chữ số; Cổ điển có đổi nhãn", () => {
    // Cùng đề gốc + cùng biến đổi hình học: Killer giữ tập tổng lồng của đề gốc. Đếm qua nhiều seed:
    // tổng các tổng lồng luôn là 405 (=45·9), còn số lồng/cỡ lồng chỉ phụ thuộc đề gốc.
    for (let i = 0; i < 200; i++) {
      const p = generateSudoku("killer", 3, seedAt(i));
      expect(p.cages.reduce((s, c) => s + c.sum, 0)).toBe(405);
      expect(p.givens.every((g) => g === 0)).toBe(true);
    }
    const digitsAtFirstGiven = new Set<number>();
    for (let i = 0; i < 200; i++) {
      const p = generateSudoku("classic", 0, seedAt(i));
      digitsAtFirstGiven.add(p.solution[0] ?? 0);
    }
    expect(digitsAtFirstGiven.size).toBe(9);
  });

  it("tốc độ: trung bình < 20 ms/lần trên 1.000 lần (mục tiêu < 2 ms)", () => {
    const t0 = Date.now();
    for (let i = 0; i < 1_000; i++) {
      generateSudoku(i % 2 ? "classic" : "killer", (i % 4) as 0 | 1 | 2 | 3, seedAt(i));
    }
    const avg = (Date.now() - t0) / 1_000;
    expect(avg).toBeLessThan(20);
  });

  it("levelId thống kê và kích thước kho", () => {
    const ids = new Set<string>();
    for (const mode of SUDOKU_MODES) {
      for (const difficulty of SUDOKU_DIFFICULTIES) {
        const id = sudokuLevelId(mode, difficulty);
        expect(id).toMatch(/^[a-z0-9-]{1,40}$/);
        ids.add(id);
        expect(sudokuBankSize(mode, difficulty)).toBeGreaterThanOrEqual(40);
      }
    }
    expect(ids.size).toBe(8);
    expect(sudokuLevelId("classic", 0)).toBe("classic-easy");
    expect(sudokuLevelId("killer", 3)).toBe("killer-expert");
  });

  it("tham số lạ → lỗi", () => {
    expect(() => generateSudoku("x" as "classic", 0, 1)).toThrow();
    expect(() => generateSudoku("classic", 4 as 0, 1)).toThrow();
  });
});
