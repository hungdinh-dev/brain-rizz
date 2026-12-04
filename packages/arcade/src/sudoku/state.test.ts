import { describe, expect, it } from "vitest";
import { generateSudoku } from "./generate";
import { cageOf, candidatesOf, isSolved, nextHintCell, peersOf } from "./logic";
import {
  applySudoku,
  createSudokuState,
  SUDOKU_CARRY_MS_PER_CELL,
  SUDOKU_MAX_COUNTER,
  SUDOKU_MAX_ELAPSED_MS,
  type SudokuAction,
  type SudokuApply,
  SudokuParamsSchema,
  type SudokuState,
  sudokuResult,
} from "./state";

const T0 = 1_700_000_000_000;
const PARAMS = { mode: "classic", difficulty: 1, seed: 4242 } as const;
const PUZZLE = generateSudoku(PARAMS.mode, PARAMS.difficulty, PARAMS.seed);
const EMPTY = PUZZLE.givens.flatMap((g, i) => (g === 0 ? [i] : []));
const GIVEN = PUZZLE.givens.findIndex((g) => g !== 0);
const answer = (cell: number) => PUZZLE.solution[cell] ?? 0;
const wrong = (cell: number) => (answer(cell) % 9) + 1;

function start(params: object = PARAMS, now = T0): SudokuState {
  return createSudokuState(SudokuParamsSchema.parse(params), now);
}

function ok(res: SudokuApply): SudokuState {
  if (!res.ok) throw new Error(`Bị từ chối: ${res.error}`);
  return res.state;
}

function err(res: SudokuApply): string {
  if (res.ok) throw new Error("Lẽ ra phải bị từ chối");
  return res.error;
}

/** Đóng băng sâu để bắt mọi chỗ sửa state cũ. */
function freeze(state: SudokuState): SudokuState {
  Object.freeze(state.values);
  Object.freeze(state.by);
  return Object.freeze(state);
}

const step = (s: SudokuState, a: SudokuAction, actor = 0, now = T0 + 1_000) =>
  applySudoku(freeze(s), a, actor, now);

