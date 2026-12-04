import { SUDOKU_COOP_SURFACES } from "@brain-rizz/arcade";
import { describe, expect, it } from "vitest";
import {
  type Box,
  contains,
  fromBoard,
  fromPad,
  SURFACE_BOARD,
  SURFACE_PAD,
  toBoard,
  toPad,
} from "./cursor-surfaces";

const grid: Box = { left: 100, top: 50, width: 360, height: 360 };

describe("mặt bảng (đơn vị ô)", () => {
  it("tên mặt khớp gói arcade", () => {
    expect([SURFACE_BOARD, SURFACE_PAD]).toEqual([...SUDOKU_COOP_SURFACES]);
  });

  it("toBoard / fromBoard đi hai chiều, kẹp trong 0..9", () => {
    expect(toBoard(grid, 100 + 40 * 4.5, 50 + 40 * 2.25)).toEqual({ x: 4.5, y: 2.25 });
    expect(toBoard(grid, 0, 999)).toEqual({ x: 0, y: 9 });
    // Máy khác có bảng cỡ khác: cùng ô, cùng vị trí trong ô
    const other: Box = { left: 10, top: 10, width: 180, height: 180 };
    expect(fromBoard(other, 4.5, 2.25)).toEqual({ x: 10 + 20 * 4.5, y: 10 + 20 * 2.25 });
    expect(contains(grid, 100, 50)).toBe(true);
    expect(contains(grid, 99, 50)).toBe(false);
  });
});

describe("mặt bàn phím số (chỉ số phím + phần lẻ)", () => {
  const keys: (Box | null)[] = Array.from({ length: 9 }, (_, i) => ({
    left: (i % 3) * 100,
    top: Math.floor(i / 3) * 90,
    width: 90,
    height: 80,
  }));

  it("trong phím: chỉ số phím + vị trí trong phím", () => {
    expect(toPad(keys, 245, 20)).toEqual({ x: 2.5, y: 0.25 });
  });

  it("khe giữa hai phím: theo phím gần nhất (kẹp vào mép)", () => {
    const spot = toPad(keys, 93, 40);
    expect(Math.floor(spot?.x ?? -1)).toBe(0);
    expect(spot?.x).toBeCloseTo(0.999);
  });

  it("fromPad: về đúng phím của máy này; phím không thấy → null", () => {
    expect(fromPad(keys, 4.5, 0.5)).toEqual({ x: 145, y: 130 });
    const hidden = keys.map((k, i) => (i === 4 ? null : k));
    expect(fromPad(hidden, 4.5, 0.5)).toBeNull();
    expect(toPad([null, null], 0, 0)).toBeNull();
  });
});
