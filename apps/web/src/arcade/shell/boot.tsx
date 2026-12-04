import type { ReactNode } from "react";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
// Khởi tạo trước khi render, giống src/main.tsx: i18n (đồng bộ), theme sáng/tối, CSS chung.
import "@/i18n";
import "@/stores/theme.store";
import "@/styles/globals.css";
import { registerArcadeLocales } from "@/arcade/i18n";
import { startArcadeWarmup } from "@/arcade/shell/server-warmup";

/**
 * Điểm vào chung của mọi trang Arcade (CR-028): mỗi trang `arcade/**\/index.html` có entry riêng
 * (vd. `src/arcade/hub/main.tsx`) gọi hàm này với component trang. Không có nav.store, không nối
 * phòng: Arcade là trang riêng, chuyển trang bằng link thường. Đánh thức game server sớm lúc rảnh
 * (ADR 0021 mục 5) để lần tạo phòng chơi chung đầu tiên không phải chờ Render thức dậy.
 */
export function bootArcade(page: ReactNode) {
  registerArcadeLocales();
  startArcadeWarmup();
  const root = document.getElementById("root");
  if (!root) throw new Error("Không tìm thấy #root");
  createRoot(root).render(<StrictMode>{page}</StrictMode>);
}