describe("createSudokuState", () => {
  it("ván mới: bảng = ô cho sẵn, chưa ai điền, đồng hồ từ `now`", () => {
    const s = start();
    expect(s).toEqual({
      ...PARAMS,
      values: PUZZLE.givens,
      by: new Array(81).fill(null),
      mistakes: 0,
      hints: 0,
      startedAt: T0,
      solvedAt: null,
    });
    // JSON thuần: đi qua `snapshot` không mất gì.
    expect(JSON.parse(JSON.stringify(s))).toEqual(s);
  });

  it("mang tiến độ ván một mình sang (entries + elapsedMs)", () => {
    const entries = PUZZLE.givens.map((g, i) =>
      i === EMPTY[0] ? answer(i) : i === EMPTY[1] ? wrong(i) : i === GIVEN ? g : 0,
    );
    const s = start({ ...PARAMS, entries: entries.join(""), elapsedMs: 90_000 });
    expect(s.values[EMPTY[0] ?? 0]).toBe(answer(EMPTY[0] ?? 0));
    expect(s.values[EMPTY[1] ?? 0]).toBe(wrong(EMPTY[1] ?? 0));
    expect(s.values.filter((v, i) => v !== PUZZLE.givens[i])).toHaveLength(2);
    expect(s.by.every((b) => b === null)).toBe(true);
    expect(s.startedAt).toBe(T0 - 90_000);
    expect(s.mistakes).toBe(0);
  });

  it("mang số lỗi / gợi ý của ván một mình sang; đếm tiếp từ đó, reset vẫn giữ", () => {
    const s0 = start({ ...PARAMS, mistakes: 3, hints: 2 });
    expect(s0.mistakes).toBe(3);
    expect(s0.hints).toBe(2);
    const cell = EMPTY[0] ?? 0;
    const s1 = ok(step(s0, { type: "set", cell, value: wrong(cell) }));
    expect(s1.mistakes).toBe(4);
    const s2 = ok(step(s1, { type: "hint" }));
    expect(s2.hints).toBe(3);
    const s3 = ok(step(s2, { type: "reset" }));
    expect([s3.mistakes, s3.hints]).toEqual([4, 3]);
    // Biên trên hợp lệ; bỏ trống thì 0.
    const top = start({ ...PARAMS, mistakes: SUDOKU_MAX_COUNTER, hints: SUDOKU_MAX_COUNTER });
    expect([top.mistakes, top.hints]).toEqual([SUDOKU_MAX_COUNTER, SUDOKU_MAX_COUNTER]);
    expect([start().mistakes, start().hints]).toEqual([0, 0]);
    // Gọi thẳng không qua zod: kẹp về số nguyên 0..SUDOKU_MAX_COUNTER.
    const raw = createSudokuState({ ...PARAMS, mistakes: -5, hints: 1e9 }, T0);
    expect([raw.mistakes, raw.hints]).toEqual([0, SUDOKU_MAX_COUNTER]);
    const odd = createSudokuState({ ...PARAMS, mistakes: 2.7, hints: Number.NaN }, T0);
    expect([odd.mistakes, odd.hints]).toEqual([2, 0]);
  });

  it("schema từ chối tham số xấu", () => {
    const bad = [
      { ...PARAMS, mode: "samurai" },
      { ...PARAMS, difficulty: 4 },
      { ...PARAMS, difficulty: "1" },
      { ...PARAMS, seed: -1 },
      { ...PARAMS, seed: 2 ** 31 },
      { ...PARAMS, seed: 1.5 },
      { ...PARAMS, entries: "0".repeat(80) },
      { ...PARAMS, entries: "0".repeat(82) },
      { ...PARAMS, entries: `${"0".repeat(80)}x` },
      { ...PARAMS, entries: `${"0".repeat(80)} ` },
      { ...PARAMS, elapsedMs: -1 },
      { ...PARAMS, elapsedMs: SUDOKU_MAX_ELAPSED_MS + 1 },
      { ...PARAMS, mistakes: -1 },
      { ...PARAMS, mistakes: 1.5 },
      { ...PARAMS, mistakes: SUDOKU_MAX_COUNTER + 1 },
      { ...PARAMS, mistakes: "3" },
      { ...PARAMS, mistakes: Number.NaN },
      { ...PARAMS, hints: -1 },
      { ...PARAMS, hints: 0.5 },
      { ...PARAMS, hints: SUDOKU_MAX_COUNTER + 1 },
      { ...PARAMS, hints: "2" },
      { ...PARAMS, hints: Number.POSITIVE_INFINITY },
      { mode: "classic", difficulty: 0 },
    ];
    for (const p of bad) expect(SudokuParamsSchema.safeParse(p).success).toBe(false);
    // Ô cho sẵn bị ghi số khác.
    const clash = PUZZLE.givens.map((g, i) => (i === GIVEN ? (g % 9) + 1 : 0)).join("");
    expect(SudokuParamsSchema.safeParse({ ...PARAMS, entries: clash }).success).toBe(false);
    // Bảng đã giải xong: không còn gì để chơi.
    const done = PUZZLE.solution.join("");
    expect(SudokuParamsSchema.safeParse({ ...PARAMS, entries: done }).success).toBe(false);
    // Hợp lệ: ô cho sẵn trùng số hoặc 0, ô khác số bất kỳ.
    const fine = PUZZLE.givens.map((g, i) => (i === GIVEN ? g : i === EMPTY[0] ? 7 : 0)).join("");
    expect(SudokuParamsSchema.safeParse({ ...PARAMS, entries: fine }).success).toBe(true);
    expect(SudokuParamsSchema.safeParse({ ...PARAMS, seed: 2 ** 31 - 1 }).success).toBe(true);
  });
});

