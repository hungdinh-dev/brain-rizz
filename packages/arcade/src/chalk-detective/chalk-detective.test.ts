import { CHARACTER_IDS } from "@brain-rizz/shared";
import { describe, expect, it } from "vitest";
import { CHALK_DETECTIVE_CASES } from "./cases";
import {
  cellItem,
  cellRoom,
  cellRoomKey,
  checkPlacement,
  clueStatus,
  culpritOf,
  factStatus,
  isBlocked,
  nextHint,
  solveCase,
} from "./logic";
import type { CaseDef, Cell, Clue, Fact, PieceId, Placement, RoomKind } from "./types";
import { BLOCKING_ITEMS, ITEM_CODES, ROOM_KINDS, TARGET_KINDS } from "./types";

/** Đồng hồ đo tốc độ bộ giải trong test (package không nạp kiểu Node). */
const clock = (globalThis as unknown as { performance: { now(): number } }).performance;

/** Nhân vật luôn mở khoá — chỉ những bạn này được làm nghi phạm. */
const ALLOWED_SUSPECTS: readonly PieceId[] = ["khoi", "bo", "mochi", "bap", "cam", "tron"];
/** Từ lưới 8×8 trở lên: thêm 6 bạn đồng hành mở khoá theo thành tích. */
const ALL_SUSPECTS: readonly PieceId[] = CHARACTER_IDS;

function suspectsFor(size: number): readonly PieceId[] {
  return size >= 8 ? ALL_SUSPECTS : ALLOWED_SUSPECTS;
}

/** Lưới lớn nhất có trong dữ liệu. */
const MAX_SIZE = 12;

function sortPlacement(p: Placement): string {
  return JSON.stringify(Object.entries(p).sort(([a], [b]) => a.localeCompare(b)));
}

function allCells(size: number): Cell[] {
  const out: Cell[] = [];
  for (let r = 0; r < size; r++) for (let c = 0; c < size; c++) out.push([r, c]);
  return out;
}

/** Số ô của phòng `key` nối được với ô đầu tiên của nó (loang 4 hướng). */
function floodSize(def: CaseDef, key: string): number {
  const cells = allCells(def.size).filter((cell) => cellRoomKey(def, cell) === key);
  if (cells.length === 0) return 0;
  const seen = new Set<string>();
  const stack: Cell[] = [cells[0]!];
  while (stack.length > 0) {
    const [r, c] = stack.pop()!;
    const id = `${r},${c}`;
    if (seen.has(id)) continue;
    seen.add(id);
    for (const [dr, dc] of [
      [-1, 0],
      [1, 0],
      [0, -1],
      [0, 1],
    ] as const) {
      const nr = r + dr;
      const nc = c + dc;
      if (nr < 0 || nc < 0 || nr >= def.size || nc >= def.size) continue;
      if (cellRoomKey(def, [nr, nc]) === key) stack.push([nr, nc]);
    }
  }
  return seen.size === cells.length ? seen.size : -1;
}

/** Manh mối "chỉ thẳng" (phòng / đồ vật / hàng / cột / góc) — vụ nâng cao dùng hạn chế. */
const DIRECT_CLUES: readonly Clue["type"][] = ["inRoom", "onItem", "inRow", "inCol", "corner"];
/** Manh mối nâng cao (vụ 11+). */
const ADVANCED_CLUES: readonly Clue["type"][] = [
  "notBesideItem",
  "notSameRoomAs",
  "diagonalTo",
  "between",
  "inRoomOneOf",
  "notEdge",
];

/** Số manh mối (kể cả dữ kiện chung) bỏ đi mà vụ vẫn có đúng một lời giải. */
function redundantClues(def: CaseDef): number {
  let count = 0;
  (def.facts ?? []).forEach((_, i) => {
    const facts = def.facts!.filter((_, j) => j !== i);
    if (solveCase({ ...def, facts }, 2).length === 1) count++;
  });
  for (const piece of def.pieces) {
    piece.clues.forEach((_, i) => {
      const reduced: CaseDef = {
        ...def,
        pieces: def.pieces.map((p) =>
          p.id === piece.id ? { ...p, clues: p.clues.filter((_, j) => j !== i) } : p,
        ),
      };
      if (solveCase(reduced, 2).length === 1) count++;
    });
  }
  return count;
}

/** Kích thước + độ khó mong đợi của vụ thứ i (từ 0). */
function expectedShape(i: number): { size: number; tier: number } {
  if (i < 3) return { size: 4, tier: 1 };
  if (i < 7) return { size: 5, tier: 2 };
  if (i < 10) return { size: 6, tier: 3 };
  if (i < 15) return { size: 6, tier: 4 };
  if (i < 20) return { size: 7, tier: 5 };
  // Vụ 21–30: 8×8, 8×8, 9×9, 9×9 (tier 5) rồi 10×10 … 12×12 (tier 6, Siêu khó).
  const size = 8 + Math.floor((i - 20) / 2);
  return { size, tier: size >= 10 ? 6 : 5 };
}

