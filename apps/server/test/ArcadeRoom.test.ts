import {
  ARCADE_JOIN_ERRORS,
  ARCADE_ROOM_NAME,
  ArcadeClientMessage,
  type ArcadeCursorHidePayload,
  type ArcadeCursorPayload,
  type ArcadeErrorPayload,
  type ArcadeEventPayload,
  type ArcadeJoinOptions,
  type ArcadePlayerView,
  type ArcadePongPayload,
  ArcadeServerMessage,
  type ArcadeStateView,
  type CaseDef,
  type Cell,
  CHALK_DETECTIVE_CASES,
  type ChalkDetectiveCoopAction,
  type ChalkDetectiveCoopState,
  CURSOR_MAX_PER_SECOND,
  parseSnapshot,
} from "@brain-rizz/arcade";
import { isValidRoomCode, ROOM_NAME } from "@brain-rizz/shared";
import { matchMaker } from "colyseus";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { ARCADE_ACTION_MAX_PER_SECOND, type ArcadeRoom } from "../src/rooms/ArcadeRoom";
import { CursorLimiter } from "../src/rooms/CursorLimiter";
import { MemoryResultStore, NoopResultStore, setResultStore } from "../src/store/ResultStore";
import { bootOnFreePort, freezeNow, settle, type TestServer, until } from "./helpers";

/** Phòng chơi chung Arcade (ADR 0020, CR-029) với mô-đun Phá Án. */

let colyseus: TestServer;

const GAME = "chalk-detective";
// Vụ 1 (4×4): bo, mochi, cam + tang vật; thủ phạm cam.
const CASE_01 = CHALK_DETECTIVE_CASES[0] as CaseDef;

const TOKEN_A = "jwt-cua-an";
const TOKEN_A2 = "jwt-cua-an-the-thu-hai";
const TOKEN_B = "jwt-cua-binh";
const USER_A = "00000000-0000-0000-0000-00000000000a";
const USER_B = "00000000-0000-0000-0000-00000000000b";

async function createRoom(params?: unknown): Promise<ArcadeRoom> {
  const opts = params === undefined ? { gameId: GAME } : { gameId: GAME, params };
  return (await colyseus.createRoom(ARCADE_ROOM_NAME, opts)) as ArcadeRoom;
}

async function join(room: ArcadeRoom, name: string, opts: Partial<ArcadeJoinOptions> = {}) {
  const client = await colyseus.sdk.joinById(room.roomId, { gameId: GAME, name, ...opts });
  // Gắn handler rỗng cho mọi tin server → client trước khi chờ state (SDK không cảnh báo).
  for (const type of Object.values(ArcadeServerMessage)) client.onMessage(type, () => {});
  await client.waitForInitialState();
  return client;
}
type TestClient = Awaited<ReturnType<typeof join>>;

/** Ghi lại mọi tin `type` client nhận được từ lúc gọi. */
function collect<T>(client: TestClient, type: string): T[] {
  const out: T[] = [];
  client.onMessage(type, (msg: T) => {
    out.push(msg);
  });
  return out;
}

function game(room: ArcadeRoom) {
  const s = parseSnapshot<ChalkDetectiveCoopState>(room.state.snapshot);
  if (!s) throw new Error("Chưa mở ván");
  return s;
}

function act(client: TestClient, action: ChalkDetectiveCoopAction | unknown) {
  client.send(ArcadeClientMessage.Action, { action });
}

/** Gửi lần lượt từng hành động, chờ mỗi cái đổi `version`. */
async function play(room: ArcadeRoom, client: TestClient, actions: ChalkDetectiveCoopAction[]) {
  for (const action of actions) {
    const v = room.state.version;
    act(client, action);
    await until(() => room.state.version > v);
  }
}

function solution(def: CaseDef): ChalkDetectiveCoopAction[] {
  return def.pieces.map((p) => ({ type: "place", piece: p.id, cell: def.solution[p.id] as Cell }));
}

const player = (room: ArcadeRoom, c: TestClient) => {
  const p = room.state.players.get(c.sessionId);
  if (!p) throw new Error("Không thấy người chơi");
  return p;
};

