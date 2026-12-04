import { createRng } from "@brain-rizz/shared";
import { describe, expect, it } from "vitest";
import { Board } from "./board";
import { randomCages, randomSolution } from "./builder";
import { difficultyOf, type GradeResult, gradeSudoku, TECHNIQUES } from "./grader";
import { ALL_DIGITS, digitBit, digitsOf, UNITS } from "./grid";
import { cageArithmetic } from "./killer-techniques";
import { countSolutions } from "./solver";
import { claiming, fish, hiddenSubset, nakedSubset, pointing, xyWing } from "./techniques";

const mask = (...ds: number[]) => ds.reduce((m, d) => m | digitBit(d), 0);
const emptyBoard = () => new Board(new Array(81).fill(0), []);
const candOf = (b: Board, cell: number) => digitsOf(b.cand[cell] ?? 0);

describe("kỹ thuật trên bảng dựng tay", () => {
  it("cặp lộ: loại 2 chữ số khỏi phần còn lại của hàng", () => {
    const b = emptyBoard();
    b.cand[0] = mask(1, 2);
    b.cand[1] = mask(1, 2);
    expect(nakedSubset(2)(b)).toBe(true);
    for (let c = 2; c < 9; c++) expect(candOf(b, c)).toEqual([3, 4, 5, 6, 7, 8, 9]);
    // Hai ô cũng cùng khối 0 → loại cả trong khối; ô ngoài hàng/khối giữ nguyên.
    expect(candOf(b, 9)).toEqual([3, 4, 5, 6, 7, 8, 9]);
    expect(candOf(b, 27)).toHaveLength(9);
  });

  it("cặp ẩn: 2 chữ số chỉ ở 2 ô → 2 ô đó chỉ giữ 2 chữ số", () => {
    const b = emptyBoard();
    for (let c = 2; c < 9; c++) b.cand[c] = ALL_DIGITS & ~mask(1, 2);
    expect(hiddenSubset(2)(b)).toBe(true);
    expect(candOf(b, 0)).toEqual([1, 2]);
    expect(candOf(b, 1)).toEqual([1, 2]);
  });

  it("chỉ hướng và khối–hàng", () => {
    const p = emptyBoard();
    for (const c of [9, 10, 11, 18, 19, 20]) p.cand[c] = ALL_DIGITS & ~digitBit(5);
    expect(pointing(p)).toBe(true);
    for (let c = 3; c < 9; c++) expect(candOf(p, c)).not.toContain(5);
    expect(candOf(p, 0)).toContain(5);

    const q = emptyBoard();
    for (let c = 3; c < 9; c++) q.cand[c] = ALL_DIGITS & ~digitBit(5);
    expect(claiming(q)).toBe(true);
    for (const c of [9, 10, 11, 18, 19, 20]) expect(candOf(q, c)).not.toContain(5);
    expect(candOf(q, 27)).toContain(5);
  });

  it("X-Wing: chữ số chỉ ở 2 cột trên 2 hàng → loại khỏi 2 cột ở hàng khác", () => {
    const b = emptyBoard();
    for (const row of [0, 4]) {
      for (let col = 0; col < 9; col++) {
        if (col !== 1 && col !== 6) b.cand[row * 9 + col] = ALL_DIGITS & ~digitBit(7);
      }
    }
    expect(fish(2)(b)).toBe(true);
    for (let row = 0; row < 9; row++) {
      const keep = row === 0 || row === 4;
      expect(candOf(b, row * 9 + 1).includes(7)).toBe(keep);
      expect(candOf(b, row * 9 + 6).includes(7)).toBe(keep);
    }
  });

  it("XY-Wing: loại z khỏi ô thấy cả hai càng", () => {
    const b = emptyBoard();
    b.cand[0] = mask(1, 2); // chốt
    b.cand[4] = mask(1, 3); // càng cùng hàng 0
    b.cand[27] = mask(2, 3); // càng cùng cột 0
    expect(xyWing(b)).toBe(true);
    expect(candOf(b, 31)).not.toContain(3); // hàng 3 (thấy ô 27) + cột 4 (thấy ô 4)
    expect(candOf(b, 32)).toContain(3);
  });

  it("số học lồng: lồng 2 ô tổng 3 chỉ còn {1,2}", () => {
    const b = new Board(new Array(81).fill(0), [
      { cells: [0, 1], sum: 3 },
      { cells: [2, 3, 4], sum: 24 },
    ]);
    expect(cageArithmetic(b)).toBe(true);
    expect(candOf(b, 0)).toEqual([1, 2]);
    expect(candOf(b, 3)).toEqual([7, 8, 9]);
  });

  it("mỗi bậc có kỹ thuật, thứ tự thử không giảm bậc", () => {
    for (let i = 1; i < TECHNIQUES.length; i++) {
      expect((TECHNIQUES[i]?.level ?? 0) >= (TECHNIQUES[i - 1]?.level ?? 0)).toBe(true);
    }
    for (const level of [0, 1, 2, 3]) expect(TECHNIQUES.some((t) => t.level === level)).toBe(true);
    expect(new Set(TECHNIQUES.map((t) => t.id)).size).toBe(TECHNIQUES.length);
  });
});

