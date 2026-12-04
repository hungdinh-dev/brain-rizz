import {
  generateSudoku,
  peersOf,
  SUDOKU_MAX_COUNTER,
  SUDOKU_MAX_ELAPSED_MS,
  SudokuParamsSchema,
} from "@brain-rizz/arcade";
import { describe, expect, it } from "vitest";
import {
  coopParams,
  hintCellFor,
  initialSolo,
  isTouched,
  maskOf,
  noteBit,
  noteDigits,
  notesAfterBoard,
  type SoloPlay,
  soloReduce,
  UNDO_LIMIT,
  valuesString,
} from "./play-state";

const classic = generateSudoku("classic", 0, 1);
const killer = generateSudoku("killer", 1, 7);
const NOW = 1_000_000;

/** Ô trống thứ `skip`, lời giải của nó và một số sai. */
function emptyCell(puzzle = classic, skip = 0) {
  const cells = puzzle.givens.flatMap((v, i) => (v === 0 ? [i] : []));
  const cell = cells[skip] as number;
  const right = puzzle.solution[cell] as number;
  const wrong = right === 9 ? 1 : right + 1;
  return { cell, right, wrong };
}

const fresh = (puzzle = classic) => initialSolo(puzzle, null, NOW);
const input = (play: SoloPlay, cell: number, digit: number, note = false) =>
  soloReduce(play, { type: "input", cell, digit, note, now: NOW + 1 });

describe("ghi chú (mặt nạ bit)", () => {
  it("noteBit / noteDigits / maskOf khớp nhau", () => {
    expect(noteBit(1)).toBe(1);
    expect(noteBit(9)).toBe(256);
    expect(noteDigits(maskOf([1, 5, 9]))).toEqual([1, 5, 9]);
    expect(noteDigits(0)).toEqual([]);
  });
});

describe("initialSolo", () => {
  it("ván mới: bảng = số cho sẵn, chưa đụng vào", () => {
    const play = fresh();
    expect(play.game.values).toEqual(classic.givens);
    expect(isTouched(play)).toBe(false);
  });

  it("khôi phục ván dở: số, ghi chú (chỉ ô trống), lỗi, gợi ý", () => {
    const { cell, right } = emptyCell();
    const { cell: other } = emptyCell(classic, 1);
    const values = [...classic.givens];
    values[cell] = right;
    const notes = new Array<number>(81).fill(0);
    notes[cell] = 0b11;
    notes[other] = 0b101;
    const play = initialSolo(
      classic,
      { values: valuesString(values), notes, mistakes: 2, hints: 1 },
      NOW,
    );
    expect(play.game.values[cell]).toBe(right);
    expect(play.notes[cell]).toBe(0);
    expect(play.notes[other]).toBe(0b101);
    expect(play.game.mistakes).toBe(2);
    expect(play.game.hints).toBe(1);
  });

  it("bỏ bản lưu đã giải xong hoặc sai dạng", () => {
    const solved = initialSolo(
      classic,
      { values: valuesString(classic.solution), mistakes: 3 },
      NOW,
    );
    expect(solved.game.values).toEqual(classic.givens);
    expect(solved.game.mistakes).toBe(0);
    const bad = initialSolo(classic, { values: "12x" }, NOW);
    expect(bad.game.values).toEqual(classic.givens);
  });
});

