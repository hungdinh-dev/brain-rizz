import { CHARACTER_IDS, type CharacterId } from "@brain-rizz/shared";
import { z } from "zod";
import type { CoopApply, CoopGameModule } from "../coop/types";
import { CHALK_DETECTIVE_CASES } from "./cases";
import { checkPlacement, culpritOf, isBlocked } from "./logic";
import type { CaseDef, Cell, PieceId, Placement } from "./types";

/**
 * Phá Án chơi chung (ADR 0020, CR-029): mô-đun co-op chạy trên phòng `arcade` của server.
 *
 * Luật giống chơi một mình (`apps/web/src/arcade/games/chalk-detective/play-state.ts`):
 * - `place`: đặt quân vào ô. Ô đã có quân khác thì quân đó đổi sang chỗ cũ của quân này (hoặc về
 *   khay nếu quân này đang ở khay). Đặt lên ô đang gạch thì bỏ gạch ô đó. Ô có đồ chắn vẫn đặt được
 *   (`checkPlacement` báo xung đột), như bản một người.
 * - `remove`: cất quân về khay. `mark` / `unmark`: gạch / bỏ gạch ô trống, không có đồ chắn (tách
 *   hai lệnh thay cho bật/tắt để hai người bấm cùng lúc không triệt tiêu nhau).
 * - `reset`: xếp lại từ đầu (bỏ hết quân và gạch; danh sách buộc tội sai giữ nguyên).
 * - `accuse`: chỉ khi đã đặt đủ quân và không còn xung đột (`checkPlacement(...).solved`). Sai thì
 *   ghi vào `wrong`; đúng (`culpritOf`) thì phá xong: `solvedAt = ctx.now`, `solvedBy = người buộc tội`.
 * Không có Hoàn tác / Làm lại (lịch sử chung của nhiều người dễ gây nhầm).
 *
 * Mặt chơi cho con trỏ: `"board"` — x = cột, y = hàng theo đơn vị ô (0..N, phần lẻ = vị trí trong ô,
 * ngoài bản đồ vẫn gửi); `"tray"` — x = chỉ số thẻ trong khay + phần lẻ, y 0..1.
 */

export const CHALK_DETECTIVE_COOP_SURFACES = ["board", "tray"] as const;

/** State ván chơi chung (JSON thuần, đi xuống client qua `snapshot`). */
export interface ChalkDetectiveCoopState {
  caseId: string;
  /** Quân → ô `[hàng, cột]`, theo thứ tự `pieces` của vụ; quân ở khay không có khoá. */
  placement: Placement;
  /** Ô đã gạch, dạng `"hàng,cột"`, theo thứ tự gạch. */
  marks: string[];
  /** Nghi phạm đã bị buộc tội sai, theo thứ tự. */
  wrong: CharacterId[];
  /** Giờ server lúc mở ván (ms epoch). */
  startedAt: number;
  /** Giờ server lúc buộc tội đúng; `null` khi chưa phá xong. */
  solvedAt: number | null;
  /** sessionId người buộc tội đúng. */
  solvedBy: string | null;
}

const CASE_BY_ID: ReadonlyMap<string, CaseDef> = new Map(
  CHALK_DETECTIVE_CASES.map((c) => [c.id, c]),
);

/** Cạnh lưới lớn nhất trong mọi vụ: hàng/cột hợp lệ ở schema là 0..MAX−1, vụ nhỏ hơn kiểm ở `apply`. */
const MAX_CASE_SIZE = Math.max(...CHALK_DETECTIVE_CASES.map((c) => c.size));

const coordField = z
  .number()
  .int()
  .min(0)
  .max(MAX_CASE_SIZE - 1);
// Chỉ đọc: web truyền thẳng `Cell` (readonly) vào hành động.
const cellField = z.tuple([coordField, coordField]).readonly();
const pieceField = z.enum([...CHARACTER_IDS, "target"] as const);

export const ChalkDetectiveCoopParamsSchema = z.object({
  caseId: z
    .string()
    .max(40)
    .refine((id) => CASE_BY_ID.has(id)),
});
export type ChalkDetectiveCoopParams = z.infer<typeof ChalkDetectiveCoopParamsSchema>;

export const ChalkDetectiveCoopActionSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("place"), piece: pieceField, cell: cellField }),
  z.object({ type: z.literal("remove"), piece: pieceField }),
  z.object({ type: z.literal("mark"), cell: cellField }),
  z.object({ type: z.literal("unmark"), cell: cellField }),
  z.object({ type: z.literal("reset") }),
  z.object({ type: z.literal("accuse"), piece: z.enum(CHARACTER_IDS) }),
]);
export type ChalkDetectiveCoopAction = z.infer<typeof ChalkDetectiveCoopActionSchema>;

/** Mã lỗi `apply` (web dịch). */
export const CHALK_DETECTIVE_COOP_ERRORS = [
  /** Ván đã phá xong: không đổi gì được nữa (chủ phòng mở ván mới bằng `start`). */
  "solved",
  /** Quân không có trong vụ này. */
  "unknown-piece",
  /** Ô ngoài lưới của vụ (vụ nhỏ hơn lưới lớn nhất). */
  "out-of-board",
  /** Buộc tội khi chưa xếp đủ quân hoặc còn xung đột. */
  "not-ready",
  /** Nhân vật không phải nghi phạm của vụ. */
  "not-suspect",
  /** Đã buộc tội sai người này rồi. */
  "already-accused",
  /** `caseId` trong state không còn trong dữ liệu (không xảy ra nếu state do `create` tạo). */
  "unknown-case",
] as const;
export type ChalkDetectiveCoopError = (typeof CHALK_DETECTIVE_COOP_ERRORS)[number];

