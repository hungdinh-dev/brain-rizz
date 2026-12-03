import type { ReactNode } from "react";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
// Khởi tạo trước khi render, giống src/main.tsx: i18n (đồng bộ), theme sáng/tối, CSS chung.
import "@/i18n";
import "@/stores/theme.store";
import "@/styles/globals.css";
import { registerArcadeLocales } from "@/arcade/i18n";

/**
 * Điểm vào chung của mọi trang Arcade (CR-028): mỗi trang `arcade/**\/index.html` có entry riêng
 * (vd. `src/arcade/hub/main.tsx`) gọi hàm này với component trang. Không có nav.store, không nối
 * phòng: Arcade là trang riêng, chuyển trang bằng link thường.
 */
export function bootArcade(page: ReactNode) {
  registerArcadeLocales();
  const root = document.getElementById("root");
  if (!root) throw new Error("Không tìm thấy #root");
  createRoot(root).render(<StrictMode>{page}</StrictMode>);
}
