import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Lớp kết nối phòng chơi chung Arcade (ADR 0020): đổi lỗi Colyseus thành lý do giao diện, vào phòng
 * party bằng mã → `wrong-game`, state phòng ghi vào store (parse `snapshot` một lần mỗi version),
 * tin `cursor` vào cursorBus, mất phòng ngoài ý muốn → tín hiệu `lost`, rời phòng → về chơi một mình.
 * Colyseus được giả lập; `sessionStorage` là bản giả trong bộ nhớ.
 */

const { createMock, joinByIdMock, reconnectMock } = vi.hoisted(() => ({
  createMock: vi.fn(),
  joinByIdMock: vi.fn(),
  reconnectMock: vi.fn(),
}));

vi.mock("@colyseus/sdk", () => ({
  Client: class {
    create = createMock;
    joinById = joinByIdMock;
    reconnect = reconnectMock;
  },
  CloseCode: { CONSENTED: 4000, FAILED_TO_RECONNECT: 4003 },
}));

const SEAT = { gameId: "chalk-detective", name: "Lan", character: "bo" as const };
const TOKEN_KEY = "brain-rizz:arcade:reconnect";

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

type Listener = (...args: unknown[]) => void;

function fakeRoom(roomId: string, name = "arcade") {
  const state: Listener[] = [];
  const leave: Listener[] = [];
  const drop: Listener[] = [];
  const reconnect: Listener[] = [];
  const messages = new Map<string, Listener[]>();
  return {
    roomId,
    name,
    sessionId: `s-${roomId}`,
    reconnectionToken: `token-${roomId}`,
    send: vi.fn(),
    leave: vi.fn((_consented?: boolean) => new Promise<number>(() => {})),
    connection: { isOpen: true, close: vi.fn((_code?: number) => {}) },
    reconnection: { enabled: true, isReconnecting: false },
    onMessage: vi.fn((type: string, cb: Listener) => {
      messages.set(type, [...(messages.get(type) ?? []), cb]);
    }),
    onStateChange: vi.fn((cb: Listener) => state.push(cb)),
    onDrop: vi.fn((cb: Listener) => drop.push(cb)),
    onReconnect: vi.fn((cb: Listener) => reconnect.push(cb)),
    onLeave: vi.fn((cb: Listener) => leave.push(cb)),
    onError: vi.fn(),
    emitState(view: Record<string, unknown>) {
      for (const cb of state) cb({ toJSON: () => view });
    },
    emitMessage(type: string, payload: unknown) {
      for (const cb of messages.get(type) ?? []) cb(payload);
    },
    emitDrop() {
      for (const cb of drop) cb(1006);
    },
    emitReconnect() {
      for (const cb of reconnect) cb();
    },
    emitLeave(code: number) {
      for (const cb of [...leave]) cb(code);
    },
  };
}

const view = (version: number, snapshot: unknown) => ({
  gameId: "chalk-detective",
  phase: "playing",
  hostId: "s-K7M2",
  version,
  snapshot: JSON.stringify(snapshot),
  players: { "s-K7M2": { name: "Lan", character: "bo", color: 2, connected: true } },
});

async function load() {
  vi.resetModules();
  const connection = await import("./room-connection");
  const store = await import("./room-store");
  const { cursorBus } = await import("./cursor-bus");
  return { ...connection, ...store, cursorBus };
}

