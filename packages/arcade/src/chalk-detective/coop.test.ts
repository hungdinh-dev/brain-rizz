import { afterEach, describe, expect, it, vi } from "vitest";
import { COOP_MAX_PLAYERS } from "../coop/protocol";
import { COOP_GAMES, getCoopGame } from "../coop/registry";
import type { CoopActor, CoopApply } from "../coop/types";
import { CHALK_DETECTIVE_CASES } from "./cases";
import {
  type ChalkDetectiveCoopAction,
  ChalkDetectiveCoopActionSchema,
  ChalkDetectiveCoopParamsSchema,
  type ChalkDetectiveCoopState,
  chalkDetectiveCoop as mod,
} from "./coop";
import { checkPlacement } from "./logic";
import type { CaseDef, Cell, PieceId } from "./types";

type State = ChalkDetectiveCoopState;

const A: CoopActor = { id: "sess-a", index: 0 };
const B: CoopActor = { id: "sess-b", index: 1 };
const T0 = 1_700_000_000_000;

// Vụ 1 (4×4): bo, mochi, cam + tang vật. Đồ chắn: bàn ở (0,0), cây ở (3,2). Thủ phạm: cam.
const CASE_01 = CHALK_DETECTIVE_CASES[0] as CaseDef;

function start(caseId = "case-01", now = T0): State {
  return mod.create(mod.paramsSchema.parse({ caseId }), { now });
}

/** Một hành động đi đúng đường của server: schema zod rồi `apply`. */
function step(state: State, action: unknown, actor = A, now = T0 + 1_000): CoopApply<State> {
  return mod.apply(state, ChalkDetectiveCoopActionSchema.parse(action), actor, { now });
}

function ok(res: CoopApply<State>): State {
  if (!res.ok) throw new Error(`Bị từ chối: ${res.error}`);
  return res.state;
}

function err(res: CoopApply<State>): string {
  if (res.ok) throw new Error("Lẽ ra phải bị từ chối");
  return res.error;
}

function run(state: State, actions: ChalkDetectiveCoopAction[], actor = A): State {
  return actions.reduce((s, a) => ok(step(s, a, actor)), state);
}

