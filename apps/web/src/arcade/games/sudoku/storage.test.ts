import { describe, expect, it } from "vitest";
import { emptyMyStats } from "@/arcade/stats";
import {
  emptyCells,
  emptySave,
  LEVELS,
  levelIdOf,
  levelOf,
  mergeAccountStats,
  mergeSave,
  needsOverwriteConfirm,
  parseCoopMemo,
  parseSave,
  resumeFor,
  type SudokuProgress,
  type SudokuSave,
  solvedCount,
  withoutProgress,
  withSolve,
} from "./storage";

const board = (fill: string) => fill.padEnd(81, "0");
const progress = (seed: number, at: number, values = board("53")): SudokuProgress => ({
  seed,
  values,
  notes: new Array<number>(81).fill(0),
  mistakes: 1,
  hints: 2,
  elapsed: 65_000,
  at,
});

describe("tổ hợp chế độ × độ khó", () => {
  it("8 tổ hợp, mã khớp levelId thống kê", () => {
    expect(LEVELS.map((l) => l.id)).toEqual([
      "classic-easy",
      "classic-medium",
      "classic-hard",
      "classic-expert",
      "killer-easy",
      "killer-medium",
      "killer-hard",
      "killer-expert",
    ]);
    expect(levelIdOf("killer", 2)).toBe("killer-hard");
    expect(levelOf("killer-hard")).toEqual({ id: "killer-hard", mode: "killer", difficulty: 2 });
    expect(levelOf("abc")).toBeNull();
    expect(levelOf(null)).toBeNull();
  });
});

describe("parseSave", () => {
  it("chuỗi rỗng / JSON hỏng / kiểu lạ → bản lưu trống", () => {
    expect(parseSave(null)).toEqual(emptySave());
    expect(parseSave("{oops")).toEqual(emptySave());
    expect(parseSave("[1,2]")).toEqual(emptySave());
  });

  it("giữ phần hợp lệ, bỏ phần hỏng và tổ hợp lạ", () => {
    const good = progress(42, 9);
    const save = parseSave(
      JSON.stringify({
        solved: {
          "classic-easy": { best: 61_000, count: 3 },
          "killer-hard": { best: 90_000 },
          "classic-medium": { best: "nhanh" },
          "classic-ultra": { best: 1, count: 1 },
        },
        progress: {
          "classic-easy": good,
          "killer-easy": { ...good, values: "12" },
          "killer-medium": { ...good, seed: -1 },
          "classic-hard": { ...good, notes: [1, 2], mistakes: -3 },
          "nope-easy": good,
        },
        mode: "killer",
        difficulty: 3,
        active: "classic-easy",
        howToSeen: true,
      }),
    );
    expect(save.solved).toEqual({
      "classic-easy": { best: 61_000, count: 3 },
      "killer-hard": { best: 90_000, count: 1 },
    });
    expect(Object.keys(save.progress).sort()).toEqual(["classic-easy", "classic-hard"]);
    expect(save.progress["classic-easy"]).toEqual(good);
    expect(save.progress["classic-hard"]?.notes).toEqual(new Array(81).fill(0));
    expect(save.progress["classic-hard"]?.mistakes).toBe(0);
    expect(save.mode).toBe("killer");
    expect(save.difficulty).toBe(3);
    expect(save.active).toBe("classic-easy");
    expect(save.howToSeen).toBe(true);
  });

  it("độ khó / chế độ / tổ hợp đang mở lạ → mặc định", () => {
    const save = parseSave(JSON.stringify({ mode: "x", difficulty: 7, active: "classic-x" }));
    expect(save.mode).toBe("classic");
    expect(save.difficulty).toBe(0);
    expect(save.active).toBeNull();
  });

  it("lưu rồi đọc lại giữ nguyên", () => {
    const save: SudokuSave = {
      ...emptySave(),
      solved: { "killer-easy": { best: 1234, count: 2 } },
      progress: { "classic-hard": progress(7, 100) },
      mode: "killer",
      difficulty: 1,
      active: "classic-hard",
      howToSeen: true,
    };
    expect(parseSave(JSON.stringify(save))).toEqual(save);
  });
});

describe("ván dở theo tổ hợp", () => {
  const save: SudokuSave = {
    ...emptySave(),
    progress: {
      "classic-easy": progress(1, 100),
      "killer-hard": progress(2, 300),
      "classic-medium": progress(3, 200),
    },
  };

  it("mỗi tổ hợp một bản riêng; bấm Chơi tổ hợp có ván dở thì phải hỏi lại", () => {
    expect(needsOverwriteConfirm(save, "classic-easy")).toBe(true);
    expect(needsOverwriteConfirm(save, "killer-easy")).toBe(false);
  });

  it("bỏ ván dở của một tổ hợp không đụng tổ hợp khác", () => {
    const next = withoutProgress(save, "classic-easy");
    expect(Object.keys(next.progress).sort()).toEqual(["classic-medium", "killer-hard"]);
    expect(withoutProgress(next, "classic-easy")).toBe(next);
  });

  it("thẻ Ván đang dở: tổ hợp đang chọn trước, không có thì ván lưu gần nhất", () => {
    expect(resumeFor(save, "classic", 0)?.id).toBe("classic-easy");
    expect(resumeFor(save, "killer", 0)?.id).toBe("killer-hard");
    expect(resumeFor(emptySave(), "classic", 0)).toBeNull();
  });

  it("đếm ô trống", () => {
    expect(emptyCells(board("53"))).toBe(79);
    expect(emptyCells("1".repeat(81))).toBe(0);
  });
});

