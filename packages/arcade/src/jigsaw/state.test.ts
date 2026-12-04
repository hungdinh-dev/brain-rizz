import { createRng, deriveSeed } from "@brain-rizz/shared";
import { describe, expect, it } from "vitest";
import {
  jigsawBodyBox,
  jigsawHome,
  jigsawLayout,
  jigsawMemberOrigin,
  jigsawRotateVector,
  jigsawScatter,
} from "./layout";
import {
  applyJigsaw,
  createJigsawState,
  JIGSAW_CARRY_MS_PER_PIECE,
  JIGSAW_MAX_ELAPSED_MS,
  JIGSAW_MAX_MOVES,
  JIGSAW_PARAMS_ISSUES,
  type JigsawAction,
  type JigsawApply,
  JigsawParamsSchema,
  type JigsawPiecePose,
  type JigsawState,
  jigsawCarryPieces,
  jigsawGroupBox,
  jigsawGroupMembers,
  jigsawPlacedCount,
  jigsawResult,
} from "./state";
import {
  JIGSAW_DIFFICULTIES,
  JIGSAW_LEVELS,
  JIGSAW_PICTURES,
  JIGSAW_SNAP,
  type JigsawDifficulty,
  jigsawLevelId,
} from "./types";

const T0 = 1_700_000_000_000;
const EASY = { picture: "cat-garden", difficulty: 0, seed: 4242 } as const;
const EXPERT = { picture: "space-trip", difficulty: 3, seed: 777 } as const;

function start(params: object = EASY, now = T0): JigsawState {
  return createJigsawState(JigsawParamsSchema.parse(params), now);
}

function ok(res: JigsawApply): JigsawState {
  if (!res.ok) throw new Error(`Bị từ chối: ${res.error}`);
  return res.state;
}

function err(res: JigsawApply): string {
  if (res.ok) throw new Error("Lẽ ra phải bị từ chối");
  return res.error;
}

/** Đóng băng sâu để bắt mọi chỗ sửa state cũ. */
function freeze(state: JigsawState): JigsawState {
  for (const arr of [state.x, state.y, state.rot, state.group, state.placed]) Object.freeze(arr);
  return Object.freeze(state);
}

const step = (s: JigsawState, a: JigsawAction, actor = 0, now = T0 + 1_000) =>
  applyJigsaw(freeze(s), a, actor, now);

const home = (s: JigsawState, i: number) => jigsawHome(jigsawLayout(s.difficulty), i);

/**
 * Tham số `pieces` dựng tay: mảnh xếp lưới (bước 200 ngang, 180 dọc) trong khung bàn, x lệch 50 so
 * với mọi cột của bảng → không mảnh nào gần chỗ đúng, không cặp kề nào gần vị trí tương đối đúng.
 */
function gridPieces(difficulty: JigsawDifficulty, rot = (_i: number) => 0): JigsawPiecePose[] {
  const layout = jigsawLayout(difficulty);
  const out: JigsawPiecePose[] = [];
  const { table } = layout;
  const x0 = table.minX + 30 - ((((table.minX + 30) % 100) + 100) % 100) + 50;
  for (let y = table.minY + 10; out.length < layout.count; y += 180) {
    if (y + layout.pieceH > table.maxY) throw new Error("hết chỗ");
    for (let x = x0; x + layout.pieceW <= table.maxX && out.length < layout.count; x += 200) {
      out.push([x, y, rot(out.length)]);
    }
  }
  return out;
}