describe("bộ chấm: suy luận luôn đúng", { timeout: 180_000 }, () => {
  it("đề ngẫu nhiên (cổ điển + Killer): số đã điền luôn khớp lời giải duy nhất", () => {
    let solved = 0;
    let stuck = 0;
    for (let seed = 1; seed <= 120; seed++) {
      const rng = createRng(1000 + seed);
      const sol = randomSolution(rng);
      const killer = seed % 2 === 0;
      const cages = killer ? randomCages(rng, sol, [0, 4, 4, 2]).cages : [];
      const givens = sol.slice();
      // Đào theo thứ tự ngẫu nhiên, giữ đúng một lời giải (bộ đếm nghiệm độc lập).
      const limit = killer ? 8 : 0;
      let left = 81;
      for (const c of rng.shuffle(Array.from({ length: 81 }, (_, i) => i))) {
        if (left <= limit) break;
        givens[c] = 0;
        if (countSolutions(givens, cages) !== 1) givens[c] = sol[c] ?? 0;
        else left--;
      }
      const g = gradeSudoku(givens, cages);
      g.values.forEach((v, i) => {
        if (v !== 0) expect(v).toBe(sol[i]);
      });
      if (g.solved) solved++;
      else stuck++;
    }
    expect(solved).toBeGreaterThan(30);
    // Có đề vượt bộ kỹ thuật (cần đoán) → bị loại khỏi kho.
    expect(stuck).toBeGreaterThan(0);
  });
});

describe("difficultyOf", () => {
  const grade = (level: number, solved = true): GradeResult => ({
    solved,
    level,
    steps: 1,
    uses: {},
    values: [],
  });

  it("Cổ điển = bậc; Killer bậc 2 không ô cho sẵn → Chuyên gia", () => {
    expect([0, 1, 2, 3].map((l) => difficultyOf("classic", grade(l), 30))).toEqual([0, 1, 2, 3]);
    expect(difficultyOf("classic", grade(1, false), 30)).toBeNull();
    expect(difficultyOf("killer", grade(0), 10)).toBe(0);
    expect(difficultyOf("killer", grade(1), 0)).toBe(1);
    expect(difficultyOf("killer", grade(2), 3)).toBe(2);
    expect(difficultyOf("killer", grade(2), 0)).toBe(3);
    expect(difficultyOf("killer", grade(3), 5)).toBe(3);
  });

  it("đơn vị đầy đủ thì bậc 0", () => {
    const sol = randomSolution(createRng(7));
    const givens = sol.map((d, i) => (UNITS[0]?.includes(i) ? 0 : d));
    const g = gradeSudoku(givens);
    expect(g.solved).toBe(true);
    expect(g.level).toBe(0);
    expect(g.values).toEqual(sol);
  });
});
