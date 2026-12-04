import {
  JIGSAW_DIFFICULTIES,
  JIGSAW_LEVELS,
  JIGSAW_PICTURES,
  type JigsawPiecePose,
  jigsawCarryPieces,
  jigsawLevelId,
  jigsawScatter,
} from "@brain-rizz/arcade";
import { describe, expect, it } from "vitest";
import { emptyMyStats } from "@/arcade/stats";
import {
  DEFAULT_GHOST,
  emptySave,
  type JigsawProgress,
  type JigsawSave,
  LEVELS,
  levelIdOf,
  levelOf,
  mergeAccountStats,
  mergeSave,
  needsOverwriteConfirm,
  parseCoopMemo,
  parsePieces,
  parseSave,
  pieceCount,
  resumeFor,
  solvedCount,
  solvedPictures,
  withoutProgress,
  withSolve,
} from "./storage";

const scattered = (d: 0 | 1 | 2 | 3, seed = 7): JigsawPiecePose[] =>
  jigsawCarryPieces(jigsawScatter(d, seed));

const progress = (over: Partial<JigsawProgress> = {}): JigsawProgress => ({
  seed: 7,
  pieces: scattered(0),
  placed: 3,
  moves: 12,
  elapsed: 65_000,
  at: 1_000,
  ...over,
});

describe("màn Ghép Tranh", () => {
  it("32 màn, mã khớp levelId của gói arcade (thống kê server)", () => {
    expect(LEVELS).toHaveLength(32);
    expect(LEVELS.map((l) => l.id)).toEqual(JIGSAW_LEVELS.map((l) => l.levelId));
    for (const p of JIGSAW_PICTURES) {
      for (const d of JIGSAW_DIFFICULTIES) expect(levelIdOf(p, d)).toBe(jigsawLevelId(p, d));
    }
    expect(levelOf("cat-garden-expert")).toMatchObject({ picture: "cat-garden", difficulty: 3 });
    expect(levelOf("khong-co")).toBeNull();
    expect(levelOf(null)).toBeNull();
  });

  it("số mảnh theo độ khó: 12 / 35 / 70 / 108", () => {
    expect(JIGSAW_DIFFICULTIES.map(pieceCount)).toEqual([12, 35, 70, 108]);
  });
});

describe("parsePieces", () => {
  it("nhận đủ mảnh, toạ độ nguyên, góc hợp lệ", () => {
    const pieces = scattered(1);
    expect(parsePieces(pieces, 1)).toEqual(pieces);
    const expert = scattered(3);
    expect(parsePieces(expert, 3)).toEqual(expert);
  });

  it("bỏ thiếu mảnh, sai dạng, toạ độ lẻ / quá giới hạn, mảnh xoay ở độ khó không xoay", () => {
    const pieces = scattered(0);
    expect(parsePieces(pieces.slice(1), 0)).toBeNull();
    expect(parsePieces("x", 0)).toBeNull();
    expect(parsePieces([...pieces.slice(1), [1.5, 0, 0]], 0)).toBeNull();
    expect(parsePieces([...pieces.slice(1), [99_999, 0, 0]], 0)).toBeNull();
    expect(parsePieces([...pieces.slice(1), [0, 0, 1]], 0)).toBeNull();
    expect(parsePieces([...pieces.slice(1), [0, 0]], 0)).toBeNull();
  });
});

