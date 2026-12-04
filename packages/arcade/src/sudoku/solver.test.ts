import { createRng } from "@brain-rizz/shared";
import { describe, expect, it } from "vitest";
import { randomCages, randomSolution } from "./builder";
import { decodeRecord, encodeRecord } from "./codec";
import {
  boxOf,
  colOf,
  combosOf,
  comboUnion,
  comboUnionOf,
  digitBit,
  digitsOf,
  PEERS,
  rowOf,
  UNITS,
} from "./grid";
import { countSolutions, solveSudoku } from "./solver";
import type { SudokuCage } from "./types";

const parse = (s: string) => [...s].map((ch) => (ch === "." ? 0 : Number(ch)));
const mask = (...ds: number[]) => ds.reduce((m, d) => m | digitBit(d), 0);

// Đề cổ điển quen thuộc (Wikipedia) và lời giải.
const PUZZLE = parse(
  "53..7....6..195....98....6.8...6...34..8.3..17...2...6.6....28....419..5....8..79",
);
const SOLUTION = parse(
  "534678912672195348198342567859761423426853791713924856961537284287419635345286179",
);

/** Bộ giải ngây thơ (quay lui thuần, không lan truyền) để đối chiếu bộ giải chính. */
function naiveCount(givens: number[], cages: readonly SudokuCage[], limit: number): number {
  const vals = givens.slice();
  const cageOfCell = new Array<number>(81).fill(-1);
  cages.forEach((c, k) => {
    for (const cell of c.cells) cageOfCell[cell] = k;
  });
  const ok = (cell: number, d: number) => {
    for (const p of PEERS[cell] ?? []) if (vals[p] === d) return false;
    const k = cageOfCell[cell] ?? -1;
    if (k < 0) return true;
    const cage = cages[k] as SudokuCage;
    let sum = d;
    let empty = 0;
    for (const c of cage.cells) {
      if (c === cell) continue;
      if (vals[c] === d) return false;
      if (vals[c]) sum += vals[c] ?? 0;
      else empty += 1;
    }
    return empty === 0 ? sum === cage.sum : sum + empty <= cage.sum;
  };
  let count = 0;
  const walk = (from: number): void => {
    let cell = from;
    while (cell < 81 && vals[cell] !== 0) cell++;
    if (cell === 81) {
      count++;
      return;
    }
    for (let d = 1; d <= 9 && count < limit; d++) {
      if (!ok(cell, d)) continue;
      vals[cell] = d;
      walk(cell + 1);
      vals[cell] = 0;
    }
  };
  // Ô cho sẵn phải hợp lệ.
  for (let c = 0; c < 81; c++) {
    const d = vals[c] ?? 0;
    if (!d) continue;
    vals[c] = 0;
    const valid = ok(c, d);
    vals[c] = d;
    if (!valid) return 0;
  }
  walk(0);
  return count;
}

describe("lưới và bảng tổ hợp", () => {
  it("27 đơn vị 9 ô, mỗi ô 20 ô cùng nhóm", () => {
    expect(UNITS).toHaveLength(27);
    for (const u of UNITS) expect(new Set(u).size).toBe(9);
    for (let c = 0; c < 81; c++) {
      expect(PEERS[c]).toHaveLength(20);
      expect(PEERS[c]).not.toContain(c);
    }
    expect([rowOf(40), colOf(40), boxOf(40)]).toEqual([4, 4, 4]);
    expect([rowOf(80), colOf(80), boxOf(80)]).toEqual([8, 8, 8]);
    expect(boxOf(29)).toBe(3);
  });

  it("tổ hợp lồng theo tổng, số ô và chữ số đã dùng", () => {
    expect(digitsOf(comboUnion(2, 3, 0))).toEqual([1, 2]);
    expect(digitsOf(comboUnion(2, 17, 0))).toEqual([8, 9]);
    expect(digitsOf(comboUnion(3, 24, 0))).toEqual([7, 8, 9]);
    expect(digitsOf(comboUnion(2, 10, mask(1)))).toEqual([2, 3, 4, 6, 7, 8]);
    expect(digitsOf(comboUnion(1, 5, mask(5)))).toEqual([]);
    expect(comboUnion(2, 2, 0)).toBe(0);
    expect(comboUnion(9, 45, 0)).toBe(0x1ff);
    // Hai cách tính cho cùng kết quả.
    for (let k = 1; k <= 9; k++) {
      for (let sum = 1; sum <= 45; sum++) {
        for (const used of [0, mask(1), mask(5, 9), mask(1, 2, 3, 4)]) {
          expect(comboUnionOf(k, sum, used)).toBe(comboUnion(k, sum, used));
        }
      }
    }
    expect(combosOf(2, 17)).toEqual([mask(8, 9)]);
    expect(combosOf(3, 6)).toEqual([mask(1, 2, 3)]);
    expect(combosOf(2, 50)).toEqual([]);
  });
});

