import {
  JIGSAW_MAX_ELAPSED_MS,
  JIGSAW_MAX_MOVES,
  JigsawParamsSchema,
  jigsawCarryPieces,
  jigsawScatter,
} from "@brain-rizz/arcade";
import { describe, expect, it } from "vitest";
import {
  absoluteRotate,
  coopParams,
  diffFeedback,
  feedbackOf,
  isScattered,
  PENDING_TTL_MS,
  type PendingAction,
  predictState,
  settlePending,
  tallyPlaced,
} from "./play-state";
import { act, fresh, placeHome, solveAll, T0, withPair } from "./test-fixtures";

describe("coopParams (mang bàn sang phòng)", () => {
  const base = { picture: "cat-garden" as const, difficulty: 1 as const, seed: 9 };

  it("bàn chưa đụng: chỉ tranh / độ khó / seed", () => {
    expect(coopParams({ ...base, elapsed: 0, moves: 0 })).toEqual(base);
    expect(coopParams({ ...base, elapsed: null, moves: 0 })).toEqual(base);
  });

  it("mang vị trí mảnh, thời gian, số lần thả; kẹp theo giới hạn và hợp schema", () => {
    const pieces = jigsawCarryPieces(jigsawScatter(1, 9));
    pieces[0] = [pieces[0]?.[0] ?? 0, (pieces[0]?.[1] ?? 0) - 3, 0];
    const p = coopParams({ ...base, pieces, elapsed: 12_345.6, moves: 7 });
    expect(p).toEqual({ ...base, pieces, elapsedMs: 12_346, moves: 7 });
    expect(p.pieces).not.toBe(pieces);
    expect(JigsawParamsSchema.safeParse(p).success).toBe(true);
    const big = coopParams({ ...base, elapsed: 9e9, moves: 9e9 });
    expect(big).toMatchObject({ elapsedMs: JIGSAW_MAX_ELAPSED_MS, moves: JIGSAW_MAX_MOVES });
    expect(coopParams({ ...base, pieces, elapsed: 0, moves: 0 }, true).pieces).toBeUndefined();
  });
});

describe("isScattered", () => {
  it("bàn mới = như lúc rải; thả một mảnh thì khác", () => {
    const s = fresh(0, 4);
    const scatter = jigsawScatter(0, 4);
    expect(isScattered(s, scatter)).toBe(true);
    expect(isScattered(placeHome(s, 3).state, scatter)).toBe(false);
  });
});

describe("absoluteRotate", () => {
  it("Chuyên gia: ra drop tuyệt đối cùng kết quả với rotate", () => {
    const s = fresh(3, 21);
    const abs = absoluteRotate(s, 0, 1, 0, T0);
    expect(abs).toMatchObject({ type: "drop", group: 0, rot: ((s.rot[0] ?? 0) + 1) % 4 });
    if (!abs) return;
    const viaRotate = act(s, { type: "rotate", group: 0, turns: 1 }).state;
    const viaDrop = act(s, abs).state;
    expect(viaDrop.x).toEqual(viaRotate.x);
    expect(viaDrop.y).toEqual(viaRotate.y);
    expect(viaDrop.rot).toEqual(viaRotate.rot);
  });

  it("độ khó không xoay / nhóm không hợp lệ → null", () => {
    expect(absoluteRotate(fresh(0), 0, 1, 0, T0)).toBeNull();
    expect(absoluteRotate(fresh(3), 200, 1, 0, T0)).toBeNull();
  });
});

describe("predictState / settlePending (vẽ trước khi chơi chung)", () => {
  const game = fresh(0, 8);
  const drop: PendingAction = {
    action: { type: "drop", group: 2, x: (game.x[2] ?? 0) - 10, y: game.y[2] ?? 0 },
    at: T0,
  };

  it("không chờ gì → chính state server", () => {
    expect(predictState(game, [], 0, T0)).toBe(game);
  });

  it("áp lần lượt hành động chờ; hành động không còn hợp lệ thì bỏ", () => {
    const shown = predictState(
      game,
      [drop, { action: { type: "drop", group: 99, x: 0, y: 0 }, at: T0 }],
      0,
      T0,
    );
    expect(shown.x[2]).toBe((game.x[2] ?? 0) - 10);
    // Áp lại lên state đã gồm hành động: ra cùng kết quả.
    const twice = predictState(shown, [drop], 0, T0);
    expect(twice.x).toEqual(shown.x);
  });

  it("state của mình về: bỏ hành động đầu hàng chờ; của người khác: giữ", () => {
    const mine = act(game, drop.action, 1).state;
    expect(settlePending([drop], game, mine, 1, T0 + 100)).toEqual([]);
    const theirs = act(game, drop.action, 2).state;
    expect(settlePending([drop], game, theirs, 1, T0 + 100)).toEqual([drop]);
  });

  it("quá hạn → bỏ; ván mới → bỏ hết", () => {
    expect(settlePending([drop], game, game, 1, T0 + PENDING_TTL_MS + 1)).toEqual([]);
    expect(settlePending([drop], game, fresh(0, 9), 1, T0 + 10)).toEqual([]);
  });
});