describe("withSolve", () => {
  it("giải lần đầu: kỷ lục mới, đếm 1, bỏ ván dở + tổ hợp đang mở", () => {
    const save: SudokuSave = {
      ...emptySave(),
      progress: { "classic-easy": progress(1, 1), "killer-easy": progress(2, 2) },
      active: "classic-easy",
    };
    const r = withSolve(save, "classic-easy", 90_000);
    expect(r).toMatchObject({ best: 90_000, newBest: true, prev: undefined });
    expect(r.save.solved["classic-easy"]).toEqual({ best: 90_000, count: 1 });
    expect(r.save.progress["classic-easy"]).toBeUndefined();
    expect(r.save.progress["killer-easy"]).toBeDefined();
    expect(r.save.active).toBeNull();
  });

  it("giải chậm hơn: giữ kỷ lục cũ, vẫn tăng số lần", () => {
    const save: SudokuSave = {
      ...emptySave(),
      solved: { "classic-easy": { best: 60_000, count: 2 } },
    };
    const r = withSolve(save, "classic-easy", 70_000);
    expect(r).toMatchObject({ best: 60_000, newBest: false, prev: 60_000 });
    expect(r.save.solved["classic-easy"]).toEqual({ best: 60_000, count: 3 });
    expect(solvedCount(r.save)).toBe(1);
  });
});

describe("mergeSave (nhiều tab)", () => {
  it("kỷ lục: hợp hai bên; ván dở: tổ hợp đang chơi theo tab này, còn lại theo đĩa", () => {
    const disk: SudokuSave = {
      ...emptySave(),
      solved: { "classic-easy": { best: 50_000, count: 1 }, "killer-easy": { best: 1, count: 4 } },
      progress: { "classic-easy": progress(1, 1), "killer-hard": progress(9, 9) },
      howToSeen: true,
    };
    const mine: SudokuSave = {
      ...emptySave(),
      solved: { "classic-easy": { best: 70_000, count: 3 } },
      progress: {},
      mode: "killer",
      active: null,
    };
    const merged = mergeSave(disk, mine, "classic-easy");
    expect(merged.solved["classic-easy"]).toEqual({ best: 50_000, count: 3 });
    expect(merged.solved["killer-easy"]).toEqual({ best: 1, count: 4 });
    expect(merged.progress["classic-easy"]).toBeUndefined();
    expect(merged.progress["killer-hard"]).toBeDefined();
    expect(merged.mode).toBe("killer");
    expect(merged.howToSeen).toBe(true);
    // Không chơi tổ hợp nào: ván dở lấy hết từ đĩa
    expect(mergeSave(disk, mine, null).progress["classic-easy"]).toBeDefined();
  });
});

describe("mergeAccountStats", () => {
  it("gộp kỷ lục tài khoản (nhanh hơn / nhiều lần hơn); không mới thì trả đúng bản cũ", () => {
    const save: SudokuSave = {
      ...emptySave(),
      solved: { "classic-easy": { best: 80_000, count: 1 } },
    };
    const remote = {
      ...emptyMyStats(),
      levels: {
        "classic-easy": { bestTimeMs: 70_000, solves: 3, coopSolves: 1 },
        "killer-expert": { bestTimeMs: 400_000, solves: 1, coopSolves: 0 },
        "chalk-case": { bestTimeMs: 1, solves: 9, coopSolves: 0 },
      },
    };
    const merged = mergeAccountStats(save, remote);
    expect(merged.solved).toEqual({
      "classic-easy": { best: 70_000, count: 3 },
      "killer-expert": { best: 400_000, count: 1 },
    });
    expect(mergeAccountStats(merged, remote)).toBe(merged);
  });
});

describe("parseCoopMemo", () => {
  it("đọc đúng dạng, bỏ dữ liệu lạ", () => {
    const memo = { code: "AB2C", mode: "killer", difficulty: 1, seed: 5, notes: [] };
    expect(parseCoopMemo(JSON.stringify(memo))).toEqual({
      ...memo,
      notes: new Array(81).fill(0),
    });
    expect(parseCoopMemo(JSON.stringify({ ...memo, code: "x" }))).toBeNull();
    expect(parseCoopMemo(JSON.stringify({ ...memo, seed: 2 ** 31 }))).toBeNull();
    expect(parseCoopMemo("{")).toBeNull();
    expect(parseCoopMemo(null)).toBeNull();
  });
});