describe("createJigsawState", () => {
  it("ván mới: mảnh rải theo seed, mỗi mảnh một nhóm, chưa khoá, đồng hồ từ `now`", () => {
    const s = start();
    const scatter = jigsawScatter(0, EASY.seed);
    expect(s).toEqual({
      ...EASY,
      x: scatter.x,
      y: scatter.y,
      rot: scatter.rot,
      group: Array.from({ length: 12 }, (_, i) => i),
      placed: new Array(12).fill(false),
      moves: 0,
      lastBy: null,
      startedAt: T0,
      solvedAt: null,
    });
    // JSON thuần: đi qua `snapshot` không mất gì.
    expect(JSON.parse(JSON.stringify(s))).toEqual(s);
    expect(jigsawResult(s)).toBeNull();
  });

  it("mang bàn sang: suy lại nhóm (mảnh kề khớp chính xác) và mảnh khoá (đúng chỗ, góc 0)", () => {
    const layout = jigsawLayout(0);
    const pieces = gridPieces(0);
    // Mảnh 0, 1 đúng chỗ trên bảng (khoá, cùng nhóm 0). Mảnh 5 + 6 + 10 dính nhau ngoài bảng.
    for (const i of [0, 1]) pieces[i] = [home(start(), i).x, home(start(), i).y, 0];
    const [ax, ay] = pieces[5] as JigsawPiecePose;
    for (const m of [6, 10]) {
      const o = jigsawMemberOrigin(layout, 5, m, ax, ay, 0);
      pieces[m] = [o.x, o.y, 0];
    }
    // Mảnh 3 gần đúng chỗ (lệch 5) — không khoá khi mang sang (chỉ khớp chính xác mới tính).
    pieces[3] = [home(start(), 3).x + 5, home(start(), 3).y, 0];
    const s = start({ ...EASY, pieces, elapsedMs: 90_000, moves: 17 });
    expect(s.group).toEqual([0, 0, 2, 3, 4, 5, 5, 7, 8, 9, 5, 11]);
    expect(s.placed).toEqual([true, true, ...new Array(10).fill(false)]);
    expect(s.startedAt).toBe(T0 - 90_000);
    expect(s.moves).toBe(17);
    expect(jigsawCarryPieces(s)).toEqual(pieces);
    expect(jigsawPlacedCount(s)).toBe(2);
    expect(jigsawGroupMembers(s, 5)).toEqual([5, 6, 10]);
  });

  it("không tin nhóm của máy khách: chỉ vị trí + góc; Chuyên gia nhận nhóm đã xoay", () => {
    const layout = jigsawLayout(3);
    const pieces = gridPieces(3, (i) => (i % 4) as number);
    // Nhóm 13–14–25 xoay 90°, đặt quanh mốc 13.
    const [ax, ay] = pieces[13] as JigsawPiecePose;
    pieces[13] = [ax, ay, 1];
    for (const m of [14, 25]) {
      const o = jigsawMemberOrigin(layout, 13, m, ax, ay, 1);
      pieces[m] = [o.x, o.y, 1];
    }
    // 26 khớp vị trí với 25 nhưng khác góc → không cùng nhóm.
    const o26 = jigsawMemberOrigin(layout, 13, 26, ax, ay, 1);
    pieces[26] = [o26.x, o26.y, 2];
    const s = start({ ...EXPERT, pieces });
    expect(jigsawGroupMembers(s, 13)).toEqual([13, 14, 25]);
    expect(s.group[26]).toBe(26);
    expect(s.placed.every((p) => !p)).toBe(true);
  });

  it("schema từ chối tham số xấu", () => {
    const good = gridPieces(0);
    const solved = good.map((_, i) => [home(start(), i).x, home(start(), i).y, 0]);
    const bad = [
      { ...EASY, picture: "mona-lisa" },
      { ...EASY, difficulty: 4 },
      { ...EASY, difficulty: "1" },
      { ...EASY, seed: -1 },
      { ...EASY, seed: 2 ** 31 },
      { ...EASY, seed: 1.5 },
      { ...EASY, pieces: good.slice(1) },
      { ...EASY, pieces: [...good, [0, 0, 0]] },
      { ...EASY, pieces: good.map((p, i) => (i === 3 ? [p[0], p[1], 1] : p)) },
      { ...EASY, pieces: good.map((p, i) => (i === 3 ? [p[0] + 0.5, p[1], 0] : p)) },
      { ...EASY, pieces: good.map((p, i) => (i === 3 ? [5000, p[1], 0] : p)) },
      { ...EASY, pieces: good.map((p, i) => (i === 3 ? [7000, p[1], 0] : p)) },
      { ...EASY, pieces: good.map((p, i) => (i === 3 ? [p[0], p[1]] : p)) },
      { ...EASY, pieces: good.map((p, i) => (i === 3 ? { x: p[0], y: p[1], rot: 0 } : p)) },
      { ...EASY, pieces: solved },
      { ...EXPERT, pieces: gridPieces(3).map((p, i) => (i === 0 ? [p[0], p[1], 4] : p)) },
      { ...EASY, pieces: new Array(200).fill([0, 0, 0]) },
      { ...EASY, elapsedMs: -1 },
      { ...EASY, elapsedMs: JIGSAW_MAX_ELAPSED_MS + 1 },
      { ...EASY, moves: -1 },
      { ...EASY, moves: 1.5 },
      { ...EASY, moves: JIGSAW_MAX_MOVES + 1 },
      { picture: "cat-garden", difficulty: 0 },
    ];
    for (const p of bad) expect(JigsawParamsSchema.safeParse(p).success).toBe(false);
    const issue = (p: object) => {
      const r = JigsawParamsSchema.safeParse(p);
      return r.success ? null : r.error.issues[0]?.message;
    };
    expect(issue({ ...EASY, pieces: good.slice(1) })).toBe(JIGSAW_PARAMS_ISSUES.count);
    expect(issue({ ...EASY, pieces: solved })).toBe(JIGSAW_PARAMS_ISSUES.solved);
    expect(issue({ ...EASY, pieces: good.map((p, i) => (i ? p : [5000, 0, 0])) })).toBe(
      JIGSAW_PARAMS_ISSUES.bounds,
    );
    expect(issue({ ...EASY, pieces: good.map((p, i) => (i ? p : [p[0], p[1], 2])) })).toBe(
      JIGSAW_PARAMS_ISSUES.rotation,
    );
    // Hợp lệ: bàn dở dang (một mảnh chưa đúng chỗ), Chuyên gia có xoay, biên trên.
    const almost = solved.map((p, i) => (i === 11 ? (good[11] as JigsawPiecePose) : p));
    expect(JigsawParamsSchema.safeParse({ ...EASY, pieces: almost }).success).toBe(true);
    const rotated = gridPieces(3, (i) => i % 4);
    expect(JigsawParamsSchema.safeParse({ ...EXPERT, pieces: rotated }).success).toBe(true);
    expect(JigsawParamsSchema.safeParse({ ...EASY, seed: 2 ** 31 - 1 }).success).toBe(true);
    expect(
      JigsawParamsSchema.safeParse({ ...EASY, elapsedMs: JIGSAW_MAX_ELAPSED_MS, moves: 99_999 })
        .success,
    ).toBe(true);
    // Gọi thẳng không qua zod: `pieces` xấu bị bỏ (rải như đầu), bộ đếm kẹp lại.
    const raw = createJigsawState(
      { ...EASY, pieces: solved as JigsawPiecePose[], elapsedMs: -5, moves: 1e9 },
      T0,
    );
    expect(raw.x).toEqual(jigsawScatter(0, EASY.seed).x);
    expect([raw.startedAt, raw.moves]).toEqual([T0, JIGSAW_MAX_MOVES]);
  });

  it("levelId: 32 màn khớp mẫu thống kê", () => {
    expect(JIGSAW_LEVELS).toHaveLength(32);
    expect(new Set(JIGSAW_LEVELS.map((l) => l.levelId)).size).toBe(32);
    for (const l of JIGSAW_LEVELS) expect(l.levelId).toMatch(/^[a-z0-9-]{1,40}$/);
    expect(jigsawLevelId("cat-garden", 3)).toBe("cat-garden-expert");
    expect(JIGSAW_LEVELS[0]).toEqual({
      picture: "lantern-street",
      difficulty: 0,
      levelId: "lantern-street-easy",
    });
    expect(JIGSAW_PICTURES).toHaveLength(8);
  });
});

