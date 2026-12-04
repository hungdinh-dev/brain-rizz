import { z } from "zod";
import { generateSudoku, sudokuLevelId } from "./generate";
import { CELL_COUNT } from "./grid";
import { nextHintCell } from "./logic";
import { SUDOKU_MODES, type SudokuDifficulty, type SudokuMode, type SudokuPuzzle } from "./types";

/**
 * Reducer thuần của một ván Sudoku, dùng chung cho chơi một mình (web) và chơi chung (server qua
 * `sudokuCoop`, ADR 0020/0021). Không `Date.now()`: giờ truyền vào `now`. Không sửa state cũ.
 *
 * Luật:
 * - Ô cho sẵn không sửa được (`"given"`).
 * - Điền số **đúng** → ô khoá (không ai xoá/ghi đè, `"locked"`) để chơi chung không phá nhau.
 * - Điền số **sai** → số vẫn nằm trên bảng (giao diện tô đỏ), `mistakes + 1`, sự kiện `"mistake"`;
 *   ai cũng ghi đè/xoá được. Không thua vì lỗi (đếm lỗi để hiện và để chấm).
 * - Điền lại đúng số đang có → trả **chính** object state cũ (không đổi gì).
 * - `hint`: điền đúng số vào ô chỉ định (hoặc `nextHintCell`), `hints + 1`, sự kiện `"hint"`.
 * - `reset`: xoá mọi ô không cho sẵn, giữ đồng hồ và bộ đếm lỗi/gợi ý; sự kiện `"reset"`.
 * - Điền đủ đúng → `solvedAt = now`, sự kiện `"solved"`; sau đó mọi hành động bị từ chối `"solved"`.
 *
 * Lời giải KHÔNG nằm trong state: ai cũng sinh lại được từ `(mode, difficulty, seed)`.
 * Ghi chú bút chì KHÔNG nằm trong state: của riêng từng người (ADR 0021 mục 4).
 */

/**
 * Thời gian chơi một mình mang sang phòng tối đa (ms) — 24 giờ. Cũng là trần `timeMs` của kết quả
 * (phòng mở quá 24 giờ vẫn ghi được thống kê, ghi 24 giờ).
 */
export const SUDOKU_MAX_ELAPSED_MS = 86_400_000;
/**
 * Sàn thời gian cho tiến độ mang sang (ms mỗi ô): `elapsedMs` hiệu lực =
 * `max(elapsedMs, SUDOKU_CARRY_MS_PER_CELL × số ô điền đúng trong entries, không tính ô cho sẵn)`.
 * Chặn lối tắt "mang bàn gần xong + `elapsedMs` 0 → điền một ô → thống kê vài giây". 1 giây/ô thấp
 * hơn nhiều tốc độ người thật (Dễ ≈ 5–10 s/ô) nên không phạt người chơi thật.
 */
export const SUDOKU_CARRY_MS_PER_CELL = 1_000;
/** Số lỗi / số gợi ý mang sang phòng tối đa (mỗi bộ đếm). */
export const SUDOKU_MAX_COUNTER = 9999;

const difficultyField = z.union([z.literal(0), z.literal(1), z.literal(2), z.literal(3)]);
const cellField = z
  .number()
  .int()
  .min(0)
  .max(CELL_COUNT - 1);
const valueField = z.number().int().min(1).max(9);
const counterField = z.number().int().min(0).max(SUDOKU_MAX_COUNTER);

/** Mã lỗi khi `entries` không hợp với đề (zod `message`). */
export const SUDOKU_PARAMS_ISSUES = {
  /** Ô cho sẵn trong `entries` khác số của đề (phải trùng hoặc `0`). */
  givenMismatch: "entries-given-mismatch",
  /** `entries` đã điền đủ đúng: không còn gì để chơi. */
  alreadySolved: "entries-solved",
} as const;

