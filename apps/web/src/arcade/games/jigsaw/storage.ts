import {
  JIGSAW_COORD_LIMIT,
  JIGSAW_DIFFICULTIES,
  JIGSAW_DIFFICULTY_SLUGS,
  JIGSAW_GRIDS,
  JIGSAW_PICTURES,
  type JigsawDifficulty,
  type JigsawPicture,
  type JigsawPiecePose,
} from "@brain-rizz/arcade";
import type { ArcadeMyStats } from "@/arcade/stats";
import { STORAGE_KEYS, safeLocal, safeSession } from "@/lib/storage";

/**
 * Lưu tiến độ Ghép Tranh (CR-031) trên máy này (localStorage, khoá `STORAGE_KEYS.arcadeJigsaw`): kỷ
 * lục + số lần ghép theo tranh × độ khó (32 màn), ván dở RIÊNG của từng màn (seed + tư thế mọi mảnh,
 * nhóm / khoá suy lại khi mở như server), lựa chọn lần trước, Tranh mờ theo độ khó. Dữ liệu đọc vào
 * luôn được lọc lại (bản lưu hỏng / sửa tay thì bỏ phần lỗi).
 *
 * File này nằm trong gói của hub (manifest đọc `solvedCount`): chỉ import hằng/kiểu của
 * `@brain-rizz/arcade`, KHÔNG import phần cắt mảnh / reducer (chỉ nằm trong chunk trang Ghép Tranh).
 */

/** Mã màn = `levelId` thống kê (`cat-garden-easy`…), khớp `jigsawLevelId` của gói arcade. */
export function levelIdOf(picture: JigsawPicture, difficulty: JigsawDifficulty): string {
  return `${picture}-${JIGSAW_DIFFICULTY_SLUGS[difficulty]}`;
}

export interface JigsawLevelRef {
  id: string;
  picture: JigsawPicture;
  difficulty: JigsawDifficulty;
}

/** 32 màn (tranh × độ khó) theo thứ tự tranh rồi độ khó. */
export const LEVELS: readonly JigsawLevelRef[] = JIGSAW_PICTURES.flatMap((picture) =>
  JIGSAW_DIFFICULTIES.map((difficulty) => ({
    id: levelIdOf(picture, difficulty),
    picture,
    difficulty,
  })),
);

export function levelOf(id: string | null): JigsawLevelRef | null {
  return LEVELS.find((l) => l.id === id) ?? null;
}

/** Số mảnh của độ khó (12 / 35 / 70 / 108). */
export function pieceCount(difficulty: JigsawDifficulty): number {
  const g = JIGSAW_GRIDS[difficulty];
  return g.cols * g.rows;
}

/** Một ván dở. */
export interface JigsawProgress {
  seed: number;
  /** Tư thế `[x, y, rot]` của mọi mảnh (`jigsawCarryPieces`). */
  pieces: JigsawPiecePose[];
  /** Số mảnh đã vào bảng lúc lưu (để hiện trên thẻ Ván đang dở, khỏi tính lại). */
  placed: number;
  /** Số lần thả. */
  moves: number;
  /** Thời gian đã chơi (ms, không tính lúc ẩn tab). */
  elapsed: number;
  /** Lần lưu gần nhất (`Date.now()`): thẻ "Ván đang dở" chọn ván mới nhất. */
  at: number;
}

export interface JigsawRecord {
  /** Thời gian ghép nhanh nhất (ms). */
  best: number;
  /** Số lần ghép xong trên máy này (gộp với tài khoản: lấy số lớn hơn). */
  count: number;
}

export interface JigsawSave {
  solved: Record<string, JigsawRecord>;
  progress: Record<string, JigsawProgress>;
  /** Lựa chọn lần trước trên màn chọn. */
  picture: JigsawPicture;
  difficulty: JigsawDifficulty;
  /** Màn đang mở (tải lại trang thì mở lại ván dở của màn này). */
  active: string | null;
  /** Tranh mờ trên bảng theo độ khó (mặc định bật ở Dễ / Vừa). */
  ghost: [boolean, boolean, boolean, boolean];
  howToSeen: boolean;
  /** Đã kéo mảnh lần đầu (tắt dải gợi ý "Kéo mảnh vào bảng…"). */
  hintSeen: boolean;
}

export const DEFAULT_GHOST: JigsawSave["ghost"] = [true, true, false, false];