describe("parseSave", () => {
  it("chuỗi rỗng / hỏng → bản trống", () => {
    expect(parseSave(null)).toEqual(emptySave());
    expect(parseSave("{oops")).toEqual(emptySave());
    expect(parseSave("[1,2]")).toEqual(emptySave());
    expect(emptySave().ghost).toEqual(DEFAULT_GHOST);
  });

  it("đọc lại bản lưu hợp lệ y nguyên", () => {
    const save: JigsawSave = {
      ...emptySave(),
      solved: { "cat-garden-easy": { best: 90_000, count: 2 } },
      progress: { "cat-garden-easy": progress() },
      picture: JIGSAW_PICTURES[3],
      difficulty: 2,
      active: "cat-garden-easy",
      ghost: [false, true, true, false],
      howToSeen: true,
      hintSeen: true,
    };
    expect(parseSave(JSON.stringify(save))).toEqual(save);
  });

  it("lọc phần hỏng: màn lạ, kỷ lục 0, ván dở sai số mảnh, lựa chọn lạ", () => {
    const raw = JSON.stringify({
      solved: {
        "khong-co-easy": { best: 1000, count: 1 },
        "cat-garden-easy": { best: 0, count: 1 },
        "cat-garden-medium": { best: 5000 },
      },
      progress: {
        "cat-garden-easy": progress({ pieces: scattered(0).slice(2) }),
        "cat-garden-medium": progress({ pieces: scattered(1), placed: 999, elapsed: -5 }),
      },
      picture: "khong-co",
      difficulty: 9,
      active: "khong-co",
      ghost: [1, false],
    });
    const save = parseSave(raw);
    expect(save.solved).toEqual({ "cat-garden-medium": { best: 5000, count: 1 } });
    expect(Object.keys(save.progress)).toEqual(["cat-garden-medium"]);
    expect(save.progress["cat-garden-medium"]).toMatchObject({ placed: 0, elapsed: 0 });
    expect(save.picture).toBe(JIGSAW_PICTURES[0]);
    expect(save.difficulty).toBe(0);
    expect(save.active).toBeNull();
    expect(save.ghost).toEqual(DEFAULT_GHOST);
  });
});

describe("tiến độ", () => {
  it("đã ghép: số màn và số tranh", () => {
    const save = {
      ...emptySave(),
      solved: {
        "cat-garden-easy": { best: 1, count: 1 },
        "cat-garden-expert": { best: 1, count: 1 },
        [levelIdOf(JIGSAW_PICTURES[1], 0)]: { best: 1, count: 1 },
      },
    };
    expect(solvedCount(emptySave())).toBe(0);
    expect(solvedCount(save)).toBe(3);
    expect(solvedPictures(save)).toBe(2);
  });

  it("thẻ Ván đang dở: ưu tiên màn đang chọn, không thì ván lưu gần nhất", () => {
    const a = levelIdOf(JIGSAW_PICTURES[0], 0);
    const b = levelIdOf(JIGSAW_PICTURES[1], 1);
    const save = {
      ...emptySave(),
      progress: { [a]: progress({ at: 5 }), [b]: progress({ pieces: scattered(1), at: 9 }) },
    };
    expect(resumeFor(save, JIGSAW_PICTURES[0], 0)?.level.id).toBe(a);
    expect(resumeFor(save, JIGSAW_PICTURES[2], 2)?.level.id).toBe(b);
    expect(resumeFor(emptySave(), JIGSAW_PICTURES[0], 0)).toBeNull();
    expect(needsOverwriteConfirm(save, a)).toBe(true);
    expect(needsOverwriteConfirm(save, levelIdOf(JIGSAW_PICTURES[3], 3))).toBe(false);
  });

  it("withoutProgress giữ tham chiếu khi không có gì để bỏ", () => {
    const save = { ...emptySave(), progress: { "cat-garden-easy": progress() } };
    expect(withoutProgress(save, "cat-garden-medium")).toBe(save);
    expect(withoutProgress(save, "cat-garden-easy").progress).toEqual({});
  });

  it("withSolve: bỏ ván dở, tăng số lần, kỷ lục chỉ giảm", () => {
    const id = "cat-garden-easy";
    const start = { ...emptySave(), active: id, progress: { [id]: progress() } };
    const first = withSolve(start, id, 80_000);
    expect(first).toMatchObject({ best: 80_000, newBest: true, prev: undefined });
    expect(first.save.solved[id]).toEqual({ best: 80_000, count: 1 });
    expect(first.save.progress[id]).toBeUndefined();
    expect(first.save.active).toBeNull();
    const slower = withSolve(first.save, id, 95_000);
    expect(slower).toMatchObject({ best: 80_000, newBest: false, prev: 80_000 });
    expect(slower.save.solved[id]).toEqual({ best: 80_000, count: 2 });
    const faster = withSolve(slower.save, id, 60_000);
    expect(faster).toMatchObject({ best: 60_000, newBest: true, prev: 80_000 });
  });
});