describe("dữ liệu 30 vụ án", () => {
  it("có 30 vụ, id tuần tự, độ lớn 4×4 → 12×12 và độ khó 1 → 6 không giảm", () => {
    expect(CHALK_DETECTIVE_CASES).toHaveLength(30);
    CHALK_DETECTIVE_CASES.forEach((def, i) => {
      expect(def.id).toBe(`case-${String(i + 1).padStart(2, "0")}`);
      expect({ size: def.size, tier: def.tier }).toEqual(expectedShape(i));
      expect(def.size).toBeGreaterThanOrEqual(4);
      expect(def.size).toBeLessThanOrEqual(MAX_SIZE);
      expect(def.tier).toBeGreaterThanOrEqual(1);
      expect(def.tier).toBeLessThanOrEqual(6);
      if (i > 0) expect(def.tier).toBeGreaterThanOrEqual(CHALK_DETECTIVE_CASES[i - 1]!.tier);
    });
  });

  it("vụ 7×7 có đủ 6 nghi phạm; vụ 13+ có ≥ 1 dữ kiện chung", () => {
    CHALK_DETECTIVE_CASES.forEach((def, i) => {
      if (def.size === 7) {
        const ids = def.pieces.map((p) => p.id).filter((id) => id !== "target");
        expect([...ids].sort()).toEqual([...ALLOWED_SUSPECTS].sort());
      }
      if (i >= 12) expect(def.facts?.length ?? 0, def.id).toBeGreaterThanOrEqual(1);
      if (i >= 20) expect(def.facts?.length ?? 0, def.id).toBeGreaterThanOrEqual(2);
    });
  });

  it("vụ lưới ≥ 8×8: N−1 nghi phạm khác nhau trong 12 nhân vật, có dùng nhân vật mới", () => {
    const big = CHALK_DETECTIVE_CASES.filter((d) => d.size >= 8);
    expect(big.length).toBe(10);
    const used = new Set<PieceId>();
    for (const def of big) {
      const ids = def.pieces.map((p) => p.id).filter((id) => id !== "target");
      expect(ids.length, def.id).toBe(def.size - 1);
      expect(new Set(ids).size, def.id).toBe(ids.length);
      for (const id of ids) {
        expect(ALL_SUSPECTS).toContain(id);
        used.add(id);
      }
    }
    for (const id of ALL_SUSPECTS) expect(used.has(id), id).toBe(true);
  });

  it("vụ 21+: ≤ 3 manh mối chỉ thẳng một ô (inRow / inCol / onItem)", () => {
    for (const def of CHALK_DETECTIVE_CASES.slice(20)) {
      const clues = def.pieces.flatMap((p) => p.clues);
      const pinpoint = clues.filter(
        (c) => c.type === "inRow" || c.type === "inCol" || c.type === "onItem",
      ).length;
      expect(pinpoint, def.id).toBeLessThanOrEqual(3);
    }
  });

  it("vụ 11+ dựa vào manh mối nâng cao, ít manh mối chỉ thẳng (≤ 2; lưới ≥ 8×8: ≤ 3)", () => {
    for (const def of CHALK_DETECTIVE_CASES.slice(10)) {
      const clues = def.pieces.flatMap((p) => p.clues);
      const direct = clues.filter((c) => DIRECT_CLUES.includes(c.type)).length;
      const advanced = clues.filter((c) => ADVANCED_CLUES.includes(c.type)).length;
      expect(direct, def.id).toBeLessThanOrEqual(def.size >= 8 ? 3 : 2);
      expect(advanced, def.id).toBeGreaterThanOrEqual(3);
      expect(new Set(clues.map((c) => c.type)).size, def.id).toBeGreaterThanOrEqual(5);
    }
  });

  it("bộ manh mối nâng cao đều được dùng ít nhất một lần", () => {
    const used = new Set(
      CHALK_DETECTIVE_CASES.flatMap((d) => d.pieces.flatMap((p) => p.clues)).map((c) => c.type),
    );
    for (const type of ADVANCED_CLUES) expect(used.has(type), type).toBe(true);
  });

  it("thủ phạm được đổi giữa các vụ và mọi nghi phạm cho phép đều xuất hiện", () => {
    const culprits = CHALK_DETECTIVE_CASES.map((d) => d.culprit);
    for (let i = 1; i < culprits.length; i++) expect(culprits[i]).not.toBe(culprits[i - 1]);
    const used = new Set(CHALK_DETECTIVE_CASES.flatMap((d) => d.pieces.map((p) => p.id)));
    for (const id of ALLOWED_SUSPECTS) expect(used.has(id)).toBe(true);
  });

  for (const def of CHALK_DETECTIVE_CASES) {
    describe(def.id, () => {
      it("bản đồ đúng kích thước, ký tự hợp lệ, phòng liền nhau và không trùng loại", () => {
        expect(TARGET_KINDS).toContain(def.target);
        expect(def.layout).toHaveLength(def.size);
        expect(def.items).toHaveLength(def.size);
        for (const row of def.layout) {
          expect(row).toHaveLength(def.size);
          for (const ch of row) expect(Object.keys(def.rooms)).toContain(ch);
        }
        for (const row of def.items) {
          expect(row).toHaveLength(def.size);
          for (const ch of row) expect(ch === "." || ch in ITEM_CODES).toBe(true);
        }
        const kinds = Object.values(def.rooms);
        expect(new Set(kinds).size).toBe(kinds.length);
        for (const kind of kinds) expect(ROOM_KINDS).toContain(kind);
        const roomCount = kinds.length;
        const [minRooms, maxRooms] =
          def.size === 4 ? [2, 3] : def.size === 5 ? [3, 4] : def.size <= 7 ? [4, 6] : [6, 10];
        expect(roomCount).toBeGreaterThanOrEqual(minRooms);
        expect(roomCount).toBeLessThanOrEqual(maxRooms);
        for (const key of Object.keys(def.rooms)) {
          expect(floodSize(def, key), `phòng ${key} liền nhau`).toBeGreaterThan(0);
          const free = allCells(def.size).filter(
            (cell) => cellRoomKey(def, cell) === key && !isBlocked(def, cell),
          );
          expect(free.length, `phòng ${key} có ô đứng được`).toBeGreaterThan(0);
        }
      });

      it("đủ N quân: N−1 nghi phạm hợp lệ + đúng 1 tang vật, manh mối tham chiếu hợp lệ", () => {
        expect(def.pieces).toHaveLength(def.size);
        const ids = def.pieces.map((p) => p.id);
        expect(new Set(ids).size).toBe(ids.length);
        expect(ids.filter((id) => id === "target")).toHaveLength(1);
        for (const id of ids) if (id !== "target") expect(suspectsFor(def.size)).toContain(id);
        for (const p of def.pieces) {
          if (p.id !== "target") expect(p.clues.length).toBeGreaterThan(0);
          for (const clue of p.clues) {
            if (clue.type === "onItem") expect(BLOCKING_ITEMS).not.toContain(clue.item);
            if (clue.type === "sameRoomAs") {
              expect(ids).toContain(clue.piece);
              expect(clue.piece).not.toBe(p.id);
            }
            if (clue.type === "direction") {
              expect(ids).toContain(clue.of);
              expect(clue.of).not.toBe(p.id);
            }
            if (clue.type === "inRoom" || clue.type === "notInRoom") {
              expect(Object.values(def.rooms)).toContain(clue.room);
            }
            if (clue.type === "notSameRoomAs" || clue.type === "diagonalTo") {
              expect(ids).toContain(clue.piece);
              expect(clue.piece).not.toBe(p.id);
            }
            if (clue.type === "between") {
              expect(ids).toContain(clue.a);
              expect(ids).toContain(clue.b);
              expect(new Set([clue.a, clue.b, p.id]).size).toBe(3);
            }
            if (clue.type === "inRoomOneOf") {
              expect(clue.rooms.length).toBeGreaterThanOrEqual(2);
              expect(clue.rooms.length).toBeLessThanOrEqual(3);
              expect(new Set(clue.rooms).size).toBe(clue.rooms.length);
              for (const room of clue.rooms) expect(Object.values(def.rooms)).toContain(room);
            }
            if (clue.type === "besideItem" || clue.type === "notBesideItem") {
              // Đồ vật được nhắc phải có trên bản đồ.
              expect(allCells(def.size).some((cell) => cellItem(def, cell) === clue.item)).toBe(
                true,
              );
            }
          }
        }
        for (const fact of def.facts ?? []) {
          expect(Object.values(def.rooms)).toContain(fact.room);
          expect(Number.isInteger(fact.count)).toBe(true);
          expect(fact.count).toBeGreaterThanOrEqual(0);
          expect(fact.count).toBeLessThanOrEqual(def.size);
        }
      });

      it("bộ giải ra đúng một lời giải, trùng `solution`, đúng thủ phạm", () => {
        const solutions = solveCase(def, 10);
        expect(solutions).toHaveLength(1);
        expect(sortPlacement(solutions[0]!)).toBe(sortPlacement(def.solution));
        expect(culpritOf(def, def.solution)).toBe(def.culprit);
        for (const p of def.pieces) {
          const cell = def.solution[p.id];
          expect(cell, `${p.id} có trong lời giải`).toBeDefined();
          expect(isBlocked(def, cell!)).toBe(false);
        }
        const check = checkPlacement(def, def.solution);
        expect(check).toEqual({ conflicts: [], complete: true, solved: true });
        (def.facts ?? []).forEach((_, i) => {
          expect(factStatus(def, def.solution, i)).toBe("ok");
        });
      });

      it("bộ giải chạy nhanh (mục tiêu < 50 ms; ngưỡng test mềm 250 ms)", () => {
        const start = clock.now();
        solveCase(def, 2);
        expect(clock.now() - start).toBeLessThan(250);
      });

      it("gợi ý lặp từ rỗng giải xong trong ≤ N bước", () => {
        const placement: Placement = {};
        let steps = 0;
        for (;;) {
          const hint = nextHint(def, placement);
          if (hint.type === "none") break;
          expect(hint.type).toBe("place");
          if (hint.type !== "place") break;
          placement[hint.piece] = hint.cell;
          steps++;
          expect(steps).toBeLessThanOrEqual(def.size);
        }
        expect(steps).toBe(def.size);
        expect(checkPlacement(def, placement).solved).toBe(true);
      });

      it("gợi ý báo `wrong` khi có quân đặt sai", () => {
        const piece = def.pieces[0]!;
        const right = def.solution[piece.id]!;
        const wrongCell = allCells(def.size).find(
          (cell) => !isBlocked(def, cell) && (cell[0] !== right[0] || cell[1] !== right[1]),
        )!;
        expect(nextHint(def, { [piece.id]: wrongCell })).toEqual({
          type: "wrong",
          piece: piece.id,
        });
      });

      it("tất định: gọi hai lần ra cùng kết quả", () => {
        expect(solveCase(def, 5)).toEqual(solveCase(def, 5));
        expect(nextHint(def, {})).toEqual(nextHint(def, {}));
      });

      it("không quá 1 manh mối thừa", () => {
        expect(redundantClues(def)).toBeLessThanOrEqual(1);
      });
    });
  }
});

