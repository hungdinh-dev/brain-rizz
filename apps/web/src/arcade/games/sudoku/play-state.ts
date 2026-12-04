import {
  applySudoku,
  candidatesOf,
  createSudokuState,
  isSolved,
  peersOf,
  SUDOKU_MAX_COUNTER,
  SUDOKU_MAX_ELAPSED_MS,
  type SudokuDifficulty,
  type SudokuMode,
  type SudokuParams,
  type SudokuPuzzle,
  type SudokuState,
} from "@brain-rizz/arcade";

/*
 * Ván Sudoku chơi một mình (CR-030): luật ở reducer dùng chung `applySudoku` của gói arcade (giống
 * hệt server khi chơi chung); file này chỉ thêm phần của riêng máy: ghi chú bút chì, Hoàn tác, ghi
 * chú tự động. Hàm thuần, có test.
 *
 * Hoàn tác (đặc tả "Ghi chú cho FE"): trước mỗi thao tác cất `values` / `by` / ghi chú; Hoàn tác
 * khôi phục chúng nhưng GIỮ `mistakes`, `hints`, `startedAt` của ván hiện tại (không "xoá lỗi").
 */

/** Bit ghi chú của chữ số `d` (1..9). */
export const noteBit = (d: number) => 1 << (d - 1);

/** Chữ số trong một mặt nạ ghi chú, tăng dần. */
export function noteDigits(mask: number): number[] {
  const out: number[] = [];
  for (let d = 1; d <= 9; d++) if (mask & noteBit(d)) out.push(d);
  return out;
}

/** Mặt nạ từ danh sách chữ số. */
export function maskOf(digits: readonly number[]): number {
  return digits.reduce((m, d) => m | noteBit(d), 0);
}

interface Snapshot {
  values: number[];
  by: (number | null)[];
  notes: number[];
}

/** Thay đổi gần nhất (hiệu ứng ô + âm thanh); `seq` tăng mỗi lần để chạy lại hiệu ứng. */
export interface SoloMove {
  kind: "fill" | "mistake" | "hint" | "erase" | "note" | "auto" | "undo" | "solved" | "blocked";
  cell: number | null;
  value?: number;
  /** Điền xong đủ 9 ô của chữ số này. */
  digitDone?: boolean;
  seq: number;
}

export interface SoloPlay {
  puzzle: SudokuPuzzle;
  game: SudokuState;
  /** 81 mặt nạ ghi chú bút chì. */
  notes: number[];
  past: Snapshot[];
  last: SoloMove | null;
}

/** Ngăn Hoàn tác giữ tối đa ngần này bước. */
export const UNDO_LIMIT = 300;

export type SoloAction =
  /** Chữ số `digit` vào ô `cell`: điền (hoặc bật/tắt ghi chú khi `note`). */
  | { type: "input"; cell: number; digit: number; note: boolean; now: number }
  /** Xoá số sai, hoặc xoá ghi chú của ô trống. */
  | { type: "erase"; cell: number }
  /** Gợi ý ô `cell` (ô trống / sai đang chọn) hoặc ô reducer tự chọn. */
  | { type: "hint"; cell?: number; now: number }
  /** Ghi chú tự động: mọi ô trống nhận các số còn có thể (`candidatesOf`). */
  | { type: "autoNotes" }
  | { type: "undo" };

/** Tiến độ khôi phục (bản lưu trên máy hoặc bảng mang về từ phòng chơi chung). */
export interface SoloRestore {
  values?: string;
  notes?: readonly number[];
  mistakes?: number;
  hints?: number;
}

/**
 * Ván mới hoặc ván dở của `puzzle`. `values` sai dạng thì bỏ; bảng khôi phục đã đầy đủ đúng (bản lưu
 * lạ) cũng bỏ để không kẹt ở bảng xong mà chưa thắng.
 */
export function initialSolo(puzzle: SudokuPuzzle, restore: SoloRestore | null, now: number) {
  const entries =
    restore?.values && /^[0-9]{81}$/.test(restore.values) ? restore.values : undefined;
  let game = createSudokuState(
    {
      mode: puzzle.mode,
      difficulty: puzzle.difficulty,
      seed: puzzle.seed,
      ...(entries ? { entries } : {}),
    },
    now,
  );
  let notes = new Array<number>(81).fill(0);
  if (isSolved(game.values, puzzle.solution)) {
    game = createSudokuState(
      { mode: puzzle.mode, difficulty: puzzle.difficulty, seed: puzzle.seed },
      now,
    );
  } else if (restore) {
    game = { ...game, mistakes: restore.mistakes ?? 0, hints: restore.hints ?? 0 };
    if (restore.notes?.length === 81) {
      notes = restore.notes.map((m, i) => (game.values[i] === 0 ? m : 0));
    }
  }
  const play: SoloPlay = { puzzle, game, notes, past: [], last: null };
  return play;
}