describe("bàn mang sang: sàn thời gian + giới hạn (QA)", () => {
  it("ca QA: 108 mảnh lệch 1 đơn vị + elapsedMs 0, thả một lần → xong nhưng timeMs ≥ sàn", () => {
    const layout = jigsawLayout(3);
    const pieces: JigsawPiecePose[] = Array.from({ length: layout.count }, (_, i) => {
      const h = jigsawHome(layout, i);
      return [h.x + 1, h.y, 0];
    });
    const floor = JIGSAW_CARRY_MS_PER_PIECE * layout.count;
    const s0 = start({ ...EXPERT, pieces, elapsedMs: 0 });
    expect(s0.startedAt).toBe(T0 - floor);
    // Khớp nhau chính xác → một nhóm, chưa khoá; thả một lần → xong.
    expect(s0.group.every((g) => g === 0)).toBe(true);
    const done = ok(step(s0, { type: "drop", group: 0, x: 0, y: 0 }, 0, T0 + 1_000));
    expect(done.solvedAt).toBe(T0 + 1_000);
    expect(jigsawResult(done)?.timeMs).toBe(floor + 1_000);
    expect(jigsawResult(done)?.timeMs).toBeGreaterThanOrEqual(54_000);
  });

  it("sàn tính theo mảnh đã có tiến độ: khoá, trong nhóm, hoặc trong ngưỡng hít; không hạ elapsedMs lớn hơn", () => {
    const layout = jigsawLayout(0);
    const pieces = gridPieces(0);
    // 0, 1 đúng chỗ (khoá); 5 + 6 dính nhau; 3 lệch 20 so với chỗ đúng (chưa khoá, trong ngưỡng);
    // 8 cạnh 9 lệch 25 (trong ngưỡng, chưa gộp) → 0, 1, 3, 5, 6, 8, 9 = 7 mảnh.
    for (const i of [0, 1, 3]) {
      const h = jigsawHome(layout, i);
      pieces[i] = [h.x + (i === 3 ? 20 : 0), h.y, 0];
    }
    const [ax, ay] = pieces[5] as JigsawPiecePose;
    pieces[6] = [ax + 100, ay, 0];
    const [bx, by] = pieces[9] as JigsawPiecePose;
    pieces[8] = [bx - 100 + 25, by, 0];
    expect(start({ ...EASY, pieces }).startedAt).toBe(T0 - 7 * JIGSAW_CARRY_MS_PER_PIECE);
    expect(start({ ...EASY, pieces, elapsedMs: 90_000 }).startedAt).toBe(T0 - 90_000);
    // Bàn rải ban đầu mang sang: không mảnh nào có tiến độ → đúng elapsedMs gửi lên.
    const fresh = jigsawCarryPieces(start());
    expect(start({ ...EASY, pieces: fresh, elapsedMs: 1_234 }).startedAt).toBe(T0 - 1_234);
    // Không mang `pieces` thì không có sàn.
    expect(start({ ...EASY, elapsedMs: 0 }).startedAt).toBe(T0);
  });

  it("kết quả kẹp tối đa 24 giờ (phòng mở quá lâu vẫn ghi được thống kê)", () => {
    let s = start({ ...EASY, elapsedMs: JIGSAW_MAX_ELAPSED_MS });
    for (let i = 0; i < s.x.length; i++) {
      const h = home(s, i);
      s = ok(step(s, { type: "drop", group: i, x: h.x, y: h.y }, 0, T0 + 3_600_000));
    }
    expect(s.solvedAt).toBe(T0 + 3_600_000);
    expect(jigsawResult(s)).toEqual({ levelId: "cat-garden-easy", timeMs: JIGSAW_MAX_ELAPSED_MS });
  });

  it("`pieces` kiểm độ dài trước khi duyệt phần tử", () => {
    const junk = new Array(100_000).fill("x");
    const r = JigsawParamsSchema.safeParse({ ...EASY, pieces: junk });
    expect(r.success).toBe(false);
    // Một lỗi duy nhất (độ dài), không phải 100 000 lỗi từng phần tử.
    expect(r.success ? [] : r.error.issues.map((i) => i.code)).toEqual(["too_big"]);
  });
});

