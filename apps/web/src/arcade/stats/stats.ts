/**
 * Thống kê Arcade theo tài khoản (CR-029, ADR 0020 mục 3), phần thuần (không gọi mạng): kiểu dữ
 * liệu của RPC `arcade_my_stats`, đọc JSON trả về, và gộp với bản lưu trên máy. Luật kiểm phải khớp
 * migration `supabase/migrations/20261203000000_arcade_stats.sql` (test đối chiếu với file SQL).
 */

/** Dạng id game / id màn mà DB nhận. */
export const ARCADE_ID_PATTERN = /^[a-z0-9-]{1,40}$/;
/** Thời gian phá xong DB nhận (ms): 1 giây … 24 giờ. */
export const ARCADE_MIN_TIME_MS = 1_000;
export const ARCADE_MAX_TIME_MS = 86_400_000;

/** Kết quả một màn trên tài khoản. */
export interface ArcadeLevelStats {
  /** Thời gian phá xong nhanh nhất (ms), kể cả lần chơi chung. */
  bestTimeMs: number;
  /** Số lần phá xong (một mình + chơi chung). */
  solves: number;
  /** Phần chơi chung trong `solves`. */
  coopSolves: number;
}

/** JSON của `arcade_my_stats(p_game_id)` sau khi đọc an toàn (`parseMyStats`). */
export interface ArcadeMyStats {
  /** Chơi từ lúc nào (ISO 8601); `null` khi chưa từng chơi trên tài khoản này. */
  firstPlayedAt: string | null;
  /** Lần chơi / phá xong gần nhất (ISO 8601); `null` khi chưa từng chơi. */
  lastPlayedAt: string | null;
  /** Số lần bắt đầu một ván (`arcade_record_play`). */
  plays: number;
  /** Số lần phá xong (một mình + chơi chung). */
  solves: number;
  /** Phần chơi chung trong `solves`. */
  coopSolves: number;
  /** Tổng thời gian các lần PHÁ XONG (ms); ván bỏ dở không được cộng. */
  totalPlayMs: number;
  /** Màn đã phá → kết quả. */
  levels: Record<string, ArcadeLevelStats>;
}

export function emptyMyStats(): ArcadeMyStats {
  return {
    firstPlayedAt: null,
    lastPlayedAt: null,
    plays: 0,
    solves: 0,
    coopSolves: 0,
    totalPlayMs: 0,
    levels: {},
  };
}

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

/** Số đếm: số nguyên ≥ 0 (giá trị lạ → 0). */
const count = (v: unknown): number =>
  typeof v === "number" && Number.isFinite(v) && v > 0 ? Math.floor(v) : 0;

/** Thời điểm: chuỗi đọc được thành ngày, không thì `null`. */
const instant = (v: unknown): string | null =>
  typeof v === "string" && !Number.isNaN(Date.parse(v)) ? v : null;

/**
 * Đọc JSON của `arcade_my_stats`. Không tin dữ liệu: sai kiểu → giá trị rỗng của trường đó, màn có id
 * sai dạng hoặc kỷ lục không phải số dương thì bỏ. Không bao giờ ném.
 */
export function parseMyStats(data: unknown): ArcadeMyStats {
  const stats = emptyMyStats();
  if (!isRecord(data)) return stats;
  stats.firstPlayedAt = instant(data.firstPlayedAt);
  stats.lastPlayedAt = instant(data.lastPlayedAt);
  stats.plays = count(data.plays);
  stats.solves = count(data.solves);
  stats.coopSolves = Math.min(count(data.coopSolves), stats.solves);
  stats.totalPlayMs = count(data.totalPlayMs);
  if (isRecord(data.levels)) {
    for (const [id, raw] of Object.entries(data.levels)) {
      if (!ARCADE_ID_PATTERN.test(id) || !isRecord(raw)) continue;
      const best = raw.bestTimeMs;
      if (typeof best !== "number" || !Number.isFinite(best) || best <= 0) continue;
      const solves = Math.max(1, count(raw.solves));
      stats.levels[id] = {
        bestTimeMs: best,
        solves,
        coopSolves: Math.min(count(raw.coopSolves), solves),
      };
    }
  }
  return stats;
}

/** Phần bản lưu trên máy mà thống kê tài khoản gộp vào (Phá Án: `DetectiveSave`). */
export interface SolvedSave {
  /** Màn đã phá → thời gian tốt nhất (ms). */
  solved: Record<string, { best: number }>;
}

/**
 * Gộp thống kê tài khoản vào bản lưu trên máy (vd. `DetectiveSave` của Phá Án): màn đã phá lấy HỢP
 * hai bên, kỷ lục lấy thời gian NHỎ HƠN. Các trường khác của bản lưu (ván dở, vụ đang mở…) giữ
 * nguyên. Hàm thuần, không sửa tham số; không có gì mới thì trả lại đúng `localSave` (cùng tham chiếu)
 * để nơi gọi biết không cần ghi lại.
 */
export function mergeStatsIntoSave<S extends SolvedSave>(localSave: S, remote: ArcadeMyStats): S {
  let solved: SolvedSave["solved"] | null = null;
  for (const [id, level] of Object.entries(remote.levels)) {
    const mine = localSave.solved[id]?.best;
    if (mine !== undefined && mine <= level.bestTimeMs) continue;
    solved ??= { ...localSave.solved };
    solved[id] = { best: level.bestTimeMs };
  }
  return solved ? { ...localSave, solved } : localSave;
}