/**
 * Tham số ván: `mode`, `difficulty`, `seed` (0..2³¹−1). Tuỳ chọn khi mang ván một mình sang phòng
 * ("Chơi cùng bạn" giữa chừng):
 * - `entries`: 81 ký tự `0-9` (tiến độ trên bảng); ô cho sẵn phải trùng số của đề hoặc `0`; ô khác
 *   nhận mọi chữ số (số sai vẫn mang sang và hiện đỏ). Không nhận bảng đã giải xong.
 * - `elapsedMs`: thời gian đã chơi (≤ 24 giờ) — đồng hồ phòng chạy tiếp từ đó
 *   (`startedAt = now − elapsedMs`), nhưng không ít hơn sàn `SUDOKU_CARRY_MS_PER_CELL` × số ô điền
 *   đúng mang sang (xem `createSudokuState`).
 * - `mistakes`, `hints`: số lỗi / số gợi ý đã dùng (nguyên 0..`SUDOKU_MAX_COUNTER`) — bộ đếm của
 *   phòng bắt đầu từ đó thay vì 0.
 */
export const SudokuParamsSchema = z
  .object({
    mode: z.enum(SUDOKU_MODES),
    difficulty: difficultyField,
    seed: z
      .number()
      .int()
      .min(0)
      .max(2 ** 31 - 1),
    entries: z
      .string()
      .regex(/^[0-9]{81}$/)
      .optional(),
    elapsedMs: z.number().int().min(0).max(SUDOKU_MAX_ELAPSED_MS).optional(),
    mistakes: counterField.optional(),
    hints: counterField.optional(),
  })
  .superRefine((p, ctx) => {
    if (p.entries === undefined) return;
    const puzzle = generateSudoku(p.mode, p.difficulty, p.seed);
    let solved = true;
    for (let i = 0; i < CELL_COUNT; i++) {
      const v = p.entries.charCodeAt(i) - 48;
      const given = puzzle.givens[i] ?? 0;
      if (given !== 0 && v !== 0 && v !== given) {
        ctx.addIssue({
          code: "custom",
          path: ["entries"],
          message: SUDOKU_PARAMS_ISSUES.givenMismatch,
        });
        return;
      }
      if ((given || v) !== puzzle.solution[i]) solved = false;
    }
    if (solved) {
      ctx.addIssue({
        code: "custom",
        path: ["entries"],
        message: SUDOKU_PARAMS_ISSUES.alreadySolved,
      });
    }
  });
export type SudokuParams = z.infer<typeof SudokuParamsSchema>;

export const SudokuActionSchema = z.discriminatedUnion("type", [
  /** Điền chữ số 1..9 vào ô 0..80. */
  z.object({ type: z.literal("set"), cell: cellField, value: valueField }),
  /** Xoá số (chỉ ô đang sai; ô đúng đã khoá). */
  z.object({ type: z.literal("erase"), cell: cellField }),
  /** Gợi ý: điền đúng số vào ô chỉ định, không có `cell` thì ô `nextHintCell`. */
  z.object({ type: z.literal("hint"), cell: cellField.optional() }),
  /** Xoá mọi ô không cho sẵn. */
  z.object({ type: z.literal("reset") }),
]);
export type SudokuAction = z.infer<typeof SudokuActionSchema>;

/** State ván (JSON thuần, đi xuống client qua `snapshot` khi chơi chung). */
export interface SudokuState {
  mode: SudokuMode;
  difficulty: SudokuDifficulty;
  seed: number;
  /** 81 ô đang trên bảng, gồm ô cho sẵn; `0` = trống. */
  values: number[];
  /**
   * Ghế (chỉ số màu) người điền từng ô. `null` = ô cho sẵn, ô trống, hoặc số mang sang từ ván một
   * mình (`entries`).
   */
  by: (number | null)[];
  /** Số lần điền sai (cả phòng). */
  mistakes: number;
  /** Số lần dùng gợi ý (cả phòng). */
  hints: number;
  /** Giờ mở ván (ms epoch, giờ server khi chơi chung). */
  startedAt: number;
  /** Giờ điền xong; `null` khi chưa xong. */
  solvedAt: number | null;
}

/** Mã lỗi `applySudoku` (web dịch). */
export const SUDOKU_ERRORS = [
  /** Ván đã xong. */
  "solved",
  /** Ô cho sẵn. */
  "given",
  /** Ô đã điền đúng (khoá). */
  "locked",
  /** Hành động sai hình dạng (ô ngoài 0..80, số ngoài 1..9…) — khi gọi không qua zod. */
  "invalid",
] as const;
export type SudokuError = (typeof SUDOKU_ERRORS)[number];

