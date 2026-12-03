import type { CaseDef } from "@brain-rizz/arcade";
import { describe, expect, it } from "vitest";
import { initialPlay, type PlayState, pieceAt, playReducer, restoreBoard } from "./play-state";

const run = (state: PlayState, ...actions: Parameters<typeof playReducer>[1][]) =>
  actions.reduce(playReducer, state);

describe("playReducer", () => {
  it("đặt quân, đặt lại cùng ô thì không ghi lịch sử", () => {
    const s = run(
      initialPlay(),
      { type: "place", piece: "khoi", cell: [0, 1] },
      { type: "place", piece: "khoi", cell: [0, 1] },
    );
    expect(s.board.placement.khoi).toEqual([0, 1]);
    expect(s.past).toHaveLength(1);
  });

  it("đặt vào ô có quân: quân trên bàn thì đổi chỗ, quân từ khay thì đẩy quân kia về khay", () => {
    const base = run(
      initialPlay(),
      { type: "place", piece: "khoi", cell: [0, 0] },
      { type: "place", piece: "mochi", cell: [1, 1] },
    );
    const swapped = playReducer(base, { type: "place", piece: "khoi", cell: [1, 1] });
    expect(swapped.board.placement).toEqual({ khoi: [1, 1], mochi: [0, 0] });
    const pushed = playReducer(base, { type: "place", piece: "bap", cell: [1, 1] });
    expect(pushed.board.placement).toEqual({ khoi: [0, 0], bap: [1, 1] });
  });

  it("gạch ô trống bật/tắt; ô có quân không gạch được; đặt quân xoá gạch", () => {
    let s = run(initialPlay(), { type: "mark", cell: [2, 2] }, { type: "mark", cell: [3, 3] });
    expect(s.board.marks).toEqual(["2,2", "3,3"]);
    s = playReducer(s, { type: "mark", cell: [2, 2] });
    expect(s.board.marks).toEqual(["3,3"]);
    s = playReducer(s, { type: "place", piece: "target", cell: [3, 3] });
    expect(s.board.marks).toEqual([]);
    expect(playReducer(s, { type: "mark", cell: [3, 3] })).toBe(s);
  });

  it("không gạch được ô có đồ chắn", () => {
    const s = initialPlay(undefined, new Set(["1,1"]));
    expect(playReducer(s, { type: "mark", cell: [1, 1] })).toBe(s);
    expect(playReducer(s, { type: "mark", cell: [1, 2] }).board.marks).toEqual(["1,2"]);
  });

  it("hoàn tác / làm lại, thao tác mới xoá nhánh làm lại", () => {
    let s = run(
      initialPlay(),
      { type: "place", piece: "khoi", cell: [0, 0] },
      { type: "remove", piece: "khoi" },
      { type: "undo" },
    );
    expect(s.board.placement.khoi).toEqual([0, 0]);
    s = playReducer(s, { type: "redo" });
    expect(s.board.placement.khoi).toBeUndefined();
    s = run(s, { type: "undo" }, { type: "mark", cell: [1, 1] });
    expect(s.future).toHaveLength(0);
    expect(playReducer(s, { type: "redo" })).toBe(s);
  });

  it("xoá hết rồi hoàn tác được; bàn trống thì xoá hết không ghi lịch sử", () => {
    const empty = initialPlay();
    expect(playReducer(empty, { type: "reset" })).toBe(empty);
    const s = run(empty, { type: "place", piece: "khoi", cell: [0, 0] }, { type: "reset" });
    expect(s.board.placement).toEqual({});
    expect(playReducer(s, { type: "undo" }).board.placement.khoi).toEqual([0, 0]);
  });

  it("pieceAt tìm quân theo ô", () => {
    expect(pieceAt({ khoi: [1, 2] }, [1, 2])).toBe("khoi");
    expect(pieceAt({ khoi: [1, 2] }, [2, 1])).toBeNull();
  });
});

describe("restoreBoard", () => {
  const def = {
    size: 4,
    layout: ["AAAA", "AAAA", "AAAA", "AAAA"],
    rooms: { A: "living" },
    items: ["....", "...T", "....", "...."],
    pieces: [
      { id: "khoi", clues: [] },
      { id: "mochi", clues: [] },
      { id: "target", clues: [] },
    ],
  } as unknown as CaseDef;

  it("bỏ quân lạ, ô ngoài lưới, ô trùng, gạch đè lên quân và gạch trên ô chắn", () => {
    const board = restoreBoard(def, {
      placement: { khoi: [0, 0], mochi: [0, 0], bo: [1, 1], target: [9, 1] },
      marks: ["0,0", "2,2", "2,2", "7,7", "1,3"],
    });
    expect(board).toEqual({ placement: { khoi: [0, 0] }, marks: ["2,2"] });
  });

  it("không có bản lưu thì bàn trống", () => {
    expect(restoreBoard(def)).toEqual({ placement: {}, marks: [] });
  });
});
