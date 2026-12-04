import { describe, expect, it } from "vitest";
import { CLASSIC_BANK, KILLER_BANK } from "./bank-data";
import { bankBaseSeed, buildEntries, DIG_SPECS, SUDOKU_BANK_COUNT } from "./builder";
import { decodeRecord, encodeRecord } from "./codec";
import { difficultyOf, gradeSudoku } from "./grader";
import { colOf, rowOf, UNITS } from "./grid";
import { countSolutions } from "./solver";
import { SUDOKU_DIFFICULTIES, type SudokuCage, type SudokuDifficulty } from "./types";

/** Lồng từ bảng chỉ số lồng (như `generate.ts` làm lúc chơi). */
function cagesFrom(ids: readonly number[], solution: readonly number[]): SudokuCage[] {
  const cages: SudokuCage[] = [];
  ids.forEach((k, cell) => {
    cages[k] ??= { cells: [], sum: 0 };
    cages[k].cells.push(cell);
    cages[k].sum += solution[cell] ?? 0;
  });
  return cages;
}

/** Lời giải là lưới Sudoku hợp lệ. */
function isValidGrid(solution: readonly number[]): boolean {
  return (
    UNITS.every((u) => new Set(u.map((c) => solution[c])).size === 9) &&
    solution.every((d) => Number.isInteger(d) && d >= 1 && d <= 9)
  );
}

/** Các ô của lồng liền cạnh nhau. */
function isConnected(cells: readonly number[]): boolean {
  const set = new Set(cells);
  const seen = new Set([cells[0]]);
  const stack = [cells[0] ?? 0];
  while (stack.length) {
    const c = stack.pop() ?? 0;
    for (const n of [c - 9, c + 9, colOf(c) > 0 ? c - 1 : -1, colOf(c) < 8 ? c + 1 : -1]) {
      if (set.has(n) && !seen.has(n)) {
        seen.add(n);
        stack.push(n);
      }
    }
  }
  return seen.size === cells.length && cells.every((c) => rowOf(c) >= 0);
}

const BANKS = { classic: CLASSIC_BANK, killer: KILLER_BANK } as const;

describe("kho đề Sudoku", { timeout: 180_000 }, () => {
  it("đủ đề mỗi chế độ × độ khó, không trùng, đúng định dạng, kho gọn", () => {
    for (const [mode, bank] of Object.entries(BANKS)) {
      expect(bank).toHaveLength(4);
      const pattern = mode === "classic" ? /^[1-9a-i]{81}$/ : /^[1-9a-i]{81}[0-9a-zA-Z]{81}$/;
      for (const list of bank) {
        expect(list).toHaveLength(SUDOKU_BANK_COUNT);
        for (const code of list) expect(code).toMatch(pattern);
      }
      const all = bank.flat();
      expect(new Set(all).size).toBe(all.length);
    }
    // Mục tiêu ADR 0021: cả kho ≤ ~60 KiB gzip (script dựng kho in cỡ gzip; dữ liệu thô ~2× gzip).
    expect(JSON.stringify(BANKS).length).toBeLessThan(80 * 1024);
  });

  for (const mode of ["classic", "killer"] as const) {
    for (const difficulty of SUDOKU_DIFFICULTIES) {
      it(`${mode}/${difficulty}: đúng một lời giải, đúng bậc độ khó, đúng dải ô cho sẵn`, () => {
        const spec = DIG_SPECS[mode][difficulty];
        for (const code of BANKS[mode][difficulty] ?? []) {
          const rec = decodeRecord(code);
          expect(encodeRecord(rec)).toBe(code);
          expect(isValidGrid(rec.solution)).toBe(true);
          rec.givens.forEach((g, i) => {
            if (g !== 0) expect(g).toBe(rec.solution[i]);
          });
          const givenCount = rec.givens.filter((g) => g !== 0).length;
          expect(givenCount).toBeGreaterThanOrEqual(spec?.minGivens ?? 0);
          expect(givenCount).toBeLessThanOrEqual(spec?.maxGivens ?? 81);

          let cages: SudokuCage[] = [];
          if (mode === "killer") {
            expect(rec.cageIds).not.toBeNull();
            cages = cagesFrom(rec.cageIds ?? [], rec.solution);
            // Phủ đủ 81 ô, mỗi lồng 2–6 ô liền cạnh, không lặp số, tổng khớp lời giải.
            expect(cages.reduce((n, c) => n + c.cells.length, 0)).toBe(81);
            for (const cage of cages) {
              expect(cage.cells.length).toBeGreaterThanOrEqual(2);
              expect(cage.cells.length).toBeLessThanOrEqual(6);
              expect(isConnected(cage.cells)).toBe(true);
              const digits = cage.cells.map((c) => rec.solution[c]);
              expect(new Set(digits).size).toBe(digits.length);
              expect(cage.sum).toBe(digits.reduce((a, b) => (a ?? 0) + (b ?? 0), 0));
            }
          } else {
            expect(rec.cageIds).toBeNull();
          }

          // Bộ giải vét cạn độc lập: đúng MỘT lời giải.
          expect(countSolutions(rec.givens, cages, 2)).toBe(1);
          // Bộ chấm kỹ thuật: giải hết, ra đúng lời giải, đúng bậc.
          const grade = gradeSudoku(rec.givens, cages);
          expect(grade.values).toEqual(rec.solution);
          expect(difficultyOf(mode, grade, givenCount)).toBe(difficulty as SudokuDifficulty);
        }
      });
    }
  }

  it("script dựng kho tất định: dựng lại đề đầu mỗi nhóm ra đúng chuỗi trong kho", () => {
    for (const mode of ["classic", "killer"] as const) {
      for (const difficulty of SUDOKU_DIFFICULTIES) {
        const { codes } = buildEntries(mode, difficulty, 1, bankBaseSeed(mode));
        expect(codes[0]).toBe(BANKS[mode][difficulty]?.[0]);
      }
    }
  });
});