describe("applyJigsaw", () => {
  it("thả gần đúng chỗ → hít chính xác vào bảng, khoá; thả nhóm khoá → `placed`", () => {
    const s0 = start({ ...EASY, pieces: gridPieces(0) });
    const h = home(s0, 6);
    const res = step(s0, { type: "drop", group: 6, x: h.x + 20, y: h.y - 15 }, 2);
    const s1 = ok(res);
    expect(res.ok && res.event).toEqual({ kind: "place", group: 6 });
    expect([s1.x[6], s1.y[6], s1.placed[6]]).toEqual([h.x, h.y, true]);
    expect([s1.moves, s1.lastBy]).toEqual([1, 2]);
    expect(s0.placed[6]).toBe(false); // state cũ không đổi
    expect(err(step(s1, { type: "drop", group: 6, x: 0, y: 0 }))).toBe("placed");
    // Ngoài ngưỡng (> 0,3 mảnh) → chỉ dời, không khoá, không sự kiện.
    const far = step(s0, { type: "drop", group: 6, x: h.x + JIGSAW_SNAP + 1, y: h.y }, 1);
    expect(far.ok && far.event).toBeUndefined();
    expect(ok(far).placed[6]).toBe(false);
    expect(ok(far).x[6]).toBe(h.x + JIGSAW_SNAP + 1);
  });

  it("thả lại đúng chỗ cũ → trả chính state cũ; nhóm không tồn tại → `no-group`", () => {
    const s0 = start({ ...EASY, pieces: gridPieces(0) });
    const same = step(s0, { type: "drop", group: 4, x: s0.x[4] ?? 0, y: s0.y[4] ?? 0 });
    expect(ok(same)).toBe(s0);
    expect(err(step(s0, { type: "drop", group: 12, x: 0, y: 0 }))).toBe("no-group");
    expect(err(step(s0, { type: "drop", group: -1, x: 0, y: 0 }))).toBe("no-group");
    expect(err(step(s0, { type: "drop", group: 1.5, x: 0, y: 0 }))).toBe("no-group");
    expect(err(step(s0, { type: "drop", group: 1, x: 0.5, y: 0 }))).toBe("invalid");
    expect(err(step(s0, { type: "rotate", group: 1 }))).toBe("no-rotate");
    expect(err(step(s0, { type: "drop", group: 1, x: 0, y: 0, rot: 1 }))).toBe("no-rotate");
    // Góc 0 ở độ khó không xoay: hợp lệ.
    expect(ok(step(s0, { type: "drop", group: 1, x: 0, y: 500, rot: 0 })).x[1]).toBe(0);
  });

  it("kẹp vào khung bàn: thả ra ngoài thì nhóm nằm ở mép khung", () => {
    const s0 = start({ ...EASY, pieces: gridPieces(0) });
    const { table } = jigsawLayout(0);
    const s1 = ok(step(s0, { type: "drop", group: 7, x: -5000, y: 5000 }));
    expect([s1.x[7], s1.y[7]]).toEqual([table.minX, table.maxY - 100]);
    const s2 = ok(step(s1, { type: "drop", group: 7, x: 5000, y: -5000 }));
    expect([s2.x[7], s2.y[7]]).toEqual([table.maxX - 100, table.minY]);
  });

  it("gộp: mảnh kề đúng vị trí tương đối → căn chính xác, nhóm = chỉ số nhỏ nhất, kéo cả nhóm", () => {
    const layout = jigsawLayout(0);
    const s0 = start({ ...EASY, pieces: gridPieces(0) });
    // Thả mảnh 5 cạnh phải mảnh 4 (lệch 12, −9).
    const res = step(s0, {
      type: "drop",
      group: 5,
      x: (s0.x[4] ?? 0) + 112,
      y: (s0.y[4] ?? 0) - 9,
    });
    const s1 = ok(res);
    expect(res.ok && res.event).toEqual({ kind: "snap", group: 4 });
    expect(jigsawGroupMembers(s1, 4)).toEqual([4, 5]);
    expect([s1.x[5], s1.y[5]]).toEqual([(s0.x[4] ?? 0) + 100, s0.y[4]]);
    // Mốc cũ (5) không còn là nhóm.
    expect(err(step(s1, { type: "drop", group: 5, x: 0, y: 0 }))).toBe("no-group");
    // Mảnh 1 thả trên mảnh 5 (nhóm 4) → nhóm {1, 4, 5}, mảnh 1 căn theo nhóm đứng yên.
    const s2 = ok(
      step(s1, { type: "drop", group: 1, x: (s1.x[5] ?? 0) + 3, y: (s1.y[5] ?? 0) - 100 - 4 }),
    );
    expect(jigsawGroupMembers(s2, 1)).toEqual([1, 4, 5]);
    expect([s2.x[1], s2.y[1]]).toEqual([s1.x[5], (s1.y[5] ?? 0) - 100]);
    expect([s2.x[4], s2.y[4]]).toEqual([s1.x[4], s1.y[4]]);
    // Kéo cả nhóm bằng mốc 1: mọi mảnh đi theo, giữ vị trí tương đối.
    const s3 = ok(step(s2, { type: "drop", group: 1, x: 400, y: 400 }));
    for (const m of [1, 4, 5]) {
      expect([s3.x[m], s3.y[m]]).toEqual([
        jigsawMemberOrigin(layout, 1, m, 400, 400, 0).x,
        jigsawMemberOrigin(layout, 1, m, 400, 400, 0).y,
      ]);
    }
    // Nhóm thả gần đúng chỗ trên bảng → cả nhóm khoá; nhóm đã khoá kéo mảnh kề vào.
    const h1 = home(s3, 1);
    const r4 = step(s3, { type: "drop", group: 1, x: h1.x - 10, y: h1.y + 10 });
    const s4 = ok(r4);
    expect(r4.ok && r4.event).toEqual({ kind: "place", group: 1 });
    for (const m of [1, 4, 5]) expect(s4.placed[m]).toBe(true);
    expect(jigsawPlacedCount(s4)).toBe(3);
    // Mảnh 0 thả gần chỗ của nó cạnh nhóm đã khoá → khoá + gộp vào nhóm 0.
    const r5 = step(s4, { type: "drop", group: 0, x: 25, y: -5 });
    expect(r5.ok && r5.event).toEqual({ kind: "place", group: 0 });
    expect(jigsawGroupMembers(ok(r5), 0)).toEqual([0, 1, 4, 5]);
  });

  it("gộp ở mép khung: căn theo nhóm kia làm lố khung thì cả nhóm được kẹp lại vào trong", () => {
    const { table } = jigsawLayout(0);
    const pieces = gridPieces(0);
    // Mảnh 1 sát mép trái khung (lệch 20 so với chỗ "mảnh 0 ở mép khung" cần).
    pieces[1] = [table.minX + 80, 400, 0];
    const s0 = start({ ...EASY, pieces });
    // Thả mảnh 0 ở mép trái: đúng vị trí tương đối là x = minX − 20 (ngoài khung) → gộp rồi kẹp.
    const res = step(s0, { type: "drop", group: 0, x: table.minX, y: 400 });
    const s1 = ok(res);
    expect(res.ok && res.event).toEqual({ kind: "snap", group: 0 });
    expect(jigsawGroupMembers(s1, 0)).toEqual([0, 1]);
    expect([s1.x[0], s1.x[1], s1.y[0], s1.y[1]]).toEqual([table.minX, table.minX + 100, 400, 400]);
  });

  it("nhóm khoá kéo nhóm rời đang nằm gần đúng chỗ tương đối vào bảng", () => {
    const layout = jigsawLayout(0);
    const pieces = gridPieces(0);
    // Mảnh 2 nằm lệch (−20, 0) so với chỗ đúng → mang sang không khoá.
    const h2 = jigsawHome(layout, 2);
    pieces[2] = [h2.x - 20, h2.y, 0];
    const s0 = start({ ...EASY, pieces });
    expect(s0.placed[2]).toBe(false);
    // Thả mảnh 1 đúng chỗ: khoá, rồi kéo mảnh 2 (cách đúng vị trí tương đối 20) vào.
    const h1 = jigsawHome(layout, 1);
    const s1 = ok(step(s0, { type: "drop", group: 1, x: h1.x, y: h1.y }));
    expect([s1.placed[1], s1.placed[2], s1.x[2]]).toEqual([true, true, h2.x]);
    expect(jigsawGroupMembers(s1, 1)).toEqual([1, 2]);
  });

  it("Chuyên gia: phải xoay về 0 mới khoá; gộp chỉ khi cùng góc; xoay nhóm quanh tâm", () => {
    const layout = jigsawLayout(3);
    const s0 = start({ ...EXPERT, pieces: gridPieces(3, () => 1) });
    const h = home(s0, 13);
    // Đúng chỗ nhưng góc 90° → không khoá.
    const s1 = ok(step(s0, { type: "drop", group: 13, x: h.x, y: h.y }));
    expect(s1.placed[13]).toBe(false);
    // Xoay tại chỗ 3 lần (mảnh lẻ xoay quanh tâm chính nó) → góc 0 → khoá.
    const s2 = ok(step(s1, { type: "rotate", group: 13 }));
    expect([s2.rot[13], s2.x[13], s2.y[13], s2.placed[13]]).toEqual([2, h.x, h.y, false]);
    expect(s2.moves).toBe(s1.moves); // xoay không tính lần thả
    const r3 = step(s2, { type: "rotate", group: 13, turns: 2 });
    expect(r3.ok && r3.event).toEqual({ kind: "place", group: 13 });
    expect(ok(r3).placed[13]).toBe(true);
    expect(err(step(ok(r3), { type: "rotate", group: 13 }))).toBe("placed");
    // Thả kèm góc: `rot` 0 ở đúng chỗ → khoá ngay.
    const h40 = home(s0, 40);
    expect(ok(step(s0, { type: "drop", group: 40, x: h40.x, y: h40.y, rot: 0 })).placed[40]).toBe(
      true,
    );

    // Gộp khi cùng góc (90°): mảnh 15 cạnh phải mảnh 14 → sau xoay 90°, 15 nằm dưới 14.
    const off = jigsawRotateVector(100, 0, 1);
    const base = { x: s0.x[14] ?? 0, y: s0.y[14] ?? 0 };
    const sameRot = step(s0, { type: "drop", group: 15, x: base.x + off.x + 7, y: base.y + off.y });
    expect(jigsawGroupMembers(ok(sameRot), 14)).toEqual([14, 15]);
    // Khác góc → không gộp.
    const diffRot = step(s0, {
      type: "drop",
      group: 15,
      x: base.x + off.x,
      y: base.y + off.y,
      rot: 2,
    });
    expect(jigsawGroupMembers(ok(diffRot), 14)).toEqual([14]);

    // Xoay nhóm {14, 15}: quanh tâm nhóm, mảnh 15 đi theo đúng vị trí tương đối, khung giữ tâm.
    const g = ok(sameRot);
    const before = jigsawGroupBox(g, 14);
    const turned = ok(step(g, { type: "rotate", group: 14 }));
    expect([turned.rot[14], turned.rot[15]]).toEqual([2, 2]);
    const o15 = jigsawMemberOrigin(layout, 14, 15, turned.x[14] ?? 0, turned.y[14] ?? 0, 2);
    expect([turned.x[15], turned.y[15]]).toEqual([o15.x, o15.y]);
    const after = jigsawGroupBox(turned, 14);
    expect(after.minX + after.maxX).toBeCloseTo(before.minX + before.maxX, -1);
    expect(after.minY + after.maxY).toBeCloseTo(before.minY + before.maxY, -1);
    // Xoay 4 lần (1 + 3) quay về đúng chỗ cũ.
    const back = ok(step(turned, { type: "rotate", group: 14, turns: 3 }));
    expect([back.x[14], back.y[14], back.rot[14]]).toEqual([g.x[14], g.y[14], 1]);
  });

  it("reset: rải lại như đầu, giữ đồng hồ + số lần thả; đã như đầu → không đổi", () => {
    const s0 = start();
    expect(ok(step(s0, { type: "reset" }))).toBe(s0);
    const h = home(s0, 0);
    const s1 = ok(step(s0, { type: "drop", group: 0, x: h.x, y: h.y }, 1));
    const res = step(s1, { type: "reset" }, 3);
    const s2 = ok(res);
    expect(res.ok && res.event).toEqual({ kind: "reset" });
    expect({ ...s2, lastBy: null, moves: 0 }).toEqual(s0);
    expect([s2.moves, s2.lastBy, s2.startedAt]).toEqual([1, 3, T0]);
  });

  it("xong ván: mọi mảnh khoá → solved + kết quả; sau đó mọi hành động bị từ chối", () => {
    let s = start({ ...EASY, elapsedMs: 30_000 });
    const n = s.x.length;
    for (let i = 0; i < n - 1; i++) {
      const h = home(s, i);
      const g = s.group[i] ?? i;
      if (s.placed[i]) continue;
      const res = step(s, { type: "drop", group: g, x: h.x, y: h.y }, i % 2);
      s = ok(res);
      expect(res.ok && res.event?.kind).toBe("place");
    }
    expect(jigsawResult(s)).toBeNull();
    const h = home(s, n - 1);
    const res = step(s, { type: "drop", group: n - 1, x: h.x, y: h.y }, 1, T0 + 120_000);
    const done = ok(res);
    expect(res.ok && res.event).toEqual({ kind: "solved", group: 0 });
    expect(done.solvedAt).toBe(T0 + 120_000);
    expect(done.group.every((g) => g === 0)).toBe(true);
    expect(jigsawResult(done)).toEqual({ levelId: "cat-garden-easy", timeMs: 150_000 });
    expect(err(step(done, { type: "reset" }))).toBe("solved");
    expect(err(step(done, { type: "drop", group: 0, x: 0, y: 0 }))).toBe("solved");
  });
});