describe("mergeSave (nhiều tab)", () => {
  const a = "cat-garden-easy";
  const b = "cat-garden-medium";

  it("kỷ lục: hợp hai bên, lấy thời gian nhỏ hơn và số lần lớn hơn", () => {
    const disk = {
      ...emptySave(),
      solved: { [a]: { best: 50, count: 4 }, [b]: { best: 9, count: 1 } },
    };
    const mine = { ...emptySave(), solved: { [a]: { best: 40, count: 2 } } };
    expect(mergeSave(disk, mine, null).solved).toEqual({
      [a]: { best: 40, count: 4 },
      [b]: { best: 9, count: 1 },
    });
  });

  it("ván dở: màn tab này đang chơi lấy bản của tab này (kể cả đã xoá), màn khác lấy đĩa", () => {
    const disk = {
      ...emptySave(),
      progress: { [a]: progress({ moves: 1 }), [b]: progress({ pieces: scattered(1), moves: 2 }) },
    };
    const mine = { ...emptySave(), progress: { [a]: progress({ moves: 30 }) } };
    const merged = mergeSave(disk, mine, a);
    expect(merged.progress[a]?.moves).toBe(30);
    expect(merged.progress[b]?.moves).toBe(2);
    expect(mergeSave(disk, emptySave(), a).progress[a]).toBeUndefined();
    expect(mergeSave(disk, emptySave(), null).progress[a]?.moves).toBe(1);
  });

  it("lựa chọn của tab này; đã xem thì giữ đã xem", () => {
    const disk = { ...emptySave(), howToSeen: true, picture: JIGSAW_PICTURES[5] };
    const mine = { ...emptySave(), hintSeen: true, difficulty: 3 as const };
    const merged = mergeSave(disk, mine, null);
    expect(merged).toMatchObject({
      picture: JIGSAW_PICTURES[0],
      difficulty: 3,
      howToSeen: true,
      hintSeen: true,
    });
  });
});

describe("mergeAccountStats", () => {
  it("gộp kỷ lục tài khoản; không có gì mới thì giữ tham chiếu", () => {
    const id = "cat-garden-hard";
    const save = { ...emptySave(), solved: { [id]: { best: 300_000, count: 1 } } };
    const remote = {
      ...emptyMyStats(),
      levels: {
        [id]: { solves: 3, bestTimeMs: 250_000, coopSolves: 1 },
        "khong-co": { solves: 1, bestTimeMs: 1, coopSolves: 0 },
      },
    };
    const merged = mergeAccountStats(save, remote);
    expect(merged.solved).toEqual({ [id]: { best: 250_000, count: 3 } });
    expect(mergeAccountStats(merged, remote)).toBe(merged);
  });
});

describe("parseCoopMemo (F5 trong phòng)", () => {
  it("đọc mã phòng + ván, bỏ bàn sai dạng", () => {
    const memo = { code: "AB12", picture: JIGSAW_PICTURES[2], difficulty: 1, seed: 42 };
    expect(parseCoopMemo(JSON.stringify(memo))).toEqual(memo);
    const pieces = scattered(1, 42);
    expect(parseCoopMemo(JSON.stringify({ ...memo, pieces }))).toEqual({ ...memo, pieces });
    expect(parseCoopMemo(JSON.stringify({ ...memo, pieces: pieces.slice(1) }))).toEqual(memo);
  });

  it("mã / tranh / độ khó / seed lạ → null", () => {
    const memo = { code: "AB12", picture: JIGSAW_PICTURES[2], difficulty: 1, seed: 42 };
    expect(parseCoopMemo(null)).toBeNull();
    expect(parseCoopMemo("{")).toBeNull();
    expect(parseCoopMemo(JSON.stringify({ ...memo, code: "ab" }))).toBeNull();
    expect(parseCoopMemo(JSON.stringify({ ...memo, picture: "x" }))).toBeNull();
    expect(parseCoopMemo(JSON.stringify({ ...memo, difficulty: 4 }))).toBeNull();
    expect(parseCoopMemo(JSON.stringify({ ...memo, seed: -1 }))).toBeNull();
  });
});