describe("bộ đếm nghiệm", () => {
  it("đề quen thuộc: đúng một lời giải, giải ra đúng", () => {
    expect(countSolutions(PUZZLE)).toBe(1);
    expect(solveSudoku(PUZZLE)).toEqual(SOLUTION);
  });

  it("bỏ bớt ô → nhiều lời giải; lưới trống dừng ở giới hạn", () => {
    const loose = PUZZLE.slice();
    for (const c of [0, 1, 4, 9, 12, 13]) loose[c] = 0;
    expect(countSolutions(loose)).toBe(2);
    expect(countSolutions(new Array(81).fill(0), [], 5)).toBe(5);
  });

  it("đề tự mâu thuẫn hoặc dữ liệu sai → 0", () => {
    const bad = PUZZLE.slice();
    bad[2] = 5; // trùng số 5 ở hàng 0
    expect(countSolutions(bad)).toBe(0);
    expect(countSolutions(PUZZLE.map((v, i) => (i === 3 ? 10 : v)))).toBe(0);
    // Lồng chồng nhau / tổng ngoài 1..45.
    expect(countSolutions(SOLUTION, [{ cells: [0, 0], sum: 10 }])).toBe(0);
    expect(countSolutions(SOLUTION, [{ cells: [0], sum: 0 }])).toBe(0);
  });

  it("Killer: lồng đúng tổng thì giữ nghiệm, sai tổng thì vô nghiệm", () => {
    const rows: SudokuCage[] = UNITS.slice(0, 9).map((cells) => ({ cells: [...cells], sum: 45 }));
    // Chỉ biết tổng mỗi hàng = 45: vô số nghiệm.
    expect(countSolutions(new Array(81).fill(0), rows)).toBe(2);
    // Mỗi ô một lồng = cho sẵn cả bảng.
    const singles = SOLUTION.map((d, i) => ({ cells: [i], sum: d }));
    expect(countSolutions(new Array(81).fill(0), singles)).toBe(1);
    const wrong = singles.map((c, i) => (i === 0 ? { ...c, sum: (c.sum % 9) + 1 } : c));
    expect(countSolutions(new Array(81).fill(0), wrong)).toBe(0);
  });

  it("khớp bộ giải ngây thơ trên đề ngẫu nhiên (cổ điển + Killer)", () => {
    let unique = 0;
    let multi = 0;
    for (let seed = 1; seed <= 80; seed++) {
      const rng = createRng(seed);
      const sol = randomSolution(rng);
      const killer = seed % 2 === 0;
      const cages = killer ? randomCages(rng, sol, [0, 3, 4, 2]).cages : [];
      const givens = sol.slice();
      // Bỏ 45–55 ô (Killer bỏ nhiều hơn vì lồng thêm ràng buộc).
      const holes = rng.shuffle(Array.from({ length: 81 }, (_, i) => i)).slice(0, killer ? 55 : 45);
      for (const c of holes) givens[c] = 0;
      const fast = countSolutions(givens, cages, 2);
      expect(fast).toBe(naiveCount(givens, cages, 2));
      expect(fast).toBeGreaterThanOrEqual(1);
      if (fast === 1) {
        unique++;
        expect(solveSudoku(givens, cages)).toEqual(sol);
      } else multi++;
    }
    expect(unique).toBeGreaterThan(0);
    expect(multi).toBeGreaterThan(0);
  });
});

describe("mã hoá kho", () => {
  it("mã hoá ↔ giải mã giữ nguyên, lồng đánh số lại theo ô đầu tiên", () => {
    const givens = SOLUTION.map((d, i) => (i % 3 === 0 ? d : 0));
    const classic = encodeRecord({ givens, solution: SOLUTION, cageIds: null });
    expect(classic).toHaveLength(81);
    expect(decodeRecord(classic)).toEqual({ givens, solution: SOLUTION, cageIds: null });

    const ids = Array.from({ length: 81 }, (_, i) => 40 - Math.floor(i / 2));
    const killer = encodeRecord({ givens, solution: SOLUTION, cageIds: ids });
    expect(killer).toHaveLength(162);
    const back = decodeRecord(killer);
    expect(back.cageIds).toEqual(Array.from({ length: 81 }, (_, i) => Math.floor(i / 2)));
    expect(encodeRecord(back)).toBe(killer);
  });
});
