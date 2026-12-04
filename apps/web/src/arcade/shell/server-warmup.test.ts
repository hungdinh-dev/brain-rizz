import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Khởi động game server sớm (ADR 0021 mục 5): gọi `/healthz` (no-cors, không đọc kết quả) tối đa
 * một lần mỗi 5 phút cho cả tab (mốc trong sessionStorage), bỏ qua lỗi, không chạy trong test.
 * `fetch`, `sessionStorage`, `window`, `document` là bản giả.
 */

const WARM_KEY = "brain-rizz:arcade:warmup";

function memoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear: () => map.clear(),
    getItem: (key) => map.get(key) ?? null,
    key: (i) => [...map.keys()][i] ?? null,
    removeItem: (key) => {
      map.delete(key);
    },
    setItem: (key, value) => {
      map.set(key, String(value));
    },
  };
}

async function load() {
  vi.resetModules();
  return import("./server-warmup");
}

describe("khởi động server sớm", () => {
  let storage: Storage;
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    vi.useFakeTimers({ now: 1_000_000 });
    vi.stubEnv("MODE", "production");
    vi.stubEnv("VITE_SERVER_URL", "wss://server.test/");
    storage = memoryStorage();
    vi.stubGlobal("sessionStorage", storage);
    fetchMock = vi.fn(() => Promise.resolve(new Response(null)));
    vi.stubGlobal("fetch", fetchMock);
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("gọi /healthz no-cors, không cache, kèm cookie; ghi mốc vào sessionStorage", async () => {
    const m = await load();
    expect(m.warmArcadeServer()).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledWith("https://server.test/healthz", {
      mode: "no-cors",
      credentials: "include",
      cache: "no-store",
    });
    expect(storage.getItem(WARM_KEY)).toBe(String(Date.now()));
  });

  it("tối đa một lần mỗi 5 phút, chung cho cả tab (trang khác trong tab đọc cùng mốc)", async () => {
    const m = await load();
    expect(m.warmArcadeServer()).toBe(true);
    vi.advanceTimersByTime(m.WARMUP_INTERVAL_MS - 1);
    expect(m.warmArcadeServer()).toBe(false);

    // Trang Arcade khác trong cùng tab (module nạp lại, mốc vẫn trong sessionStorage).
    const other = await load();
    expect(other.warmArcadeServer()).toBe(false);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    vi.advanceTimersByTime(1);
    expect(other.warmArcadeServer()).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("sessionStorage bị chặn: vẫn chỉ một lần mỗi 5 phút trong trang", async () => {
    vi.stubGlobal("sessionStorage", undefined);
    const m = await load();
    expect(m.warmArcadeServer()).toBe(true);
    expect(m.warmArcadeServer()).toBe(false);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("lỗi mạng (server ngủ / tắt) bị bỏ qua", async () => {
    fetchMock.mockImplementation(() => Promise.reject(new TypeError("Failed to fetch")));
    const m = await load();
    expect(m.warmArcadeServer()).toBe(true);
    await vi.runAllTimersAsync();
    fetchMock.mockImplementation(() => {
      throw new TypeError("bad url");
    });
    vi.advanceTimersByTime(m.WARMUP_INTERVAL_MS);
    expect(() => m.warmArcadeServer()).not.toThrow();
  });

  it("không chạy trong test (MODE = test)", async () => {
    vi.stubEnv("MODE", "test");
    const m = await load();
    expect(m.warmArcadeServer()).toBe(false);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(storage.getItem(WARM_KEY)).toBeNull();
  });

  it("startArcadeWarmup: gọi lúc rảnh một lần; tab hiện lại thì gọi lại nếu đã quá 5 phút", async () => {
    const doc = Object.assign(new EventTarget(), {
      visibilityState: "visible" as DocumentVisibilityState,
    });
    vi.stubGlobal("document", doc);
    vi.stubGlobal("window", {});
    const m = await load();
    m.startArcadeWarmup();
    m.startArcadeWarmup();
    expect(fetchMock).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1_000);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    const show = () => doc.dispatchEvent(new Event("visibilitychange"));
    show();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(m.WARMUP_INTERVAL_MS);
    doc.visibilityState = "hidden";
    show();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    doc.visibilityState = "visible";
    show();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("startArcadeWarmup dùng requestIdleCallback khi có", async () => {
    vi.stubGlobal("document", new EventTarget());
    const requestIdleCallback = vi.fn((cb: () => void, _opts?: { timeout: number }) => {
      cb();
      return 1;
    });
    vi.stubGlobal("window", { requestIdleCallback });
    const m = await load();
    m.startArcadeWarmup();
    expect(requestIdleCallback).toHaveBeenCalledWith(expect.any(Function), { timeout: 1_000 });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});

/** Khung nhẹ chạy sớm (khởi động server, token, gửi focus) không được kéo SDK Colyseus vào chunk hub. */
describe("khung phòng chơi nhẹ không nạp SDK mạng", () => {
  const files = ["./server-warmup.ts", "../coop/session-token.ts", "../coop/focus-sender.ts"];
  for (const file of files) {
    it(`${file} không import @colyseus/sdk hay room-connection`, () => {
      const src = readFileSync(new URL(file, import.meta.url), "utf8");
      const imports = src.match(/^import[\s\S]*?from "[^"]+";$/gm) ?? [];
      for (const line of imports) {
        expect(line).not.toMatch(/@colyseus\/sdk|room-connection|room-close/);
      }
    });
  }
});