describe("tiến độ mang sang: sàn thời gian + giới hạn (QA)", () => {
  it("ca QA: bảng còn một ô + elapsedMs 0, điền một ô → xong nhưng timeMs ≥ sàn", () => {
    const last = EMPTY[EMPTY.length - 1] ?? 0;
    const entries = PUZZLE.solution.map((d, i) => (i === last ? 0 : d)).join("");
    const floor = SUDOKU_CARRY_MS_PER_CELL * (EMPTY.length - 1);
    const s0 = start({ ...PARAMS, entries, elapsedMs: 0 });
    expect(s0.startedAt).toBe(T0 - floor);
    const done = ok(step(s0, { type: "set", cell: last, value: answer(last) }, 0, T0 + 1_000));
    expect(sudokuResult(done)?.timeMs).toBe(floor + 1_000);
    expect(sudokuResult(done)?.timeMs).toBeGreaterThanOrEqual(30_000);
  });

  it("sàn chỉ đếm ô điền đúng (không tính ô cho sẵn, ô sai, ô trống); không hạ elapsedMs lớn hơn", () => {
    // 3 ô đúng, 2 ô sai, ô cho sẵn ghi lại đúng số của đề.
    const right = EMPTY.slice(0, 3);
    const bad = EMPTY.slice(3, 5);
    const entries = PUZZLE.givens
      .map((g, i) => (right.includes(i) ? answer(i) : bad.includes(i) ? wrong(i) : g))
      .join("");
    expect(start({ ...PARAMS, entries }).startedAt).toBe(T0 - 3 * SUDOKU_CARRY_MS_PER_CELL);
    expect(start({ ...PARAMS, entries, elapsedMs: 90_000 }).startedAt).toBe(T0 - 90_000);
    // Không mang `entries` thì không có sàn.
    expect(start({ ...PARAMS, elapsedMs: 0 }).startedAt).toBe(T0);
  });

  it("kết quả kẹp tối đa 24 giờ (phòng mở quá lâu vẫn ghi được thống kê)", () => {
    const last = EMPTY[EMPTY.length - 1] ?? 0;
    const entries = PUZZLE.solution.map((d, i) => (i === last ? 0 : d)).join("");
    const s0 = start({ ...PARAMS, entries, elapsedMs: SUDOKU_MAX_ELAPSED_MS });
    const done = ok(step(s0, { type: "set", cell: last, value: answer(last) }, 0, T0 + 3_600_000));
    expect(sudokuResult(done)).toEqual({
      levelId: "classic-medium",
      timeMs: SUDOKU_MAX_ELAPSED_MS,
    });
  });
});