describe("soloReduce: điền", () => {
  it("điền đúng → khoá ô; điền lại / xoá ô đã đúng → chặn", () => {
    const { cell, right } = emptyCell();
    const play = input(fresh(), cell, right);
    expect(play.game.values[cell]).toBe(right);
    expect(play.last).toMatchObject({ kind: "fill", cell, value: right });
    expect(isTouched(play)).toBe(true);

    const again = input(play, cell, right === 1 ? 2 : 1);
    expect(again.game.values[cell]).toBe(right);
    expect(again.last).toMatchObject({ kind: "blocked", cell });

    const erased = soloReduce(play, { type: "erase", cell });
    expect(erased.game.values[cell]).toBe(right);
    expect(erased.last?.kind).toBe("blocked");
  });

  it("điền sai → tăng lỗi, báo mistake; xoá được số sai (lỗi giữ nguyên)", () => {
    const { cell, wrong } = emptyCell();
    const play = input(fresh(), cell, wrong);
    expect(play.game.values[cell]).toBe(wrong);
    expect(play.game.mistakes).toBe(1);
    expect(play.last).toMatchObject({ kind: "mistake", cell, value: wrong });
    const erased = soloReduce(play, { type: "erase", cell });
    expect(erased.game.values[cell]).toBe(0);
    expect(erased.last?.kind).toBe("erase");
    expect(erased.game.mistakes).toBe(1);
  });

  it("ô cho sẵn: không điền được", () => {
    const given = classic.givens.findIndex((v) => v !== 0);
    const play = input(fresh(), given, 5);
    expect(play.game.values[given]).toBe(classic.givens[given]);
    expect(play.last?.kind).toBe("blocked");
  });

  it("điền đúng bỏ ghi chú của ô đó và chữ số đó ở ô cùng hàng / cột / khối", () => {
    const { cell, right } = emptyCell();
    const other = right === 1 ? 2 : 1;
    const peer = peersOf(cell).find((c) => classic.givens[c] === 0) as number;
    let play = input(fresh(), peer, right, true);
    play = input(play, peer, other, true);
    play = input(play, cell, right, true);
    expect(play.notes[cell]).toBe(noteBit(right));
    play = input(play, cell, right);
    expect(play.notes[cell]).toBe(0);
    expect(play.notes[peer]).toBe(noteBit(other));
  });

  it("Killer: điền đúng bỏ ghi chú chữ số đó trong cả lồng", () => {
    const cage = killer.cages.find(
      (g) => g.cells.filter((c) => killer.givens[c] === 0).length >= 2,
    );
    expect(cage).toBeDefined();
    const [a, b] = (cage?.cells ?? []).filter((c) => killer.givens[c] === 0) as [number, number];
    const digit = killer.solution[a] as number;
    let play = input(fresh(killer), b, digit, true);
    play = input(play, a, digit);
    expect(play.notes[b]).toBe(0);
  });

  it("giải xong → solved, sau đó mọi thao tác bị bỏ qua", () => {
    let play = fresh();
    const empties = classic.givens.flatMap((v, i) => (v === 0 ? [i] : []));
    for (const c of empties) play = input(play, c, classic.solution[c] as number);
    expect(play.game.solvedAt).not.toBeNull();
    expect(play.last?.kind).toBe("solved");
    expect(soloReduce(play, { type: "undo" })).toBe(play);
  });
});

describe("soloReduce: ghi chú", () => {
  it("bật / tắt ghi chú trên ô trống; ô có số thì chặn", () => {
    const { cell, right } = emptyCell();
    let play = input(fresh(), cell, 3, true);
    play = input(play, cell, 7, true);
    expect(noteDigits(play.notes[cell] ?? 0)).toEqual([3, 7]);
    play = input(play, cell, 3, true);
    expect(noteDigits(play.notes[cell] ?? 0)).toEqual([7]);
    expect(play.last?.kind).toBe("note");

    const filled = input(play, cell, right);
    const blocked = input(filled, cell, 4, true);
    expect(blocked.last?.kind).toBe("blocked");
    expect(blocked.notes[cell]).toBe(0);
  });

  it("xoá trên ô trống bỏ ghi chú; không có ghi chú thì không đổi", () => {
    const { cell } = emptyCell();
    const play = input(fresh(), cell, 3, true);
    const erased = soloReduce(play, { type: "erase", cell });
    expect(erased.notes[cell]).toBe(0);
    expect(soloReduce(erased, { type: "erase", cell })).toBe(erased);
  });

  it("ghi chú tự động: mọi ô trống nhận các số còn có thể (có cả lời giải)", () => {
    const play = soloReduce(fresh(), { type: "autoNotes" });
    expect(play.last?.kind).toBe("auto");
    classic.givens.forEach((v, i) => {
      if (v !== 0) expect(play.notes[i]).toBe(0);
      else expect((play.notes[i] ?? 0) & noteBit(classic.solution[i] as number)).not.toBe(0);
    });
    expect(soloReduce(play, { type: "autoNotes" })).toBe(play);
  });
});

describe("soloReduce: hoàn tác", () => {
  it("khôi phục bảng + ghi chú nhưng giữ lỗi", () => {
    const { cell, wrong } = emptyCell();
    const { cell: other } = emptyCell(classic, 1);
    let play = input(fresh(), other, 4, true);
    play = input(play, cell, wrong);
    expect(play.game.mistakes).toBe(1);
    play = soloReduce(play, { type: "undo" });
    expect(play.game.values[cell]).toBe(0);
    expect(play.game.mistakes).toBe(1);
    expect(play.last?.kind).toBe("undo");
    play = soloReduce(play, { type: "undo" });
    expect(play.notes[other]).toBe(0);
    expect(soloReduce(play, { type: "undo" })).toBe(play);
  });

  it("hoàn tác gợi ý: bỏ số, giữ số lần gợi ý", () => {
    const { cell } = emptyCell();
    let play = soloReduce(fresh(), { type: "hint", cell, now: NOW });
    play = soloReduce(play, { type: "undo" });
    expect(play.game.values[cell]).toBe(0);
    expect(play.game.hints).toBe(1);
  });

  it(`giữ tối đa ${UNDO_LIMIT} bước`, () => {
    const { cell } = emptyCell();
    let play = fresh();
    for (let k = 0; k < UNDO_LIMIT + 20; k++) play = input(play, cell, 1 + (k % 9), true);
    expect(play.past.length).toBe(UNDO_LIMIT);
  });
});

