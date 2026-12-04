import {
  SUDOKU_DIFFICULTIES,
  SUDOKU_DIFFICULTY_SLUGS,
  SUDOKU_MODES,
  type SudokuDifficulty,
  type SudokuMode,
} from "@brain-rizz/arcade";
import type { ArcadeMyStats } from "@/arcade/stats";
import { STORAGE_KEYS, safeLocal, safeSession } from "@/lib/storage";

/**
 * Lưu tiến độ Sudoku (CR-030) trên máy này (localStorage, khoá `STORAGE_KEYS.arcadeSudoku`): kỷ lục
 * + số lần giải theo tổ hợp chế độ × độ khó, ván dở RIÊNG của từng tổ hợp (8 bản lưu), lựa chọn lần
 * trước. Dữ liệu đọc vào luôn được lọc lại (bản lưu hỏng / sửa tay thì bỏ phần lỗi).
 *
 * File này nằm trong gói của hub (manifest đọc `solvedCount`): chỉ import hằng/kiểu của
 * `@brain-rizz/arcade`, KHÔNG import bộ sinh đề (kho đề chỉ nằm trong chunk trang Sudoku).
 */

/** Mã tổ hợp = `levelId` thống kê (`classic-easy`…), khớp `sudokuLevelId` của gói arcade. */
export function levelIdOf(mode: SudokuMode, difficulty: SudokuDifficulty): string {
  return `${mode}-${SUDOKU_DIFFICULTY_SLUGS[difficulty]}`;
}

/** 8 tổ hợp chế độ × độ khó theo thứ tự màn chọn. */
export const LEVELS: readonly { id: string; mode: SudokuMode; difficulty: SudokuDifficulty }[] =
  SUDOKU_MODES.flatMap((mode) =>
    SUDOKU_DIFFICULTIES.map((difficulty) => ({
      id: levelIdOf(mode, difficulty),
      mode,
      difficulty,
    })),
  );

export function levelOf(id: string | null) {
  return LEVELS.find((l) => l.id === id) ?? null;
}

/** Một ván dở. */
export interface SudokuProgress {
  seed: number;
  /** 81 ký tự `0-9`: số đang trên bảng (gồm ô cho sẵn). */
  values: string;
  /** 81 mặt nạ ghi chú bút chì (bit `d − 1` = chữ số `d`). */
  notes: number[];
  mistakes: number;
  hints: number;
  /** Thời gian đã chơi (ms, không tính lúc ẩn tab). */
  elapsed: number;
  /** Lần lưu gần nhất (`Date.now()`): thẻ "Ván đang dở" chọn ván mới nhất. */
  at: number;
}

export interface SudokuRecord {
  /** Thời gian giải nhanh nhất (ms). */
  best: number;
  /** Số lần giải xong trên máy này (gộp với tài khoản: lấy số lớn hơn). */
  count: number;
}

export interface SudokuSave {
  solved: Record<string, SudokuRecord>;
  progress: Record<string, SudokuProgress>;
  /** Lựa chọn lần trước trên màn chọn. */
  mode: SudokuMode;
  difficulty: SudokuDifficulty;
  /** Tổ hợp đang mở (tải lại trang thì mở lại ván dở của tổ hợp này). */
  active: string | null;
  howToSeen: boolean;
}

export function emptySave(): SudokuSave {
  return {
    solved: {},
    progress: {},
    mode: "classic",
    difficulty: 0,
    active: null,
    howToSeen: false,
  };
}

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);
const isCount = (v: unknown): v is number => Number.isInteger(v) && (v as number) >= 0;
const isTime = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v) && v >= 0;

const NOTE_MASK = 0b1_1111_1111;

/** 81 mặt nạ ghi chú; sai dạng → toàn 0. */
export function parseNotes(v: unknown): number[] {
  if (!Array.isArray(v) || v.length !== 81) return new Array<number>(81).fill(0);
  return v.map((m) => (Number.isInteger(m) && m >= 0 && m <= NOTE_MASK ? (m as number) : 0));
}

