import { afterEach, describe, expect, it, vi } from "vitest";
import { approach, cursorBus } from "./cursor-bus";

describe("cursorBus", () => {
  afterEach(() => cursorBus.clear());

  it("chỉ báo đổi danh sách khi có người hiện / ẩn, không báo mỗi lần đổi vị trí", () => {
    const onList = vi.fn();
    const onMove = vi.fn();
    const offList = cursorBus.subscribe(onList);
    const offMove = cursorBus.onActivity(onMove);

    cursorBus.update("a", 1, 2, "board", 10);
    cursorBus.update("a", 1.5, 2.5, "board", 20);
    cursorBus.update("b", 0.2, 0.5, "tray", 30);
    expect(onList).toHaveBeenCalledTimes(2);
    expect(onMove).toHaveBeenCalledTimes(3);
    expect(cursorBus.ids()).toEqual(["a", "b"]);
    expect(cursorBus.get("a")).toEqual({ x: 1.5, y: 2.5, surface: "board", at: 20 });

    cursorBus.hide("a");
    cursorBus.hide("a");
    expect(onList).toHaveBeenCalledTimes(3);
    expect(cursorBus.ids()).toEqual(["b"]);

    offList();
    offMove();
    cursorBus.update("c", 0, 0, "board");
    expect(onList).toHaveBeenCalledTimes(3);
    expect(onMove).toHaveBeenCalledTimes(3);
  });

  it("danh sách id giữ nguyên tham chiếu khi không đổi (cho useSyncExternalStore)", () => {
    cursorBus.update("a", 0, 0, "board");
    const ids = cursorBus.ids();
    cursorBus.update("a", 1, 1, "board");
    expect(cursorBus.ids()).toBe(ids);
    cursorBus.clear();
    expect(cursorBus.ids()).toEqual([]);
  });
});

describe("approach (nội suy con trỏ)", () => {
  it("đi dần về đích, không vượt quá", () => {
    let x = 0;
    for (let i = 0; i < 5; i++) {
      const next = approach(x, 100, 16, 70);
      expect(next).toBeGreaterThan(x);
      expect(next).toBeLessThanOrEqual(100);
      x = next;
    }
  });

  it("cùng tốc độ dù tần số khung hình khác nhau", () => {
    let at60 = 0;
    for (let i = 0; i < 6; i++) at60 = approach(at60, 100, 1000 / 60, 70);
    let at120 = 0;
    for (let i = 0; i < 12; i++) at120 = approach(at120, 100, 1000 / 120, 70);
    expect(at120).toBeCloseTo(at60, 6);
  });

  it("đủ gần thì dính hẳn vào đích; tau ≤ 0 nhảy thẳng; dt ≤ 0 đứng yên", () => {
    expect(approach(99.97, 100, 16, 70)).toBe(100);
    expect(approach(0, 100, 16, 0)).toBe(100);
    expect(approach(5, 100, 0, 70)).toBe(5);
  });
});
