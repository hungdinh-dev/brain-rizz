import { describe, expect, it } from "vitest";
import { formatClock } from "@/arcade/shell/time";
import { emptySave, hasProgress, mergeSave, parseSave, solvedCount, withSolve } from "./storage";

describe("parseSave", () => {
  it("chuỗi rỗng / JSON hỏng / kiểu lạ → bản lưu trống", () => {
    expect(parseSave(null)).toEqual(emptySave());
    expect(parseSave("{oops")).toEqual(emptySave());
    expect(parseSave("[1,2]")).toEqual(emptySave());
  });

  it("giữ phần hợp lệ, bỏ phần hỏng", () => {
    const save = parseSave(
      JSON.stringify({
        solved: { "case-01": { best: 61_000 }, "case-02": { best: "nhanh" } },
        progress: {
          "case-03": {
            placement: { khoi: [1, 2], mochi: [1.5, 0], bap: "x" },
            marks: ["0,1", "a,b", 3],
            elapsed: 4200,
          },
          "case-04": "hỏng",
        },
        active: "case-03",
        howToSeen: true,
      }),
    );
    expect(save).toEqual({
      solved: { "case-01": { best: 61_000 } },
      progress: { "case-03": { placement: { khoi: [1, 2] }, marks: ["0,1"], elapsed: 4200 } },
      active: "case-03",
      howToSeen: true,
    });
  });
});

describe("bộ vụ thay đổi (thêm vụ 11–20)", () => {
  it("bản lưu cũ (10 vụ) đọc vào bình thường, vụ mới chưa phá", () => {
    const ids = Array.from({ length: 20 }, (_, i) => `case-${String(i + 1).padStart(2, "0")}`);
    const old = parseSave(
      JSON.stringify({
        solved: { "case-01": { best: 1000 }, "case-10": { best: 2000 } },
        progress: { "case-05": { placement: { khoi: [0, 0] }, marks: [], elapsed: 5 } },
        active: "case-05",
      }),
    );
    expect(solvedCount(old, ids)).toBe(2);
    expect(old.active).toBe("case-05");
  });

  it("chỉ đếm vụ còn trong danh sách (id lạ trong bản lưu không làm tiến độ vượt tổng)", () => {
    const save = parseSave(
      JSON.stringify({ solved: { "case-01": { best: 1 }, "case-99": { best: 2 } } }),
    );
    expect(solvedCount(save, ["case-01", "case-02"])).toBe(1);
  });

  it("ô 7×7 (hàng/cột 6) và gạch ô hai chữ số vẫn hợp lệ", () => {
    const save = parseSave(
      JSON.stringify({
        progress: {
          "case-20": { placement: { khoi: [6, 6] }, marks: ["6,0", "10,11"], elapsed: 1 },
        },
      }),
    );
    expect(save.progress["case-20"]).toEqual({
      placement: { khoi: [6, 6] },
      marks: ["6,0", "10,11"],
      elapsed: 1,
    });
  });

  it("hasProgress: chưa đặt quân, chưa gạch ô thì coi như chưa chơi", () => {
    expect(hasProgress({ placement: {}, marks: [], elapsed: 900 })).toBe(false);
    expect(hasProgress({ placement: {}, marks: ["1,1"], elapsed: 0 })).toBe(true);
    expect(hasProgress({ placement: { khoi: [0, 1] }, marks: [], elapsed: 0 })).toBe(true);
  });
});

describe("withSolve", () => {
  it("lần đầu là kỷ lục; chậm hơn thì giữ kỷ lục cũ; bỏ ván dở và vụ đang mở", () => {
    const start = {
      ...emptySave(),
      progress: { "case-01": { placement: {}, marks: [], elapsed: 10 } },
      active: "case-01",
    };
    const first = withSolve(start, "case-01", 90_000);
    expect(first).toMatchObject({ best: 90_000, newBest: true });
    expect(first.save.progress).toEqual({});
    expect(first.save.active).toBeNull();
    const slower = withSolve(first.save, "case-01", 95_000);
    expect(slower).toMatchObject({ best: 90_000, newBest: false });
    expect(withSolve(slower.save, "case-01", 80_000).newBest).toBe(true);
  });
});

describe("mergeSave", () => {
  const p = (elapsed: number) => ({ placement: {}, marks: [], elapsed });

  it("hợp vụ đã phá, kỷ lục lấy nhỏ hơn", () => {
    const disk = { ...emptySave(), solved: { a: { best: 50 }, b: { best: 70 } } };
    const mine = { ...emptySave(), solved: { a: { best: 60 }, b: { best: 40 }, c: { best: 90 } } };
    expect(mergeSave(disk, mine, null).solved).toEqual({
      a: { best: 50 },
      b: { best: 40 },
      c: { best: 90 },
    });
  });

  it("ván dở: vụ của tab này lấy bản của tab, vụ khác giữ bản trên đĩa", () => {
    const disk = { ...emptySave(), progress: { a: p(1), b: p(2) } };
    const mine = { ...emptySave(), progress: { a: p(10), b: p(20) }, active: "a" };
    const merged = mergeSave(disk, mine, "a");
    expect(merged.progress).toEqual({ a: p(10), b: p(2) });
    expect(merged.active).toBe("a");
  });

  it("tab này xoá ván dở của vụ mình (phá xong / chơi lại) thì xoá cả trên đĩa", () => {
    const disk = { ...emptySave(), progress: { a: p(1), b: p(2) }, howToSeen: true };
    const merged = mergeSave(disk, emptySave(), "a");
    expect(merged.progress).toEqual({ b: p(2) });
    expect(merged.howToSeen).toBe(true);
  });
});

describe("formatClock", () => {
  it("m:ss và h:mm:ss", () => {
    expect(formatClock(0)).toBe("0:00");
    expect(formatClock(65_900)).toBe("1:05");
    expect(formatClock(3_723_000)).toBe("1:02:03");
  });
});
