import { describe, expect, it } from "vitest";
import { ArcadeFocusSchema, COOP_MAX_PLAYERS } from "../coop/protocol";
import { COOP_GAMES, getCoopGame } from "../coop/registry";
import type { CoopActor, CoopApply } from "../coop/types";
import { sudokuCoop as mod, sudokuFocusCell, sudokuFocusTarget } from "./coop";
import { generateSudoku } from "./generate";
import type { SudokuState } from "./state";

const A: CoopActor = { id: "sess-a", index: 0 };
const B: CoopActor = { id: "sess-b", index: 2 };
const T0 = 1_700_000_000_000;
const PARAMS = { mode: "killer", difficulty: 0, seed: 777 } as const;
const PUZZLE = generateSudoku(PARAMS.mode, PARAMS.difficulty, PARAMS.seed);
const EMPTY = PUZZLE.givens.flatMap((g, i) => (g === 0 ? [i] : []));
const answer = (cell: number) => PUZZLE.solution[cell] ?? 0;

function start(params: unknown = PARAMS, now = T0): SudokuState {
  return mod.create(mod.paramsSchema.parse(params), { now });
}

/** Một hành động đi đúng đường của server: schema zod rồi `apply`. */
function step(state: SudokuState, action: unknown, actor = A, now = T0 + 1_000) {
  return mod.apply(state, mod.actionSchema.parse(action), actor, { now });
}

function ok(res: CoopApply<SudokuState>): SudokuState {
  if (!res.ok) throw new Error(`Bị từ chối: ${res.error}`);
  return res.state;
}

