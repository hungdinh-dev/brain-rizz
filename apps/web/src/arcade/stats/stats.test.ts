import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { type DetectiveSave, emptySave, parseSave } from "@/arcade/games/chalk-detective/storage";
import {
  ARCADE_ID_PATTERN,
  ARCADE_MAX_TIME_MS,
  ARCADE_MIN_TIME_MS,
  type ArcadeMyStats,
  emptyMyStats,
  mergeStatsIntoSave,
  parseMyStats,
} from "./stats";

/** Phần thuần của thống kê Arcade (CR-029): đọc JSON `arcade_my_stats`, gộp với bản lưu Phá Án. */

const REMOTE: ArcadeMyStats = {
  firstPlayedAt: "2026-11-30T08:15:00.123456+00:00",
  lastPlayedAt: "2026-12-03T10:00:00+00:00",
  plays: 9,
  solves: 5,
  coopSolves: 2,
  totalPlayMs: 1_234_567,
  levels: {
    "case-01": { bestTimeMs: 40_000, solves: 3, coopSolves: 1 },
    "case-02": { bestTimeMs: 90_000, solves: 1, coopSolves: 0 },
    "case-05": { bestTimeMs: 300_000, solves: 1, coopSolves: 1 },
  },
};

describe("parseMyStats", () => {
  it("đọc đúng JSON của RPC", () => {
    expect(parseMyStats(structuredClone(REMOTE))).toEqual(REMOTE);
  });

  it("chưa chơi bao giờ (firstPlayedAt null, levels {}) → thống kê rỗng", () => {
    const raw = {
      firstPlayedAt: null,
      lastPlayedAt: null,
      plays: 0,
      solves: 0,
      coopSolves: 0,
      totalPlayMs: 0,
      levels: {},
    };
    expect(parseMyStats(raw)).toEqual(emptyMyStats());
  });

  it("dữ liệu hỏng / lạ → giá trị rỗng, không ném", () => {
    for (const raw of [null, undefined, "x", 42, [], { levels: [] }]) {
      expect(parseMyStats(raw)).toEqual(emptyMyStats());
    }
    expect(
      parseMyStats({
        firstPlayedAt: "không phải ngày",
        lastPlayedAt: 123,
        plays: -3,
        solves: "7",
        coopSolves: 4,
        totalPlayMs: Number.NaN,
        levels: {
          "case-01": { bestTimeMs: 50_000.5, solves: 2.7, coopSolves: 9 },
          "Case 02": { bestTimeMs: 1_000, solves: 1, coopSolves: 0 },
          "case-03": { bestTimeMs: 0, solves: 1, coopSolves: 0 },
          "case-04": { bestTimeMs: "80000", solves: 1, coopSolves: 0 },
          "case-06": "hỏng",
          "case-07": { bestTimeMs: 61_000 },
        },
      }),
    ).toEqual({
      firstPlayedAt: null,
      lastPlayedAt: null,
      plays: 0,
      solves: 0,
      // Phần chơi chung không vượt tổng số lần phá.
      coopSolves: 0,
      totalPlayMs: 0,
      levels: {
        "case-01": { bestTimeMs: 50_000.5, solves: 2, coopSolves: 2 },
        // Có dòng màn tức là đã phá ít nhất một lần.
        "case-07": { bestTimeMs: 61_000, solves: 1, coopSolves: 0 },
      },
    });
  });
});

describe("mergeStatsIntoSave (Phá Án)", () => {
  function localSave(): DetectiveSave {
    return {
      ...emptySave(),
      solved: { "case-01": { best: 55_000 }, "case-02": { best: 70_000 }, "case-03": { best: 1 } },
      progress: { "case-04": { placement: {}, marks: ["0,1"], elapsed: 12_000 } },
      active: "case-04",
      howToSeen: true,
    };
  }

  it("vụ đã phá lấy hợp, kỷ lục lấy nhỏ hơn; phần còn lại của bản lưu giữ nguyên", () => {
    const local = localSave();
    const before = structuredClone(local);
    const merged = mergeStatsIntoSave(local, REMOTE);
    expect(merged.solved).toEqual({
      "case-01": { best: 40_000 }, // tài khoản nhanh hơn
      "case-02": { best: 70_000 }, // máy này nhanh hơn
      "case-03": { best: 1 }, // chỉ có trên máy
      "case-05": { best: 300_000 }, // chỉ có trên tài khoản
    });
    expect(merged.progress).toEqual(local.progress);
    expect(merged.active).toBe("case-04");
    expect(merged.howToSeen).toBe(true);
    // Không sửa tham số.
    expect(local).toEqual(before);
    // Ghi ra rồi đọc lại bằng storage của Phá Án vẫn y nguyên.
    expect(parseSave(JSON.stringify(merged))).toEqual(merged);
  });

  it("không có gì mới → trả đúng bản lưu cũ (cùng tham chiếu)", () => {
    const local = localSave();
    expect(mergeStatsIntoSave(local, emptyMyStats())).toBe(local);
    const slower: ArcadeMyStats = {
      ...emptyMyStats(),
      levels: { "case-01": { bestTimeMs: 55_000, solves: 1, coopSolves: 0 } },
    };
    expect(mergeStatsIntoSave(local, slower)).toBe(local);
  });

  it("bản lưu trống nhận đủ vụ của tài khoản", () => {
    expect(mergeStatsIntoSave(emptySave(), REMOTE).solved).toEqual({
      "case-01": { best: 40_000 },
      "case-02": { best: 90_000 },
      "case-05": { best: 300_000 },
    });
  });
});

describe("khớp migration 20261203000000_arcade_stats.sql", () => {
  const sql = readFileSync(
    new URL("../../../../../supabase/migrations/20261203000000_arcade_stats.sql", import.meta.url),
    "utf8",
  );

  it("arcade_my_stats trả đúng các khoá mà parseMyStats đọc", () => {
    const fn = sql.slice(sql.indexOf("function public.arcade_my_stats("));
    const body = fn.slice(0, fn.indexOf("$$;"));
    expect(body).toMatch(/returns jsonb/);
    for (const key of [...Object.keys(emptyMyStats()), "bestTimeMs", "solves", "coopSolves"]) {
      expect(body, key).toContain(`'${key}'`);
    }
  });

  it("dạng id và biên thời gian giống DB", () => {
    const patterns = [...sql.matchAll(/!?~ '([^']*)'/g)].map((m) => m[1]);
    expect(patterns.length).toBeGreaterThan(0);
    for (const p of patterns) expect(p).toBe(ARCADE_ID_PATTERN.source);
    const bounds = [...sql.matchAll(/between (\d+) and (\d+)/g)].map((m) => [
      Number(m[1]),
      Number(m[2]),
    ]);
    expect(bounds.length).toBeGreaterThan(0);
    for (const b of bounds) expect(b).toEqual([ARCADE_MIN_TIME_MS, ARCADE_MAX_TIME_MS]);
  });
});