export function emptySave(): JigsawSave {
  return {
    solved: {},
    progress: {},
    picture: JIGSAW_PICTURES[0],
    difficulty: 0,
    active: null,
    ghost: [...DEFAULT_GHOST],
    howToSeen: false,
    hintSeen: false,
  };
}

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);
const isCount = (v: unknown): v is number => Number.isInteger(v) && (v as number) >= 0;
const isTime = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v) && v >= 0;
const isSeed = (v: unknown): v is number =>
  Number.isInteger(v) && (v as number) >= 0 && (v as number) <= 2 ** 31 - 1;
const isCoord = (v: unknown): v is number =>
  Number.isInteger(v) && Math.abs(v as number) <= JIGSAW_COORD_LIMIT;

/**
 * Tư thế mảnh của ván `difficulty`: đủ số mảnh, toạ độ nguyên trong giới hạn, góc 0..3 (độ khó không
 * xoay thì phải 0). Sai dạng → `null` (khi mở, reducer còn kiểm thân mảnh trong khung bàn).
 */
export function parsePieces(v: unknown, difficulty: JigsawDifficulty): JigsawPiecePose[] | null {
  if (!Array.isArray(v) || v.length !== pieceCount(difficulty)) return null;
  const rotates = difficulty === 3;
  const out: JigsawPiecePose[] = [];
  for (const p of v) {
    if (!Array.isArray(p) || p.length !== 3) return null;
    const [x, y, rot] = p as unknown[];
    if (!isCoord(x) || !isCoord(y) || !Number.isInteger(rot)) return null;
    const r = rot as number;
    if (r < 0 || r > 3 || (!rotates && r !== 0)) return null;
    out.push([x, y, r]);
  }
  return out;
}

function parseProgress(v: unknown, difficulty: JigsawDifficulty): JigsawProgress | null {
  if (!isRecord(v) || !isSeed(v.seed)) return null;
  const pieces = parsePieces(v.pieces, difficulty);
  if (!pieces) return null;
  const count = pieceCount(difficulty);
  return {
    seed: v.seed,
    pieces,
    placed: isCount(v.placed) && v.placed < count ? v.placed : 0,
    moves: isCount(v.moves) ? v.moves : 0,
    elapsed: isTime(v.elapsed) ? v.elapsed : 0,
    at: isTime(v.at) ? v.at : 0,
  };
}

/** Đọc bản lưu (chuỗi JSON) và lọc phần hỏng; màn lạ bị bỏ. */
export function parseSave(raw: string | null): JigsawSave {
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
      const level = levelOf(id);
      const progress = level ? parseProgress(v, level.difficulty) : null;
      if (progress) save.progress[id] = progress;
    }
  }
  if (JIGSAW_PICTURES.includes(data.picture as JigsawPicture)) {
    save.picture = data.picture as JigsawPicture;
  }
  if (JIGSAW_DIFFICULTIES.includes(data.difficulty as JigsawDifficulty)) {
    save.difficulty = data.difficulty as JigsawDifficulty;
  }
  if (typeof data.active === "string" && levelOf(data.active)) save.active = data.active;
  if (Array.isArray(data.ghost) && data.ghost.length === 4) {
    save.ghost = data.ghost.map((g, i) =>
      typeof g === "boolean" ? g : (DEFAULT_GHOST[i] ?? false),
    ) as JigsawSave["ghost"];
  }
  save.howToSeen = data.howToSeen === true;
  save.hintSeen = data.hintSeen === true;
  return save;
}

export function loadSave(): JigsawSave {
  return parseSave(safeLocal.get(STORAGE_KEYS.arcadeJigsaw));
}

export function storeSave(save: JigsawSave) {
  safeLocal.set(STORAGE_KEYS.arcadeJigsaw, JSON.stringify(save));
}

/** Số màn (tranh × độ khó) đã ghép xong ít nhất một lần (thẻ hub). */
export function solvedCount(save: JigsawSave): number {
  return LEVELS.filter((l) => save.solved[l.id] !== undefined).length;
}

/** Tranh đã ghép xong ở ít nhất một độ khó (màn chọn: "Đã ghép x/8"). */
export function solvedPictures(save: JigsawSave): number {
  return JIGSAW_PICTURES.filter((p) =>
    JIGSAW_DIFFICULTIES.some((d) => save.solved[levelIdOf(p, d)] !== undefined),
  ).length;
}

/** Ván dở hiện ở thẻ "Ván đang dở": của màn đang chọn nếu có, không thì ván lưu gần nhất. */
export function resumeFor(
  save: JigsawSave,
  picture: JigsawPicture,
  difficulty: JigsawDifficulty,
): { level: JigsawLevelRef; progress: JigsawProgress } | null {
  const own = levelOf(levelIdOf(picture, difficulty));
  const mine = own ? save.progress[own.id] : undefined;
  if (own && mine) return { level: own, progress: mine };
  let best: { level: JigsawLevelRef; progress: JigsawProgress } | null = null;
  for (const l of LEVELS) {
    const p = save.progress[l.id];
    if (p && (!best || p.at > best.progress.at)) best = { level: l, progress: p };
  }
  return best;
}