describe("tallyPlaced", () => {
  it("cộng mảnh mới vào bảng cho ghế vừa thả; ván mới đếm lại", () => {
    const a = fresh(0, 3);
    const b = placeHome(a, 0, 2).state;
    const c = placeHome(b, 5, 1).state;
    let tally = tallyPlaced(new Map(), a, b);
    tally = tallyPlaced(tally, b, c);
    expect(tally).toEqual(
      new Map([
        [2, 1],
        [1, 1],
      ]),
    );
    expect(tallyPlaced(tally, c, fresh(0, 4))).toEqual(new Map());
    expect(tallyPlaced(tally, null, c)).toEqual(new Map());
  });

  it("Rải lại (mảnh trên bảng giảm) → đếm lại từ 0; ghép tiếp sau đó không cộng dồn số cũ", () => {
    const a = fresh(0, 3);
    const one = placeHome(a, 0, 2).state;
    const b = placeHome(one, 1, 2).state;
    const tally = tallyPlaced(tallyPlaced(new Map(), a, one), one, b);
    expect(tally.get(2)).toBe(2);
    const reset = act(b, { type: "reset" }, 1).state;
    expect(reset.startedAt).toBe(b.startedAt);
    const cleared = tallyPlaced(tally, b, reset);
    expect(cleared).toEqual(new Map());
    const again = placeHome(reset, 4, 1).state;
    expect(tallyPlaced(cleared, reset, again)).toEqual(new Map([[1, 1]]));
  });

  it("tổng các ghế không vượt số mảnh đang trên bảng (lỡ sự kiện / số cũ còn sót)", () => {
    const a = fresh(0, 3);
    const b = placeHome(a, 0, 1).state;
    // Số cũ (12) vượt số mảnh trên bảng trước đó (0): bỏ, chỉ đếm mảnh vừa ghép.
    expect(tallyPlaced(new Map([[2, 12]]), a, b)).toEqual(new Map([[1, 1]]));
    const sum = (m: ReadonlyMap<number, number>) => [...m.values()].reduce((n, v) => n + v, 0);
    let tally: ReadonlyMap<number, number> = new Map([[3, 5]]);
    let s = a;
    for (let i = 0; i < 12; i++) {
      const next = placeHome(s, i, i % 3).state;
      tally = tallyPlaced(tally, s, next);
      expect(sum(tally)).toBeLessThanOrEqual(i + 1);
      s = next;
    }
    expect(sum(tally)).toBe(12);
  });
});

describe("diffFeedback (tiếng + câu đọc khi state chung đổi)", () => {
  it("mảnh vào bảng kèm số đã ghép", () => {
    const a = fresh(0, 3);
    expect(diffFeedback(a, placeHome(a, 0).state)).toEqual({ kind: "place", placed: 1 });
  });

  it("hai mảnh dính nhau kèm cỡ nhóm", () => {
    const pair = withPair();
    const before = { ...pair, group: pair.group.map((_, i) => i) };
    expect(diffFeedback(before, pair)).toEqual({ kind: "snap", size: 2 });
  });

  it("ghép xong", () => {
    const a = fresh(0, 3);
    const solved = solveAll(a);
    expect(solved.solvedAt).not.toBeNull();
    const almost = { ...solved, solvedAt: null };
    expect(diffFeedback(almost, solved)).toEqual({ kind: "solved" });
  });

  it("không đổi / ván khác / chưa có trước → null", () => {
    const a = fresh(0, 3);
    expect(diffFeedback(a, a)).toBeNull();
    expect(diffFeedback(null, a)).toBeNull();
    expect(diffFeedback(a, fresh(0, 4))).toBeNull();
    const moved = act(a, { type: "drop", group: 2, x: (a.x[2] ?? 0) - 10, y: a.y[2] ?? 0 }).state;
    expect(diffFeedback(a, moved)).toBeNull();
  });

  it("feedbackOf (một mình)", () => {
    expect(feedbackOf("place")).toBe("place");
    expect(feedbackOf("snap")).toBe("snap");
    expect(feedbackOf("solved")).toBe("solved");
    expect(feedbackOf("reset")).toBeNull();
    expect(feedbackOf(undefined)).toBeNull();
  });
});
