import type { Cell, Placement } from "@brain-rizz/arcade";
import { STORAGE_KEYS, safeLocal } from "@/lib/storage";

/**
 * Lưu tiến độ Phá Án (chalk-detective) trên máy này (localStorage, khoá `STORAGE_KEYS.arcadeChalkDetective`):
 * vụ đã phá + thời gian tốt nhất, ván đang chơi dở của từng vụ, vụ đang mở. Dữ liệu đọc vào luôn
 * được lọc lại (bản lưu hỏng / sửa tay thì bỏ phần lỗi, không làm vỡ trang).
 */

export interface CaseProgress {
  placement: Placement;
  /** Ô đã gạch ✗, dạng "hàng,cột". */
  marks: string[];
  /** Thời gian đã chơi (ms). */
  elapsed: number;
}

export interface DetectiveSave {
  /** Vụ đã phá → thời gian tốt nhất (ms). */
  solved: Record<string, { best: number }>;
  /** Ván đang dở theo vụ. */
  progress: Record<string, CaseProgress>;
  /** Vụ đang mở (tải lại trang thì mở lại vụ này). */
  active: string | null;
  /** Đã xem "Cách chơi" (lần đầu tự mở). */
  howToSeen: boolean;
}

export function emptySave(): DetectiveSave {
  return { solved: {}, progress: {}, active: null, howToSeen: false };
}

/** Ván dở có thật sự đã chơi (đặt quân hoặc gạch ô) chưa. */
export function hasProgress(p: CaseProgress): boolean {
  return Object.keys(p.placement).length > 0 || p.marks.length > 0;
}

/**
 * Số vụ đã phá trong danh sách vụ hiện có. Bản lưu có thể chứa id vụ không còn / chưa có trong
 * bản này (đổi bộ vụ, bản lưu từ máy khác): chỉ đếm vụ có trong `caseIds`.
 */
export function solvedCount(save: DetectiveSave, caseIds: readonly string[]): number {
  return caseIds.filter((id) => save.solved[id] !== undefined).length;
}

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

const isTime = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v) && v >= 0;

function parseCell(v: unknown): Cell | null {
  if (!Array.isArray(v) || v.length !== 2) return null;
  const [r, c] = v;
  return Number.isInteger(r) && Number.isInteger(c) && r >= 0 && c >= 0 ? [r, c] : null;
}

function parseProgress(v: unknown): CaseProgress | null {
  if (!isRecord(v) || !isRecord(v.placement)) return null;
  const placement: Record<string, Cell> = {};
  for (const [piece, raw] of Object.entries(v.placement)) {
    const cell = parseCell(raw);
    if (cell) placement[piece] = cell;
  }
  const marks = Array.isArray(v.marks)
    ? v.marks.filter((m): m is string => typeof m === "string" && /^\d+,\d+$/.test(m))
    : [];
  return { placement: placement as Placement, marks, elapsed: isTime(v.elapsed) ? v.elapsed : 0 };
}

/** Đọc bản lưu (chuỗi JSON) và lọc phần hỏng. */
export function parseSave(raw: string | null): DetectiveSave {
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
      if (isRecord(v) && isTime(v.best)) save.solved[id] = { best: v.best };
    }
  }
  if (isRecord(data.progress)) {
    for (const [id, v] of Object.entries(data.progress)) {
      const progress = parseProgress(v);
      if (progress) save.progress[id] = progress;
    }
  }
  if (typeof data.active === "string") save.active = data.active;
  save.howToSeen = data.howToSeen === true;
  return save;
}

export function loadSave(): DetectiveSave {
  return parseSave(safeLocal.get(STORAGE_KEYS.arcadeChalkDetective));
}

export function storeSave(save: DetectiveSave) {
  safeLocal.set(STORAGE_KEYS.arcadeChalkDetective, JSON.stringify(save));
}

/** Ghi nhận phá xong vụ `caseId` trong `ms`: bỏ ván dở, cập nhật kỷ lục. */
export function withSolve(
  save: DetectiveSave,
  caseId: string,
  ms: number,
): { save: DetectiveSave; best: number; newBest: boolean } {
  const prev = save.solved[caseId]?.best;
  const newBest = prev === undefined || ms < prev;
  const best = newBest ? ms : prev;
  const { [caseId]: _done, ...progress } = save.progress;
  return {
    save: { ...save, solved: { ...save.solved, [caseId]: { best } }, progress, active: null },
    best,
    newBest,
  };
}

/**
 * Gộp bản lưu trên đĩa (có thể vừa bị tab khác ghi) với bản của tab này trước khi ghi, để hai tab
 * cùng mở không xoá dữ liệu của nhau:
 * - vụ đã phá: hợp hai bên, kỷ lục lấy thời gian nhỏ hơn;
 * - ván dở: vụ `ownCase` (vụ tab này đang chơi) lấy bản của tab này (không có = đã xoá), vụ khác
 *   lấy bản trên đĩa;
 * - vụ đang mở: của tab này; "đã xem Cách chơi": một bên đã xem là đã xem.
 */
export function mergeSave(
  disk: DetectiveSave,
  mine: DetectiveSave,
  ownCase: string | null,
): DetectiveSave {
  const solved: DetectiveSave["solved"] = { ...disk.solved };
  for (const [id, { best }] of Object.entries(mine.solved)) {
    const other = solved[id]?.best;
    solved[id] = { best: other === undefined ? best : Math.min(other, best) };
  }
  const progress: DetectiveSave["progress"] = { ...disk.progress };
  if (ownCase !== null) {
    const own = mine.progress[ownCase];
    if (own) progress[ownCase] = own;
    else delete progress[ownCase];
  }
  return { solved, progress, active: mine.active, howToSeen: disk.howToSeen || mine.howToSeen };
}