describe("Sudoku chơi chung — mô-đun co-op", () => {
  it("đăng ký trong COOP_GAMES với id `sudoku`, 1–4 người", () => {
    expect(COOP_GAMES.sudoku).toBe(mod);
    expect(getCoopGame("sudoku")).toBe(mod);
    expect(mod.minPlayers).toBe(1);
    expect(mod.maxPlayers).toBe(4);
    expect(mod.maxPlayers).toBeLessThanOrEqual(COOP_MAX_PLAYERS);
  });

  it("schema hành động từ chối dữ liệu xấu", () => {
    const bad = [
      { type: "set", cell: 81, value: 1 },
      { type: "set", cell: -1, value: 1 },
      { type: "set", cell: 2.5, value: 1 },
      { type: "set", cell: "4", value: 1 },
      { type: "set", cell: 4, value: 0 },
      { type: "set", cell: 4, value: 10 },
      { type: "set", cell: 4 },
      { type: "erase", cell: 81 },
      { type: "hint", cell: 100 },
      { type: "note", cell: 4, value: 1 },
      { cell: 4, value: 1 },
      null,
      "set",
    ];
    for (const a of bad) expect(mod.actionSchema.safeParse(a).success).toBe(false);
    const good = [
      { type: "set", cell: 0, value: 9 },
      { type: "set", cell: 80, value: 1 },
      { type: "erase", cell: 40 },
      { type: "hint" },
      { type: "hint", cell: 3 },
      { type: "reset" },
    ];
    for (const a of good) expect(mod.actionSchema.safeParse(a).success).toBe(true);
  });

  it("schema tham số: entries sai độ dài/ký tự hoặc ghi đè ô cho sẵn → lỗi", () => {
    const given = PUZZLE.givens.findIndex((g) => g !== 0);
    const clash = PUZZLE.givens.map((g, i) => (i === given ? (g % 9) + 1 : 0)).join("");
    for (const p of [
      { ...PARAMS, entries: "1".repeat(80) },
      { ...PARAMS, entries: "a".repeat(81) },
      { ...PARAMS, entries: clash },
      { ...PARAMS, mode: "KILLER" },
      { ...PARAMS, seed: "777" },
      { ...PARAMS, mistakes: -1 },
      { ...PARAMS, mistakes: 2.5 },
      { ...PARAMS, mistakes: 10_000 },
      { ...PARAMS, hints: -3 },
      { ...PARAMS, hints: 1.25 },
      { ...PARAMS, hints: 10_000 },
      { ...PARAMS, hints: "1" },
    ]) {
      expect(mod.paramsSchema.safeParse(p).success).toBe(false);
    }
    expect(mod.paramsSchema.safeParse({ ...PARAMS, entries: "0".repeat(81) }).success).toBe(true);
    expect(mod.paramsSchema.safeParse({ ...PARAMS, mistakes: 9999, hints: 0 }).success).toBe(true);
  });

  it('"Chơi cùng bạn" giữa chừng: phòng nhận số lỗi / gợi ý của ván một mình rồi đếm tiếp', () => {
    const s0 = start({ ...PARAMS, mistakes: 5, hints: 1, elapsedMs: 60_000 });
    expect([s0.mistakes, s0.hints, s0.startedAt]).toEqual([5, 1, T0 - 60_000]);
    const cell = EMPTY[0] ?? 0;
    const s1 = ok(step(s0, { type: "set", cell, value: (answer(cell) % 9) + 1 }, B));
    expect(s1.mistakes).toBe(6);
    const s2 = ok(step(s1, { type: "hint" }, A));
    expect(s2.hints).toBe(2);
    // Không gửi thì bắt đầu từ 0.
    expect([start().mistakes, start().hints]).toEqual([0, 0]);
  });

  it("state không chứa lời giải; ghế người điền vào `by`; sự kiện kèm sessionId", () => {
    const s0 = start();
    expect(Object.keys(s0).sort()).toEqual([
      "by",
      "difficulty",
      "hints",
      "mistakes",
      "mode",
      "seed",
      "solvedAt",
      "startedAt",
      "values",
    ]);
    const cell = EMPTY[0] ?? 0;
    const bad = (answer(cell) % 9) + 1;
    const res = step(s0, { type: "set", cell, value: bad }, B);
    expect(res.ok && res.event).toEqual({
      kind: "mistake",
      actor: "sess-b",
      data: { cell, value: bad },
    });
    const s1 = ok(res);
    expect(s1.by[cell]).toBe(2);
    // A sửa số sai của B.
    const s2 = ok(step(s1, { type: "set", cell, value: answer(cell) }, A));
    expect(s2.by[cell]).toBe(0);
    // B không phá được số đúng của A.
    const locked = step(s2, { type: "set", cell, value: bad }, B);
    expect(locked).toEqual({ ok: false, error: "locked" });
    // reset: sự kiện không kèm dữ liệu.
    const r = step(s2, { type: "reset" }, B);
    expect(r.ok && r.event).toEqual({ kind: "reset", actor: "sess-b" });
  });

  it("hai người cùng điền xong → solved, result có levelId + thời gian", () => {
    let s = start();
    const last = EMPTY[EMPTY.length - 1] ?? 0;
    EMPTY.forEach((c, i) => {
      if (c !== last) s = ok(step(s, { type: "set", cell: c, value: answer(c) }, i % 2 ? A : B));
    });
    expect(mod.result(s)).toBeNull();
    const res = step(s, { type: "hint" }, A, T0 + 123_456);
    expect(res.ok && res.event).toEqual({
      kind: "solved",
      actor: "sess-a",
      data: { cell: last, value: answer(last) },
    });
    const done = ok(res);
    expect(mod.result(done)).toEqual({ levelId: "killer-easy", timeMs: 123_456 });
    expect(step(done, { type: "reset" })).toEqual({ ok: false, error: "solved" });
    expect(JSON.parse(JSON.stringify(done))).toEqual(done);
  });

  it("mã focus của ô khớp ArcadeFocusSchema", () => {
    for (const cell of [0, 9, 40, 80]) {
      const target = sudokuFocusTarget(cell);
      expect(ArcadeFocusSchema.safeParse({ target }).success).toBe(true);
      expect(sudokuFocusCell(target)).toBe(cell);
    }
    expect(sudokuFocusCell(null)).toBeNull();
    expect(sudokuFocusCell("c81")).toBeNull();
    expect(sudokuFocusCell("x4")).toBeNull();
    expect(sudokuFocusCell("c4-1")).toBeNull();
  });
});