const cellKey = (cell: Cell) => `${cell[0]},${cell[1]}`;
const sameCell = (a: Cell, b: Cell) => a[0] === b[0] && a[1] === b[1];

function fail(error: ChalkDetectiveCoopError): CoopApply<ChalkDetectiveCoopState> {
  return { ok: false, error };
}

function hasPiece(def: CaseDef, piece: PieceId): boolean {
  return def.pieces.some((p) => p.id === piece);
}

function inside(def: CaseDef, cell: Cell): boolean {
  return cell[0] < def.size && cell[1] < def.size;
}

function pieceAt(placement: Placement, cell: Cell): PieceId | null {
  for (const [piece, at] of Object.entries(placement) as [PieceId, Cell | undefined][]) {
    if (at && sameCell(at, cell)) return piece;
  }
  return null;
}

/** Cách xếp theo thứ tự quân của vụ: cùng chuỗi hành động → cùng `snapshot`, không phụ thuộc thứ tự đặt. */
function ordered(def: CaseDef, placement: Placement): Placement {
  const out: Placement = {};
  for (const { id } of def.pieces) {
    const cell = placement[id];
    if (cell) out[id] = [cell[0], cell[1]];
  }
  return out;
}

export const chalkDetectiveCoop: CoopGameModule<
  ChalkDetectiveCoopState,
  ChalkDetectiveCoopAction,
  ChalkDetectiveCoopParams
> = {
  id: "chalk-detective",
  // Mở ván một mình rồi mời bạn vào giữa chừng được.
  minPlayers: 1,
  maxPlayers: 4,
  paramsSchema: ChalkDetectiveCoopParamsSchema,
  actionSchema: ChalkDetectiveCoopActionSchema,

  create(params, ctx) {
    return {
      caseId: params.caseId,
      placement: {},
      marks: [],
      wrong: [],
      startedAt: ctx.now,
      solvedAt: null,
      solvedBy: null,
    };
  },

  apply(state, action, actor, ctx) {
    const def = CASE_BY_ID.get(state.caseId);
    if (!def) return fail("unknown-case");
    if (state.solvedAt !== null) return fail("solved");
    const same = { ok: true, state } as const;

    switch (action.type) {
      case "place": {
        const { piece } = action;
        const cell: Cell = [action.cell[0], action.cell[1]];
        if (!hasPiece(def, piece)) return fail("unknown-piece");
        if (!inside(def, cell)) return fail("out-of-board");
        const from = state.placement[piece];
        if (from && sameCell(from, cell)) return same;
        const placement: Placement = { ...state.placement, [piece]: cell };
        const other = pieceAt(state.placement, cell);
        if (other && other !== piece) {
          if (from) placement[other] = from;
          else delete placement[other];
        }
        const key = cellKey(cell);
        return {
          ok: true,
          state: {
            ...state,
            placement: ordered(def, placement),
            marks: state.marks.filter((m) => m !== key),
          },
        };
      }

      case "remove": {
        if (!hasPiece(def, action.piece)) return fail("unknown-piece");
        if (!state.placement[action.piece]) return same;
        const placement: Placement = { ...state.placement };
        delete placement[action.piece];
        return { ok: true, state: { ...state, placement } };
      }

      case "mark": {
        const cell: Cell = [action.cell[0], action.cell[1]];
        if (!inside(def, cell)) return fail("out-of-board");
        const key = cellKey(cell);
        if (isBlocked(def, cell) || pieceAt(state.placement, cell) || state.marks.includes(key)) {
          return same;
        }
        return { ok: true, state: { ...state, marks: [...state.marks, key] } };
      }

      case "unmark": {
        const cell: Cell = [action.cell[0], action.cell[1]];
        if (!inside(def, cell)) return fail("out-of-board");
        const key = cellKey(cell);
        if (!state.marks.includes(key)) return same;
        return { ok: true, state: { ...state, marks: state.marks.filter((m) => m !== key) } };
      }

      case "reset": {
        if (Object.keys(state.placement).length === 0 && state.marks.length === 0) return same;
        return {
          ok: true,
          state: { ...state, placement: {}, marks: [] },
          event: { kind: "reset", actor: actor.id },
        };
      }

      case "accuse": {
        const { piece } = action;
        if (!checkPlacement(def, state.placement).solved) return fail("not-ready");
        if (!hasPiece(def, piece)) return fail("not-suspect");
        if (state.wrong.includes(piece)) return fail("already-accused");
        if (piece !== culpritOf(def, state.placement)) {
          return {
            ok: true,
            state: { ...state, wrong: [...state.wrong, piece] },
            event: { kind: "accuse-wrong", actor: actor.id, data: { piece } },
          };
        }
        return {
          ok: true,
          state: { ...state, solvedAt: ctx.now, solvedBy: actor.id },
          event: { kind: "solved", actor: actor.id, data: { piece } },
        };
      }
    }
  },

  result(state) {
    if (state.solvedAt === null) return null;
    return { levelId: state.caseId, timeMs: Math.max(0, state.solvedAt - state.startedAt) };
  },
};
