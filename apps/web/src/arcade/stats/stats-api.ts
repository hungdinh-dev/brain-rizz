import { hasStoredSession, loadSupabase, SUPABASE_CONFIGURED } from "@/lib/supabase";
import type { DataFailure, DataResult } from "@/net/data-api";
import {
  ARCADE_ID_PATTERN,
  ARCADE_MAX_TIME_MS,
  ARCADE_MIN_TIME_MS,
  type ArcadeMyStats,
  parseMyStats,
} from "./stats";

/**
 * Gọi 3 RPC thống kê Arcade của chính mình (CR-029, ADR 0020 mục 3; migration
 * `20261203000000_arcade_stats.sql`): `arcade_record_play`, `arcade_record_solve` (chơi một mình),
 * `arcade_my_stats`. Chơi chung do game server ghi, web không gọi.
 *
 * - Không bao giờ ném: trả `DataResult` như `net/data-api.ts`.
 * - Chỉ chạy khi máy ĐÃ có phiên (khách hoặc Google); KHÔNG tạo phiên khách mới. Chưa đăng nhập thì
 *   trả `no-session` mà không tải supabase-js (thư viện tải lười qua `loadSupabase`), nên trang
 *   Arcade của người chưa đăng nhập không tải thêm gì.
 * - Không import `@/stores/auth.store` (kéo cả kho đăng nhập vào trang Arcade): tự đặt giới hạn giờ.
 */

/** Giới hạn mỗi bước gọi (như `DATA_TIMEOUT_MS` của auth.store). */
const TIMEOUT_MS = 6_000;

/**
 * DB chưa có các hàm (chưa chạy migration: 404 / PGRST202) → thôi gọi tới khi tải lại trang; tiến
 * độ chỉ lưu trên máy như cũ, không báo lỗi lên màn hình.
 */
let statsUnavailable = false;

/** Cho test: quên lần báo "chưa có hàm" trước đó. */
export function resetArcadeStatsAvailability() {
  statsUnavailable = false;
}

const fail = (reason: DataFailure): { ok: false; reason: DataFailure } => ({ ok: false, reason });

function withTimeout<T>(promise: PromiseLike<T>, ms = TIMEOUT_MS): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const id = setTimeout(() => reject(new Error("timeout")), ms);
    promise.then(
      (v) => {
        clearTimeout(id);
        resolve(v);
      },
      (e: unknown) => {
        clearTimeout(id);
        reject(e);
      },
    );
  });
}

function isMissingRpc(error: unknown, status: number | undefined): boolean {
  const code = (error as { code?: unknown } | null)?.code;
  return code === "PGRST202" || status === 404;
}

/** Gọi một RPC thống kê bằng phiên đang có trên máy. */
async function callStatsRpc<T>(
  name: "arcade_record_play" | "arcade_record_solve" | "arcade_my_stats",
  args: Record<string, unknown>,
  map: (data: unknown) => T,
): Promise<DataResult<T>> {
  if (!SUPABASE_CONFIGURED) return fail("not-configured");
  if (statsUnavailable) return fail("error");
  if (!hasStoredSession()) return fail("no-session");
  try {
    const sb = await withTimeout(loadSupabase());
    if (!sb) return fail("not-configured");
    // Phiên còn trên máy nhưng có thể đã bị đăng xuất ở tab khác.
    const { data: auth } = await withTimeout(sb.auth.getSession());
    if (!auth.session) return fail("no-session");
    const res: { data: unknown; error: unknown; status?: number } = await withTimeout(
      sb.rpc(name, args),
    );
    if (res.error) {
      if (isMissingRpc(res.error, res.status)) {
        statsUnavailable = true;
        return fail("error");
      }
      throw res.error;
    }
    return { ok: true, data: map(res.data) };
  } catch (err) {
    console.warn(`[arcade] Lỗi thống kê (${name}):`, err);
    return fail("error");
  }
}

/** Bắt đầu một ván của `gameId` (lần đầu tạo "chơi từ lúc nào", sau đó cộng số lần chơi). */
export function recordArcadePlay(gameId: string): Promise<DataResult<null>> {
  if (!ARCADE_ID_PATTERN.test(gameId)) return Promise.resolve(fail("error"));
  return callStatsRpc("arcade_record_play", { p_game_id: gameId }, () => null);
}

/**
 * Chơi một mình phá xong màn `levelId` trong `timeMs` ms. Thời gian làm tròn về ms nguyên; id sai
 * dạng hoặc thời gian ngoài 1 giây … 24 giờ (DB sẽ từ chối) → `error`, không gọi mạng.
 */
export function recordArcadeSolve(
  gameId: string,
  levelId: string,
  timeMs: number,
): Promise<DataResult<null>> {
  const time = Number.isFinite(timeMs) ? Math.round(timeMs) : Number.NaN;
  if (
    !ARCADE_ID_PATTERN.test(gameId) ||
    !ARCADE_ID_PATTERN.test(levelId) ||
    !(time >= ARCADE_MIN_TIME_MS && time <= ARCADE_MAX_TIME_MS)
  ) {
    return Promise.resolve(fail("error"));
  }
  return callStatsRpc(
    "arcade_record_solve",
    { p_game_id: gameId, p_level_id: levelId, p_time_ms: time },
    () => null,
  );
}

/** Thống kê của mình cho `gameId` (chưa chơi bao giờ → `firstPlayedAt` null, số 0, không màn nào). */
export function fetchArcadeMyStats(gameId: string): Promise<DataResult<ArcadeMyStats>> {
  if (!ARCADE_ID_PATTERN.test(gameId)) return Promise.resolve(fail("error"));
  return callStatsRpc("arcade_my_stats", { p_game_id: gameId }, parseMyStats);
}
