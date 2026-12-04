import { describe, expect, it } from "vitest";
import { readKey } from "./use-sudoku-keys";

const key = (
  k: string,
  code = "",
  mods: Partial<Record<"shift" | "ctrl" | "meta" | "alt", boolean>> = {},
) =>
  readKey({
    key: k,
    code,
    shiftKey: mods.shift ?? false,
    ctrlKey: mods.ctrl ?? false,
    metaKey: mods.meta ?? false,
    altKey: mods.alt ?? false,
  });

describe("readKey (phím tắt máy tính)", () => {
  it("1–9 điền; Shift + số (bàn phím Mỹ ra ký tự khác) vẫn là ghi chú", () => {
    expect(key("5", "Digit5")).toEqual({ type: "digit", digit: 5, note: false });
    expect(key("%", "Digit5", { shift: true })).toEqual({ type: "digit", digit: 5, note: true });
    expect(key("7", "Numpad7")).toEqual({ type: "digit", digit: 7, note: false });
    // Bàn phím lạ không có `code`: đọc theo `key`
    expect(key("3")).toEqual({ type: "digit", digit: 3, note: false });
  });

  it("0 / Backspace / Delete xoá; mũi tên di chuyển; N ghi chú; H gợi ý", () => {
    expect(key("0", "Digit0")).toEqual({ type: "erase" });
    expect(key("Backspace")).toEqual({ type: "erase" });
    expect(key("Delete")).toEqual({ type: "erase" });
    expect(key("ArrowLeft")).toEqual({ type: "move", key: "ArrowLeft" });
    expect(key("n", "KeyN")).toEqual({ type: "notes" });
    expect(key("H", "KeyH", { shift: true })).toEqual({ type: "hint" });
  });

  it("Ctrl / Cmd + Z hoàn tác; tổ hợp khác và Alt bỏ qua", () => {
    expect(key("z", "KeyZ", { ctrl: true })).toEqual({ type: "undo" });
    expect(key("z", "KeyZ", { meta: true })).toEqual({ type: "undo" });
    expect(key("Z", "KeyZ", { ctrl: true, shift: true })).toBeNull();
    expect(key("5", "Digit5", { ctrl: true })).toBeNull();
    expect(key("5", "Digit5", { alt: true })).toBeNull();
    expect(key("x", "KeyX")).toBeNull();
  });
});