describe("lớp kết nối phòng Arcade", () => {
  let storage: Storage;
  beforeAll(() => {
    vi.stubEnv("VITE_SERVER_URL", "http://server.test");
  });
  afterAll(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });
  beforeEach(() => {
    createMock.mockReset();
    joinByIdMock.mockReset();
    reconnectMock.mockReset();
    storage = memoryStorage();
    vi.stubGlobal("sessionStorage", storage);
  });

  it("đổi lỗi Colyseus thành lý do giao diện", async () => {
    const { joinFailure, ArcadeJoinError } = await load();
    const err = (message: string, code?: unknown) => Object.assign(new Error(message), { code });
    expect(joinFailure(err("arcade:wrong-game", 4217), "join")).toBe("wrong-game");
    expect(joinFailure(err("arcade:unknown-game", 4217), "create")).toBe("create-failed");
    expect(joinFailure(err("arcade:invalid-params", 4217), "create")).toBe("create-failed");
    expect(joinFailure(err("room is locked", 522), "join")).toBe("full");
    expect(joinFailure(err('room "ZZZZ" not found', 522), "join")).toBe("not-found");
    expect(joinFailure(err("whatever", 522), "join")).toBe("not-found");
    expect(joinFailure(err("connect ECONNREFUSED", "ECONNREFUSED"), "join")).toBe("network");
    expect(joinFailure(new TypeError("Failed to fetch"), "create")).toBe("network");
    expect(joinFailure(err("seat reservation expired", 4212), "join")).toBe("join-failed");
    expect(joinFailure(err("boom", 4212), "create")).toBe("create-failed");
    expect(joinFailure(new ArcadeJoinError("cancelled"), "join")).toBe("cancelled");
  });

  it("tạo phòng: online, lưu token, state + snapshot vào store", async () => {
    const m = await load();
    const room = fakeRoom("K7M2");
    createMock.mockResolvedValue(room);
    await expect(m.createRoom(SEAT, { caseId: "c01" })).resolves.toBe("K7M2");
    expect(createMock).toHaveBeenCalledWith("arcade", {
      gameId: "chalk-detective",
      name: "Lan",
      character: "bo",
      params: { caseId: "c01" },
    });
    expect(JSON.parse(storage.getItem(TOKEN_KEY) ?? "null")).toEqual({
      code: "K7M2",
      token: "token-K7M2",
    });

    room.emitState(view(1, { caseId: "c01", startedAt: 5 }));
    const first = m.useArcadeRoom.getState();
    expect(first).toMatchObject({
      status: "online",
      code: "K7M2",
      sessionId: "s-K7M2",
      version: 1,
    });
    expect(first.game).toEqual({ caseId: "c01", startedAt: 5 });
    expect(m.selectIsHost(first)).toBe(true);

    // Cùng version: giữ nguyên object ván (không parse lại, không render lại bàn).
    room.emitState(view(1, { caseId: "c01", startedAt: 5 }));
    expect(m.useArcadeRoom.getState().game).toBe(first.game);
  });

  it("lệnh gửi lên đánh dấu đang chờ; state mới hoặc lỗi thì hết chờ", async () => {
    const m = await load();
    const room = fakeRoom("K7M2");
    createMock.mockResolvedValue(room);
    await m.createRoom(SEAT, { caseId: "c01" });
    room.emitState(view(1, {}));

    m.sendAction({ type: "reset" });
    expect(room.send).toHaveBeenCalledWith("action", { action: { type: "reset" } });
    expect(m.useArcadeRoom.getState().pending).toBe(true);
    room.emitState(view(2, {}));
    expect(m.useArcadeRoom.getState().pending).toBe(false);

    const signals: unknown[] = [];
    m.onArcadeSignal((s) => signals.push(s));
    m.sendAction({ type: "accuse", piece: "bo" });
    room.emitMessage("error", { code: "rejected", source: "action", reason: "not-ready" });
    expect(m.useArcadeRoom.getState().pending).toBe(false);
    expect(signals).toEqual([
      { type: "error", error: { code: "rejected", source: "action", reason: "not-ready" } },
    ]);
  });

  it("con trỏ: kẹp toạ độ khi gửi; tin của người khác vào cursorBus, của mình thì bỏ", async () => {
    const m = await load();
    const room = fakeRoom("K7M2");
    createMock.mockResolvedValue(room);
    await m.createRoom(SEAT, { caseId: "c01" });

    m.sendCursor(1.23456, -999, "board");
    expect(room.send).toHaveBeenCalledWith("cursor", { x: 1.235, y: -64, surface: "board" });
    m.sendCursor(Number.NaN, 1, "board");
    expect(room.send).toHaveBeenCalledTimes(1);

    room.emitMessage("cursor", { id: "s-K7M2", x: 1, y: 1, surface: "board" });
    room.emitMessage("cursor", { id: "other", x: 2, y: 3, surface: "tray" });
    expect(m.cursorBus.ids()).toEqual(["other"]);
    room.emitMessage("cursor-hide", { id: "other" });
    expect(m.cursorBus.ids()).toEqual([]);
  });

  it("đo lệch giờ: vào phòng gửi 5 ping, pong cập nhật clockOffset; nối lại thì đo lại", async () => {
    const t0 = 1_000_000;
    vi.useFakeTimers({ now: t0 });
    try {
      const m = await load();
      const room = fakeRoom("K7M2");
      createMock.mockResolvedValue(room);
      await m.createRoom(SEAT, { caseId: "c01" });
      const pings = () => room.send.mock.calls.filter(([type]) => type === "ping");
      vi.advanceTimersByTime(700);
      expect(pings()).toHaveLength(5);
      expect(pings()[0]?.[1]).toEqual({ clientTime: expect.any(Number) });

      // RTT 100 ms, server nhanh hơn máy này 5 giây.
      vi.setSystemTime(t0 + 100);
      room.emitMessage("pong", { clientTime: t0, serverTime: t0 + 50 + 5_000 });
      expect(m.useArcadeRoom.getState().clockOffset).toBe(5_000);
      // Tin hỏng thì bỏ, giữ độ lệch cũ.
      room.emitMessage("pong", { clientTime: "x", serverTime: 1 });
      expect(m.useArcadeRoom.getState().clockOffset).toBe(5_000);

      room.emitDrop();
      room.emitReconnect();
      vi.advanceTimersByTime(700);
      expect(pings()).toHaveLength(10);
    } finally {
      vi.useRealTimers();
    }
  });

  it("đo lệch giờ: rời / đổi phòng giữa chừng thì ping hẹn giờ của phòng cũ không gửi, pong cũ bị bỏ", async () => {
    vi.useFakeTimers();
    try {
      const m = await load();
      const a = fakeRoom("K7M2");
      createMock.mockResolvedValue(a);
      await m.createRoom(SEAT, { caseId: "c01" });
      const pings = (r: ReturnType<typeof fakeRoom>) =>
        r.send.mock.calls.filter(([type]) => type === "ping");
      vi.advanceTimersByTime(150);
      expect(pings(a)).toHaveLength(2);

      m.leaveRoom();
      vi.advanceTimersByTime(1_000);
      expect(pings(a)).toHaveLength(2);

      const b = fakeRoom("ABCD");
      joinByIdMock.mockResolvedValue(b);
      await m.joinRoom("ABCD", SEAT);
      // Pong muộn của phòng cũ không được đổi độ lệch của phòng mới.
      a.emitMessage("pong", { clientTime: Date.now() - 10, serverTime: Date.now() + 60_000 });
      expect(m.useArcadeRoom.getState().clockOffset).toBe(0);
      vi.advanceTimersByTime(1_000);
      expect(pings(b)).toHaveLength(5);
      expect(pings(a)).toHaveLength(2);
    } finally {
      vi.useRealTimers();
    }
  });

  it("đo lệch giờ: kết nối đang đóng thì bỏ ping (không dồn vào hàng chờ của SDK)", async () => {
    vi.useFakeTimers();
    try {
      const m = await load();
      const room = fakeRoom("K7M2");
      createMock.mockResolvedValue(room);
      await m.createRoom(SEAT, { caseId: "c01" });
      room.connection.isOpen = false;
      vi.advanceTimersByTime(1_000);
      expect(room.send.mock.calls.filter(([type]) => type === "ping")).toEqual([]);
    } finally {
      vi.useRealTimers();
    }
  });

  it("đo lệch giờ: tab hiện lại thì đo lại 3 lần khi đang ở phòng; ẩn tab / chưa vào phòng thì không", async () => {
    const doc = Object.assign(new EventTarget(), {
      visibilityState: "visible" as DocumentVisibilityState,
    });
    vi.stubGlobal("document", doc);
    vi.useFakeTimers();
    try {
      const m = await load();
      const show = (state: DocumentVisibilityState) => {
        doc.visibilityState = state;
        doc.dispatchEvent(new Event("visibilitychange"));
        vi.advanceTimersByTime(1_000);
      };
      show("visible"); // Chưa vào phòng: không có gì để gửi (không lỗi).

      const room = fakeRoom("K7M2");
      createMock.mockResolvedValue(room);
      await m.createRoom(SEAT, { caseId: "c01" });
      const pings = () => room.send.mock.calls.filter(([type]) => type === "ping");
      vi.advanceTimersByTime(1_000);
      expect(pings()).toHaveLength(5);

      show("hidden");
      expect(pings()).toHaveLength(5);
      show("visible");
      expect(pings()).toHaveLength(8);

      m.leaveRoom();
      show("visible");
      expect(pings()).toHaveLength(8);
    } finally {
      vi.useRealTimers();
      vi.stubGlobal("document", undefined);
    }
  });

  it("mã của phòng party → wrong-game, rời phòng đó ngay", async () => {
    const m = await load();
    const party = fakeRoom("ABCD", "party");
    joinByIdMock.mockResolvedValue(party);
    await expect(m.joinRoom("ABCD", SEAT)).rejects.toMatchObject({ reason: "wrong-game" });
    expect(party.connection.close).toHaveBeenCalledWith(4000);
    expect(m.useArcadeRoom.getState().status).toBe("idle");
  });

  it("mã không có phòng → not-found, về chơi một mình", async () => {
    const m = await load();
    joinByIdMock.mockRejectedValue(Object.assign(new Error("not found"), { code: 522 }));
    await expect(m.joinRoom("ZZZZ", SEAT)).rejects.toMatchObject({ reason: "not-found" });
    expect(m.useArcadeRoom.getState()).toMatchObject({ status: "idle", code: null });
  });

  it("rớt mạng → reconnecting; nối lại → online; mất phòng → tín hiệu lost, xoá token", async () => {
    const m = await load();
    const room = fakeRoom("K7M2");
    createMock.mockResolvedValue(room);
    await m.createRoom(SEAT, { caseId: "c01" });
    m.cursorBus.update("other", 1, 1, "board");

    room.emitDrop();
    expect(m.useArcadeRoom.getState().status).toBe("reconnecting");
    expect(m.cursorBus.ids()).toEqual([]);
    room.emitReconnect();
    expect(m.useArcadeRoom.getState().status).toBe("online");

    const signals: unknown[] = [];
    m.onArcadeSignal((s) => signals.push(s));
    room.emitLeave(4003);
    expect(signals).toEqual([{ type: "lost", code: "K7M2" }]);
    expect(m.useArcadeRoom.getState().status).toBe("idle");
    expect(storage.getItem(TOKEN_KEY)).toBeNull();
  });

  it("tự rời: không phát lost, gửi LEAVE rồi đóng CONSENTED", async () => {
    const m = await load();
    const room = fakeRoom("K7M2");
    createMock.mockResolvedValue(room);
    await m.createRoom(SEAT, { caseId: "c01" });
    const signals: unknown[] = [];
    m.onArcadeSignal((s) => signals.push(s));

    m.leaveRoom();
    expect(room.leave).toHaveBeenCalledWith(true);
    expect(room.connection.close).toHaveBeenCalledWith(4000);
    room.emitLeave(4000);
    expect(signals).toEqual([]);
    expect(m.useArcadeRoom.getState().status).toBe("idle");
    expect(storage.getItem(TOKEN_KEY)).toBeNull();
  });

  it("tải lại trang: nối lại đúng ghế bằng token của đúng mã phòng", async () => {
    const m = await load();
    storage.setItem(TOKEN_KEY, JSON.stringify({ code: "K7M2", token: "token-K7M2" }));
    expect(await m.resumeRoom("ABCD")).toBe(false);
    expect(reconnectMock).not.toHaveBeenCalled();

    reconnectMock.mockResolvedValue(fakeRoom("K7M2"));
    expect(await m.resumeRoom("K7M2")).toBe(true);
    expect(reconnectMock).toHaveBeenCalledWith("token-K7M2");
    expect(m.useArcadeRoom.getState()).toMatchObject({ status: "online", code: "K7M2" });
  });

  it("nối lại thất bại → bỏ token, nơi gọi vào phòng như người mới", async () => {
    const m = await load();
    storage.setItem(TOKEN_KEY, JSON.stringify({ code: "K7M2", token: "old" }));
    reconnectMock.mockRejectedValue(new Error("expired"));
    expect(await m.resumeRoom("K7M2")).toBe(false);
    expect(storage.getItem(TOKEN_KEY)).toBeNull();
    expect(m.useArcadeRoom.getState().status).toBe("idle");
  });

  it("rời giữa lúc đang vào: lượt cũ bị huỷ, phòng vào muộn bị rời ngay", async () => {
    const m = await load();
    const late = fakeRoom("K7M2");
    let resolve: (r: unknown) => void = () => {};
    joinByIdMock.mockReturnValue(new Promise((r) => (resolve = r)));
    const joining = m.joinRoom("K7M2", SEAT);
    await Promise.resolve();
    m.leaveRoom();
    resolve(late);
    await expect(joining).rejects.toMatchObject({ reason: "cancelled" });
    expect(late.connection.close).toHaveBeenCalledWith(4000);
    expect(m.useArcadeRoom.getState().status).toBe("idle");
  });
});