// Vụ thử nhỏ cho từng luật. Phòng A (bếp) cột 0–1, phòng B (khách) cột 2–3.
//   T . . r      T = bàn (chắn), r = thảm
//   . . . .
//   c . . .      c = ghế
//   . . . s      s = sofa
const FIXTURE: CaseDef = {
  id: "fixture",
  size: 4,
  tier: 1,
  target: "cake",
  rooms: { A: "kitchen", B: "living" },
  layout: ["AABB", "AABB", "AABB", "AABB"],
  items: ["T..r", "....", "c...", "...s"],
  pieces: [
    { id: "bo", clues: [] },
    { id: "mochi", clues: [] },
    { id: "cam", clues: [] },
    { id: "target", clues: [] },
  ],
  solution: {},
  culprit: "bo",
};

/** FIXTURE với một manh mối duy nhất gắn cho Bơ. */
function withBoClue(clue: Clue): CaseDef {
  return {
    ...FIXTURE,
    pieces: FIXTURE.pieces.map((p) => (p.id === "bo" ? { ...p, clues: [clue] } : p)),
  };
}

function boStatus(clue: Clue, placement: Placement): string {
  return clueStatus(withBoClue(clue), placement, "bo", 0);
}

describe("hàm ô", () => {
  it("đọc đồ vật, phòng, ô chắn", () => {
    expect(cellItem(FIXTURE, [0, 0])).toBe("table");
    expect(cellItem(FIXTURE, [0, 3])).toBe("rug");
    expect(cellItem(FIXTURE, [1, 1])).toBeNull();
    expect(cellRoomKey(FIXTURE, [2, 3])).toBe("B");
    expect(cellRoom(FIXTURE, [2, 1])).toBe("kitchen");
    expect(isBlocked(FIXTURE, [0, 0])).toBe(true);
    expect(isBlocked(FIXTURE, [2, 0])).toBe(false);
  });
});