/**
 * Lỗi bất biến đầu tiên của state (hoặc `null`): toạ độ nguyên, thân mảnh trong khung bàn, mốc nhóm
 * = mảnh nhỏ nhất, nhóm cứng (cùng góc, đúng vị trí tương đối), khoá đồng nhất trong nhóm và chỉ ở
 * đúng chỗ góc 0.
 */
function invariantError(s: JigsawState): string | null {
  const layout = jigsawLayout(s.difficulty);
  const t = layout.table;
  for (let i = 0; i < layout.count; i++) {
    const x = s.x[i] ?? Number.NaN;
    const y = s.y[i] ?? Number.NaN;
    const r = s.rot[i] ?? Number.NaN;
    if (!Number.isInteger(x) || !Number.isInteger(y) || !Number.isInteger(r)) return `số ${i}`;
    const b = jigsawBodyBox(layout, x, y, r);
    if (b.minX < t.minX || b.maxX > t.maxX || b.minY < t.minY || b.maxY > t.maxY) {
      return `ngoài khung ${i}`;
    }
    const g = s.group[i] ?? -1;
    if (g < 0 || g > i || s.group[g] !== g) return `mốc nhóm ${i}`;
    if (s.rot[g] !== r) return `góc nhóm ${i}`;
    const o = jigsawMemberOrigin(layout, g, i, s.x[g] ?? 0, s.y[g] ?? 0, r);
    if (o.x !== x || o.y !== y) return `nhóm không cứng ${i}`;
    if (s.placed[i] !== s.placed[g]) return `khoá lẻ trong nhóm ${i}`;
    const h = jigsawHome(layout, i);
    if (s.placed[i] && (h.x !== x || h.y !== y || r !== 0)) return `khoá sai chỗ ${i}`;
  }
  return null;
}

