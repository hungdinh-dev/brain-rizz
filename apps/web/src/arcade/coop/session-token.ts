import { hasStoredSession, loadSupabase, SUPABASE_CONFIGURED } from "@/lib/supabase";

/*
 * Token phiên Supabase để vào phòng chơi chung Arcade. Tách khỏi `room-connection.ts` (chunk lười)
 * để `room-api.ts` bắt đầu lấy token NGAY lúc bấm tạo / vào phòng, song song với tải chunk kết nối
 * (ADR 0021 mục 5). File này không kéo supabase-js vào gói đầu: `loadSupabase()` tự tải lười.
 */

/** Chờ phiên Supabase tối đa ngần này (ms) mỗi bước rồi vào phòng không token (vẫn chơi được). */
export const TOKEN_WAIT_MS = 3_000;

function withTimeout<T>(promise: PromiseLike<T>, ms: number): Promise<T> {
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

/**
 * Token phiên Supabase ĐANG CÓ trên máy (khách hoặc Google) để server biết tài khoản: ghi thống kê
 * chơi chung, cho dùng thú đã mở khoá. Không tạo phiên khách mới (trang Arcade không ép tạo tài
 * khoản); chưa đăng nhập, lỗi hoặc chậm quá → `undefined` (vào phòng không token). Không bao giờ
 * reject.
 */
export async function arcadeSessionToken(): Promise<string | undefined> {
  if (!SUPABASE_CONFIGURED || !hasStoredSession()) return undefined;
  try {
    const sb = await withTimeout(loadSupabase(), TOKEN_WAIT_MS);
    if (!sb) return undefined;
    const { data } = await withTimeout(sb.auth.getSession(), TOKEN_WAIT_MS);
    return data.session?.access_token ?? undefined;
  } catch {
    return undefined;
  }
}

/** Tải trước supabase-js lúc rảnh khi máy có phiên (lấy token lúc bấm sẽ nhanh hơn). Không báo lỗi. */
export function preloadArcadeSession() {
  if (SUPABASE_CONFIGURED && hasStoredSession()) void loadSupabase().catch(() => {});
}