describe("soloReduce: gợi ý", () => {
  it("gợi ý ô chọn: điền đúng, tăng gợi ý, báo hint", () => {
    const { cell, right } = emptyCell();
    const play = soloReduce(fresh(), { type: "hint", cell, now: NOW });
    expect(play.game.values[cell]).toBe(right);
    expect(play.game.hints).toBe(1);
    expect(play.last).toMatchObject({ kind: "hint", cell, value: right });
  });

  it("gợi ý ô đang sai: sửa thành số đúng", () => {
    const { cell, right, wrong } = emptyCell();
    let play = input(fresh(), cell, wrong);
    play = soloReduce(play, { type: "hint", cell, now: NOW });
    expect(play.game.values[cell]).toBe(right);
  });

  it("không chỉ ô: reducer tự chọn một ô trống", () => {
    const play = soloReduce(fresh(), { type: "hint", now: NOW });
    const cell = play.last?.cell as number;
    expect(classic.givens[cell]).toBe(0);
    expect(play.game.values[cell]).toBe(classic.solution[cell]);
  });

  it("hintCellFor: ô trống / sai đang chọn; ô cho sẵn / đã đúng / không chọn → reducer chọn", () => {
    const { cell, right, wrong } = emptyCell();
    const given = classic.givens.findIndex((v) => v !== 0);
    const values = [...classic.givens];
    expect(hintCellFor(classic, values, cell)).toBe(cell);
    values[cell] = wrong;
    expect(hintCellFor(classic, values, cell)).toBe(cell);
    values[cell] = right;
    expect(hintCellFor(classic, values, cell)).toBeUndefined();
    expect(hintCellFor(classic, values, given)).toBeUndefined();
    expect(hintCellFor(classic, values, null)).toBeUndefined();
  });
});

describe("notesAfterBoard (chơi chung: bạn cùng phòng điền)", () => {
  it("số đúng của bạn → bỏ ghi chú ô đó và chữ số đó ở ô liên quan; số sai → chỉ bỏ ô đó", () => {
    const { cell, right, wrong } = emptyCell();
    const peer = peersOf(cell).find((c) => classic.givens[c] === 0) as number;
    const notes = new Array<number>(81).fill(0);
    notes[cell] = maskOf([right, wrong]);
    notes[peer] = maskOf([right, wrong]);
    const next = [...classic.givens];
    next[cell] = right;
    const after = notesAfterBoard(classic, notes, classic.givens, next);
    expect(after[cell]).toBe(0);
    expect(after[peer]).toBe(noteBit(wrong));

    const nextWrong = [...classic.givens];
    nextWrong[cell] = wrong;
    const afterWrong = notesAfterBoard(classic, notes, classic.givens, nextWrong);
    expect(afterWrong[cell]).toBe(0);
    expect(afterWrong[peer]).toBe(notes[peer]);
  });

  it("bảng không đổi → trả đúng mảng cũ", () => {
    const notes = new Array<number>(81).fill(1);
    expect(notesAfterBoard(classic, notes, classic.givens, [...classic.givens])).toBe(notes);
  });
});

describe("coopParams (mang bảng sang phòng)", () => {
  const base = { mode: "classic", difficulty: 0, seed: 1 } as const;

  it("bảng mới: chỉ mode / difficulty / seed", () => {
    expect(coopParams({ ...base, elapsed: 0, mistakes: 0, hints: 0 })).toEqual(base);
    expect(coopParams({ ...base, elapsed: null, mistakes: 0, hints: 0 })).toEqual(base);
  });

  it("mang tiến độ, thời gian, số lỗi, số gợi ý; kẹp vào giới hạn server nhận", () => {
    const { cell, wrong } = emptyCell();
    const values = [...classic.givens];
    values[cell] = wrong;
    const entries = valuesString(values);
    const params = coopParams({
      ...base,
      entries,
      elapsed: 12_345.6,
      mistakes: 3,
      hints: 2,
    });
    expect(params).toEqual({ ...base, entries, elapsedMs: 12_346, mistakes: 3, hints: 2 });
    expect(SudokuParamsSchema.safeParse(params).success).toBe(true);

    const big = coopParams({
      ...base,
      elapsed: SUDOKU_MAX_ELAPSED_MS * 2,
      mistakes: SUDOKU_MAX_COUNTER + 50,
      hints: 1e9,
    });
    expect(big).toMatchObject({
      elapsedMs: SUDOKU_MAX_ELAPSED_MS,
      mistakes: SUDOKU_MAX_COUNTER,
      hints: SUDOKU_MAX_COUNTER,
    });
    expect(SudokuParamsSchema.safeParse(big).success).toBe(true);
  });
});
