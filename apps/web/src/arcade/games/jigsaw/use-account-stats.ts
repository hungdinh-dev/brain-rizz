import { useEffect, useRef, useState } from "react";
import { type ArcadeMyStats, fetchArcadeMyStats } from "@/arcade/stats";
import { hasStoredSession } from "@/lib/supabase";

/** Thống kê tài khoản trên màn chọn: khách, đang tải, đã có, hoặc ẩn (lỗi mạng). */
export type AccountState =
  | { status: "guest" }
  | { status: "loading" }
  | { status: "ready"; stats: ArcadeMyStats }
  | { status: "hidden" };

/**
 * Thống kê game Arcade trên tài khoản (bản của Ghép Tranh, CR-031; giống Sudoku CR-030, ADR 0020 mục 3): đọc `arcade_my_stats` khi máy đã có phiên,
 * lúc mở trang và mỗi lần `refresh` đổi (quay về màn chọn). Đọc xong gọi `onLoaded` (gộp kỷ lục vào
 * bản lưu trên máy). Chưa đăng nhập → `guest` (không tải supabase-js).
 */
export function useAccountStats(
  gameId: string,
  refresh: number,
  onLoaded: (stats: ArcadeMyStats) => void,
): AccountState {
  const [state, setState] = useState<AccountState>(() =>
    hasStoredSession() ? { status: "loading" } : { status: "guest" },
  );
  const onLoadedRef = useRef(onLoaded);
  useEffect(() => {
    onLoadedRef.current = onLoaded;
  }, [onLoaded]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: `refresh` chỉ để đọc lại khi đổi
  useEffect(() => {
    if (!hasStoredSession()) {
      setState({ status: "guest" });
      return;
    }
    let alive = true;
    void fetchArcadeMyStats(gameId).then((res) => {
      if (!alive) return;
      if (!res.ok) {
        // Đã đăng xuất ở tab khác → khách; lỗi khác → ẩn khung (giữ số cũ nếu đã có).
        setState((s) =>
          res.reason === "no-session"
            ? { status: "guest" }
            : s.status === "ready"
              ? s
              : { status: "hidden" },
        );
        return;
      }
      setState({ status: "ready", stats: res.data });
      onLoadedRef.current(res.data);
    });
    return () => {
      alive = false;
    };
  }, [gameId, refresh]);

  return state;
}