describe("checkPlacement", () => {
  it("báo trùng hàng", () => {
    const res = checkPlacement(FIXTURE, { bo: [1, 0], mochi: [1, 2] });
    expect(res.conflicts).toEqual([{ kind: "row", row: 1, pieces: ["bo", "mochi"] }]);
    expect(res.complete).toBe(false);
    expect(res.solved).toBe(false);
  });

  it("báo trùng cột", () => {
    const res = checkPlacement(FIXTURE, { bo: [1, 2], cam: [3, 2] });
    expect(res.conflicts).toEqual([{ kind: "col", col: 2, pieces: ["bo", "cam"] }]);
  });

  it("báo đứng trên ô chắn", () => {
    const res = checkPlacement(FIXTURE, { mochi: [0, 0] });
    expect(res.conflicts).toEqual([{ kind: "blocked", piece: "mochi" }]);
  });

  it("chỉ báo manh mối khi bị vi phạm, không báo khi chưa rõ", () => {
    const def = withBoClue({ type: "sameRoomAs", piece: "mochi" });
    expect(checkPlacement(def, { bo: [0, 1] }).conflicts).toEqual([]);
    expect(checkPlacement(def, { bo: [0, 1], mochi: [1, 3] }).conflicts).toEqual([
      { kind: "clue", piece: "bo", clueIndex: 0 },
    ]);
  });

  it("complete + không xung đột → solved", () => {
    const full: Placement = { bo: [1, 0], mochi: [0, 1], cam: [2, 3], target: [3, 2] };
    expect(checkPlacement(FIXTURE, full)).toEqual({ conflicts: [], complete: true, solved: true });
    const clash: Placement = { bo: [1, 0], mochi: [0, 1], cam: [2, 3], target: [3, 3] };
    const res = checkPlacement(FIXTURE, clash);
    expect(res.complete).toBe(true);
    expect(res.solved).toBe(false);
  });
});

describe("clueStatus từng loại manh mối", () => {
  it("unknown khi quân chưa đặt", () => {
    expect(boStatus({ type: "inRow", row: 1 }, {})).toBe("unknown");
  });

  it("inRoom / notInRoom", () => {
    expect(boStatus({ type: "inRoom", room: "kitchen" }, { bo: [1, 1] })).toBe("ok");
    expect(boStatus({ type: "inRoom", room: "kitchen" }, { bo: [1, 2] })).toBe("violated");
    expect(boStatus({ type: "notInRoom", room: "kitchen" }, { bo: [1, 2] })).toBe("ok");
    expect(boStatus({ type: "notInRoom", room: "kitchen" }, { bo: [1, 0] })).toBe("violated");
  });

  it("onItem / besideItem (kề cạnh trực giao, không tính chéo)", () => {
    expect(boStatus({ type: "onItem", item: "chair" }, { bo: [2, 0] })).toBe("ok");
    expect(boStatus({ type: "onItem", item: "chair" }, { bo: [2, 1] })).toBe("violated");
    expect(boStatus({ type: "besideItem", item: "table" }, { bo: [0, 1] })).toBe("ok");
    expect(boStatus({ type: "besideItem", item: "table" }, { bo: [1, 0] })).toBe("ok");
    expect(boStatus({ type: "besideItem", item: "table" }, { bo: [1, 1] })).toBe("violated");
    expect(boStatus({ type: "besideItem", item: "sofa" }, { bo: [3, 3] })).toBe("violated");
  });

  it("inRow / inCol / edge / corner", () => {
    expect(boStatus({ type: "inRow", row: 2 }, { bo: [2, 1] })).toBe("ok");
    expect(boStatus({ type: "inRow", row: 2 }, { bo: [1, 1] })).toBe("violated");
    expect(boStatus({ type: "inCol", col: 1 }, { bo: [2, 1] })).toBe("ok");
    expect(boStatus({ type: "inCol", col: 1 }, { bo: [2, 2] })).toBe("violated");
    expect(boStatus({ type: "edge" }, { bo: [0, 2] })).toBe("ok");
    expect(boStatus({ type: "edge" }, { bo: [2, 3] })).toBe("ok");
    expect(boStatus({ type: "edge" }, { bo: [1, 1] })).toBe("violated");
    expect(boStatus({ type: "corner" }, { bo: [3, 3] })).toBe("ok");
    expect(boStatus({ type: "corner" }, { bo: [0, 3] })).toBe("ok");
    expect(boStatus({ type: "corner" }, { bo: [0, 2] })).toBe("violated");
  });

  it("alone: vi phạm ngay khi có quân khác cùng phòng, ok khi mọi quân đã đặt", () => {
    const clue: Clue = { type: "alone" };
    expect(boStatus(clue, { bo: [1, 0] })).toBe("unknown");
    expect(boStatus(clue, { bo: [1, 0], target: [2, 1] })).toBe("violated");
    expect(boStatus(clue, { bo: [1, 0], mochi: [0, 2] })).toBe("unknown");
    expect(boStatus(clue, { bo: [1, 0], mochi: [0, 2], cam: [2, 3], target: [3, 2] })).toBe("ok");
  });

  it("sameRoomAs", () => {
    const clue: Clue = { type: "sameRoomAs", piece: "cam" };
    expect(boStatus(clue, { bo: [1, 0] })).toBe("unknown");
    expect(boStatus(clue, { bo: [1, 0], cam: [3, 1] })).toBe("ok");
    expect(boStatus(clue, { bo: [1, 0], cam: [3, 2] })).toBe("violated");
  });

  it("direction nghiêm ngặt theo 4 hướng", () => {
    const of = { cam: [2, 2] as Cell };
    const dir = (d: "north" | "south" | "east" | "west", bo: Cell) =>
      boStatus({ type: "direction", dir: d, of: "cam" }, { ...of, bo });
    expect(boStatus({ type: "direction", dir: "north", of: "cam" }, { bo: [0, 0] })).toBe(
      "unknown",
    );
    expect(dir("north", [1, 3])).toBe("ok");
    expect(dir("north", [2, 3])).toBe("violated");
    expect(dir("south", [3, 0])).toBe("ok");
    expect(dir("south", [1, 0])).toBe("violated");
    expect(dir("west", [0, 1])).toBe("ok");
    expect(dir("west", [0, 2])).toBe("violated");
    expect(dir("east", [3, 3])).toBe("ok");
    expect(dir("east", [3, 1])).toBe("violated");
  });
});