/** Ô cùng hàng / cột / khối (và cùng lồng Killer) với `cell`. */
function noteNeighbours(puzzle: SudokuPuzzle, cell: number): number[] {
  const out = new Set(peersOf(cell));
  for (const cage of puzzle.cages) {
    if (cage.cells.includes(cell)) for (const c of cage.cells) if (c !== cell) out.add(c);
  }
  return [...out];
}

function snapshot(play: SoloPlay): Snapshot {
  return { values: play.game.values, by: play.game.by, notes: play.notes };
}

function pushPast(play: SoloPlay): Snapshot[] {
  const past = [...play.past, snapshot(play)];
  return past.length > UNDO_LIMIT ? past.slice(past.length - UNDO_LIMIT) : past;
}

const nextSeq = (play: SoloPlay) => (play.last?.seq ?? 0) + 1;

/** Đã đủ 9 ô đúng của chữ số `d`. */
function digitComplete(values: readonly number[], solution: readonly number[], d: number) {
  let n = 0;
  for (let i = 0; i < 81; i++) if (values[i] === d && solution[i] === d) n += 1;
  return n >= 9;
}

/**
 * Sau khi điền `value` vào `cell`: bỏ ghi chú của ô đó; số đúng thì bỏ thêm chữ số đó khỏi ghi chú
 * các ô cùng hàng / cột / khối / lồng. Trả mảng mới.
 */
export function notesAfterFill(
  puzzle: SudokuPuzzle,
  notes: readonly number[],
  cell: number,
  value: number,
): number[] {
  const out = notes.slice();
  out[cell] = 0;
  if (value !== 0 && value === puzzle.solution[cell]) {
    const bit = noteBit(value);
    for (const c of noteNeighbours(puzzle, cell)) out[c] = (out[c] ?? 0) & ~bit;
  }
  return out;
}

/**
 * Chơi chung: bảng vừa đổi từ `prev` sang `next` (mình hoặc bạn cùng phòng điền). Ô vừa có số thì bỏ
 * ghi chú của ô đó; số đúng thì bỏ chữ số đó ở ghi chú các ô liên quan. Ghi chú là của riêng máy này
 * (ADR 0021) nên mỗi máy tự dọn. Không đổi gì → trả đúng `notes`.
 */
export function notesAfterBoard(
  puzzle: SudokuPuzzle,
  notes: readonly number[],
  prev: readonly number[],
  next: readonly number[],
): readonly number[] {
  let out: readonly number[] = notes;
  for (let i = 0; i < 81; i++) {
    const v = next[i] ?? 0;
    if (v === 0 || v === prev[i]) continue;
    const cleared = notesAfterFill(puzzle, out, i, v);
    if (cleared.some((m, j) => m !== out[j])) out = cleared;
  }
  return out;
}

/** Áp kết quả điền số (tay hoặc gợi ý) của `applySudoku`. */
function afterFill(
  play: SoloPlay,
  res: ReturnType<typeof applySudoku>,
  viaHint: boolean,
  target: number | null,
): SoloPlay {
  if (!res.ok) {
    return { ...play, last: { kind: "blocked", cell: target, seq: nextSeq(play) } };
  }
  if (res.state === play.game) return play;
  const event = res.event;
  // Ô vừa điền: sự kiện có ô (sai / gợi ý / xong); điền đúng thường không có sự kiện → tìm ô đổi.
  const cell =
    event?.cell ?? res.state.values.findIndex((v, i) => v !== play.game.values[i] && v !== 0);
  if (cell < 0) return { ...play, game: res.state, past: pushPast(play) };
  const value = res.state.values[cell] ?? 0;
  const correct = value === play.puzzle.solution[cell];
  const kind: SoloMove["kind"] =
    event?.kind === "solved"
      ? "solved"
      : viaHint
        ? "hint"
        : event?.kind === "mistake"
          ? "mistake"
          : "fill";
  return {
    ...play,
    game: res.state,
    notes: notesAfterFill(play.puzzle, play.notes, cell, value),
    past: pushPast(play),
    last: {
      kind,
      cell,
      value,
      digitDone: correct && digitComplete(res.state.values, play.puzzle.solution, value),
      seq: nextSeq(play),
    },
  };
}

/** Ô có thể ghi chú: chưa có số (ô trống). */
const canNote = (play: SoloPlay, cell: number) => play.game.values[cell] === 0;

