import {
  ARCADE_JOIN_ERRORS,
  ARCADE_ROOM_NAME,
  ArcadeClientMessage,
  type ArcadeCursorHidePayload,
  type ArcadeCursorPayload,
  type ArcadeErrorPayload,
  type ArcadeEventPayload,
  type ArcadeFocusPayload,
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
  generateSudoku,
  type JigsawPiecePose,
  type JigsawState,
  jigsawHome,
  jigsawLayout,
  jigsawScatter,
  parseSnapshot,
  type SudokuState,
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

/**
 * Như `join` nhưng ghi tin `focus` ngay khi SDK trả phòng (trước state đầu), như web gắn handler ngay
 * sau `create`/`joinById`: bắt được cả các tin server gửi trong `onJoin`. `hadState[i]` = lúc nhận tin
 * thứ i, state đầu đã về chưa (web cần state để biết tên/màu của `id`).
 */
async function joinWatchingFocus(room: ArcadeRoom, name: string) {
  const client = await colyseus.sdk.joinById(room.roomId, { gameId: GAME, name });
  return watchFocus(client);
}

function watchFocus(client: TestClient) {
  for (const type of Object.values(ArcadeServerMessage)) client.onMessage(type, () => {});
  const focus = collect<ArcadeFocusPayload>(client, ArcadeServerMessage.Focus);
  const hadState: boolean[] = [];
  client.onMessage(ArcadeServerMessage.Focus, () => {
    hadState.push(client.state?.gameId === GAME);
  });
  return { client, focus, hadState };
}

/** Sắp theo `id` (thứ tự tin trong ảnh chụp focus theo thứ tự chọn, không cố định). */
const byId = (list: ArcadeFocusPayload[]) => [...list].sort((x, y) => x.id.localeCompare(y.id));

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

  describe("ô đang chọn (focus, ADR 0021)", () => {
    it("chuyển cho người khác kèm id, không gửi lại người gửi, không vào state; sai schema / không đổi thì bỏ", async () => {
      const room = await createRoom({ caseId: "case-01" });
      const a = await join(room, "An");
      const b = await join(room, "Bình");
      const c = await join(room, "Chi");
      const toA = collect<ArcadeFocusPayload>(a, ArcadeServerMessage.Focus);
      const toB = collect<ArcadeFocusPayload>(b, ArcadeServerMessage.Focus);
      const toC = collect<ArcadeFocusPayload>(c, ArcadeServerMessage.Focus);
      const errorsA = collect<ArcadeErrorPayload>(a, ArcadeServerMessage.Error);
      const version = room.state.version;

      for (const bad of [{ target: "C40" }, { target: "" }, "c40", { target: 40 }, {}, null]) {
        a.send(ArcadeClientMessage.Focus, bad);
      }
      a.send(ArcadeClientMessage.Focus, { target: "c40", id: b.sessionId });
      // Gửi lại đúng ô đang chọn: không phát lại.
      a.send(ArcadeClientMessage.Focus, { target: "c40" });
      a.send(ArcadeClientMessage.Focus, { target: "c41" });
      await until(() => toB.length === 2 && toC.length === 2);
      const want = [
        { id: a.sessionId, target: "c40" },
        { id: a.sessionId, target: "c41" },
      ];
      expect(toB).toEqual(want);
      expect(toC).toEqual(want);

      // Bỏ chọn → null; bỏ chọn lần nữa (đang không chọn gì) thì không phát.
      a.send(ArcadeClientMessage.Focus, { target: null });
      a.send(ArcadeClientMessage.Focus, { target: null });
      await until(() => toB.length === 3 && toC.length === 3);
      expect(toC[2]).toEqual({ id: a.sessionId, target: null });
      b.send(ArcadeClientMessage.Focus, { target: null });
      b.send(ArcadeClientMessage.Focus, { target: "piece-bo" });
      await until(() => toC.length === 4 && toA.length === 1);
      expect(toC[3]).toEqual({ id: b.sessionId, target: "piece-bo" });
      expect(toA).toEqual([{ id: b.sessionId, target: "piece-bo" }]);

      await settle();
      expect(toB).toHaveLength(3);
      expect(toA).toHaveLength(1);
      // Không đụng state, không báo lỗi.
      expect(room.state.version).toBe(version);
      expect(JSON.stringify(room.state.toJSON())).not.toContain("piece-bo");
      expect(errorsA).toEqual([]);
    });

    it("người vào sau nhận ngay focus đang có (sau state đầu); rớt mạng → null, nối lại nhận lại toàn bộ", async () => {
      const room = await createRoom({ caseId: "case-01" });
      const a = await join(room, "An");
      const b = await join(room, "Bình");
      const toA = collect<ArcadeFocusPayload>(a, ArcadeServerMessage.Focus);
      const toB = collect<ArcadeFocusPayload>(b, ArcadeServerMessage.Focus);
      a.send(ArcadeClientMessage.Focus, { target: "c40" });
      b.send(ArcadeClientMessage.Focus, { target: "c7" });
      await until(() => toA.length === 1 && toB.length === 1);

      const c = await joinWatchingFocus(room, "Chi");
      await c.client.waitForInitialState();
      await until(() => c.focus.length === 2);
      expect(byId(c.focus)).toEqual(
        byId([
          { id: a.sessionId, target: "c40" },
          { id: b.sessionId, target: "c7" },
        ]),
      );
      // Tin tới sau state đầu: web đã biết tên/màu người chọn.
      expect(c.hadState).toEqual([true, true]);
      c.client.send(ArcadeClientMessage.Focus, { target: "c3" });
      await until(() => toA.length === 2 && toB.length === 2);

      // Bình rớt mạng: người khác nhận null.
      const toC = collect<ArcadeFocusPayload>(c.client, ArcadeServerMessage.Focus);
      const token = b.reconnectionToken;
      b.reconnection.enabled = false;
      await b.leave(false);
      await until(() => player(room, b).connected === false);
      await until(() => toA.length === 3 && toC.length === 1);
      expect(toA[2]).toEqual({ id: b.sessionId, target: null });
      expect(toC[0]).toEqual({ id: b.sessionId, target: null });

      // Trong lúc Bình rớt, An đổi ô (Bình lỡ tin này).
      a.send(ArcadeClientMessage.Focus, { target: "c50" });
      await until(() => toC.length === 2);

      const back = watchFocus(await colyseus.sdk.reconnect(token));
      await until(() => player(room, b).connected === true);
      await until(() => back.focus.length === 2);
      expect(byId(back.focus)).toEqual(
        byId([
          { id: a.sessionId, target: "c50" },
          { id: c.client.sessionId, target: "c3" },
        ]),
      );
      expect(back.hadState).toEqual([true, true]);

      // Server đã quên ô của Bình: người vào sau không thấy; Bình tự gửi lại thì mới có.
      const d = await joinWatchingFocus(room, "Dũng");
      await d.client.waitForInitialState();
      await until(() => d.focus.length === 2);
      await settle();
      expect(d.focus.map((f) => f.id).sort()).toEqual([a.sessionId, c.client.sessionId].sort());
      back.client.send(ArcadeClientMessage.Focus, { target: "c7" });
      await until(() => d.focus.length === 3);
      expect(d.focus[2]).toEqual({ id: b.sessionId, target: "c7" });
    });

    it("rời phòng → null và quên; phòng khác không nhận", async () => {
      const room = await createRoom({ caseId: "case-01" });
      const other = await createRoom({ caseId: "case-01" });
      const a = await join(room, "An");
      const b = await join(room, "Bình");
      const x = await join(other, "Xuân");
      const toB = collect<ArcadeFocusPayload>(b, ArcadeServerMessage.Focus);
      const toX = collect<ArcadeFocusPayload>(x, ArcadeServerMessage.Focus);

      a.send(ArcadeClientMessage.Focus, { target: "c1" });
      await until(() => toB.length === 1);
      await a.leave();
      await until(() => toB.length === 2);
      expect(toB[1]).toEqual({ id: a.sessionId, target: null });

      const c = await joinWatchingFocus(room, "Chi");
      await c.client.waitForInitialState();
      await settle(100);
      expect(c.focus).toEqual([]);
      expect(toX).toEqual([]);
    });

    it("chung giới hạn với con trỏ (dư thì bỏ) nhưng không chặn lệnh chơi", async () => {
      const room = await createRoom({ caseId: "case-01" });
      const a = await join(room, "An");
      const b = await join(room, "Bình");
      const cursorsB = collect<ArcadeCursorPayload>(b, ArcadeServerMessage.Cursor);
      const focusB = collect<ArcadeFocusPayload>(b, ArcadeServerMessage.Focus);
      const clock = freezeNow();
      try {
        clock.set(clock.get() + 10_000);
        // 20 con trỏ + 10 focus (đổi ô liên tục) = hết lượt của 1 giây.
        const focusSent = CURSOR_MAX_PER_SECOND - 20;
        for (let i = 0; i < 20; i++) {
          a.send(ArcadeClientMessage.Cursor, { x: i / 10, y: 0, surface: "board" });
        }
        for (let i = 0; i < focusSent; i++) {
          a.send(ArcadeClientMessage.Focus, { target: `c${i}` });
        }
        a.send(ArcadeClientMessage.Focus, { target: "c80" });
        a.send(ArcadeClientMessage.Cursor, { x: 9, y: 9, surface: "board" });
        await until(() => cursorsB.length === 20 && focusB.length === focusSent);
        await settle(100);
        expect(cursorsB).toHaveLength(20);
        expect(focusB).toHaveLength(focusSent);
        expect(focusB.at(-1)?.target).toBe(`c${focusSent - 1}`);

        // Hết lượt tin tạm nhưng lệnh chơi vẫn qua (bộ giới hạn riêng).
        const v = room.state.version;
        act(a, { type: "mark", cell: [0, 1] });
        await until(() => room.state.version > v);

        clock.set(clock.get() + 1_000);
        a.send(ArcadeClientMessage.Focus, { target: "c80" });
        await until(() => focusB.length === focusSent + 1);
        expect(focusB.at(-1)).toEqual({ id: a.sessionId, target: "c80" });
      } finally {
        clock.restore();
      }
    });
  });

  describe("tạo phòng nhanh (ADR 0021 mục 5)", () => {
    it("tạo / vào phòng không chờ xác thực token: Supabase treo vẫn nhận state đầu ngay", async () => {
      let release = () => {};
      const gate = new Promise<void>((r) => {
        release = r;
      });
      class SlowAuthStore extends MemoryResultStore {
        override async verifyToken(token: string) {
          await gate;
          return super.verifyToken(token);
        }
      }
      const store = new SlowAuthStore(new Map([[TOKEN_A, USER_A]]));
      setResultStore(store);
      try {
        // Đúng đường web dùng: `client.create` (HTTP giữ chỗ + WebSocket) kèm token và tham số ván.
        const a = await colyseus.sdk.create(ARCADE_ROOM_NAME, {
          gameId: GAME,
          name: "An",
          params: { caseId: "case-01" },
          accessToken: TOKEN_A,
        } satisfies ArcadeJoinOptions);
        for (const type of Object.values(ArcadeServerMessage)) a.onMessage(type, () => {});
        await a.waitForInitialState();
        expect(a.state.phase).toBe("playing");
        expect(a.state.hostId).toBe(a.sessionId);
        expect(a.state.snapshot).not.toBe("");

        const room = matchMaker.getLocalRoomById(a.roomId) as ArcadeRoom;
        const b = await join(room, "Bình", { accessToken: TOKEN_A });
        expect(b.state.players.size).toBe(2);
      } finally {
        release();
      }
    });

    it("/healthz: nhẹ, không cache (web gọi để đánh thức server), gọi được từ origin khác", async () => {
      const port = (colyseus.server as unknown as { port: number }).port;
      const res = await fetch(`http://127.0.0.1:${port}/healthz`, {
        headers: { Origin: "https://brain-rizz.pages.dev" },
      });
      expect(res.status).toBe(200);
      expect(res.headers.get("cache-control")).toBe("no-store");
      expect(res.headers.get("access-control-allow-origin")).toBeTruthy();
      expect(await res.json()).toMatchObject({ ok: true });
    });
  });

  describe("Sudoku chơi chung (CR-030, QA)", () => {
    const SUDOKU = "sudoku";
    const PARAMS = { mode: "classic", difficulty: 2, seed: 4242 } as const;
    const puzzle = generateSudoku(PARAMS.mode, PARAMS.difficulty, PARAMS.seed);
    const empty = puzzle.givens.flatMap((g, i) => (g === 0 ? [i] : []));
    const answer = (cell: number) => puzzle.solution[cell] ?? 0;
    const wrong = (cell: number) => (answer(cell) % 9) + 1;
    // Ván một mình mang sang: còn 4 ô trống cuối, một ô đang điền sai.
    const open = empty.slice(-4);
    const carriedWrong = empty[empty.length - 5] ?? 0;
    const board = puzzle.solution.map((d, i) =>
      open.includes(i) ? 0 : i === carriedWrong ? wrong(i) : d,
    );
    const entries = board.join("");

    function sudoku(room: ArcadeRoom) {
      const s = parseSnapshot<SudokuState>(room.state.snapshot);
      if (!s) throw new Error("Chưa mở ván");
      return s;
    }

    it("tạo phòng kèm tiến độ (entries, elapsedMs) → mở ván ngay; hai người điền xong → done, ghi thống kê đúng levelId", async () => {
      const store = new MemoryResultStore(
        new Map([
          [TOKEN_A, USER_A],
          [TOKEN_B, USER_B],
        ]),
      );
      setResultStore(store);
      const clock = freezeNow();
      try {
        const t0 = clock.get() + 10_000;
        clock.set(t0);

        // Tham số xấu → không tạo phòng (ghi đè ô cho sẵn, bảng đã xong, elapsedMs âm).
        const given = puzzle.givens.findIndex((g) => g !== 0);
        const clash = board.map((d, i) => (i === given ? (d % 9) + 1 : d)).join("");
        for (const bad of [
          { ...PARAMS, entries: clash },
          { ...PARAMS, entries: puzzle.solution.join("") },
          { ...PARAMS, entries, elapsedMs: -1 },
          { ...PARAMS, entries: entries.slice(1) },
        ]) {
          await expect(
            colyseus.createRoom(ARCADE_ROOM_NAME, { gameId: SUDOKU, params: bad }),
          ).rejects.toThrow(ARCADE_JOIN_ERRORS.invalidParams);
        }

        // Đúng đường web dùng: `client.create` kèm token và tham số ván.
        const a = await colyseus.sdk.create(ARCADE_ROOM_NAME, {
          gameId: SUDOKU,
          name: "An",
          params: { ...PARAMS, entries, elapsedMs: 60_000 },
          accessToken: TOKEN_A,
        } satisfies ArcadeJoinOptions);
        for (const type of Object.values(ArcadeServerMessage)) a.onMessage(type, () => {});
        await a.waitForInitialState();
        const room = matchMaker.getLocalRoomById(a.roomId) as ArcadeRoom;
        expect(room.maxClients).toBe(4);
        expect(room.state.phase).toBe("playing");
        const s0 = sudoku(room);
        expect(s0).toMatchObject({
          ...PARAMS,
          values: board,
          mistakes: 0,
          hints: 0,
          startedAt: t0 - 60_000,
          solvedAt: null,
        });
        expect(s0.by.every((x) => x === null)).toBe(true);
        expect(Object.keys(s0)).not.toContain("solution");

        const b = await join(room, "Bình", { gameId: SUDOKU, accessToken: TOKEN_B });
        const eventsA = collect<ArcadeEventPayload>(a, ArcadeServerMessage.Event);
        const errorsA = collect<ArcadeErrorPayload>(a, ArcadeServerMessage.Error);
        const errorsB = collect<ArcadeErrorPayload>(b, ArcadeServerMessage.Error);
        const step = async (c: TestClient, action: unknown) => {
          const v = room.state.version;
          c.send(ArcadeClientMessage.Action, { action });
          await until(() => room.state.version > v);
        };
        const [o0, o1, o2, o3] = open as [number, number, number, number];

        // Bình điền sai: số vẫn trên bảng, đếm lỗi, cả phòng nhận sự kiện kèm ô + số.
        await step(b, { type: "set", cell: o0, value: wrong(o0) });
        expect(sudoku(room)).toMatchObject({ mistakes: 1 });
        expect(sudoku(room).by[o0]).toBe(player(room, b).color);
        await until(() => eventsA.length === 1);
        expect(eventsA[0]).toEqual({
          kind: "mistake",
          actor: b.sessionId,
          data: { cell: o0, value: wrong(o0) },
        });

        // Ô cho sẵn: mô-đun từ chối, chỉ người gửi nhận lỗi.
        a.send(ArcadeClientMessage.Action, { action: { type: "set", cell: given, value: 1 } });
        await until(() => errorsA.length === 1);
        expect(errorsA[0]).toEqual({ code: "rejected", source: "action", reason: "given" });

        // Sửa số sai mang sang và số sai của nhau; số đúng khoá với người khác.
        await step(a, { type: "set", cell: carriedWrong, value: answer(carriedWrong) });
        await step(b, { type: "set", cell: o0, value: answer(o0) });
        await step(a, { type: "set", cell: o1, value: answer(o1) });
        await step(b, { type: "set", cell: o2, value: answer(o2) });
        b.send(ArcadeClientMessage.Action, { action: { type: "erase", cell: o1 } });
        await until(() => errorsB.length === 1);
        expect(errorsB[0]).toEqual({ code: "rejected", source: "action", reason: "locked" });

        // Gợi ý điền ô cuối → xong: done + ghi thống kê (thời gian gồm cả phần chơi một mình).
        clock.set(t0 + 90_000);
        await step(a, { type: "hint" });
        expect(room.state.phase).toBe("done");
        expect(sudoku(room)).toMatchObject({ hints: 1, mistakes: 1, solvedAt: t0 + 90_000 });
        expect(sudoku(room).values).toEqual(puzzle.solution);
        await until(() => eventsA.length === 2);
        expect(eventsA[1]).toEqual({
          kind: "solved",
          actor: a.sessionId,
          data: { cell: o3, value: answer(o3) },
        });
        await until(() => store.arcadeResults.length === 2);
        await settle(100);
        const rows = [...store.arcadeResults].sort((x, y) => x.userId.localeCompare(y.userId));
        expect(rows).toEqual([
          { userId: USER_A, gameId: SUDOKU, levelId: "classic-hard", timeMs: 150_000, coop: true },
          { userId: USER_B, gameId: SUDOKU, levelId: "classic-hard", timeMs: 150_000, coop: true },
        ]);

        // Đã xong: hành động bị chặn ở pha, không ghi thêm.
        b.send(ArcadeClientMessage.Action, { action: { type: "reset" } });
        await until(() => errorsB.length === 2);
        expect(errorsB[1]).toEqual({ code: "bad-phase", source: "action" });
        expect(store.arcadeCalls).toBe(2);
      } finally {
        clock.restore();
      }
    });

    it("hành động xấu bị zod chặn trước mô-đun: không đổi state, chỉ người gửi nhận `invalid`", async () => {
      const room = (await colyseus.createRoom(ARCADE_ROOM_NAME, {
        gameId: SUDOKU,
        params: PARAMS,
      })) as ArcadeRoom;
      const a = await join(room, "An", { gameId: SUDOKU });
      const errorsA = collect<ArcadeErrorPayload>(a, ArcadeServerMessage.Error);
      const version = room.state.version;
      const bad = [
        { type: "set", cell: 81, value: 1 },
        { type: "set", cell: 0, value: 0 },
        { type: "set", cell: 0, value: 2.5 },
        { type: "erase", cell: -1 },
        { type: "hint", cell: "c40" },
        { type: "note", cell: 3, value: 1 },
      ];
      for (const action of bad) a.send(ArcadeClientMessage.Action, { action });
      await until(() => errorsA.length === bad.length);
      expect(errorsA.every((e) => e.code === "invalid" && e.source === "action")).toBe(true);
      await settle();
      expect(room.state.version).toBe(version);
    });
  });

  describe("Ghép tranh chơi chung (CR-031)", () => {
    const JIGSAW = "jigsaw";
    const PARAMS = { picture: "cat-garden", difficulty: 0, seed: 4242 } as const;
    const layout = jigsawLayout(PARAMS.difficulty);
    const scatter = jigsawScatter(PARAMS.difficulty, PARAMS.seed);
    const home = (i: number) => jigsawHome(layout, i);
    // Ván một mình mang sang: mảnh 0 + 1 đã đúng chỗ (dính nhau), còn lại ở chỗ rải ban đầu.
    const carried: JigsawPiecePose[] = scatter.x.map((x, i) =>
      i < 2 ? [home(i).x, home(i).y, 0] : [x, scatter.y[i] ?? 0, 0],
    );

    function jigsaw(room: ArcadeRoom) {
      const s = parseSnapshot<JigsawState>(room.state.snapshot);
      if (!s) throw new Error("Chưa mở ván");
      return s;
    }

    it("tạo phòng kèm bàn đang ghép → server tự suy nhóm/khoá; hai người thả hết mảnh → done, thống kê đúng levelId", async () => {
      const store = new MemoryResultStore(
        new Map([
          [TOKEN_A, USER_A],
          [TOKEN_B, USER_B],
        ]),
      );
      setResultStore(store);
      const clock = freezeNow();
      try {
        const t0 = clock.get() + 10_000;
        clock.set(t0);

        // Tham số xấu → không tạo phòng.
        const solved = carried.map((_, i) => [home(i).x, home(i).y, 0]);
        for (const bad of [
          { ...PARAMS, pieces: carried.slice(1) },
          { ...PARAMS, pieces: carried.map((p, i) => (i === 5 ? [p[0], p[1], 1] : p)) },
          { ...PARAMS, pieces: carried.map((p, i) => (i === 5 ? [4000, p[1], 0] : p)) },
          { ...PARAMS, pieces: solved },
          { ...PARAMS, picture: "mona-lisa" },
          { ...PARAMS, elapsedMs: -1 },
        ]) {
          await expect(
            colyseus.createRoom(ARCADE_ROOM_NAME, { gameId: JIGSAW, params: bad }),
          ).rejects.toThrow(ARCADE_JOIN_ERRORS.invalidParams);
        }

        // Đúng đường web dùng: `client.create` kèm token và tham số ván.
        const a = await colyseus.sdk.create(ARCADE_ROOM_NAME, {
          gameId: JIGSAW,
          name: "An",
          params: { ...PARAMS, pieces: carried, elapsedMs: 30_000, moves: 3 },
          accessToken: TOKEN_A,
        } satisfies ArcadeJoinOptions);
        for (const type of Object.values(ArcadeServerMessage)) a.onMessage(type, () => {});
        await a.waitForInitialState();
        const room = matchMaker.getLocalRoomById(a.roomId) as ArcadeRoom;
        expect(room.maxClients).toBe(4);
        expect(room.state.phase).toBe("playing");
        const s0 = jigsaw(room);
        expect(s0).toMatchObject({ ...PARAMS, moves: 3, startedAt: t0 - 30_000, solvedAt: null });
        expect(s0.group.slice(0, 3)).toEqual([0, 0, 2]);
        expect(s0.placed.slice(0, 3)).toEqual([true, true, false]);

        const b = await join(room, "Bình", { gameId: JIGSAW, accessToken: TOKEN_B });
        const eventsA = collect<ArcadeEventPayload>(a, ArcadeServerMessage.Event);
        const errorsA = collect<ArcadeErrorPayload>(a, ArcadeServerMessage.Error);
        const step = async (c: TestClient, action: unknown) => {
          const v = room.state.version;
          c.send(ArcadeClientMessage.Action, { action });
          await until(() => room.state.version > v);
        };

        // Độ khó Dễ không xoay; nhóm đã khoá không kéo được: chỉ người gửi nhận lỗi.
        a.send(ArcadeClientMessage.Action, { action: { type: "rotate", group: 3 } });
        a.send(ArcadeClientMessage.Action, { action: { type: "drop", group: 0, x: 0, y: 500 } });
        await until(() => errorsA.length === 2);
        expect(errorsA).toEqual([
          { code: "rejected", source: "action", reason: "no-rotate" },
          { code: "rejected", source: "action", reason: "placed" },
        ]);

        // Bình thả mảnh 2 lệch 0,2 mảnh: hít vào bảng, cả phòng nhận sự kiện kèm nhóm.
        await step(b, { type: "drop", group: 2, x: home(2).x + 20, y: home(2).y });
        expect(jigsaw(room)).toMatchObject({ lastBy: player(room, b).color, moves: 4 });
        expect(jigsaw(room).placed[2]).toBe(true);
        await until(() => eventsA.length === 1);
        expect(eventsA[0]).toEqual({ kind: "place", actor: b.sessionId, data: { group: 0 } });

        // Hai người thả xen kẽ các mảnh còn lại; mảnh cuối → xong.
        const rest = [...Array(layout.count).keys()].filter((i) => !jigsaw(room).placed[i]);
        for (const [k, i] of rest.entries()) {
          if (k === rest.length - 1) clock.set(t0 + 90_000);
          await step(k % 2 ? a : b, { type: "drop", group: i, x: home(i).x, y: home(i).y });
        }
        expect(room.state.phase).toBe("done");
        expect(jigsaw(room)).toMatchObject({ solvedAt: t0 + 90_000, moves: 4 + rest.length });
        expect(jigsaw(room).placed.every(Boolean)).toBe(true);
        await until(() => eventsA.length === 1 + rest.length);
        expect(eventsA[eventsA.length - 1]).toMatchObject({ kind: "solved", data: { group: 0 } });
        await until(() => store.arcadeResults.length === 2);
        await settle(100);
        const rows = [...store.arcadeResults].sort((x, y) => x.userId.localeCompare(y.userId));
        expect(rows).toEqual([
          {
            userId: USER_A,
            gameId: JIGSAW,
            levelId: "cat-garden-easy",
            timeMs: 120_000,
            coop: true,
          },
          {
            userId: USER_B,
            gameId: JIGSAW,
            levelId: "cat-garden-easy",
            timeMs: 120_000,
            coop: true,
          },
        ]);

        // Đã xong: hành động bị chặn ở pha, không ghi thêm.
        a.send(ArcadeClientMessage.Action, { action: { type: "reset" } });
        await until(() => errorsA.length === 3);
        expect(errorsA[2]).toEqual({ code: "bad-phase", source: "action" });
        expect(store.arcadeCalls).toBe(2);
      } finally {
        clock.restore();
      }
    });

    it("hành động xấu bị zod chặn trước mô-đun: không đổi state, chỉ người gửi nhận `invalid`", async () => {
      const room = (await colyseus.createRoom(ARCADE_ROOM_NAME, {
        gameId: JIGSAW,
        params: PARAMS,
      })) as ArcadeRoom;
      const a = await join(room, "An", { gameId: JIGSAW });
      const errorsA = collect<ArcadeErrorPayload>(a, ArcadeServerMessage.Error);
      const version = room.state.version;
      const bad = [
        { type: "drop", group: 1, x: 0.5, y: 0 },
        { type: "drop", group: 1, x: 0, y: 9_000 },
        { type: "drop", group: 200, x: 0, y: 0 },
        { type: "rotate", group: 1, turns: 7 },
        { type: "drag", group: 1, x: 0, y: 0 },
      ];
      for (const action of bad) a.send(ArcadeClientMessage.Action, { action });
      await until(() => errorsA.length === bad.length);
      expect(errorsA.every((e) => e.code === "invalid" && e.source === "action")).toBe(true);
      await settle();
      expect(room.state.version).toBe(version);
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
