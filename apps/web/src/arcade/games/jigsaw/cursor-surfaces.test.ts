import { CURSOR_COORD_LIMIT, JIGSAW_COOP_SURFACES } from "@brain-rizz/arcade";
import { describe, expect, it } from "vitest";
import { fromTableCursor, inside, SURFACE_TABLE, toTableCursor } from "./cursor-surfaces";
import type { View } from "./viewport";

const rect = { left: 20, top: 100, width: 400, height: 600 };

describe("con trỏ chơi chung Ghép Tranh", () => {
  it("mặt chơi duy nhất là bàn", () => {
    expect(SURFACE_TABLE).toBe("table");
    expect(JIGSAW_COOP_SURFACES).toEqual(["table"]);
  });

  it("toạ độ gửi đi tính bằng mảnh, không phụ thuộc khung nhìn của máy gửi", () => {
    const a: View = { z: 0.5, tx: 30, ty: 40 };
    const b: View = { z: 1.2, tx: -200, ty: 10 };
    // Cùng điểm bàn (250, 130) trên hai máy phóng khác nhau.
    const pa = toTableCursor(a, rect, rect.left + 30 + 250 * 0.5, rect.top + 40 + 130 * 0.5);
    const pb = toTableCursor(b, rect, rect.left - 200 + 250 * 1.2, rect.top + 10 + 130 * 1.2);
    expect(pa?.x).toBeCloseTo(2.5);
    expect(pa?.y).toBeCloseTo(1.3);
    expect(pb?.x).toBeCloseTo(2.5);
    expect(pb?.y).toBeCloseTo(1.3);
  });

  it("ngoài khung bàn → null; kẹp trong giới hạn giao thức", () => {
    const v: View = { z: 1, tx: 0, ty: 0 };
    expect(toTableCursor(v, rect, 0, 0)).toBeNull();
    expect(inside(rect, rect.left, rect.top)).toBe(true);
    const tiny: View = { z: 0.0001, tx: 0, ty: 0 };
    const p = toTableCursor(tiny, rect, rect.left + 400, rect.top + 600);
    expect(p?.x).toBe(CURSOR_COORD_LIMIT);
    expect(p?.y).toBe(CURSOR_COORD_LIMIT);
  });

  it("nhận về: đổi theo khung nhìn máy này, kẹp sát mép khi ngoài khung", () => {
    const v: View = { z: 0.5, tx: 30, ty: 40 };
    const p = fromTableCursor(v, rect, 2.5, 1.3);
    expect(p.x).toBeCloseTo(rect.left + 30 + 125);
    expect(p.y).toBeCloseTo(rect.top + 40 + 65);
    const far = fromTableCursor(v, rect, 50, -50);
    expect(far).toEqual({ x: rect.left + rect.width - 6, y: rect.top + 6 });
  });

  it("đi rồi về giữ nguyên điểm", () => {
    const v: View = { z: 0.8, tx: -15, ty: 22 };
    const sent = toTableCursor(v, rect, 200, 300);
    expect(sent).not.toBeNull();
    const back = fromTableCursor(v, rect, sent?.x ?? 0, sent?.y ?? 0);
    expect(back.x).toBeCloseTo(200);
    expect(back.y).toBeCloseTo(300);
  });
});
