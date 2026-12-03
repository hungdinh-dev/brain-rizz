import { describe, expect, it } from "vitest";
import {
  type Box,
  cardIndex,
  clampInto,
  contains,
  fromBoard,
  fromCard,
  toBoard,
  toCards,
} from "./cursor-surfaces";

const box = (left: number, top: number, width: number, height: number): Box => ({
  left,
  top,
  width,
  height,
});

describe("mặt bản đồ (đơn vị ô)", () => {
  it("điểm màn hình ⇄ toạ độ ô theo khung lưới của từng máy", () => {
    // Máy A: lưới 6×6 rộng 300 px; máy B: cùng vụ, lưới rộng 120 px ở chỗ khác.
    const a = box(100, 50, 300, 300);
    const b = box(10, 400, 120, 120);
    const spot = toBoard(a, 6, 100 + 2.5 * 50, 50 + 4.5 * 50);
    expect(spot).toEqual({ x: 2.5, y: 4.5 });
    expect(fromBoard(b, 6, spot.x, spot.y)).toEqual({ x: 10 + 2.5 * 20, y: 400 + 4.5 * 20 });
  });

  it("ngoài bản đồ vẫn có toạ độ (âm / vượt N)", () => {
    const spot = toBoard(box(0, 0, 100, 100), 4, -25, 150);
    expect(spot).toEqual({ x: -1, y: 6 });
  });

  it("khung rỗng không chia cho 0", () => {
    expect(toBoard(box(0, 0, 0, 0), 4, 10, 10)).toEqual({ x: 0, y: 0 });
  });
});

describe("mặt khu thẻ (chỉ số thẻ + phần trong thẻ)", () => {
  const cards = [box(0, 0, 80, 100), box(90, 0, 80, 100), null, box(270, 0, 80, 100)];

  it("điểm trong thẻ → chỉ số + phần ngang / dọc", () => {
    expect(toCards(cards, 130, 25)).toEqual({ x: 1.5, y: 0.25 });
    expect(cardIndex(1.5)).toBe(1);
  });

  it("điểm ở khe giữa thẻ / ngoài hàng → thẻ gần nhất, kẹp trong thẻ", () => {
    const gap = toCards(cards, 86, 50);
    expect(gap && cardIndex(gap.x)).toBe(1);
    const far = toCards(cards, 999, -40);
    expect(far).toEqual({ x: 3.999, y: 0 });
  });

  it("không có thẻ nào → null", () => {
    expect(toCards([null, null], 10, 10)).toBeNull();
    expect(toCards([], 10, 10)).toBeNull();
  });

  it("về lại điểm màn hình trong thẻ cùng chỉ số trên máy khác", () => {
    expect(fromCard(box(500, 600, 40, 60), 1.5, 0.25)).toEqual({ x: 520, y: 615 });
  });
});

describe("kẹp điểm vào khung", () => {
  it("contains tính cả mép", () => {
    expect(contains(box(0, 0, 10, 10), 10, 0)).toBe(true);
    expect(contains(box(0, 0, 10, 10), 10.1, 5)).toBe(false);
  });

  it("kéo điểm vào trong, chừa đệm", () => {
    expect(clampInto({ x: -50, y: 500 }, box(0, 0, 100, 200), 6)).toEqual({ x: 6, y: 194 });
    expect(clampInto({ x: 40, y: 40 }, box(0, 0, 100, 200), 6)).toEqual({ x: 40, y: 40 });
    // Khung nhỏ hơn hai lần đệm: không đảo ngược.
    expect(clampInto({ x: 50, y: 50 }, box(0, 0, 4, 4), 6)).toEqual({ x: 6, y: 6 });
  });
});