describe("bất biến reducer (QA)", { timeout: 60_000 }, () => {
  it("chuỗi hành động ngẫu nhiên: state luôn hợp lệ, mang sang phòng suy lại đúng nhóm/khoá", () => {
    let steps = 0;
    for (const difficulty of JIGSAW_DIFFICULTIES) {
      const layout = jigsawLayout(difficulty);
      for (let k = 0; k < 12; k++) {
        const rng = createRng(deriveSeed(0x9a, difficulty * 100 + k));
        let s = createJigsawState({ picture: "cat-garden", difficulty, seed: k * 31 + 5 }, T0);
        for (let n = 0; n < 250 && s.solvedAt === null; n++) {
          const anchors = s.group.filter((g, i) => g === i && !s.placed[i]);
          const g = rng.pick(anchors);
          const roll = rng.next();
          const rot = layout.rotates ? { rot: rng.next() < 0.7 ? 0 : rng.int(0, 3) } : {};
          let action: JigsawAction;
          if (roll < 0.45) {
            // Gần đúng chỗ trên bảng (trong / ngoài ngưỡng hít).
            const h = jigsawHome(layout, g);
            action = {
              type: "drop",
              group: g,
              x: h.x + rng.int(-40, 40),
              y: h.y + rng.int(-40, 40),
              ...rot,
            };
          } else if (roll < 0.7) {
            // Bất kỳ đâu trong giới hạn toạ độ (kể cả xa ngoài khung bàn → bị kẹp).
            action = {
              type: "drop",
              group: g,
              x: rng.int(-6000, 6000),
              y: rng.int(-6000, 6000),
              ...rot,
            };
          } else if (roll < 0.85 && layout.rotates) {
            action = { type: "rotate", group: g, turns: rng.int(1, 3) };
          } else if (roll < 0.995) {
            // Quanh một mảnh khác (để có gộp nhóm).
            const q = rng.int(0, layout.count - 1);
            action = {
              type: "drop",
              group: g,
              x: (s.x[q] ?? 0) + rng.int(-250, 250),
              y: (s.y[q] ?? 0) + rng.int(-250, 250),
            };
          } else {
            action = { type: "reset" };
          }
          const res = applyJigsaw(freeze(s), action, k % 4, T0 + n);
          if (!res.ok) {
            if (res.error !== "no-rotate") expect.fail(`${difficulty}/${k}/${n}: lỗi ${res.error}`);
            continue;
          }
          const why = invariantError(res.state);
          if (why) expect.fail(`${difficulty}/${k}/${n}: ${why} sau ${JSON.stringify(action)}`);
          s = res.state;
          steps++;
          if (s.solvedAt !== null || n % 10 !== 0) continue;
          // "Chơi cùng bạn" giữa chừng: server suy lại y hệt nhóm và mảnh khoá.
          const carried = JigsawParamsSchema.safeParse({ ...s, pieces: jigsawCarryPieces(s) });
          if (!carried.success) expect.fail(`${difficulty}/${k}/${n}: bàn dở bị từ chối`);
          const again = createJigsawState(carried.data, T0);
          expect([again.group, again.placed]).toEqual([s.group, s.placed]);
        }
      }
    }
    expect(steps).toBeGreaterThan(5_000);
  });

  it("trường hợp xấu: 108 mảnh gần khớp nhau → một lần thả gộp dây chuyền cả bàn, nhanh", () => {
    const layout = jigsawLayout(3);
    // Mọi mảnh đúng vị trí tương đối, dời xuống dưới bảng, lệch xen kẽ 1 đơn vị (không khớp chính
    // xác → mang sang vẫn là 108 nhóm rời).
    const pieces: JigsawPiecePose[] = Array.from({ length: layout.count }, (_, i) => {
      const h = jigsawHome(layout, i);
      const j = ((i % layout.cols) + Math.floor(i / layout.cols)) % 2;
      return [h.x + 150 + j, h.y + 1000 + j, 0];
    });
    const s0 = start({ ...EXPERT, pieces });
    expect(new Set(s0.group).size).toBe(layout.count);
    const drop: JigsawAction = {
      type: "drop",
      group: 107,
      x: s0.x[107] ?? 0,
      y: (s0.y[107] ?? 0) + 2,
    };
    const res = step(s0, drop);
    const s1 = ok(res);
    expect(res.ok && res.event).toEqual({ kind: "snap", group: 0 });
    expect(s1.group.every((g) => g === 0)).toBe(true);
    expect(invariantError(s1)).toBeNull();
    // Cả bàn là một nhóm: một lần thả gần đúng chỗ → xong.
    const done = ok(step(s1, { type: "drop", group: 0, x: 12, y: -9 }));
    expect(done.solvedAt).not.toBeNull();
    // Đo: trung vị ≈ 0,2 ms trên máy dev; ngưỡng rộng để không chập chờn trên CI.
    const clock = (globalThis as unknown as { performance: { now(): number } }).performance;
    const times: number[] = [];
    for (let k = 0; k < 40; k++) {
      const t0 = clock.now();
      applyJigsaw(s0, drop, 0, T0);
      times.push(clock.now() - t0);
    }
    times.sort((a, b) => a - b);
    expect(times[20]).toBeLessThan(5);
  });
});