function parseProgress(v: unknown): SudokuProgress | null {
  if (!isRecord(v)) return null;
  const { seed, values } = v;
  if (!Number.isInteger(seed) || (seed as number) < 0 || (seed as number) > 2 ** 31 - 1) {
    return null;
  }
  if (typeof values !== "string" || !/^[0-9]{81}$/.test(values)) return null;
  return {
    seed: seed as number,
    values,
    notes: parseNotes(v.notes),
    mistakes: isCount(v.mistakes) ? v.mistakes : 0,
    hints: isCount(v.hints) ? v.hints : 0,
    elapsed: isTime(v.elapsed) ? v.elapsed : 0,
    at: isTime(v.at) ? v.at : 0,
  };
}

/** Đọc bản lưu (chuỗi JSON) và lọc phần hỏng; tổ hợp lạ bị bỏ. */
export function parseSave(raw: string | null): SudokuSave {
  const save = emptySave();
  if (!raw) return save;
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return save;
  }
  if (!isRecord(data)) return save;
  if (isRecord(data.solved)) {
    for (const [id, v] of Object.entries(data.solved)) {
      if (!levelOf(id) || !isRecord(v) || !isTime(v.best) || v.best <= 0) continue;
      save.solved[id] = { best: v.best, count: isCount(v.count) && v.count > 0 ? v.count : 1 };
    }
  }
  if (isRecord(data.progress)) {
    for (const [id, v] of Object.entries(data.progress)) {
      const progress = levelOf(id) ? parseProgress(v) : null;
      if (progress) save.progress[id] = progress;
    }
  }
  if (SUDOKU_MODES.includes(data.mode as SudokuMode)) save.mode = data.mode as SudokuMode;
  if (SUDOKU_DIFFICULTIES.includes(data.difficulty as SudokuDifficulty)) {
    save.difficulty = data.difficulty as SudokuDifficulty;
  }
  if (typeof data.active === "string" && levelOf(data.active)) save.active = data.active;
  save.howToSeen = data.howToSeen === true;
  return save;
}

export function loadSave(): SudokuSave {
  return parseSave(safeLocal.get(STORAGE_KEYS.arcadeSudoku));
}

export function storeSave(save: SudokuSave) {
  safeLocal.set(STORAGE_KEYS.arcadeSudoku, JSON.stringify(save));
}

/** Số tổ hợp chế độ × độ khó đã giải ít nhất một lần (thẻ hub). */
export function solvedCount(save: SudokuSave): number {
  return LEVELS.filter((l) => save.solved[l.id] !== undefined).length;
}

/** Số ô còn trống của một ván dở. */
export function emptyCells(values: string): number {
  let n = 0;
  for (const ch of values) if (ch === "0") n += 1;
  return n;
}

/**
 * Ván dở hiện ở thẻ "Ván đang dở": của tổ hợp đang chọn nếu có, không thì ván lưu gần nhất.
 */
export function resumeFor(
  save: SudokuSave,
  mode: SudokuMode,
  difficulty: SudokuDifficulty,
): { id: string; progress: SudokuProgress } | null {
  const own = levelIdOf(mode, difficulty);
  const mine = save.progress[own];
  if (mine) return { id: own, progress: mine };
  let best: { id: string; progress: SudokuProgress } | null = null;
  for (const l of LEVELS) {
    const p = save.progress[l.id];
    if (p && (!best || p.at > best.progress.at)) best = { id: l.id, progress: p };
  }
  return best;
}

/** Bấm "Chơi" tổ hợp `id`: còn ván dở thì phải hỏi lại trước khi đè. */
export function needsOverwriteConfirm(save: SudokuSave, id: string): boolean {
  return save.progress[id] !== undefined;
}

/** Bỏ ván dở của tổ hợp `id` (bắt đầu ván mới / giải xong). */
export function withoutProgress(save: SudokuSave, id: string): SudokuSave {
  if (!save.progress[id]) return save;
  const { [id]: _gone, ...progress } = save.progress;
  return { ...save, progress };
}

/**
 * Ghi nhận giải xong tổ hợp `id` trong `ms`: bỏ ván dở, tăng số lần giải, cập nhật kỷ lục. `prev` =
 * kỷ lục cũ (để hiện "kỷ lục cũ 11:20").
 */
export function withSolve(
  save: SudokuSave,
  id: string,
  ms: number,
): { save: SudokuSave; best: number; newBest: boolean; prev: number | undefined } {
  const old = save.solved[id];
  const prev = old?.best;
  const newBest = prev === undefined || ms < prev;
  const best = newBest ? ms : (prev as number);
  const next = withoutProgress(save, id);
  return {
    save: {
      ...next,
      solved: { ...next.solved, [id]: { best, count: (old?.count ?? 0) + 1 } },
      active: next.active === id ? null : next.active,
    },
    best,
    newBest,
    prev,
  };
}

