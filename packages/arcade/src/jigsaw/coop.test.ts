import { describe, expect, it } from "vitest";
import { ArcadeFocusSchema, COOP_MAX_PLAYERS, CURSOR_COORD_LIMIT } from "../coop/protocol";
import { COOP_GAMES, getCoopGame } from "../coop/registry";
import type { CoopActor, CoopApply } from "../coop/types";
import {
  JIGSAW_COOP_SURFACES,
  JIGSAW_FOCUS_BIAS,
  jigsawFocusTarget,
  jigsawCoop as mod,
  parseJigsawFocus,
} from "./coop";
import { jigsawHome, jigsawLayout } from "./layout";
import type { JigsawState } from "./state";
import { JIGSAW_COORD_LIMIT } from "./types";

const A: CoopActor = { id: "sess-a", index: 0 };
const B: CoopActor = { id: "sess-b", index: 2 };
const T0 = 1_700_000_000_000;
const PARAMS = { picture: "night-city", difficulty: 1, seed: 31337 } as const;
const LAYOUT = jigsawLayout(PARAMS.difficulty);

function start(params: unknown = PARAMS, now = T0): JigsawState {
  return mod.create(mod.paramsSchema.parse(params), { now });
}

/** Một hành động đi đúng đường của server: schema zod rồi `apply`. */
function step(state: JigsawState, action: unknown, actor = A, now = T0 + 1_000) {
  return mod.apply(state, mod.actionSchema.parse(action), actor, { now });
}

function ok(res: CoopApply<JigsawState>): JigsawState {
  if (!res.ok) throw new Error(`Bị từ chối: ${res.error}`);
  return res.state;
}

