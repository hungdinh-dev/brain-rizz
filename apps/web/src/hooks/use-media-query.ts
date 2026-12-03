import { useSyncExternalStore } from "react";

/** Khớp breakpoint `lg` của Tailwind (≥ 1024px) — bố cục máy tính. */
export const DESKTOP_QUERY = "(min-width: 1024px)";

/**
 * Màn ngang thấp dưới `lg` (điện thoại xoay ngang, cửa sổ thấp): không đủ cao để xếp dọc bản đồ +
 * khay + thanh công cụ, nên màn chơi Arcade (Phá Án) chuyển sang hai cột và ẩn thanh trên.
 */
export const SHORT_LANDSCAPE_QUERY =
  "(max-width: 1023.98px) and (orientation: landscape) and (max-height: 540px)";

/** Thiết bị chạm (điện thoại, máy tính bảng): chọn bản "chạm" thay vì bản "chuột" của chữ hướng dẫn. */
export const TOUCH_QUERY = "(pointer: coarse)";

/**
 * Theo dõi một media query. Dùng khi hai bố cục khác hẳn nhau và không muốn giữ cả hai
 * trong DOM (vd. khung chơi: chỉ render đúng một bộ HUD, canvas Phaser không bị dựng lại).
 */
export function useMediaQuery(query: string): boolean {
  return useSyncExternalStore(
    (onChange) => {
      const mql = window.matchMedia(query);
      mql.addEventListener("change", onChange);
      return () => mql.removeEventListener("change", onChange);
    },
    () => window.matchMedia(query).matches,
    () => false,
  );
}
