import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Gửi ô mình đang chọn (tin `focus`, ADR 0021 mục 3): chỉ gửi khi đổi, gộp khi đổi dồn dập (chung
 * giới hạn 30 tin/giây với con trỏ), nhớ giá trị để gửi lại khi vào phòng mới / nối lại.
 */

async function load() {
  vi.resetModules();
  return import("./focus-sender");
}

/** Kết nối giả: ghi lại các tin đã gửi; `open = false` giống lúc đang nối lại. */
function fakeTransport() {
  const sent: (string | null)[] = [];
  const state = { open: true };
  const send = vi.fn((target: string | null) => {
    if (!state.open) return false;
    sent.push(target);
    return true;
  });
  return { sent, send, state };
}

describe("focus-sender", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("chưa vào phòng: chỉ nhớ giá trị, vào phòng thì gửi giá trị cuối", async () => {
    const m = await load();
    m.sendArcadeFocus("c1");
    m.sendArcadeFocus("c2");
    expect(m.ownArcadeFocus()).toBe("c2");

    const t = fakeTransport();
    m.restartFocus(t.send);
    expect(t.sent).toEqual(["c2"]);
  });

  it("chỉ gửi khi đổi giá trị; chưa chọn gì thì vào phòng không gửi", async () => {
    const m = await load();
    const t = fakeTransport();
    m.restartFocus(t.send);
    expect(t.sent).toEqual([]);

    m.sendArcadeFocus("c40");
    vi.advanceTimersByTime(1_000);
    m.sendArcadeFocus("c40");
    vi.advanceTimersByTime(1_000);
    m.sendArcadeFocus(null);
    vi.advanceTimersByTime(1_000);
    m.sendArcadeFocus(null);
    vi.advanceTimersByTime(1_000);
    expect(t.sent).toEqual(["c40", null]);
  });

  it("đổi dồn dập (giữ phím mũi tên): gửi ngay lần đầu, gộp phần sau, luôn gửi giá trị cuối", async () => {
    const m = await load();
    const t = fakeTransport();
    m.restartFocus(t.send);

    // 30 lần đổi trong 1 giây (mỗi ~33 ms).
    for (let i = 0; i < 30; i++) {
      m.sendArcadeFocus(`c${i}`);
      vi.advanceTimersByTime(33);
    }
    vi.advanceTimersByTime(m.FOCUS_MIN_INTERVAL_MS);
    expect(t.sent[0]).toBe("c0");
    expect(t.sent.at(-1)).toBe("c29");
    // ≤ 1 tin mỗi FOCUS_MIN_INTERVAL_MS (+ tin đầu).
    expect(t.sent.length).toBeLessThanOrEqual(Math.ceil(1_000 / m.FOCUS_MIN_INTERVAL_MS) + 1);

    // Đổi qua lại rồi về đúng giá trị đã gửi trong lúc chờ: không gửi thêm.
    const before = t.sent.length;
    m.sendArcadeFocus("c5");
    m.sendArcadeFocus("c29");
    vi.advanceTimersByTime(1_000);
    expect(t.sent.length).toBe(before);
  });

  it("rớt mạng rồi nối lại: gửi lại giá trị đang chọn; đổi trong lúc rớt thì gửi giá trị mới", async () => {
    const m = await load();
    const t = fakeTransport();
    m.restartFocus(t.send);
    m.sendArcadeFocus("c7");
    expect(t.sent).toEqual(["c7"]);

    // Server xoá focus của mình lúc rớt; nối lại → gửi lại.
    t.state.open = false;
    vi.advanceTimersByTime(1_000);
    t.state.open = true;
    m.restartFocus(t.send);
    expect(t.sent).toEqual(["c7", "c7"]);

    // Đổi trong lúc đang nối lại (chưa gửi được) → nối lại xong gửi giá trị mới.
    t.state.open = false;
    vi.advanceTimersByTime(1_000);
    m.sendArcadeFocus("c8");
    vi.advanceTimersByTime(1_000);
    t.state.open = true;
    m.restartFocus(t.send);
    expect(t.sent).toEqual(["c7", "c7", "c8"]);
  });

  it("vào phòng khác: gửi lại giá trị đang chọn cho phòng mới", async () => {
    const m = await load();
    const a = fakeTransport();
    m.restartFocus(a.send);
    m.sendArcadeFocus("c2");
    vi.advanceTimersByTime(1_000);

    const b = fakeTransport();
    m.restartFocus(b.send);
    expect(a.sent).toEqual(["c2"]);
    expect(b.sent).toEqual(["c2"]);
  });
});
