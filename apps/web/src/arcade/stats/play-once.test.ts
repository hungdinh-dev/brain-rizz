import { beforeEach, describe, expect, it, vi } from "vitest";
import { claimArcadePlay, resetClaimedArcadePlays } from "./play-once";

/** Mỗi ván chung chỉ tính một lần chơi trong một tab, kể cả sau khi tải lại trang (QA CR-029). */

const KEY = "brain-rizz:arcade:counted-plays";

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

describe("claimArcadePlay", () => {
  let storage: Storage;
  beforeEach(() => {
    storage = memoryStorage();
    vi.stubGlobal("sessionStorage", storage);
    resetClaimedArcadePlays();
  });

  it("lần đầu true, lần sau false; ván khác vẫn tính", () => {
    expect(claimArcadePlay("chalk-detective:K7M2:100")).toBe(true);
    expect(claimArcadePlay("chalk-detective:K7M2:100")).toBe(false);
    expect(claimArcadePlay("chalk-detective:K7M2:200")).toBe(true);
  });

  it("tải lại trang (bộ nhớ mất, sessionStorage còn): không tính lại", () => {
    expect(claimArcadePlay("chalk-detective:K7M2:100")).toBe(true);
    resetClaimedArcadePlays();
    expect(claimArcadePlay("chalk-detective:K7M2:100")).toBe(false);
  });

  it("giữ 50 khoá gần nhất; dữ liệu hỏng thì coi như trống", () => {
    for (let i = 0; i < 60; i++) claimArcadePlay(`g:${i}`);
    const kept = JSON.parse(storage.getItem(KEY) ?? "[]") as string[];
    expect(kept).toHaveLength(50);
    expect(kept[0]).toBe("g:10");

    storage.setItem(KEY, "{hỏng");
    resetClaimedArcadePlays();
    expect(claimArcadePlay("g:59")).toBe(true);
  });

  it("sessionStorage bị chặn: vẫn chặn trùng trong lúc trang còn mở", () => {
    vi.stubGlobal("sessionStorage", undefined);
    expect(claimArcadePlay("x")).toBe(true);
    expect(claimArcadePlay("x")).toBe(false);
  });
});