describe("clueStatus manh mối nâng cao", () => {
  it("notBesideItem: ngược của besideItem, không tính ô chéo / ô đang đứng", () => {
    expect(boStatus({ type: "notBesideItem", item: "table" }, {})).toBe("unknown");
    expect(boStatus({ type: "notBesideItem", item: "table" }, { bo: [1, 1] })).toBe("ok");
    expect(boStatus({ type: "notBesideItem", item: "table" }, { bo: [0, 1] })).toBe("violated");
    expect(boStatus({ type: "notBesideItem", item: "chair" }, { bo: [2, 0] })).toBe("ok");
    expect(boStatus({ type: "notBesideItem", item: "chair" }, { bo: [3, 0] })).toBe("violated");
  });

  it("notSameRoomAs", () => {
    const clue: Clue = { type: "notSameRoomAs", piece: "cam" };
    expect(boStatus(clue, { bo: [1, 0] })).toBe("unknown");
    expect(boStatus(clue, { cam: [3, 2] })).toBe("unknown");
    expect(boStatus(clue, { bo: [1, 0], cam: [3, 2] })).toBe("ok");
    expect(boStatus(clue, { bo: [1, 0], cam: [3, 1] })).toBe("violated");
  });

  it("diagonalTo: đúng một bước chéo, cả 4 hướng", () => {
    const clue: Clue = { type: "diagonalTo", piece: "cam" };
    expect(boStatus(clue, { bo: [1, 1] })).toBe("unknown");
    const diagonals: Cell[] = [
      [0, 0],
      [0, 2],
      [2, 0],
      [2, 2],
    ];
    for (const bo of diagonals) expect(boStatus(clue, { bo, cam: [1, 1] })).toBe("ok");
    expect(boStatus(clue, { bo: [1, 2], cam: [1, 1] })).toBe("violated");
    expect(boStatus(clue, { bo: [3, 3], cam: [1, 1] })).toBe("violated");
    expect(boStatus(clue, { bo: [0, 3], cam: [1, 1] })).toBe("violated");
  });

  it("between: nghiêm ngặt, không phân thứ tự a/b, theo hàng hoặc cột", () => {
    const row: Clue = { type: "between", a: "mochi", b: "cam", axis: "row" };
    const rowSwap: Clue = { type: "between", a: "cam", b: "mochi", axis: "row" };
    const col: Clue = { type: "between", a: "mochi", b: "cam", axis: "col" };
    expect(boStatus(row, { bo: [1, 1], mochi: [0, 0] })).toBe("unknown");
    expect(boStatus(row, { bo: [1, 1], cam: [3, 3] })).toBe("unknown");
    expect(boStatus(row, { mochi: [0, 0], cam: [3, 3] })).toBe("unknown");
    const pl: Placement = { bo: [2, 1], mochi: [0, 0], cam: [3, 3] };
    expect(boStatus(row, pl)).toBe("ok");
    expect(boStatus(rowSwap, pl)).toBe("ok");
    expect(boStatus(row, { ...pl, mochi: [3, 0], cam: [0, 3] })).toBe("ok");
    expect(boStatus(col, pl)).toBe("ok");
    // Trùng hàng/cột của a (không nghiêm ngặt) → sai; nằm ngoài khoảng → sai.
    expect(boStatus(row, { bo: [0, 1], mochi: [0, 0], cam: [3, 3] })).toBe("violated");
    expect(boStatus(row, { bo: [3, 1], mochi: [0, 0], cam: [2, 3] })).toBe("violated");
    expect(boStatus(col, { bo: [2, 3], mochi: [0, 0], cam: [3, 2] })).toBe("violated");
    expect(boStatus(col, { bo: [2, 1], mochi: [0, 1], cam: [3, 3] })).toBe("violated");
  });

  it("inRoomOneOf", () => {
    const clue: Clue = { type: "inRoomOneOf", rooms: ["living", "garden"] };
    expect(boStatus(clue, { bo: [1, 2] })).toBe("ok");
    expect(boStatus(clue, { bo: [1, 1] })).toBe("violated");
    const both: Clue = { type: "inRoomOneOf", rooms: ["kitchen", "living"] };
    expect(boStatus(both, { bo: [1, 1] })).toBe("ok");
  });

  it("notEdge", () => {
    expect(boStatus({ type: "notEdge" }, { bo: [1, 1] })).toBe("ok");
    expect(boStatus({ type: "notEdge" }, { bo: [2, 2] })).toBe("ok");
    expect(boStatus({ type: "notEdge" }, { bo: [0, 1] })).toBe("violated");
    expect(boStatus({ type: "notEdge" }, { bo: [2, 3] })).toBe("violated");
    expect(boStatus({ type: "notEdge" }, { bo: [3, 0] })).toBe("violated");
  });

  it("bộ giải không bỏ sót lời giải khi có between (lọc trước hàng/cột đầu-cuối)", () => {
    for (const axis of ["row", "col"] as const) {
      const def = withBoClue({ type: "between", a: "mochi", b: "cam", axis });
      const sols = solveCase(def, 10_000);
      const brute = solveCase(FIXTURE, 10_000).filter((p) => clueStatus(def, p, "bo", 0) === "ok");
      expect(sols.length).toBe(brute.length);
      expect(sols.length).toBeGreaterThan(0);
    }
  });
});

// Bản đồ cho dữ kiện đếm phòng: bếp (A) hình bậc thang nên số quân trong bếp thay đổi theo cách xếp.
//   A A A B
//   A A A B
//   A A B B
//   A B B B
const STAIRS: CaseDef = { ...FIXTURE, layout: ["AAAB", "AAAB", "AABB", "ABBB"] };

function withFacts(facts: Fact[]): CaseDef {
  return { ...STAIRS, facts };
}

