import { cageOf, generateSudoku } from "@brain-rizz/arcade";
import { describe, expect, it } from "vitest";
import {
  boardMetrics,
  cageOutline,
  cellRC,
  cellSizeFor,
  cellTones,
  digitsLeft,
  emptyCount,
  moveCell,
} from "./board-geometry";

const puzzle = generateSudoku("classic", 0, 3);
const killer = generateSudoku("killer", 0, 3);

describe("cellTones (nền ô: chọn > sai > cùng số > cùng hàng / cột / khối)", () => {
  it("không chọn ô: chỉ tô ô sai", () => {
    const values = [...puzzle.givens];
    const empty = values.indexOf(0);
    const right = puzzle.solution[empty] as number;
    values[empty] = right === 9 ? 1 : right + 1;
    const tones = cellTones({ values, solution: puzzle.solution, selected: null });
    expect(tones[empty]).toBe("wrong");
    expect(tones.filter((t) => t !== "plain")).toEqual(["wrong"]);
  });

  it("chọn ô 40: cùng hàng 4, cột 4, khối giữa là peer; ô khác plain", () => {
    const values = new Array<number>(81).fill(0);
    const tones = cellTones({ values, solution: puzzle.solution, selected: 40 });
    expect(tones[40]).toBe("selected");
    for (let i = 0; i < 81; i++) {
      if (i === 40) continue;
      const [r, c] = cellRC(i);
      const peer = r === 4 || c === 4 || (Math.floor(r / 3) === 1 && Math.floor(c / 3) === 1);
      expect(tones[i]).toBe(peer ? "peer" : "plain");
    }
    expect(tones.filter((t) => t === "peer")).toHaveLength(20);
  });

  it("ô chọn có số: mọi ô cùng số là same (kể cả ngoài hàng / cột / khối)", () => {
    const values = [...puzzle.solution];
    const selected = 0;
    const digit = values[selected] as number;
    const tones = cellTones({ values, solution: puzzle.solution, selected });
    values.forEach((v, i) => {
      if (i !== selected && v === digit) expect(tones[i]).toBe("same");
    });
  });

  it("ô sai đè lên cùng số / peer; ô chọn đè lên tất cả", () => {
    const values = [...puzzle.solution];
    const right = values[1] as number;
    values[1] = right === 9 ? 1 : right + 1;
    const tones = cellTones({ values, solution: puzzle.solution, selected: 0 });
    expect(tones[1]).toBe("wrong");
    const self = cellTones({ values, solution: puzzle.solution, selected: 1 });
    expect(self[1]).toBe("selected");
  });

  it("Killer: cả lồng của ô chọn là peer", () => {
    const cageIds = cageOf(killer);
    const cage = killer.cages.find((g) =>
      g.cells.some((c) => {
        const [r] = cellRC(c);
        return r !== cellRC(g.cells[0] ?? 0)[0];
      }),
    );
    const sel = cage?.cells[0] ?? 0;
    const tones = cellTones({
      values: new Array<number>(81).fill(0),
      solution: killer.solution,
      selected: sel,
      cageIds,
    });
    for (const c of cage?.cells ?? []) if (c !== sel) expect(tones[c]).toBe("peer");
  });
});

describe("cageOutline", () => {
  it("một ô: hình vuông lùi vào `inset`", () => {
    const d = cageOutline([[0, 0]], 10, 0, 0, 2);
    expect(d.startsWith("M")).toBe(true);
    for (const n of d.match(/-?\d+(\.\d+)?/g) ?? []) {
      expect(Number(n)).toBeGreaterThanOrEqual(2);
      expect(Number(n)).toBeLessThanOrEqual(8);
    }
  });

  it("hai ô liền nhau: một đường khép kín, rộng gấp đôi", () => {
    const d = cageOutline(
      [
        [0, 0],
        [0, 1],
      ],
      10,
      0,
      0,
      2,
    );
    expect(d.match(/M/g)).toHaveLength(1);
    const xs = (d.match(/-?\d+(\.\d+)?/g) ?? []).map(Number).filter((_, i) => i % 2 === 0);
    expect(Math.max(...xs)).toBe(18);
  });
});

describe("đếm số", () => {
  it("digitsLeft chỉ đếm ô đúng; emptyCount đếm ô trống", () => {
    const values = [...puzzle.givens];
    const empty = values.indexOf(0);
    const right = puzzle.solution[empty] as number;
    const before = digitsLeft(values, puzzle.solution)[right] as number;
    values[empty] = right === 9 ? 1 : right + 1;
    expect(digitsLeft(values, puzzle.solution)[right]).toBe(before);
    values[empty] = right;
    expect(digitsLeft(values, puzzle.solution)[right]).toBe(before - 1);
    expect(digitsLeft(puzzle.solution, puzzle.solution).slice(1)).toEqual(new Array(9).fill(0));
    expect(emptyCount(puzzle.solution)).toBe(0);
    expect(emptyCount(new Array(81).fill(0))).toBe(81);
  });
});

describe("moveCell", () => {
  it("mũi tên đi một ô, vòng sang mép đối diện; chưa chọn → ô giữa", () => {
    expect(moveCell(null, "ArrowUp")).toBe(40);
    expect(moveCell(40, "ArrowUp")).toBe(31);
    expect(moveCell(40, "ArrowDown")).toBe(49);
    expect(moveCell(40, "ArrowLeft")).toBe(39);
    expect(moveCell(40, "ArrowRight")).toBe(41);
    expect(moveCell(0, "ArrowUp")).toBe(72);
    expect(moveCell(0, "ArrowLeft")).toBe(8);
    expect(moveCell(80, "ArrowRight")).toBe(72);
    expect(moveCell(80, "ArrowDown")).toBe(8);
  });
});

describe("cỡ bảng", () => {
  it("cellSizeFor: px nguyên, vừa khung, kẹp trong [min, max]", () => {
    // Điện thoại 390: khung ~ 349 → ô 38 (bản mẫu)
    expect(cellSizeFor(349, 600)).toBe(38);
    expect(cellSizeFor(2000, 2000)).toBe(76);
    expect(cellSizeFor(100, 100)).toBe(24);
    expect(cellSizeFor(0, 0)).toBe(24);
    expect(cellSizeFor(800, 619)).toBe(68);
  });

  it("boardMetrics khớp hai mốc bản mẫu (ô 38 và 68)", () => {
    expect(boardMetrics(38, false)).toMatchObject({
      board: 349,
      digit: 24,
      note: 10,
      sum: 9.5,
      inset: 3,
      dot: 10,
    });
    expect(boardMetrics(38, true)).toMatchObject({ digit: 22, note: 9, digitTop: 0.56 });
    expect(boardMetrics(68, false)).toMatchObject({
      board: 619,
      digit: 40,
      note: 15,
      sum: 13,
      inset: 5,
      dot: 12,
      boxLine: 3,
      radius: 18,
    });
    expect(boardMetrics(68, true)).toMatchObject({ digit: 38, note: 14, noteTop: 0.3 });
  });
});
