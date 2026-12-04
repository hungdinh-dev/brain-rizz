import type { CoopGameModule } from "../coop/types";
import {
  applySudoku,
  createSudokuState,
  type SudokuAction,
  SudokuActionSchema,
  type SudokuParams,
  SudokuParamsSchema,
  type SudokuState,
  sudokuResult,
} from "./state";

/**
 * Sudoku chơi chung (ADR 0020/0021, CR-030): mô-đun co-op chạy trên phòng `arcade` của server.
 * Luật nằm ở reducer `applySudoku` (dùng chung với chơi một mình); mô-đun chỉ nối vào hợp đồng
 * `CoopGameModule`: ghế người chơi (`actor.index`) ghi vào `by`, sự kiện kèm `actor.id`.
 *
 * Sự kiện phòng: `"mistake"` / `"hint"` / `"solved"` với `data: { cell, value }`, `"reset"` không
 * kèm dữ liệu. Ô đang chọn của từng người đi bằng tin `focus` (mã `"c<ô>"`, vd. `"c40"`), không
 * vào state.
 *
 * Mặt chơi cho con trỏ: `"board"` — x = cột, y = hàng theo đơn vị ô (0..9, phần lẻ = vị trí trong
 * ô); `"pad"` — bàn phím số, x = chỉ số phím + phần lẻ, y 0..1.
 */

export const SUDOKU_COOP_SURFACES = ["board", "pad"] as const;

/** Mã `focus` của ô (`"c0"`..`"c80"`). */
export function sudokuFocusTarget(cell: number): string {
  return `c${cell}`;
}

/** Ô từ mã `focus`; mã lạ → `null`. */
export function sudokuFocusCell(target: string | null): number | null {
  if (target === null) return null;
  const m = /^c(\d{1,2})$/.exec(target);
  if (!m) return null;
  const cell = Number(m[1]);
  return cell <= 80 ? cell : null;
}

export const sudokuCoop: CoopGameModule<SudokuState, SudokuAction, SudokuParams> = {
  id: "sudoku",
  // Mở ván một mình rồi mời bạn vào giữa chừng được.
  minPlayers: 1,
  maxPlayers: 4,
  paramsSchema: SudokuParamsSchema,
  actionSchema: SudokuActionSchema,

  create(params, ctx) {
    return createSudokuState(params, ctx.now);
  },

  apply(state, action, actor, ctx) {
    const res = applySudoku(state, action, actor.index, ctx.now);
    if (!res.ok) return res;
    if (!res.event) return { ok: true, state: res.state };
    const { kind, cell, value } = res.event;
    return {
      ok: true,
      state: res.state,
      event:
        cell === undefined
          ? { kind, actor: actor.id }
          : { kind, actor: actor.id, data: { cell, value } },
    };
  },

  result(state) {
    return sudokuResult(state);
  },
};