/** Mã sự kiện `applySudoku`. */
export const SUDOKU_EVENTS = ["mistake", "hint", "reset", "solved"] as const;
export type SudokuEventKind = (typeof SUDOKU_EVENTS)[number];

export interface SudokuEvent {
  kind: SudokuEventKind;
  /** Ô liên quan (`mistake`, `hint`, `solved`: ô vừa điền). */
  cell?: number;
  /** Số vừa điền. */
  value?: number;
}

export type SudokuApply =
  | { ok: true; state: SudokuState; event?: SudokuEvent }
  | { ok: false; error: SudokuError };

/**
 * Đề của ván, sinh lại từ seed. Bộ nhớ đệm một phần tử (server gọi liên tục cho cùng ván); đề trong
 * đệm chỉ đọc, không trả ra ngoài mô-đun.
 */
let lastKey = "";
let lastPuzzle: SudokuPuzzle | null = null;
function puzzleOf(state: Pick<SudokuState, "mode" | "difficulty" | "seed">): SudokuPuzzle {
  const key = `${state.mode}:${state.difficulty}:${state.seed}`;
  if (lastPuzzle === null || key !== lastKey) {
    lastPuzzle = generateSudoku(state.mode, state.difficulty, state.seed);
    lastKey = key;
  }
  return lastPuzzle;
}

/** Kẹp bộ đếm mang sang về số nguyên 0..`SUDOKU_MAX_COUNTER` (phòng hờ khi gọi không qua zod). */
const counterOf = (n: number | undefined): number =>
  Number.isFinite(n) ? Math.min(Math.max(0, Math.floor(n as number)), SUDOKU_MAX_COUNTER) : 0;

/**
 * Ván mới từ tham số (đã qua `SudokuParamsSchema`). `entries` sai định dạng hoặc ghi đè ô cho sẵn
 * thì bỏ qua phần sai; `mistakes`/`hints`/`elapsedMs` ngoài khoảng thì kẹp lại (phòng hờ khi gọi
 * không qua zod).
 *
 * Tiến độ mang sang: `elapsedMs` hiệu lực không dưới `SUDOKU_CARRY_MS_PER_CELL` × số ô điền đúng nhận
 * từ `entries` (không tính ô cho sẵn), kẹp 24 giờ — chặn lối tắt qua phòng để ghi thống kê thời gian
 * ảo. Thống kê chơi một mình vẫn do máy khách gửi (RPC), nên đây không phải chống gian lận đầy đủ.
 */
export function createSudokuState(params: SudokuParams, now: number): SudokuState {
  const puzzle = generateSudoku(params.mode, params.difficulty, params.seed);
  const values = puzzle.givens.slice();
  const entries = params.entries;
  let carriedCorrect = 0;
  if (entries !== undefined && /^[0-9]{81}$/.test(entries)) {
    for (let i = 0; i < CELL_COUNT; i++) {
      if (values[i] !== 0) continue;
      values[i] = entries.charCodeAt(i) - 48;
      if (values[i] === puzzle.solution[i]) carriedCorrect++;
    }
  }
  const claimed = Number.isFinite(params.elapsedMs) ? Math.floor(params.elapsedMs as number) : 0;
  const floor = SUDOKU_CARRY_MS_PER_CELL * carriedCorrect;
  const elapsed = Math.min(Math.max(0, claimed, floor), SUDOKU_MAX_ELAPSED_MS);
  return {
    mode: params.mode,
    difficulty: params.difficulty,
    seed: params.seed,
    values,
    by: new Array<number | null>(CELL_COUNT).fill(null),
    mistakes: counterOf(params.mistakes),
    hints: counterOf(params.hints),
    startedAt: now - elapsed,
    solvedAt: null,
  };
}

const isCell = (cell: unknown): cell is number =>
  Number.isInteger(cell) && (cell as number) >= 0 && (cell as number) < CELL_COUNT;