describe("ArcadeRoom", () => {
  beforeAll(async () => {
    colyseus = await bootOnFreePort();
  });
  afterAll(async () => {
    setResultStore(new NoopResultStore());
    await colyseus.shutdown();
  });
  beforeEach(async () => {
    setResultStore(new NoopResultStore());
    await colyseus.cleanup();
  });

  describe("phòng và người chơi", () => {
    it("state khớp ArcadeStateView / ArcadePlayerView (bất biến 5), mã 4 ký tự, không lộ token/userId", async () => {
      setResultStore(new MemoryResultStore(new Map([[TOKEN_A, USER_A]])));
      const room = await createRoom({ caseId: "case-01" });
      const a = await join(room, "An", { accessToken: TOKEN_A, character: "mochi" });

      const ROOM_KEYS = {
        gameId: true,
        phase: true,
        hostId: true,
        players: true,
        snapshot: true,
        version: true,
      } satisfies Record<keyof ArcadeStateView, true>;
      const PLAYER_KEYS = {
        name: true,
        character: true,
        color: true,
        connected: true,
      } satisfies Record<keyof ArcadePlayerView, true>;
      const json = room.state.toJSON() as Record<string, unknown>;
      expect(Object.keys(json).sort()).toEqual(Object.keys(ROOM_KEYS).sort());
      const p = (json.players as Record<string, Record<string, unknown>>)[a.sessionId];
      expect(Object.keys(p ?? {}).sort()).toEqual(Object.keys(PLAYER_KEYS).sort());
      expect(p).toEqual({ name: "An", character: "mochi", color: 0, connected: true });

      expect(isValidRoomCode(room.roomId)).toBe(true);
      expect(a.roomId).toBe(room.roomId);
      expect(room.state.gameId).toBe(GAME);
      expect(room.state.hostId).toBe(a.sessionId);
      // Tạo kèm tham số → mở ván ngay.
      expect(room.state.phase).toBe("playing");
      expect(room.state.version).toBe(1);
      expect(game(room)).toMatchObject({ caseId: "case-01", placement: {}, solvedAt: null });
      // Client nhận đúng snapshot.
      await until(() => a.state.snapshot === room.state.snapshot);

      await settle();
      const text = JSON.stringify(room.state.toJSON());
      for (const secret of [TOKEN_A, USER_A]) expect(text).not.toContain(secret);
    });

    it("tạo phòng: game không chơi chung được / tham số sai thì không tạo; không tham số thì chờ ở lobby", async () => {
      await expect(
        colyseus.createRoom(ARCADE_ROOM_NAME, { gameId: "khong-co-game" }),
      ).rejects.toThrow(ARCADE_JOIN_ERRORS.unknownGame);
      await expect(colyseus.createRoom(ARCADE_ROOM_NAME, {})).rejects.toThrow(
        ARCADE_JOIN_ERRORS.unknownGame,
      );
      await expect(createRoom({ caseId: "case-99" })).rejects.toThrow(
        ARCADE_JOIN_ERRORS.invalidParams,
      );

      const room = await createRoom();
      expect(room.state.phase).toBe("lobby");
      expect(room.state.snapshot).toBe("");
      expect(room.state.version).toBe(0);
      expect(room.maxClients).toBe(4);
    });

    it("vào phòng: sai game, thiếu tên hoặc nhân vật lạ bị từ chối; thú khoá chưa mở → khoi", async () => {
      const room = await createRoom({ caseId: "case-01" });
      // Vào trước một người hợp lệ để phòng không tự huỷ khi lượt vào sai bị từ chối.
      const a = await join(room, "An");
      await expect(
        colyseus.sdk.joinById(room.roomId, { gameId: "other-game", name: "Lạc" }),
      ).rejects.toBeDefined();
      await expect(colyseus.sdk.joinById(room.roomId, { gameId: GAME })).rejects.toBeDefined();
      await expect(
        colyseus.sdk.joinById(room.roomId, { gameId: GAME, name: "B", character: "rong" }),
      ).rejects.toBeDefined();
      expect(room.state.players.size).toBe(1);

      // Thú khoá (bạn đồng hành) không có phiên hợp lệ → khoi; nhân vật cũ giữ nguyên.
      const b = await join(room, "Bình", { character: "pin" });
      expect(player(room, b).character).toBe("khoi");
      expect(player(room, a).character).toBe("khoi");
    });

    it("màu theo thứ tự vào (ghế trống nhỏ nhất); chủ phòng rời → người vào sớm nhất làm chủ", async () => {
      const room = await createRoom({ caseId: "case-01" });
      const a = await join(room, "An");
      const b = await join(room, "Bình");
      const c = await join(room, "Chi");
      expect([a, b, c].map((x) => player(room, x).color)).toEqual([0, 1, 2]);
      expect(room.state.hostId).toBe(a.sessionId);

      await b.leave();
      await until(() => !room.state.players.has(b.sessionId));
      const d = await join(room, "Dũng");
      expect(player(room, d).color).toBe(1);

      await a.leave();
      await until(() => !room.state.players.has(a.sessionId));
      // Chi vào trước Dũng.
      expect(room.state.hostId).toBe(c.sessionId);
      // Người vào sau vẫn vào được giữa ván.
      expect(room.state.phase).toBe("playing");
    });

    it("rớt mạng: giữ chỗ (connected = false, ẩn con trỏ), nối lại giữ màu và quyền chủ phòng", async () => {
      const room = await createRoom({ caseId: "case-01" });
      const a = await join(room, "An");
      const b = await join(room, "Bình");
      const hides = collect<ArcadeCursorHidePayload>(b, ArcadeServerMessage.CursorHide);

      const token = a.reconnectionToken;
      a.reconnection.enabled = false;
      await a.leave(false);
      await until(() => player(room, a).connected === false);
      await until(() => hides.length === 1);
      expect(hides[0]).toEqual({ id: a.sessionId });
      expect(room.state.hostId).toBe(a.sessionId);

      const back = await colyseus.sdk.reconnect(token);
      for (const type of Object.values(ArcadeServerMessage)) back.onMessage(type, () => {});
      await until(() => player(room, a).connected === true);
      expect(back.sessionId).toBe(a.sessionId);
      expect(player(room, a).color).toBe(0);
      expect(room.state.hostId).toBe(a.sessionId);
    });
  });

  describe("mở ván và hành động", () => {
    it("start: chỉ chủ phòng, tham số kiểm bằng mô-đun, mở ván ở mọi pha và báo cả phòng", async () => {
      const room = await createRoom();
      const a = await join(room, "An");
      const b = await join(room, "Bình");
      const errorsA = collect<ArcadeErrorPayload>(a, ArcadeServerMessage.Error);
      const errorsB = collect<ArcadeErrorPayload>(b, ArcadeServerMessage.Error);
      const eventsB = collect<ArcadeEventPayload>(b, ArcadeServerMessage.Event);

      // Chưa mở ván: không hành động được.
      act(a, { type: "reset" });
      b.send(ArcadeClientMessage.Start, { params: { caseId: "case-02" } });
      a.send(ArcadeClientMessage.Start, { params: { caseId: "case-99" } });
      a.send(ArcadeClientMessage.Start, "case-02");
      await until(() => errorsA.length === 3 && errorsB.length === 1);
      expect(errorsA).toEqual([
        { code: "bad-phase", source: "action" },
        { code: "invalid", source: "start" },
        { code: "invalid", source: "start" },
      ]);
      expect(errorsB).toEqual([{ code: "not-host", source: "start" }]);
      expect(room.state.phase).toBe("lobby");
      expect(room.state.version).toBe(0);

      a.send(ArcadeClientMessage.Start, { params: { caseId: "case-02" } });
      await until(() => room.state.phase === "playing");
      expect(game(room).caseId).toBe("case-02");
      expect(room.state.version).toBe(1);
      await until(() => eventsB.length === 1);
      expect(eventsB[0]).toEqual({ kind: "start", actor: a.sessionId });

      // Đổi ván giữa chừng: ván mới trống.
      await play(room, b, [{ type: "mark", cell: [0, 1] }]);
      a.send(ArcadeClientMessage.Start, { params: { caseId: "case-01" } });
      await until(() => game(room).caseId === "case-01");
      expect(game(room).marks).toEqual([]);
      expect(room.state.version).toBe(3);
    });

    it("action: validate, áp dụng mô-đun, lỗi chỉ gửi người gửi, không đổi gì thì không tăng version", async () => {
      const room = await createRoom({ caseId: "case-01" });
      const a = await join(room, "An");
      const b = await join(room, "Bình");
      const errorsA = collect<ArcadeErrorPayload>(a, ArcadeServerMessage.Error);
      const errorsB = collect<ArcadeErrorPayload>(b, ArcadeServerMessage.Error);

      await play(room, a, [{ type: "place", piece: "bo", cell: [1, 2] }]);
      expect(game(room).placement).toEqual({ bo: [1, 2] });
      expect(room.state.version).toBe(2);
      await until(() => b.state.version === 2);
      expect(parseSnapshot<ChalkDetectiveCoopState>(b.state.snapshot)?.placement).toEqual({
        bo: [1, 2],
      });

      // Sai schema của giao thức / của mô-đun, và mô-đun từ chối.
      b.send(ArcadeClientMessage.Action, "place");
      act(b, { type: "fly" });
      act(b, { type: "place", piece: "bo", cell: [99, 0] });
      act(b, { type: "place", piece: "khoi", cell: [0, 1] });
      act(b, { type: "accuse", piece: "cam" });
      await until(() => errorsB.length === 5);
      expect(errorsB).toEqual([
        { code: "invalid", source: "action" },
        { code: "invalid", source: "action" },
        { code: "invalid", source: "action" },
        { code: "rejected", source: "action", reason: "unknown-piece" },
        { code: "rejected", source: "action", reason: "not-ready" },
      ]);

      // Không đổi gì (cất quân đang ở khay, đặt lại đúng chỗ): không tăng version.
      act(a, { type: "remove", piece: "cam" });
      act(a, { type: "place", piece: "bo", cell: [1, 2] });
      await settle(100);
      expect(room.state.version).toBe(2);
      expect(errorsA).toEqual([]);

      // Hai người cùng thao tác: đổi chỗ như bản một người.
      await play(room, b, [{ type: "place", piece: "mochi", cell: [0, 3] }]);
      await play(room, a, [{ type: "place", piece: "bo", cell: [0, 3] }]);
      expect(game(room).placement).toEqual({ bo: [0, 3], mochi: [1, 2] });
    });

    it(`giới hạn ${ARCADE_ACTION_MAX_PER_SECOND} tin start/action mỗi giây mỗi người, dư thì bỏ lặng lẽ`, async () => {
      const room = await createRoom({ caseId: "case-01" });
      const a = await join(room, "An");
      const b = await join(room, "Bình");
      const errorsA = collect<ArcadeErrorPayload>(a, ArcadeServerMessage.Error);
      const clock = freezeNow();
      try {
        clock.set(clock.get() + 10_000);
        const before = room.state.version;
        // Đặt rồi cất xen kẽ: mỗi tin đều đổi state nếu được nhận.
        for (let i = 0; i < ARCADE_ACTION_MAX_PER_SECOND + 6; i++) {
          act(
            a,
            i % 2 === 0
              ? { type: "place", piece: "bo", cell: [1, 2] }
              : { type: "remove", piece: "bo" },
          );
        }
        await until(() => room.state.version === before + ARCADE_ACTION_MAX_PER_SECOND);
        await settle(100);
        expect(room.state.version).toBe(before + ARCADE_ACTION_MAX_PER_SECOND);
        expect(errorsA).toEqual([]);

        // Người khác không bị ảnh hưởng; một giây sau người spam lại gửi được.
        await play(room, b, [{ type: "place", piece: "mochi", cell: [0, 3] }]);
        clock.set(clock.get() + 1_000);
        await play(room, a, [{ type: "place", piece: "bo", cell: [1, 2] }]);
        expect(game(room).placement.bo).toEqual([1, 2]);
      } finally {
        clock.restore();
      }
    });

    it("phá xong: buộc tội sai báo cả phòng; đúng → done, ghi thống kê một lần mỗi tài khoản; sau đó khoá", async () => {
      const store = new MemoryResultStore(
        new Map([
          [TOKEN_A, USER_A],
          [TOKEN_A2, USER_A],
          [TOKEN_B, USER_B],
        ]),
      );
      setResultStore(store);
      const room = await createRoom();
      const a = await join(room, "An", { accessToken: TOKEN_A });
      const b = await join(room, "Bình", { accessToken: TOKEN_B });
      // Cùng tài khoản với An, mở thẻ thứ hai: chỉ ghi một lần.
      await join(room, "An 2", { accessToken: TOKEN_A2 });
      // Khách (token sai): không ghi.
      await join(room, "Dũng", { accessToken: "token-sai" });
      const eventsA = collect<ArcadeEventPayload>(a, ArcadeServerMessage.Event);
      const errorsB = collect<ArcadeErrorPayload>(b, ArcadeServerMessage.Error);

      const clock = freezeNow();
      try {
        const t0 = clock.get() + 10_000;
        clock.set(t0);
        a.send(ArcadeClientMessage.Start, { params: { caseId: "case-01" } });
        await until(() => room.state.phase === "playing");
        expect(game(room).startedAt).toBe(t0);

        await play(room, b, solution(CASE_01));
        act(b, { type: "accuse", piece: "mochi" });
        await until(() => eventsA.length === 2);
        expect(eventsA[1]).toEqual({
          kind: "accuse-wrong",
          actor: b.sessionId,
          data: { piece: "mochi" },
        });
        expect(room.state.phase).toBe("playing");

        clock.set(t0 + 83_000);
        act(a, { type: "accuse", piece: "cam" });
        await until(() => room.state.phase === "done");
        expect(game(room)).toMatchObject({ solvedAt: t0 + 83_000, solvedBy: a.sessionId });
        await until(() => eventsA.length === 3);
        expect(eventsA[2]).toEqual({ kind: "solved", actor: a.sessionId, data: { piece: "cam" } });

        await until(() => store.arcadeResults.length === 2);
        await settle(100);
        const rows = [...store.arcadeResults].sort((x, y) => x.userId.localeCompare(y.userId));
        expect(rows).toEqual([
          { userId: USER_A, gameId: GAME, levelId: "case-01", timeMs: 83_000, coop: true },
          { userId: USER_B, gameId: GAME, levelId: "case-01", timeMs: 83_000, coop: true },
        ]);

        // Đã xong: không hành động được nữa, không ghi thêm.
        act(b, { type: "reset" });
        await until(() => errorsB.length === 1);
        expect(errorsB[0]).toEqual({ code: "bad-phase", source: "action" });
        expect(store.arcadeCalls).toBe(2);

        // Chủ phòng mở ván mới từ `done`; phá xong lần nữa thì ghi tiếp.
        a.send(ArcadeClientMessage.Start, { params: { caseId: "case-01" } });
        await until(() => room.state.phase === "playing");
        await play(room, a, solution(CASE_01));
        clock.set(t0 + 200_000);
        act(a, { type: "accuse", piece: "cam" });
        await until(() => store.arcadeResults.length === 4);
        expect(store.arcadeResults.slice(2).map((r) => r.timeMs)).toEqual([117_000, 117_000]);
      } finally {
        clock.restore();
      }
    });

    it("mở phòng rồi phá một mình: vẫn ghi lần phá nhưng không tính chơi chung", async () => {
      const store = new MemoryResultStore(new Map([[TOKEN_A, USER_A]]));
      setResultStore(store);
      const room = await createRoom({ caseId: "case-01" });
      const a = await join(room, "An", { accessToken: TOKEN_A });
      await play(room, a, solution(CASE_01));
      act(a, { type: "accuse", piece: "cam" });
      await until(() => store.arcadeResults.length === 1);
      expect(store.arcadeResults[0]).toMatchObject({
        userId: USER_A,
        levelId: "case-01",
        coop: false,
      });
    });
  });

  describe("con trỏ trực tiếp", () => {
    it("chuyển cho người khác kèm id, không gửi lại người gửi, không vào state; sai schema thì bỏ", async () => {
      const room = await createRoom({ caseId: "case-01" });
      const a = await join(room, "An");
      const b = await join(room, "Bình");
      const c = await join(room, "Chi");
      const toA = collect<ArcadeCursorPayload>(a, ArcadeServerMessage.Cursor);
      const toB = collect<ArcadeCursorPayload>(b, ArcadeServerMessage.Cursor);
      const toC = collect<ArcadeCursorPayload>(c, ArcadeServerMessage.Cursor);
      const errorsA = collect<ArcadeErrorPayload>(a, ArcadeServerMessage.Error);
      const version = room.state.version;

      a.send(ArcadeClientMessage.Cursor, { x: 999, y: 0, surface: "board" });
      a.send(ArcadeClientMessage.Cursor, { x: 1, y: 1, surface: "Board!" });
      a.send(ArcadeClientMessage.Cursor, { x: "1", y: 1, surface: "board" });
      a.send(ArcadeClientMessage.Cursor, { x: 1.5, y: -0.25, surface: "board", name: "giả" });
      await until(() => toB.length === 1 && toC.length === 1);
      const want = { id: a.sessionId, x: 1.5, y: -0.25, surface: "board" };
      expect(toB).toEqual([want]);
      expect(toC).toEqual([want]);

      b.send(ArcadeClientMessage.Cursor, { x: 2, y: 0.5, surface: "tray" });
      await until(() => toA.length === 1 && toC.length === 2);
      expect(toA).toEqual([{ id: b.sessionId, x: 2, y: 0.5, surface: "tray" }]);
      await settle();
      // Người gửi không nhận lại con trỏ của mình; con trỏ không đụng state, không báo lỗi.
      expect(toB).toHaveLength(1);
      expect(room.state.version).toBe(version);
      expect(errorsA).toEqual([]);
    });

    it(`giới hạn ${CURSOR_MAX_PER_SECOND} tin/giây/người, dư thì bỏ`, async () => {
      const room = await createRoom({ caseId: "case-01" });
      const a = await join(room, "An");
      const b = await join(room, "Bình");
      const toB = collect<ArcadeCursorPayload>(b, ArcadeServerMessage.Cursor);
      const clock = freezeNow();
      try {
        clock.set(clock.get() + 10_000);
        for (let i = 0; i < CURSOR_MAX_PER_SECOND + 10; i++) {
          a.send(ArcadeClientMessage.Cursor, { x: i / 10, y: 0, surface: "board" });
        }
        await until(() => toB.length === CURSOR_MAX_PER_SECOND);
        await settle(100);
        expect(toB).toHaveLength(CURSOR_MAX_PER_SECOND);
        expect(toB.at(-1)?.x).toBe((CURSOR_MAX_PER_SECOND - 1) / 10);

        // Một giây sau: được gửi tiếp.
        clock.set(clock.get() + 1_000);
        a.send(ArcadeClientMessage.Cursor, { x: 7, y: 7, surface: "board" });
        await until(() => toB.length === CURSOR_MAX_PER_SECOND + 1);
        expect(toB.at(-1)).toEqual({ id: a.sessionId, x: 7, y: 7, surface: "board" });
      } finally {
        clock.restore();
      }
    });

    it("cursor-hide và rời phòng: báo người khác ẩn con trỏ", async () => {
      const room = await createRoom({ caseId: "case-01" });
      const a = await join(room, "An");
      const b = await join(room, "Bình");
      const hidesA = collect<ArcadeCursorHidePayload>(a, ArcadeServerMessage.CursorHide);
      const hidesB = collect<ArcadeCursorHidePayload>(b, ArcadeServerMessage.CursorHide);

      a.send(ArcadeClientMessage.CursorHide, {});
      await until(() => hidesB.length === 1);
      expect(hidesB[0]).toEqual({ id: a.sessionId });

      await a.leave();
      await until(() => hidesB.length === 2);
      expect(hidesB[1]).toEqual({ id: a.sessionId });
      expect(hidesA).toEqual([]);
    });

    it("ping → pong giờ server chỉ cho người hỏi (đồng hồ chơi chung); sai schema thì bỏ", async () => {
      const room = await createRoom({ caseId: "case-01" });
      const a = await join(room, "An");
      const b = await join(room, "Bình");
      const pongsA = collect<ArcadePongPayload>(a, ArcadeServerMessage.Pong);
      const pongsB = collect<ArcadePongPayload>(b, ArcadeServerMessage.Pong);

      a.send(ArcadeClientMessage.Ping, { clientTime: "sai" });
      const before = Date.now();
      a.send(ArcadeClientMessage.Ping, { clientTime: 123 });
      await until(() => pongsA.length === 1);
      expect(pongsA[0]?.clientTime).toBe(123);
      expect(pongsA[0]?.serverTime).toBeGreaterThanOrEqual(before);
      expect(pongsA[0]?.serverTime).toBeLessThanOrEqual(Date.now());
      await settle();
      expect(pongsA).toHaveLength(1);
      expect(pongsB).toEqual([]);
    });

    it("ping chung giới hạn với con trỏ (dư thì bỏ, không pong) nhưng không chặn lệnh chơi", async () => {
      const room = await createRoom({ caseId: "case-01" });
      const a = await join(room, "An");
      const b = await join(room, "Bình");
      const toB = collect<ArcadeCursorPayload>(b, ArcadeServerMessage.Cursor);
      const pongs = collect<ArcadePongPayload>(a, ArcadeServerMessage.Pong);
      const clock = freezeNow();
      try {
        clock.set(clock.get() + 10_000);
        for (let i = 0; i < CURSOR_MAX_PER_SECOND; i++) {
          a.send(ArcadeClientMessage.Cursor, { x: i / 10, y: 0, surface: "board" });
        }
        a.send(ArcadeClientMessage.Ping, { clientTime: 1 });
        await until(() => toB.length === CURSOR_MAX_PER_SECOND);
        await settle(100);
        expect(pongs).toEqual([]);

        // Hết lượt con trỏ/ping nhưng lệnh chơi vẫn qua (bộ giới hạn riêng).
        const v = room.state.version;
        act(a, { type: "mark", cell: [0, 1] });
        await until(() => room.state.version > v);

        clock.set(clock.get() + 1_000);
        a.send(ArcadeClientMessage.Ping, { clientTime: 2 });
        await until(() => pongs.length === 1);
        expect(pongs[0]?.clientTime).toBe(2);
      } finally {
        clock.restore();
      }
    });

    it("CursorLimiter: cửa sổ trượt — không quá `max` tin trong bất kỳ khoảng `windowMs` nào", () => {
      const limiter = new CursorLimiter(3, 1_000);
      expect([0, 100, 200, 300].map((t) => limiter.consume("a", t))).toEqual([
        true,
        true,
        true,
        false,
      ]);
      // Người khác không bị ảnh hưởng.
      expect(limiter.consume("b", 300)).toBe(true);
      // Tin bị bỏ không tính lượt: lúc 1000 tin đầu (0) đã ra khỏi cửa sổ.
      expect(limiter.consume("a", 999)).toBe(false);
      expect(limiter.consume("a", 1_000)).toBe(true);
      expect(limiter.consume("a", 1_050)).toBe(false);
      expect(limiter.consume("a", 1_100)).toBe(true);
      limiter.forget("a");
      expect(limiter.consume("a", 1_100)).toBe(true);
    });
  });

  describe("mã phòng dùng chung với phòng party (QA)", () => {
    it("máy Arcade gõ mã phòng party: PartyRoom từ chối (arcade:wrong-game), không thêm người chơi ma", async () => {
      const party = await colyseus.createRoom(ROOM_NAME, {});
      const host = await colyseus.connectTo(party, { name: "Chủ" });
      expect(host.sessionId).toBeTruthy();
      await expect(
        colyseus.sdk.joinById(party.roomId, { gameId: GAME, name: "Lạc", character: "khoi" }),
      ).rejects.toThrow(ARCADE_JOIN_ERRORS.wrongGame);
      // `gameId` rỗng / sai kiểu vẫn là tuỳ chọn của Arcade → vẫn từ chối.
      await expect(
        colyseus.sdk.joinById(party.roomId, { gameId: "", name: "Lạc" }),
      ).rejects.toThrow(ARCADE_JOIN_ERRORS.wrongGame);
      await settle();
      expect(party.state.players.size).toBe(1);
    });

    it("máy Brain Rizz gõ mã phòng Arcade (tuỳ chọn party, không có gameId): bị từ chối", async () => {
      const room = await createRoom({ caseId: "case-01" });
      await join(room, "An");
      await expect(
        colyseus.sdk.joinById(room.roomId, { name: "Bình", avatar: "khoi" }),
      ).rejects.toBeDefined();
      expect(room.state.players.size).toBe(1);
    });

    it("phòng trống thì tự huỷ (kể cả sau khi hết người đang giữ chỗ)", async () => {
      const room = await createRoom({ caseId: "case-01" });
      const a = await join(room, "An");
      const code = room.roomId;
      await a.leave();
      await until(() => !matchMaker.getLocalRoomById(code));
      expect(await matchMaker.query({ roomId: code })).toEqual([]);
    });
  });
});
