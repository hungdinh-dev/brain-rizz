import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Cửa tải lười của phòng Arcade (`room-api.ts`, ADR 0021 mục 5): token phiên Supabase được lấy NGAY
 * lúc bấm, song song với tải chunk kết nối — không chờ chunk xong mới lấy. Chunk kết nối được giả
 * lập bằng mock có "cổng" để giữ nó chưa tải xong.
 */

const h = vi.hoisted(() => {
  const state = {
    gate: Promise.resolve(),
    release: () => {},
    loads: 0,
  };
  return {
    state,
    /** Đóng cổng: chunk kết nối chỉ "tải xong" khi gọi `state.release()`. */
    closeGate() {
      state.gate = new Promise<void>((resolve) => {
        state.release = resolve;
      });
    },
    createRoom: vi.fn(async (..._args: unknown[]) => "K7M2"),
    joinRoom: vi.fn(async (..._args: unknown[]) => {}),
    resumeRoom: vi.fn(async (_code: string) => false),
    token: vi.fn(() => Promise.resolve<string | undefined>("tok")),
    preloadSession: vi.fn(),
  };
});

vi.mock("./session-token", () => ({
  arcadeSessionToken: h.token,
  preloadArcadeSession: h.preloadSession,
}));

const SEAT = { gameId: "sudoku", name: "Lan", character: "bo" as const };

/** Nạp lại `room-api` với chunk kết nối giả mới (factory chạy lại mỗi test, đếm số lần tải). */
async function load() {
  vi.resetModules();
  vi.doMock("./room-connection", async () => {
    h.state.loads += 1;
    await h.state.gate;
    return {
      createRoom: h.createRoom,
      joinRoom: h.joinRoom,
      resumeRoom: h.resumeRoom,
      leaveRoom: vi.fn(),
    };
  });
  return import("./room-api");
}

/** Chờ hết các microtask đang xếp hàng (chunk giả vẫn bị giữ ở cổng). */
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

describe("room-api: vào phòng nhanh", () => {
  beforeEach(() => {
    h.state.loads = 0;
    h.closeGate();
    h.createRoom.mockClear();
    h.joinRoom.mockClear();
    h.resumeRoom.mockClear();
    h.token.mockClear();
    h.preloadSession.mockClear();
  });

  it("tạo phòng: lấy token ngay, trong lúc chunk kết nối còn đang tải", async () => {
    const api = await load();
    const created = api.createArcadeRoom(SEAT, { mode: "classic" });
    await settle();
    expect(h.token).toHaveBeenCalledTimes(1);
    expect(h.createRoom).not.toHaveBeenCalled();

    h.state.release();
    await expect(created).resolves.toBe("K7M2");
    expect(h.createRoom).toHaveBeenCalledWith(SEAT, { mode: "classic" }, expect.any(Promise));
    await expect(h.createRoom.mock.calls[0]?.[2]).resolves.toBe("tok");
    expect(h.token).toHaveBeenCalledTimes(1);
  });

  it("vào bằng mã: chuẩn hoá mã, token lấy song song", async () => {
    const api = await load();
    const joined = api.joinArcadeRoom(" k7m2 ", SEAT);
    await settle();
    expect(h.token).toHaveBeenCalledTimes(1);
    expect(h.joinRoom).not.toHaveBeenCalled();

    h.state.release();
    await joined;
    expect(h.joinRoom).toHaveBeenCalledWith("K7M2", SEAT, expect.any(Promise));
  });

  it("link mời: token lấy song song; nối lại thất bại thì vào bằng token đã lấy", async () => {
    const api = await load();
    const entered = api.enterArcadeRoom("K7M2", SEAT);
    // StrictMode gọi hai lần: dùng chung lời gọi đầu.
    expect(api.enterArcadeRoom("k7m2", SEAT)).toBe(entered);
    await settle();
    expect(h.token).toHaveBeenCalledTimes(1);
    expect(h.resumeRoom).not.toHaveBeenCalled();

    h.state.release();
    await entered;
    expect(h.resumeRoom).toHaveBeenCalledWith("K7M2");
    expect(h.joinRoom).toHaveBeenCalledWith("K7M2", SEAT, expect.any(Promise));
    await expect(h.joinRoom.mock.calls[0]?.[2]).resolves.toBe("tok");
  });

  it("prepareArcadeRoom: tải trước chunk kết nối + supabase-js, gọi nhiều lần chỉ tải một lần", async () => {
    const api = await load();
    api.prepareArcadeRoom();
    api.prepareArcadeRoom();
    await settle();
    expect(h.state.loads).toBe(1);
    expect(h.preloadSession).toHaveBeenCalled();
    // Chưa bấm gì: chưa lấy token, chưa vào phòng.
    expect(h.token).not.toHaveBeenCalled();

    h.state.release();
    await settle();
    await expect(api.createArcadeRoom(SEAT, {})).resolves.toBe("K7M2");
    expect(h.state.loads).toBe(1);
  });
});
