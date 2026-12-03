import { useEffect, useRef, useState } from "react";
import { type ArcadeMyStats, fetchArcadeMyStats } from "@/arcade/stats";
import { hasStoredSession } from "@/lib/supabase";

/**
 * Thống kê Phá Án trên tài khoản (CR-029, ADR 0020 mục 3): đọc `arcade_my_stats` khi máy đã có phiên
 * (khách hoặc Google) — lúc mở trang và mỗi lần `refresh` đổi (vd. quay về danh sách vụ sau khi
 * phá). Đọc xong thì gọi `onLoaded` (gộp vào bản lưu trên máy). Chưa đăng nhập / lỗi → `null`, không
 * tải supabase-js, trang vẫn chỉ dùng bản lưu trên máy.
 */
export function useAccountStats(
  gameId: string,
  refresh: number,
  onLoaded: (stats: ArcadeMyStats) => void,
): ArcadeMyStats | null {
  const [stats, setStats] = useState<ArcadeMyStats | null>(null);
  const onLoadedRef = useRef(onLoaded);

  useEffect(() => {
    onLoadedRef.current = onLoaded;
  }, [onLoaded]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: `refresh` chỉ để đọc lại khi đổi
  useEffect(() => {
    if (!hasStoredSession()) return;
    let alive = true;
    void fetchArcadeMyStats(gameId).then((res) => {
      if (!alive) return;
      if (!res.ok) {
        // Đã đăng xuất ở tab khác: thôi hiện số liệu cũ.
        if (res.reason === "no-session") setStats(null);
        return;
      }
      setStats(res.data);
      onLoadedRef.current(res.data);
    });
    return () => {
      alive = false;
    };
  }, [gameId, refresh]);

  return stats;
}