/**
 * Gộp bản lưu trên đĩa (tab khác có thể vừa ghi) với bản của tab này trước khi ghi:
 * - kỷ lục: hợp hai bên, thời gian nhỏ hơn, số lần giải lớn hơn;
 * - ván dở: tổ hợp `own` (tab này đang chơi) lấy bản của tab này (không có = đã xoá), tổ hợp khác
 *   lấy bản trên đĩa;
 * - lựa chọn, tổ hợp đang mở: của tab này; "đã xem Cách chơi": một bên đã xem là đã xem.
 */
export function mergeSave(disk: SudokuSave, mine: SudokuSave, own: string | null): SudokuSave {
  const solved: SudokuSave["solved"] = { ...disk.solved };
  for (const [id, rec] of Object.entries(mine.solved)) {
    const other = solved[id];
    solved[id] = other
      ? { best: Math.min(other.best, rec.best), count: Math.max(other.count, rec.count) }
      : rec;
  }
  const progress: SudokuSave["progress"] = { ...disk.progress };
  if (own !== null) {
    const p = mine.progress[own];
    if (p) progress[own] = p;
    else delete progress[own];
  }
  return {
    solved,
    progress,
    mode: mine.mode,
    difficulty: mine.difficulty,
    active: mine.active,
    howToSeen: disk.howToSeen || mine.howToSeen,
  };
}

/**
 * Gộp thống kê tài khoản (`arcade_my_stats`) vào bản lưu: kỷ lục lấy thời gian nhỏ hơn, số lần giải
 * lấy số lớn hơn. Không có gì mới → trả đúng `save` (cùng tham chiếu, khỏi ghi lại).
 */
export function mergeAccountStats(save: SudokuSave, remote: ArcadeMyStats): SudokuSave {
  let solved: SudokuSave["solved"] | null = null;
  for (const l of LEVELS) {
    const level = remote.levels[l.id];
    if (!level) continue;
    const mine = save.solved[l.id];
    const best = mine ? Math.min(mine.best, level.bestTimeMs) : level.bestTimeMs;
    const count = Math.max(mine?.count ?? 0, level.solves);
    if (mine && mine.best === best && mine.count === count) continue;
    solved ??= { ...save.solved };
    solved[l.id] = { best, count };
  }
  return solved ? { ...save, solved } : save;
}

// ---------------------------------------------------------------- chơi chung (sessionStorage)

/** Ván chơi chung đang ở: ghi chú bút chì của riêng máy này + tham số để F5 vẽ bảng ngay. */
export interface CoopMemo {
  code: string;
  mode: SudokuMode;
  difficulty: SudokuDifficulty;
  seed: number;
  notes: number[];
}

export function parseCoopMemo(raw: string | null): CoopMemo | null {
  let data: unknown;
  try {
    data = JSON.parse(raw ?? "null");
  } catch {
    return null;
  }
  if (!isRecord(data) || typeof data.code !== "string" || !/^[A-Z0-9]{4}$/.test(data.code)) {
    return null;
  }
  if (!SUDOKU_MODES.includes(data.mode as SudokuMode)) return null;
  if (!SUDOKU_DIFFICULTIES.includes(data.difficulty as SudokuDifficulty)) return null;
  const seed = data.seed;
  if (!Number.isInteger(seed) || (seed as number) < 0 || (seed as number) > 2 ** 31 - 1) {
    return null;
  }
  return {
    code: data.code,
    mode: data.mode as SudokuMode,
    difficulty: data.difficulty as SudokuDifficulty,
    seed: seed as number,
    notes: parseNotes(data.notes),
  };
}

export function loadCoopMemo(): CoopMemo | null {
  return parseCoopMemo(safeSession.get(STORAGE_KEYS.arcadeSudokuCoop));
}

export function storeCoopMemo(memo: CoopMemo | null) {
  if (memo) safeSession.set(STORAGE_KEYS.arcadeSudokuCoop, JSON.stringify(memo));
  else safeSession.remove(STORAGE_KEYS.arcadeSudokuCoop);
}