describe("factStatus (roomCount)", () => {
  const two = withFacts([{ type: "roomCount", room: "kitchen", count: 2 }]);

  it("unknown khi chưa đủ quân mà vẫn còn khả năng đúng", () => {
    expect(factStatus(two, {}, 0)).toBe("unknown");
    expect(factStatus(two, { bo: [1, 0] }, 0)).toBe("unknown");
    expect(factStatus(two, { bo: [1, 0], mochi: [2, 1] }, 0)).toBe("unknown");
    // Phòng đang 0 quân, còn đúng 2 quân chưa đặt → vẫn lấp đủ được.
    expect(factStatus(two, { bo: [1, 3], mochi: [2, 2] }, 0)).toBe("unknown");
  });

  it("violated khi phòng đã quá số quân", () => {
    expect(factStatus(two, { bo: [1, 0], mochi: [2, 1], cam: [0, 2] }, 0)).toBe("violated");
  });

  it("violated khi quân còn lại không đủ lấp", () => {
    expect(factStatus(two, { bo: [1, 3], mochi: [2, 2], cam: [3, 1] }, 0)).toBe("violated");
  });

  it("ok khi mọi quân đã đặt và đúng số; violated khi đặt hết mà sai số", () => {
    // Bếp: Mochi [0,1], tang vật [3,0] → 2.
    const full: Placement = { bo: [1, 3], mochi: [0, 1], cam: [2, 2], target: [3, 0] };
    expect(factStatus(two, full, 0)).toBe("ok");
    expect(checkPlacement(two, full)).toEqual({ conflicts: [], complete: true, solved: true });
    // Bếp: Bơ [1,2], Mochi [0,1], tang vật [3,0] → 3.
    const three: Placement = { bo: [1, 2], mochi: [0, 1], cam: [2, 3], target: [3, 0] };
    expect(factStatus(two, three, 0)).toBe("violated");
    expect(checkPlacement(STAIRS, three).solved).toBe(true);
    expect(checkPlacement(two, three)).toEqual({
      conflicts: [{ kind: "fact", factIndex: 0 }],
      complete: true,
      solved: false,
    });
  });

  it("count = 0: phòng trống", () => {
    const empty = withFacts([{ type: "roomCount", room: "living", count: 0 }]);
    expect(factStatus(empty, { bo: [1, 0] }, 0)).toBe("unknown");
    expect(factStatus(empty, { bo: [1, 3] }, 0)).toBe("violated");
  });

  it("ném lỗi khi vụ không có dữ kiện đó", () => {
    expect(() => factStatus(FIXTURE, {}, 0)).toThrow();
    expect(() => factStatus(two, {}, 1)).toThrow();
  });

  it("solveCase tôn trọng dữ kiện (khớp lọc thô trên mọi lời giải không dữ kiện)", () => {
    const all = solveCase(STAIRS, 10_000);
    for (const count of [0, 1, 2, 3, 4]) {
      const def = withFacts([{ type: "roomCount", room: "kitchen", count }]);
      const brute = all.filter((p) => factStatus(def, p, 0) === "ok");
      expect(solveCase(def, 10_000).length, `bếp = ${count}`).toBe(brute.length);
    }
    expect(all.some((p) => factStatus(two, p, 0) === "ok")).toBe(true);
    expect(all.some((p) => factStatus(two, p, 0) === "violated")).toBe(true);
  });

  it("gợi ý vẫn đặt đúng ô khi vụ có dữ kiện", () => {
    const def = CHALK_DETECTIVE_CASES.find((d) => (d.facts?.length ?? 0) > 0)!;
    expect(def).toBeDefined();
    const hint = nextHint(def, {});
    expect(hint.type).toBe("place");
  });
});

// Bộ giải có nhiều bước cắt nhánh (lọc chéo cặp quân, ép dữ kiện, rẽ theo hàng/cột): so với một
// bộ giải ngây thơ độc lập chỉ dùng checkPlacement trên các vụ nhỏ sinh ngẫu nhiên (LCG tất định).
describe("bộ giải khớp bộ giải ngây thơ (vụ ngẫu nhiên nhỏ)", () => {
  /** Đặt quân theo thứ tự, thử mọi ô, cắt nhánh khi checkPlacement báo xung đột. */
  function naiveSolve(def: CaseDef): string[] {
    const out: string[] = [];
    const pl: Placement = {};
    const rec = (i: number) => {
      if (i === def.pieces.length) {
        if (checkPlacement(def, pl).solved) out.push(sortPlacement(pl));
        return;
      }
      const id = def.pieces[i]!.id;
      for (const cell of allCells(def.size)) {
        pl[id] = cell;
        if (checkPlacement(def, pl).conflicts.length === 0) rec(i + 1);
      }
      delete pl[id];
    };
    rec(0);
    return out.sort();
  }

  function lcg(seed: number) {
    let s = seed >>> 0;
    return () => {
      s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
      return s / 2 ** 32;
    };
  }

  function randomCase(seed: number): CaseDef {
    const rnd = lcg(seed);
    const pick = <T>(list: readonly T[]): T => list[Math.floor(rnd() * list.length)]!;
    const n = 4 + Math.floor(rnd() * 2);
    const rooms: Record<string, RoomKind> = { A: "kitchen", B: "living", C: "garden" };
    // Ba băng chéo: phòng liền nhau, số ô mỗi phòng đổi theo seed.
    const shift = seed % 3;
    const layout = Array.from({ length: n }, (_, r) =>
      Array.from(
        { length: n },
        (_, c) => "ABC"[Math.min(2, Math.floor(((r + c + shift) * 3) / (2 * n)))],
      ).join(""),
    );
    const codes = [".", ".", ".", ".", "r", "c", "w", "T", "P"];
    const items = Array.from({ length: n }, () =>
      Array.from({ length: n }, () => pick(codes)).join(""),
    );
    const ids: PieceId[] = [...ALLOWED_SUSPECTS.slice(0, n - 1), "target"];
    const roomList = Object.values(rooms);
    const randomClue = (self: PieceId): Clue => {
      const other = () => pick(ids.filter((id) => id !== self));
      switch (Math.floor(rnd() * 15)) {
        case 0:
          return { type: "inRoom", room: pick(roomList) };
        case 1:
          return { type: "notInRoom", room: pick(roomList) };
        case 2:
          return { type: "besideItem", item: pick(["rug", "table", "plant"] as const) };
        case 3:
          return { type: "notBesideItem", item: pick(["rug", "table", "plant"] as const) };
        case 4:
          return { type: "alone" };
        case 5:
          return { type: "sameRoomAs", piece: other() };
        case 6:
          return { type: "notSameRoomAs", piece: other() };
        case 7:
          return {
            type: "direction",
            dir: pick(["north", "south", "east", "west"] as const),
            of: other(),
          };
        case 8:
          return { type: "diagonalTo", piece: other() };
        case 9: {
          const a = other();
          const b = pick(ids.filter((id) => id !== self && id !== a));
          return { type: "between", a, b, axis: pick(["row", "col"] as const) };
        }
        case 10:
          return { type: "inRoomOneOf", rooms: [pick(roomList), "garden"] };
        case 11:
          return { type: "notEdge" };
        case 12:
          return { type: "edge" };
        case 13:
          return { type: "corner" };
        default:
          return { type: "inRow", row: Math.floor(rnd() * n) };
      }
    };
    const pieces = ids.map((id) => ({
      id,
      clues: Array.from({ length: Math.floor(rnd() * 3) }, () => randomClue(id)),
    }));
    const facts: Fact[] = Array.from({ length: Math.floor(rnd() * 3) }, () => ({
      type: "roomCount",
      room: pick(roomList),
      count: Math.floor(rnd() * 4),
    }));
    return { ...FIXTURE, id: `fuzz-${seed}`, size: n, rooms, layout, items, pieces, facts };
  }

  it("cùng tập lời giải trên 120 vụ 4×4 / 5×5 (đủ kiểu manh mối + dữ kiện)", () => {
    let solvable = 0;
    for (let seed = 1; seed <= 120; seed++) {
      const def = randomCase(seed);
      const fast = solveCase(def, 10_000).map(sortPlacement).sort();
      expect(fast, def.id).toEqual(naiveSolve(def));
      if (fast.length > 0) solvable++;
    }
    // Bộ sinh phải tạo đủ vụ có lời giải thì phép so mới có nghĩa.
    expect(solvable).toBeGreaterThan(20);
  });
});