/** Đặt mọi quân theo lời giải. */
function placeSolution(def: CaseDef, state: State): State {
  return run(
    state,
    def.pieces.map((p) => ({ type: "place", piece: p.id, cell: def.solution[p.id] as Cell })),
  );
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("Phá Án chơi chung — mô-đun co-op", () => {
  it("đăng ký trong COOP_GAMES theo id game Arcade, số ghế trong giới hạn", () => {
    expect(COOP_GAMES["chalk-detective"]).toBe(mod);
    expect(getCoopGame("chalk-detective")).toBe(mod);
    expect(getCoopGame("khong-co")).toBeUndefined();
    // Không lấy nhầm thuộc tính của Object.prototype.
    expect(getCoopGame("toString")).toBeUndefined();
    for (const m of Object.values(COOP_GAMES)) {
      expect(m.minPlayers).toBeGreaterThanOrEqual(1);
      expect(m.maxPlayers).toBeGreaterThanOrEqual(m.minPlayers);
      expect(m.maxPlayers).toBeLessThanOrEqual(COOP_MAX_PLAYERS);
    }
  });

  it("cả 30 vụ đều tạo được ván mới, trống, chưa xong", () => {
    expect(CHALK_DETECTIVE_CASES).toHaveLength(30);
    for (const def of CHALK_DETECTIVE_CASES) {
      const s = start(def.id, T0);
      expect(s).toEqual({
        caseId: def.id,
        placement: {},
        marks: [],
        wrong: [],
        startedAt: T0,
        solvedAt: null,
        solvedBy: null,
      });
      expect(mod.result(s)).toBeNull();
    }
  });

  it("tham số sai bị schema từ chối", () => {
    for (const bad of [{}, { caseId: "case-99" }, { caseId: 1 }, null, "case-01"]) {
      expect(ChalkDetectiveCoopParamsSchema.safeParse(bad).success).toBe(false);
    }
  });

  it("hành động sai hình dạng bị schema từ chối", () => {
    const bad: unknown[] = [
      null,
      {},
      { type: "undo" },
      { type: "place", piece: "khoi" },
      { type: "place", piece: "ai-do", cell: [0, 0] },
      { type: "place", piece: "khoi", cell: [12, 0] },
      { type: "place", piece: "khoi", cell: [-1, 0] },
      { type: "place", piece: "khoi", cell: [0.5, 0] },
      { type: "place", piece: "khoi", cell: [0, 0, 0] },
      { type: "mark", cell: "0,0" },
      { type: "accuse", piece: "target" },
      { type: "accuse" },
    ];
    for (const action of bad) {
      expect(ChalkDetectiveCoopActionSchema.safeParse(action).success, JSON.stringify(action)).toBe(
        false,
      );
    }
  });

  it("đặt quân: đổi chỗ với quân đang đứng, hoặc đẩy quân đó về khay; bỏ gạch ô vừa đặt", () => {
    let s = start();
    s = run(s, [
      { type: "place", piece: "bo", cell: [1, 2] },
      { type: "place", piece: "mochi", cell: [0, 3] },
    ]);
    // bo sang ô của mochi → mochi đổi về chỗ cũ của bo.
    s = ok(step(s, { type: "place", piece: "bo", cell: [0, 3] }));
    expect(s.placement).toEqual({ bo: [0, 3], mochi: [1, 2] });
    // cam (đang ở khay) đặt lên ô của mochi → mochi về khay.
    s = ok(step(s, { type: "place", piece: "cam", cell: [1, 2] }));
    expect(s.placement).toEqual({ bo: [0, 3], cam: [1, 2] });
    // Gạch ô rồi đặt quân lên: gạch biến mất.
    s = ok(step(s, { type: "mark", cell: [2, 1] }));
    expect(s.marks).toEqual(["2,1"]);
    s = ok(step(s, { type: "place", piece: "target", cell: [2, 1] }));
    expect(s.marks).toEqual([]);
    // Ô có đồ chắn vẫn đặt được (như bản một người), checkPlacement báo xung đột.
    s = ok(step(s, { type: "place", piece: "mochi", cell: [0, 0] }));
    expect(checkPlacement(CASE_01, s.placement).conflicts).toContainEqual({
      kind: "blocked",
      piece: "mochi",
    });
  });

  it("cách xếp luôn theo thứ tự quân của vụ (snapshot không phụ thuộc thứ tự đặt)", () => {
    const one = run(start(), [
      { type: "place", piece: "target", cell: [3, 0] },
      { type: "place", piece: "bo", cell: [1, 2] },
    ]);
    const two = run(start(), [
      { type: "place", piece: "bo", cell: [1, 2] },
      { type: "place", piece: "target", cell: [3, 0] },
    ]);
    expect(JSON.stringify(one)).toBe(JSON.stringify(two));
  });

  it("thao tác không đổi gì trả về đúng object cũ (server không tăng version)", () => {
    let s = run(start(), [
      { type: "place", piece: "bo", cell: [1, 2] },
      { type: "mark", cell: [2, 2] },
    ]);
    const same: ChalkDetectiveCoopAction[] = [
      { type: "place", piece: "bo", cell: [1, 2] }, // đặt lại đúng chỗ
      { type: "remove", piece: "cam" }, // cất quân đang ở khay
      { type: "mark", cell: [2, 2] }, // gạch ô đã gạch
      { type: "mark", cell: [1, 2] }, // gạch ô có quân
      { type: "mark", cell: [0, 0] }, // gạch ô có đồ chắn
      { type: "unmark", cell: [3, 3] }, // bỏ gạch ô chưa gạch
    ];
    for (const action of same) {
      const res = step(s, action);
      expect(res.ok).toBe(true);
      expect(res.ok && res.state, JSON.stringify(action)).toBe(s);
    }
    s = run(s, [
      { type: "unmark", cell: [2, 2] },
      { type: "remove", piece: "bo" },
    ]);
    // Bàn trống: xếp lại từ đầu cũng không đổi gì.
    expect(ok(step(s, { type: "reset" }))).toBe(s);
  });

  it("không sửa state cũ (bất biến)", () => {
    const s = run(start(), [
      { type: "place", piece: "bo", cell: [1, 2] },
      { type: "mark", cell: [2, 2] },
    ]);
    const before = JSON.parse(JSON.stringify(s)) as State;
    run(s, [
      { type: "place", piece: "mochi", cell: [1, 2] },
      { type: "unmark", cell: [2, 2] },
      { type: "remove", piece: "bo" },
      { type: "reset" },
    ]);
    expect(s).toEqual(before);
  });

  it("quân không có trong vụ hoặc ô ngoài lưới của vụ bị từ chối", () => {
    const s = start();
    expect(err(step(s, { type: "place", piece: "khoi", cell: [0, 1] }))).toBe("unknown-piece");
    expect(err(step(s, { type: "remove", piece: "khoi" }))).toBe("unknown-piece");
    expect(err(step(s, { type: "place", piece: "bo", cell: [4, 0] }))).toBe("out-of-board");
    expect(err(step(s, { type: "mark", cell: [0, 11] }))).toBe("out-of-board");
    expect(err(step(s, { type: "unmark", cell: [11, 11] }))).toBe("out-of-board");
  });

  it("xếp lại từ đầu: bỏ hết quân và gạch, phát sự kiện cho cả phòng, giữ danh sách buộc tội sai", () => {
    let s = placeSolution(CASE_01, start());
    s = ok(step(s, { type: "accuse", piece: "bo" }));
    const res = step(s, { type: "reset" }, B);
    expect(res).toEqual({
      ok: true,
      state: { ...s, placement: {}, marks: [] },
      event: { kind: "reset", actor: B.id },
    });
    expect(ok(res).wrong).toEqual(["bo"]);
  });

  it("buộc tội: chưa xếp xong thì chưa được; sai thì ghi lại; đúng thì phá xong và khoá ván", () => {
    let s = start("case-01", T0);
    // Chưa đặt đủ quân.
    expect(err(step(s, { type: "accuse", piece: "cam" }))).toBe("not-ready");
    // Đủ quân nhưng còn xung đột (bo và mochi đổi chỗ cho nhau).
    s = placeSolution(CASE_01, s);
    const swapped = ok(step(s, { type: "place", piece: "bo", cell: [0, 3] }));
    expect(checkPlacement(CASE_01, swapped.placement).complete).toBe(true);
    expect(err(step(swapped, { type: "accuse", piece: "cam" }))).toBe("not-ready");

    // Nhân vật không phải nghi phạm của vụ.
    expect(err(step(s, { type: "accuse", piece: "khoi" }))).toBe("not-suspect");

    // Buộc tội sai: ghi vào `wrong`, phát sự kiện; buộc tội lại người đó bị từ chối.
    const wrong = step(s, { type: "accuse", piece: "mochi" }, B);
    expect(wrong).toEqual({
      ok: true,
      state: { ...s, wrong: ["mochi"] },
      event: { kind: "accuse-wrong", actor: B.id, data: { piece: "mochi" } },
    });
    s = ok(wrong);
    expect(err(step(s, { type: "accuse", piece: "mochi" }))).toBe("already-accused");
    expect(mod.result(s)).toBeNull();

    // Buộc tội đúng: giờ phá xong lấy từ ctx.now của server.
    const solved = step(s, { type: "accuse", piece: "cam" }, A, T0 + 83_000);
    expect(solved).toEqual({
      ok: true,
      state: { ...s, solvedAt: T0 + 83_000, solvedBy: A.id },
      event: { kind: "solved", actor: A.id, data: { piece: "cam" } },
    });
    s = ok(solved);
    expect(mod.result(s)).toEqual({ levelId: "case-01", timeMs: 83_000 });

    // Đã phá xong: mọi thao tác bị từ chối.
    for (const action of [
      { type: "place", piece: "bo", cell: [0, 1] },
      { type: "remove", piece: "bo" },
      { type: "mark", cell: [0, 1] },
      { type: "unmark", cell: [0, 1] },
      { type: "reset" },
      { type: "accuse", piece: "cam" },
    ]) {
      expect(err(step(s, action))).toBe("solved");
    }
  });

  it("cả 30 vụ: xếp theo lời giải rồi buộc tội đúng thủ phạm thì phá xong", () => {
    for (const def of CHALK_DETECTIVE_CASES) {
      let s = placeSolution(def, start(def.id, T0));
      expect(checkPlacement(def, s.placement).solved, def.id).toBe(true);
      const innocent = def.pieces.find((p) => p.id !== "target" && p.id !== def.culprit);
      if (innocent) {
        s = ok(step(s, { type: "accuse", piece: innocent.id }));
        expect(mod.result(s), def.id).toBeNull();
      }
      s = ok(step(s, { type: "accuse", piece: def.culprit }, B, T0 + 5_000));
      expect(mod.result(s), def.id).toEqual({ levelId: def.id, timeMs: 5_000 });
      expect(s.solvedBy).toBe(B.id);
    }
  });

  it("tất định: không đọc đồng hồ hay số ngẫu nhiên; cùng chuỗi hành động → cùng state; state là JSON thuần", () => {
    const def = CHALK_DETECTIVE_CASES.at(-1) as CaseDef;
    const play = () => {
      let s = start(def.id, T0);
      s = run(s, [
        { type: "mark", cell: [0, 1] },
        { type: "place", piece: def.pieces[0]?.id as PieceId, cell: [0, 1] },
        { type: "reset" },
      ]);
      s = placeSolution(def, s);
      return ok(step(s, { type: "accuse", piece: def.culprit }, A, T0 + 42_000));
    };
    const now = vi.spyOn(Date, "now").mockImplementation(() => {
      throw new Error("Mô-đun không được gọi Date.now()");
    });
    const random = vi.spyOn(Math, "random").mockImplementation(() => {
      throw new Error("Mô-đun không được gọi Math.random()");
    });
    let a: State;
    let b: State;
    try {
      a = play();
      b = play();
    } finally {
      now.mockRestore();
      random.mockRestore();
    }
    expect(a).toEqual(b);
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
    expect(JSON.parse(JSON.stringify(a))).toEqual(a);
    expect(mod.result(a)).toEqual({ levelId: def.id, timeMs: 42_000 });
  });
});