describe("applySudoku", () => {
  const cell = EMPTY[0] ?? 0;

  it("điền đúng → ô khoá; điền lại cùng số → trả chính state cũ", () => {
    const s0 = start();
    const res = step(s0, { type: "set", cell, value: answer(cell) }, 2);
    const s1 = ok(res);
    expect(res.ok && res.event).toBeUndefined();
    expect(s1.values[cell]).toBe(answer(cell));
    expect(s1.by[cell]).toBe(2);
    expect(s1.mistakes).toBe(0);
    expect(s0.values[cell]).toBe(0); // state cũ không đổi
    expect(ok(step(s1, { type: "set", cell, value: answer(cell) }, 1))).toBe(s1);
    expect(err(step(s1, { type: "set", cell, value: wrong(cell) }))).toBe("locked");
    expect(err(step(s1, { type: "erase", cell }))).toBe("locked");
    expect(err(step(s1, { type: "hint", cell }))).toBe("locked");
  });

  it("điền sai → còn trên bảng, đếm lỗi, ai cũng ghi đè/xoá được", () => {
    const s0 = start();
    const res = step(s0, { type: "set", cell, value: wrong(cell) }, 1);
    const s1 = ok(res);
    expect(res.ok && res.event).toEqual({ kind: "mistake", cell, value: wrong(cell) });
    expect(s1.values[cell]).toBe(wrong(cell));
    expect(s1.by[cell]).toBe(1);
    expect(s1.mistakes).toBe(1);
    // Điền lại đúng số sai đang có: không đổi, không đếm thêm lỗi.
    expect(ok(step(s1, { type: "set", cell, value: wrong(cell) }, 3))).toBe(s1);
    // Người khác ghi đè bằng số sai khác: thêm một lỗi.
    const other =
      (wrong(cell) % 9) + 1 === answer(cell) ? (answer(cell) % 9) + 1 : (wrong(cell) % 9) + 1;
    const s2 = ok(step(s1, { type: "set", cell, value: other }, 3));
    expect(s2.mistakes).toBe(2);
    expect(s2.by[cell]).toBe(3);
    // Xoá ô sai.
    const s3 = ok(step(s2, { type: "erase", cell }, 0));
    expect(s3.values[cell]).toBe(0);
    expect(s3.by[cell]).toBeNull();
    expect(s3.mistakes).toBe(2);
    // Xoá ô trống: không đổi.
    expect(ok(step(s3, { type: "erase", cell }))).toBe(s3);
    // Ghi đè ô sai bằng số đúng: khoá.
    const s4 = ok(step(s1, { type: "set", cell, value: answer(cell) }, 2));
    expect(s4.values[cell]).toBe(answer(cell));
    expect(s4.mistakes).toBe(1);
  });

  it("ô cho sẵn không sửa được", () => {
    const s0 = start();
    expect(err(step(s0, { type: "set", cell: GIVEN, value: wrong(GIVEN) }))).toBe("given");
    expect(err(step(s0, { type: "set", cell: GIVEN, value: answer(GIVEN) }))).toBe("given");
    expect(err(step(s0, { type: "erase", cell: GIVEN }))).toBe("given");
    expect(err(step(s0, { type: "hint", cell: GIVEN }))).toBe("given");
  });

  it("gợi ý: điền đúng số, đếm gợi ý; không chỉ ô thì sửa ô sai trước", () => {
    const s0 = start();
    const res = step(s0, { type: "hint", cell }, 1);
    const s1 = ok(res);
    expect(res.ok && res.event).toEqual({ kind: "hint", cell, value: answer(cell) });
    expect(s1.values[cell]).toBe(answer(cell));
    expect(s1.hints).toBe(1);
    expect(s1.by[cell]).toBe(1);

    const target = EMPTY[5] ?? 0;
    const sWrong = ok(step(s0, { type: "set", cell: target, value: wrong(target) }));
    const fixed = step(sWrong, { type: "hint" }, 2);
    expect(fixed.ok && fixed.event).toEqual({ kind: "hint", cell: target, value: answer(target) });
    expect(ok(fixed).mistakes).toBe(1);

    // Không ô sai: gợi ý ô `nextHintCell` (ô suy ra được).
    const auto = ok(step(s0, { type: "hint" }));
    const hinted = auto.values.findIndex((v, i) => v !== s0.values[i]);
    expect(hinted).toBe(nextHintCell(PUZZLE, s0.values));
  });

  it("reset xoá ô không cho sẵn, giữ đồng hồ và bộ đếm", () => {
    const s0 = start();
    let s = ok(step(s0, { type: "set", cell, value: wrong(cell) }));
    s = ok(step(s, { type: "hint", cell: EMPTY[1] ?? 0 }));
    const res = step(s, { type: "reset" }, 3);
    const r = ok(res);
    expect(res.ok && res.event).toEqual({ kind: "reset" });
    expect(r.values).toEqual(PUZZLE.givens);
    expect(r.by.every((b) => b === null)).toBe(true);
    expect([r.mistakes, r.hints, r.startedAt]).toEqual([1, 1, T0]);
    expect(ok(step(r, { type: "reset" }))).toBe(r);
  });

  it("điền đủ đúng → xong; sau đó mọi hành động bị từ chối; result có levelId + thời gian", () => {
    let s = start();
    const last = EMPTY[EMPTY.length - 1] ?? 0;
    EMPTY.forEach((c, i) => {
      if (c !== last) s = ok(step(s, { type: "set", cell: c, value: answer(c) }, i % 4));
    });
    expect(s.solvedAt).toBeNull();
    expect(sudokuResult(s)).toBeNull();
    const res = step(s, { type: "set", cell: last, value: answer(last) }, 1, T0 + 600_000);
    const done = ok(res);
    expect(res.ok && res.event).toEqual({ kind: "solved", cell: last, value: answer(last) });
    expect(done.solvedAt).toBe(T0 + 600_000);
    expect(isSolved(done.values, PUZZLE.solution)).toBe(true);
    expect(sudokuResult(done)).toEqual({ levelId: "classic-medium", timeMs: 600_000 });
    for (const a of [
      { type: "set", cell: GIVEN, value: 1 },
      { type: "erase", cell: last },
      { type: "hint" },
      { type: "reset" },
    ] as SudokuAction[]) {
      expect(err(step(done, a))).toBe("solved");
    }
  });

  it("gợi ý điền ô cuối → sự kiện solved", () => {
    let s = start();
    const last = EMPTY[EMPTY.length - 1] ?? 0;
    for (const c of EMPTY)
      if (c !== last) s = ok(step(s, { type: "set", cell: c, value: answer(c) }));
    const res = step(s, { type: "hint" }, 0, T0 + 5_000);
    expect(res.ok && res.event).toEqual({ kind: "solved", cell: last, value: answer(last) });
    expect(ok(res).hints).toBe(1);
  });

  it("hành động sai hình dạng (gọi không qua zod) → invalid", () => {
    const s0 = start();
    const bad = [
      { type: "set", cell: 81, value: 1 },
      { type: "set", cell: -1, value: 1 },
      { type: "set", cell: 1.5, value: 1 },
      { type: "set", cell, value: 0 },
      { type: "set", cell, value: 10 },
      { type: "erase", cell: 99 },
      { type: "hint", cell: 81 },
      { type: "jump" },
    ];
    for (const a of bad) expect(err(step(s0, a as SudokuAction))).toBe("invalid");
  });
});