describe("culpritOf", () => {
  it("null khi chưa đặt tang vật, khi 0 hoặc ≥ 2 nghi phạm cùng phòng", () => {
    expect(culpritOf(FIXTURE, { bo: [1, 0] })).toBeNull();
    expect(culpritOf(FIXTURE, { target: [1, 0], bo: [2, 3] })).toBeNull();
    expect(culpritOf(FIXTURE, { target: [1, 0], bo: [2, 1], mochi: [3, 0] })).toBeNull();
    expect(culpritOf(FIXTURE, { target: [1, 0], bo: [2, 1], mochi: [3, 3] })).toBe("bo");
  });
});

describe("nextHint", () => {
  const def = CHALK_DETECTIVE_CASES[0]!;

  it("đã giải xong → none", () => {
    expect(nextHint(def, def.solution)).toEqual({ type: "none" });
  });

  it("ưu tiên báo quân sai trước khi gợi ý đặt", () => {
    const placement: Placement = { ...def.solution };
    const last = def.pieces[def.pieces.length - 1]!.id;
    const cell = placement[last]!;
    placement[last] = [cell[0], (cell[1] + 1) % def.size];
    expect(nextHint(def, placement)).toEqual({ type: "wrong", piece: last });
  });

  it("gợi ý quân có ít ô ứng viên nhất, đặt đúng ô lời giải", () => {
    const hint = nextHint(def, {});
    expect(hint.type).toBe("place");
    if (hint.type === "place") expect(hint.cell).toEqual(def.solution[hint.piece]);
  });
});

// Ca biên bổ sung (QA, CR-028): gợi ý từ mọi trạng thái giữa chừng, ô chắn, dữ liệu lệch.
describe("hiệu năng", () => {
  it("giải cả 30 vụ < 2 s", () => {
    const start = clock.now();
    for (const def of CHALK_DETECTIVE_CASES) expect(solveCase(def, 2)).toHaveLength(1);
    expect(clock.now() - start).toBeLessThan(2000);
  });

  it("nextHint / checkPlacement trên vụ 12×12 nhanh (mục tiêu < 5 ms; ngưỡng mềm 10 ms)", () => {
    const bigCases = CHALK_DETECTIVE_CASES.filter((d) => d.size === MAX_SIZE);
    expect(bigCases.length).toBeGreaterThan(0);
    for (const def of bigCases) {
      // Trạng thái giữa chừng: nửa số quân đã đặt đúng.
      const half: Placement = {};
      def.pieces.forEach((p, i) => {
        if (i % 2 === 0) half[p.id] = def.solution[p.id];
      });
      const states: Placement[] = [{}, half, { ...def.solution }];
      const runs = 20;
      let start = clock.now();
      for (let k = 0; k < runs; k++) for (const st of states) nextHint(def, st);
      const hintMs = (clock.now() - start) / (runs * states.length);
      start = clock.now();
      for (let k = 0; k < runs; k++) for (const st of states) checkPlacement(def, st);
      const checkMs = (clock.now() - start) / (runs * states.length);
      expect(hintMs, `${def.id} nextHint`).toBeLessThan(10);
      expect(checkMs, `${def.id} checkPlacement`).toBeLessThan(10);
    }
  });
});

