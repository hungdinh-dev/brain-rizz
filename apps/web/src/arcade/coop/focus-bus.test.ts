import { afterEach, describe, expect, it, vi } from "vitest";
import { focusBus } from "./focus-bus";

describe("focusBus (ô người khác đang chọn)", () => {
  const offs: (() => void)[] = [];
  /** Nghe thay đổi trong một test (tự huỷ sau test). */
  const listen = () => {
    const listener = vi.fn();
    offs.push(focusBus.subscribe(listener));
    return listener;
  };
  afterEach(() => {
    for (const off of offs.splice(0)) off();
    focusBus.clear();
  });

  it("nhận focus theo người; giá trị trùng thì không báo đổi", () => {
    const listener = vi.fn();
    const off = focusBus.subscribe(listener);
    offs.push(off);
    focusBus.set("a", "c40");
    focusBus.set("b", "c3");
    focusBus.set("a", "c40");
    expect(listener).toHaveBeenCalledTimes(2);
    expect(focusBus.snapshot()).toEqual({ a: "c40", b: "c3" });
    expect(focusBus.get("a")).toBe("c40");

    focusBus.set("a", "c41");
    expect(focusBus.snapshot()).toEqual({ a: "c41", b: "c3" });
    expect(listener).toHaveBeenCalledTimes(3);

    off();
    focusBus.set("c", "c0");
    expect(listener).toHaveBeenCalledTimes(3);
  });

  it("target null (bỏ chọn / rớt mạng / rời phòng) xoá người đó", () => {
    focusBus.set("a", "c40");
    focusBus.set("b", "c3");
    const listener = listen();
    focusBus.set("a", null);
    expect(focusBus.snapshot()).toEqual({ b: "c3" });
    // Người không có focus mà nhận null: không đổi gì.
    focusBus.set("zzz", null);
    focusBus.remove("zzz");
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it("retain: bỏ người đã rời players, giữ người còn lại", () => {
    focusBus.set("a", "c1");
    focusBus.set("b", "c2");
    focusBus.set("c", "c3");
    const listener = listen();
    focusBus.retain(["a", "c", "d"]);
    expect(focusBus.snapshot()).toEqual({ a: "c1", c: "c3" });
    focusBus.retain(["a", "c"]);
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it("clear (mình rớt mạng / rời phòng) bỏ hết; bản chụp giữ tham chiếu khi không đổi", () => {
    focusBus.set("a", "c1");
    const snap = focusBus.snapshot();
    focusBus.set("a", "c1");
    expect(focusBus.snapshot()).toBe(snap);
    expect(Object.isFrozen(snap)).toBe(true);

    focusBus.clear();
    const empty = focusBus.snapshot();
    expect(empty).toEqual({});
    const listener = listen();
    focusBus.clear();
    expect(listener).not.toHaveBeenCalled();
    expect(focusBus.snapshot()).toBe(empty);
  });
});