describe("đúng một đáp án", { timeout: 180_000 }, () => {
  /** Mọi tranh × độ khó, vài seed mỗi màn. */
  const SEEDS = 12;

  it("thả từng mảnh vào đúng chỗ theo thứ tự ngẫu nhiên → xong; snapshot 108 mảnh gọn", () => {
    let biggest = 0;
    for (const picture of JIGSAW_PICTURES) {
      for (const difficulty of JIGSAW_DIFFICULTIES) {
        for (let k = 0; k < SEEDS; k++) {
          const seed = deriveSeed(0xbeef + difficulty, k) & 0x7fffffff;
          const rng = createRng(seed ^ 0x55);
          let s = createJigsawState({ picture, difficulty, seed }, T0);
          biggest = Math.max(biggest, JSON.stringify(s).length);
          const order = rng.shuffle(s.x.map((_, i) => i));
          let drops = 0;
          for (const i of order) {
            if (s.placed[i]) continue;
            const g = s.group[i] ?? i;
            const h = home(s, g);
            const res = applyJigsaw(
              s,
              { type: "drop", group: g, x: h.x, y: h.y, ...(difficulty === 3 ? { rot: 0 } : {}) },
              0,
              T0 + 1,
            );
            s = ok(res);
            drops++;
            if (!s.placed[i]) expect.fail(`${picture}/${difficulty}/${seed}: mảnh ${i} không khoá`);
            biggest = Math.max(biggest, JSON.stringify(s).length);
          }
          if (s.solvedAt === null) expect.fail(`${picture}/${difficulty}/${seed}: chưa xong`);
          expect(drops).toBe(s.x.length);
          expect(jigsawResult(s)?.levelId).toBe(jigsawLevelId(picture, difficulty));
        }
      }
    }
    // Snapshot lớn nhất (Chuyên gia, 108 mảnh) đo được ~2,3 KB.
    expect(biggest).toBeLessThan(3_000);
  });

  it("mảnh chỉ khoá ở đúng chỗ của nó: thả vào chỗ mảnh khác không khoá, không gộp sai", () => {
    for (const difficulty of JIGSAW_DIFFICULTIES) {
      for (let k = 0; k < 40; k++) {
        const seed = deriveSeed(0xf00d + difficulty, k) & 0x7fffffff;
        const rng = createRng(seed);
        let base = createJigsawState({ picture: "coral-reef", difficulty, seed }, T0);
        const n = base.x.length;
        // Khoá sẵn khoảng một nửa số mảnh (đúng chỗ) để có hàng xóm trên bảng.
        for (const i of rng.shuffle(base.x.map((_, j) => j)).slice(0, n >> 1)) {
          if (base.placed[i]) continue;
          const g = base.group[i] ?? i;
          const h = home(base, g);
          base = ok(
            applyJigsaw(
              base,
              { type: "drop", group: g, x: h.x, y: h.y, rot: difficulty === 3 ? 0 : undefined },
              0,
              T0,
            ),
          );
        }
        const loose = base.x.map((_, i) => i).filter((i) => !base.placed[i] && base.group[i] === i);
        for (let trial = 0; trial < 6 && loose.length > 0; trial++) {
          const i = rng.pick(loose);
          let j = rng.int(0, n - 1);
          if (j === i) j = (j + 1) % n;
          const h = home(base, j);
          const s = ok(
            applyJigsaw(
              base,
              { type: "drop", group: i, x: h.x, y: h.y, rot: difficulty === 3 ? 0 : undefined },
              0,
              T0,
            ),
          );
          if (s.placed[i]) expect.fail(`độ khó ${difficulty}/${seed}: mảnh ${i} khoá ở chỗ ${j}`);
          if (s.group[i] !== i || s.group.some((g, m) => m !== i && g === i)) {
            expect.fail(`độ khó ${difficulty}/${seed}: mảnh ${i} gộp sai ở chỗ ${j}`);
          }
          expect(jigsawPlacedCount(s)).toBe(jigsawPlacedCount(base));
        }
      }
    }
  });
});