/** Điền `value` vào `cell` (đã kiểm luật), trả state mới + sự kiện. */
function fill(
  state: SudokuState,
  puzzle: SudokuPuzzle,
  cell: number,
  value: number,
  actorIndex: number,
  now: number,
  viaHint: boolean,
): SudokuApply {
  const values = state.values.slice();
  const by = state.by.slice();
  values[cell] = value;
  by[cell] = actorIndex;
  const correct = value === puzzle.solution[cell];
  const next: SudokuState = {
    ...state,
    values,
    by,
    mistakes: state.mistakes + (correct ? 0 : 1),
    hints: state.hints + (viaHint ? 1 : 0),
  };
  if (correct && values.every((v, i) => v === puzzle.solution[i])) {
    next.solvedAt = now;
    return { ok: true, state: next, event: { kind: "solved", cell, value } };
  }
  if (viaHint) return { ok: true, state: next, event: { kind: "hint", cell, value } };
  if (!correct) return { ok: true, state: next, event: { kind: "mistake", cell, value } };
  return { ok: true, state: next };
}

/**
 * Áp một hành động của người ngồi ghế `actorIndex` lúc `now`. Lỗi → state giữ nguyên.
 */
export function applySudoku(
  state: SudokuState,
  action: SudokuAction,
  actorIndex: number,
  now: number,
): SudokuApply {
  if (state.solvedAt !== null) return { ok: false, error: "solved" };
  const puzzle = puzzleOf(state);
  const same: SudokuApply = { ok: true, state };

  switch (action.type) {
    case "set": {
      const { cell, value } = action;
      if (!isCell(cell) || !Number.isInteger(value) || value < 1 || value > 9) {
        return { ok: false, error: "invalid" };
      }
      if (puzzle.givens[cell] !== 0) return { ok: false, error: "given" };
      const current = state.values[cell] ?? 0;
      if (current === value) return same;
      if (current !== 0 && current === puzzle.solution[cell]) return { ok: false, error: "locked" };
      return fill(state, puzzle, cell, value, actorIndex, now, false);
    }

    case "erase": {
      const { cell } = action;
      if (!isCell(cell)) return { ok: false, error: "invalid" };
      if (puzzle.givens[cell] !== 0) return { ok: false, error: "given" };
      const current = state.values[cell] ?? 0;
      if (current === 0) return same;
      if (current === puzzle.solution[cell]) return { ok: false, error: "locked" };
      const values = state.values.slice();
      const by = state.by.slice();
      values[cell] = 0;
      by[cell] = null;
      return { ok: true, state: { ...state, values, by } };
    }

    case "hint": {
      const cell = action.cell ?? nextHintCell(puzzle, state.values);
      if (cell === null) return { ok: false, error: "solved" };
      if (!isCell(cell)) return { ok: false, error: "invalid" };
      if (puzzle.givens[cell] !== 0) return { ok: false, error: "given" };
      const answer = puzzle.solution[cell] ?? 0;
      if (state.values[cell] === answer) return { ok: false, error: "locked" };
      return fill(state, puzzle, cell, answer, actorIndex, now, true);
    }

    case "reset": {
      let changed = false;
      const values = state.values.map((v, i) => {
        if (puzzle.givens[i] !== 0 || v === 0) return v;
        changed = true;
        return 0;
      });
      if (!changed) return same;
      return {
        ok: true,
        state: { ...state, values, by: new Array<number | null>(CELL_COUNT).fill(null) },
        event: { kind: "reset" },
      };
    }

    default:
      return { ok: false, error: "invalid" };
  }
}

/**
 * Ván xong: `levelId` thống kê (`sudokuLevelId`) và thời gian từ lúc mở ván, kẹp
 * 0..`SUDOKU_MAX_ELAPSED_MS` (RPC thống kê từ chối quá 24 giờ); chưa xong → `null`.
 */
export function sudokuResult(state: SudokuState): { levelId: string; timeMs: number } | null {
  if (state.solvedAt === null) return null;
  return {
    levelId: sudokuLevelId(state.mode, state.difficulty),
    timeMs: Math.min(Math.max(0, state.solvedAt - state.startedAt), SUDOKU_MAX_ELAPSED_MS),
  };
}