describe("tiện ích giao diện", () => {
  it("peersOf, cageOf, isSolved", () => {
    const peers = peersOf(40);
    expect(peers).toHaveLength(20);
    peers.push(999);
    expect(peersOf(40)).toHaveLength(20);
    expect(cageOf(PUZZLE)).toEqual(new Array(81).fill(-1));
    const killer = generateSudoku("killer", 2, 7);
    const map = cageOf(killer);
    killer.cages.forEach((cage, k) => {
      for (const c of cage.cells) expect(map[c]).toBe(k);
    });
    expect(map.every((k) => k >= 0)).toBe(true);
    expect(isSolved(PUZZLE.givens, PUZZLE.solution)).toBe(false);
    expect(isSolved(PUZZLE.solution, PUZZLE.solution)).toBe(true);
  });

  it("candidatesOf: loại số ở hàng/cột/khối, Killer thêm tổ hợp lồng", () => {
    const values = PUZZLE.givens;
    for (const c of EMPTY) {
      const cands = candidatesOf(values, c);
      expect(cands).toContain(answer(c));
      for (const p of peersOf(c)) if (values[p]) expect(cands).not.toContain(values[p]);
    }
    // Lồng 2 ô tổng 3 → {1,2}; một ô đã là 2 → ô còn lại chỉ 1.
    const blank = new Array(81).fill(0);
    const cages = [{ cells: [0, 1], sum: 3 }];
    expect(candidatesOf(blank, 0, cages)).toEqual([1, 2]);
    const withTwo = blank.slice();
    withTwo[1] = 2;
    expect(candidatesOf(withTwo, 0, cages)).toEqual([1]);
    expect(candidatesOf(blank, 81)).toEqual([]);
    // Killer thật: đáp án luôn là ứng viên khi bảng chỉ có số đúng.
    const killer = generateSudoku("killer", 3, 99);
    for (let c = 0; c < 81; c++) {
      expect(candidatesOf(killer.givens, c, killer.cages)).toContain(killer.solution[c]);
    }
  });

  it("nextHintCell: ô sai trước, rồi ô suy ra được; xong hết → null", () => {
    const values = PUZZLE.givens.slice();
    const target = EMPTY[10] ?? 0;
    values[target] = wrong(target);
    expect(nextHintCell(PUZZLE, values)).toBe(target);
    values[target] = 0;
    // Ô gợi ý (đơn) có đúng một ứng viên hoặc là chỗ duy nhất của một chữ số → luôn là ô trống.
    const h = nextHintCell(PUZZLE, values);
    expect(h).not.toBeNull();
    expect(values[h ?? 0]).toBe(0);
    // Hàng thiếu đúng một ô → chọn ô đó (ô cuối của đơn vị).
    const full = PUZZLE.solution.slice();
    full[77] = 0;
    expect(nextHintCell(PUZZLE, full)).toBe(77);
    expect(nextHintCell(PUZZLE, PUZZLE.solution)).toBeNull();
  });
});