/** Bấm "Chơi" màn `id`: còn ván dở thì phải hỏi lại trước khi đè. */
export function needsOverwriteConfirm(save: JigsawSave, id: string): boolean {
  return save.progress[id] !== undefined;
}

/** Bỏ ván dở của màn `id` (bắt đầu ván mới / ghép xong). */
export function withoutProgress(save: JigsawSave, id: string): JigsawSave {
  if (!save.progress[id]) return save;
  const { [id]: _gone, ...progress } = save.progress;
  return { ...save, progress };
}

/**
 * Ghi nhận ghép xong màn `id` trong `ms`: bỏ ván dở, tăng số lần ghép, cập nhật kỷ lục. `prev` = kỷ
 * lục cũ (để hiện "Kỷ lục cũ 11:20").
 */
export function withSolve(
  save: JigsawSave,
  id: string,
  ms: number,
): { save: JigsawSave; best: number; newBest: boolean; prev: number | undefined } {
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
 * - kỷ lục: hợp hai bên, thời gian nhỏ hơn, số lần ghép lớn hơn;
 * - ván dở: màn `own` (tab này đang chơi) lấy bản của tab này (không có = đã xoá), màn khác lấy bản
 *   trên đĩa;
 * - lựa chọn, màn đang mở, Tranh mờ: của tab này; "đã xem" (Cách chơi, gợi ý): một bên đã xem là đã xem.
 */
export function mergeSave(disk: JigsawSave, mine: JigsawSave, own: string | null): JigsawSave {
  const solved: JigsawSave["solved"] = { ...disk.solved };
  for (const [id, rec] of Object.entries(mine.solved)) {
    const other = solved[id];
    solved[id] = other
      ? { best: Math.min(other.best, rec.best), count: Math.max(other.count, rec.count) }
      : rec;
  }
  const progress: JigsawSave["progress"] = { ...disk.progress };
  if (own !== null) {
    const p = mine.progress[own];
    if (p) progress[own] = p;
    else delete progress[own];
  }
  return {
    solved,
    progress,
    picture: mine.picture,
    difficulty: mine.difficulty,
    active: mine.active,
    ghost: mine.ghost,
    howToSeen: disk.howToSeen || mine.howToSeen,
    hintSeen: disk.hintSeen || mine.hintSeen,
  };
}

/**
 * Gộp thống kê tài khoản (`arcade_my_stats`) vào bản lưu: kỷ lục lấy thời gian nhỏ hơn, số lần ghép
 * lấy số lớn hơn. Không có gì mới → trả đúng `save` (cùng tham chiếu, khỏi ghi lại).
 */
export function mergeAccountStats(save: JigsawSave, remote: ArcadeMyStats): JigsawSave {
  let solved: JigsawSave["solved"] | null = null;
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

/** Ván chơi chung đang ở: tham số + bàn gần nhất để F5 vẽ bàn ngay trong lúc nối lại. */
export interface CoopMemo {
  code: string;
  picture: JigsawPicture;
  difficulty: JigsawDifficulty;
  seed: number;
  /** Bàn gần nhất (có thể thiếu: vẽ chỗ rải ban đầu). */
  pieces?: JigsawPiecePose[];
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
  if (!JIGSAW_PICTURES.includes(data.picture as JigsawPicture)) return null;
  if (!JIGSAW_DIFFICULTIES.includes(data.difficulty as JigsawDifficulty)) return null;
  if (!isSeed(data.seed)) return null;
  const difficulty = data.difficulty as JigsawDifficulty;
  const memo: CoopMemo = {
    code: data.code,
    picture: data.picture as JigsawPicture,
    difficulty,
    seed: data.seed,
  };
  const pieces = parsePieces(data.pieces, difficulty);
  if (pieces) memo.pieces = pieces;
  return memo;
}

export function loadCoopMemo(): CoopMemo | null {
  return parseCoopMemo(safeSession.get(STORAGE_KEYS.arcadeJigsawCoop));
}

export function storeCoopMemo(memo: CoopMemo | null) {
  if (memo) safeSession.set(STORAGE_KEYS.arcadeJigsawCoop, JSON.stringify(memo));
  else safeSession.remove(STORAGE_KEYS.arcadeJigsawCoop);
}