describe("Ghép tranh chơi chung — mô-đun co-op", () => {
  it("đăng ký trong COOP_GAMES với id `jigsaw`, 1–4 người", () => {
    expect(COOP_GAMES.jigsaw).toBe(mod);
    expect(getCoopGame("jigsaw")).toBe(mod);
    expect(mod.minPlayers).toBe(1);
    expect(mod.maxPlayers).toBe(4);
    expect(mod.maxPlayers).toBeLessThanOrEqual(COOP_MAX_PLAYERS);
    expect(JIGSAW_COOP_SURFACES).toEqual(["table"]);
    // Toạ độ mặt bàn (theo mảnh) nằm trong giới hạn con trỏ.
    expect(JIGSAW_COORD_LIMIT / 100).toBeLessThan(CURSOR_COORD_LIMIT);
  });

  it("schema hành động từ chối dữ liệu xấu", () => {
    const bad = [
      { type: "drop", group: 0, x: 0 },
      { type: "drop", group: 108, x: 0, y: 0 },
      { type: "drop", group: -1, x: 0, y: 0 },
      { type: "drop", group: 1.5, x: 0, y: 0 },
      { type: "drop", group: "1", x: 0, y: 0 },
      { type: "drop", group: 1, x: 0.5, y: 0 },
      { type: "drop", group: 1, x: 0, y: JIGSAW_COORD_LIMIT + 1 },
      { type: "drop", group: 1, x: 0, y: 0, rot: 4 },
      { type: "drop", group: 1, x: 0, y: 0, rot: -1 },
      { type: "rotate", group: 1, turns: 0 },
      { type: "rotate", group: 1, turns: 4 },
      { type: "rotate" },
      { type: "move", group: 1, x: 0, y: 0 },
      { group: 1, x: 0, y: 0 },
      null,
      "drop",
      // msgpack mang được NaN / ±Infinity (số thực): phải bị chặn ở schema.
      { type: "drop", group: 1, x: Number.NaN, y: 0 },
      { type: "drop", group: 1, x: 0, y: Number.POSITIVE_INFINITY },
      { type: "drop", group: Number.NaN, x: 0, y: 0 },
      { type: "drop", group: 1, x: 0, y: 0, rot: Number.NaN },
      { type: "drop", group: 1, x: 0, y: 0, rot: null },
      { type: "rotate", group: 1, turns: Number.NEGATIVE_INFINITY },
    ];
    for (const a of bad) expect(mod.actionSchema.safeParse(a).success).toBe(false);
    // Tham số ván: số không hữu hạn cũng bị chặn.
    for (const p of [
      { ...PARAMS, seed: Number.NaN },
      { ...PARAMS, elapsedMs: Number.POSITIVE_INFINITY },
      { ...PARAMS, moves: Number.NaN },
      { ...PARAMS, pieces: new Array(LAYOUT.count).fill([Number.NaN, 0, 0]) },
    ]) {
      expect(mod.paramsSchema.safeParse(p).success).toBe(false);
    }
    const good = [
      { type: "drop", group: 0, x: -JIGSAW_COORD_LIMIT, y: JIGSAW_COORD_LIMIT },
      { type: "drop", group: 107, x: 10, y: 20, rot: 3 },
      { type: "rotate", group: 5 },
      { type: "rotate", group: 5, turns: 3 },
      { type: "reset" },
    ];
    for (const a of good) expect(mod.actionSchema.safeParse(a).success).toBe(true);
  });

  it("state không chứa hình mảnh; ghế người thả vào `lastBy`; sự kiện kèm sessionId + nhóm", () => {
    const s0 = start({ ...PARAMS, elapsedMs: 60_000, moves: 4 });
    expect(Object.keys(s0).sort()).toEqual([
      "difficulty",
      "group",
      "lastBy",
      "moves",
      "picture",
      "placed",
      "rot",
      "seed",
      "solvedAt",
      "startedAt",
      "x",
      "y",
    ]);
    expect([s0.startedAt, s0.moves]).toEqual([T0 - 60_000, 4]);
    const h = jigsawHome(LAYOUT, 3);
    const res = step(s0, { type: "drop", group: 3, x: h.x + 4, y: h.y - 6 }, B);
    expect(res.ok && res.event).toEqual({ kind: "place", actor: "sess-b", data: { group: 3 } });
    const s1 = ok(res);
    expect([s1.lastBy, s1.moves]).toEqual([2, 5]);
    // Lỗi của reducer đi thẳng ra (server gửi `rejected` + reason).
    expect(step(s1, { type: "drop", group: 3, x: 0, y: 0 }, A)).toEqual({
      ok: false,
      error: "placed",
    });
    expect(step(s1, { type: "rotate", group: 4 }, A)).toEqual({ ok: false, error: "no-rotate" });
    // reset: sự kiện không kèm dữ liệu.
    const r = step(s1, { type: "reset" }, A);
    expect(r.ok && r.event).toEqual({ kind: "reset", actor: "sess-a" });
  });

  it("hai người thả xen kẽ cho tới hết → solved, result có levelId + thời gian", () => {
    let s = start({ ...PARAMS, elapsedMs: 15_000 });
    const n = LAYOUT.count;
    for (let i = 0; i < n - 1; i++) {
      const h = jigsawHome(LAYOUT, i);
      s = ok(step(s, { type: "drop", group: i, x: h.x, y: h.y }, i % 2 ? A : B));
    }
    expect(mod.result(s)).toBeNull();
    const h = jigsawHome(LAYOUT, n - 1);
    const res = step(s, { type: "drop", group: n - 1, x: h.x, y: h.y }, A, T0 + 300_000);
    expect(res.ok && res.event).toEqual({ kind: "solved", actor: "sess-a", data: { group: 0 } });
    const done = ok(res);
    expect(mod.result(done)).toEqual({ levelId: "night-city-medium", timeMs: 315_000 });
    expect(step(done, { type: "reset" })).toEqual({ ok: false, error: "solved" });
    expect(JSON.parse(JSON.stringify(done))).toEqual(done);
  });

  it("mã focus `g<nhóm>-<dx>-<dy>` khớp ArcadeFocusSchema, đọc lại đúng", () => {
    const cases: [number, number, number, number | undefined][] = [
      [0, 0, 0, undefined],
      [107, 150, 150, undefined],
      [12, -340, 75, undefined],
      [55, 1999, -2000, 3],
      [3, 37, 12, 0],
    ];
    for (const [group, dx, dy, rot] of cases) {
      const target = jigsawFocusTarget(group, dx, dy, rot);
      expect(target.length).toBeLessThanOrEqual(24);
      expect(ArcadeFocusSchema.safeParse({ target }).success).toBe(true);
      expect(parseJigsawFocus(target)).toEqual(
        rot === undefined ? { group, dx, dy } : { group, dx, dy, rot },
      );
    }
    expect(jigsawFocusTarget(107, 150, 150)).toBe(
      `g107-${150 + JIGSAW_FOCUS_BIAS}-${150 + JIGSAW_FOCUS_BIAS}`,
    );
    // Điểm nắm ngoài khoảng bị kẹp; số lẻ làm tròn.
    expect(parseJigsawFocus(jigsawFocusTarget(1, 99_999, -99_999))).toEqual({
      group: 1,
      dx: JIGSAW_FOCUS_BIAS,
      dy: -JIGSAW_FOCUS_BIAS,
    });
    expect(parseJigsawFocus(jigsawFocusTarget(1, 10.6, -0.4))).toEqual({ group: 1, dx: 11, dy: 0 });
    // Mã lạ.
    for (const bad of [
      null,
      "c40",
      "g108-2000-2000",
      "g1-4001-0",
      "g1-2000",
      "g1-2000-2000-r4",
      "gx-1-1",
    ]) {
      expect(parseJigsawFocus(bad)).toBeNull();
    }
  });
});