describe("ca biên", () => {
  it("gợi ý từ mọi tập con của lời giải: luôn đặt một quân còn thiếu vào đúng ô lời giải", () => {
    for (const def of CHALK_DETECTIVE_CASES) {
      const ids = def.pieces.map((p) => p.id);
      const full = (1 << ids.length) - 1;
      // Lưới ≤ 7×7: mọi tập con; lưới lớn: 300 tập con rải đều (tất định) + tập đầy đủ.
      const masks =
        ids.length <= 7
          ? Array.from({ length: full + 1 }, (_, m) => m)
          : [...Array.from({ length: 300 }, (_, k) => (k * 2654435761) % (full + 1)), full];
      for (const mask of masks) {
        const placement: Placement = {};
        ids.forEach((id, i) => {
          if (mask & (1 << i)) placement[id] = def.solution[id];
        });
        const hint = nextHint(def, placement);
        if (mask === full) {
          expect(hint).toEqual({ type: "none" });
          continue;
        }
        expect(hint.type, `${def.id} mask ${mask}`).toBe("place");
        if (hint.type !== "place") continue;
        expect(placement[hint.piece]).toBeUndefined();
        expect(hint.cell).toEqual(def.solution[hint.piece]);
      }
    }
  });

  it("mọi quân đặt sai chỗ (kể cả trên ô chắn) đều bị gợi ý báo `wrong`", () => {
    for (const def of CHALK_DETECTIVE_CASES) {
      for (const p of def.pieces) {
        const right = def.solution[p.id]!;
        for (const cell of allCells(def.size)) {
          if (cell[0] === right[0] && cell[1] === right[1]) continue;
          expect(nextHint(def, { ...def.solution, [p.id]: cell })).toEqual({
            type: "wrong",
            piece: p.id,
          });
        }
      }
    }
  });

  it("đủ quân nhưng có quân trên ô chắn → không solved, có xung đột `blocked`", () => {
    const def = CHALK_DETECTIVE_CASES[0]!;
    // Vụ 1: ô [0,0] là bàn (chắn). Dời tang vật [3,0] lên [0,0], Mochi [0,3] xuống [3,3].
    const placement: Placement = { ...def.solution, target: [0, 0], mochi: [3, 3] };
    expect(isBlocked(def, [0, 0])).toBe(true);
    const res = checkPlacement(def, placement);
    expect(res.complete).toBe(true);
    expect(res.solved).toBe(false);
    expect(res.conflicts).toContainEqual({ kind: "blocked", piece: "target" });
  });

  it("manh mối hướng / cùng phòng: chưa rõ khi quân của chính mình chưa đặt dù quân kia đã đặt", () => {
    const def = withBoClue({ type: "direction", dir: "north", of: "cam" });
    expect(clueStatus(def, { cam: [3, 3] }, "bo", 0)).toBe("unknown");
    const same = withBoClue({ type: "sameRoomAs", piece: "cam" });
    expect(clueStatus(same, { cam: [3, 3] }, "bo", 0)).toBe("unknown");
  });

  it("alone: tang vật cùng phòng cũng tính là vi phạm; quân khác phòng không ảnh hưởng", () => {
    const def = withBoClue({ type: "alone" });
    expect(clueStatus(def, { bo: [1, 2], target: [3, 3] }, "bo", 0)).toBe("violated");
    expect(
      clueStatus(def, { bo: [1, 2], mochi: [0, 0], cam: [2, 1], target: [3, 0] }, "bo", 0),
    ).toBe("ok");
  });

  it("besideItem không tính ô chéo và không tính chính ô đang đứng", () => {
    // FIXTURE: [2,0] là ghế. Đứng trên ghế mà không kề ghế khác → violated.
    expect(boStatus({ type: "besideItem", item: "chair" }, { bo: [2, 0] })).toBe("violated");
    expect(boStatus({ type: "besideItem", item: "chair" }, { bo: [1, 1] })).toBe("violated");
    expect(boStatus({ type: "besideItem", item: "chair" }, { bo: [2, 1] })).toBe("ok");
  });

  it("solveCase trả rỗng khi số quân khác N (dữ liệu lệch), không treo", () => {
    const def = CHALK_DETECTIVE_CASES[0]!;
    expect(solveCase({ ...def, pieces: def.pieces.slice(0, 3) })).toEqual([]);
  });

  it("cache bản đồ theo đối tượng vụ: vụ dẫn xuất (spread) đổi bản đồ không lẫn với vụ gốc", () => {
    // Đọc vụ gốc trước để cache của FIXTURE đã có.
    expect(cellRoom(FIXTURE, [0, 3])).toBe("living");
    expect(isBlocked(FIXTURE, [0, 0])).toBe(true);
    const flipped: CaseDef = {
      ...FIXTURE,
      rooms: { A: "garden", B: "hall" },
      layout: ["BBAA", "BBAA", "BBAA", "BBAA"],
      items: ["...T", "....", "....", "...."],
    };
    expect(cellRoom(flipped, [0, 3])).toBe("garden");
    expect(cellRoomKey(flipped, [0, 0])).toBe("B");
    expect(isBlocked(flipped, [0, 0])).toBe(false);
    expect(isBlocked(flipped, [0, 3])).toBe(true);
    expect(cellItem(flipped, [2, 0])).toBeNull();
    // Vụ gốc vẫn đúng sau khi vụ dẫn xuất được cache.
    expect(cellRoom(FIXTURE, [0, 3])).toBe("living");
    expect(isBlocked(FIXTURE, [0, 0])).toBe(true);
    expect(cellItem(FIXTURE, [2, 0])).toBe("chair");
  });

  it("dữ kiện: đủ quân chưa đặt vừa khít để lấp → unknown; đặt hết, phòng trống đúng → ok", () => {
    const def = { ...STAIRS, facts: [{ type: "roomCount", room: "kitchen", count: 2 }] as Fact[] };
    // Bếp 0 quân, còn đúng 2 quân chưa đặt.
    expect(factStatus(def, { bo: [0, 3], mochi: [2, 2] }, 0)).toBe("unknown");
    const empty = {
      ...STAIRS,
      facts: [{ type: "roomCount", room: "kitchen", count: 0 }] as Fact[],
    };
    // Bếp (A) không có ai: mọi quân ở phòng B (dữ kiện chỉ đếm, trùng cột do luật hàng/cột lo).
    const allB: Placement = { bo: [0, 3], mochi: [1, 3], cam: [2, 2], target: [3, 1] };
    expect(factStatus(empty, allB, 0)).toBe("ok");
    expect(checkPlacement(empty, allB).conflicts).not.toContainEqual({
      kind: "fact",
      factIndex: 0,
    });
  });

  it("checkPlacement bỏ qua quân lạ không thuộc vụ", () => {
    const def = CHALK_DETECTIVE_CASES[0]!;
    const res = checkPlacement(def, { ...def.solution, tron: [0, 0] } as Placement);
    expect(res.solved).toBe(true);
  });
});