export function soloReduce(play: SoloPlay, action: SoloAction): SoloPlay {
  if (play.game.solvedAt !== null) return play;
  const { puzzle, game } = play;

  switch (action.type) {
    case "input": {
      const { cell, digit } = action;
      if (!Number.isInteger(cell) || cell < 0 || cell > 80 || digit < 1 || digit > 9) return play;
      if (action.note) {
        if (!canNote(play, cell)) {
          return { ...play, last: { kind: "blocked", cell, seq: nextSeq(play) } };
        }
        const notes = play.notes.slice();
        notes[cell] = (notes[cell] ?? 0) ^ noteBit(digit);
        return {
          ...play,
          notes,
          past: pushPast(play),
          last: { kind: "note", cell, value: digit, seq: nextSeq(play) },
        };
      }
      return afterFill(
        play,
        applySudoku(game, { type: "set", cell, value: digit }, 0, action.now),
        false,
        cell,
      );
    }

    case "erase": {
      const { cell } = action;
      const value = game.values[cell] ?? 0;
      if (value === 0) {
        if (!play.notes[cell]) return play;
        const notes = play.notes.slice();
        notes[cell] = 0;
        return {
          ...play,
          notes,
          past: pushPast(play),
          last: { kind: "erase", cell, seq: nextSeq(play) },
        };
      }
      const res = applySudoku(game, { type: "erase", cell }, 0, 0);
      if (!res.ok) return { ...play, last: { kind: "blocked", cell, seq: nextSeq(play) } };
      if (res.state === game) return play;
      return {
        ...play,
        game: res.state,
        past: pushPast(play),
        last: { kind: "erase", cell, seq: nextSeq(play) },
      };
    }

    case "hint": {
      const res = applySudoku(
        game,
        action.cell === undefined ? { type: "hint" } : { type: "hint", cell: action.cell },
        0,
        action.now,
      );
      return afterFill(play, res, true, action.cell ?? null);
    }

    case "autoNotes": {
      const notes = play.notes.map((m, i) =>
        game.values[i] === 0 ? maskOf(candidatesOf(game.values, i, puzzle.cages)) : m,
      );
      if (notes.every((m, i) => m === play.notes[i])) return play;
      return {
        ...play,
        notes,
        past: pushPast(play),
        last: { kind: "auto", cell: null, seq: nextSeq(play) },
      };
    }

    case "undo": {
      const prev = play.past.at(-1);
      if (!prev) return play;
      return {
        ...play,
        // Giữ bộ đếm lỗi / gợi ý / giờ mở ván của ván hiện tại.
        game: { ...game, values: prev.values, by: prev.by },
        notes: prev.notes,
        past: play.past.slice(0, -1),
        last: { kind: "undo", cell: null, seq: nextSeq(play) },
      };
    }

    default:
      return play;
  }
}

/**
 * Ô sẽ gợi ý khi bấm Gợi ý: ô đang chọn nếu nó trống hoặc đang sai (không phải ô cho sẵn / đã
 * đúng); không thì `undefined` (reducer tự chọn ô `nextHintCell`).
 */
export function hintCellFor(
  puzzle: Pick<SudokuPuzzle, "givens" | "solution">,
  values: readonly number[],
  selected: number | null,
): number | undefined {
  if (selected === null) return undefined;
  if (puzzle.givens[selected] !== 0) return undefined;
  return values[selected] === puzzle.solution[selected] ? undefined : selected;
}

/** Người chơi đã làm gì với ván chưa (để biết có cần lưu ván dở / hỏi lại trước khi đè). */
export function isTouched(play: Pick<SoloPlay, "puzzle" | "game" | "notes">): boolean {
  const { game, puzzle } = play;
  if (game.mistakes > 0 || game.hints > 0) return true;
  if (play.notes.some((m) => m !== 0)) return true;
  return game.values.some((v, i) => v !== puzzle.givens[i]);
}

/** Bảng → chuỗi 81 ký tự để lưu / mang sang phòng (`entries`). */
export const valuesString = (values: readonly number[]) => values.join("");

/** Bảng mang sang phòng chơi chung ("Chơi cùng bạn" giữa chừng, thử lại sau khi mất phòng). */
export interface CoopBoard {
  mode: SudokuMode;
  difficulty: SudokuDifficulty;
  seed: number;
  /** Tiến độ trên bảng (`valuesString`); không có = bảng mới. */
  entries?: string;
  /** Thời gian đã chơi (ms); `null` = chưa biết (F5, chưa có state phòng). */
  elapsed: number | null;
  mistakes: number;
  hints: number;
}

const counter = (n: number) => Math.min(Math.max(0, Math.round(n)), SUDOKU_MAX_COUNTER);

/**
 * Tham số mở phòng cho bảng `b` (`SudokuParams`): chỉ gửi phần đã có tiến độ, kẹp thời gian / số
 * lỗi / số gợi ý vào giới hạn server nhận (`SUDOKU_MAX_ELAPSED_MS`, `SUDOKU_MAX_COUNTER`).
 */
export function coopParams(b: CoopBoard): SudokuParams {
  const elapsed = Math.min(Math.round(b.elapsed ?? 0), SUDOKU_MAX_ELAPSED_MS);
  return {
    mode: b.mode,
    difficulty: b.difficulty,
    seed: b.seed,
    ...(b.entries ? { entries: b.entries } : {}),
    ...(elapsed > 0 ? { elapsedMs: elapsed } : {}),
    ...(b.mistakes > 0 ? { mistakes: counter(b.mistakes) } : {}),
    ...(b.hints > 0 ? { hints: counter(b.hints) } : {}),
  };
}
