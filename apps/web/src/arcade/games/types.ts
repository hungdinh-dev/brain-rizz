import type { LucideIcon } from "lucide-react";
import type { ComponentType } from "react";
import type { ArcadeLocaleMessages } from "@/arcade/i18n/vi";

/** Id game Arcade = khoá trong `games` của chữ Arcade (thêm game thì thêm khoá ở `i18n/vi.ts`). */
export type ArcadeGameId = keyof ArcadeLocaleMessages["games"];

/**
 * Thông tin nhỏ của một game cho hub (`games/<id>/manifest.ts`, gom bằng `import.meta.glob`).
 * Manifest không import component/logic game, để hub không phải tải code các game.
 */
export interface ArcadeGameManifest {
  id: ArcadeGameId;
  /** Trang game (link thường, tải trang thật). */
  href: string;
  /** Thứ tự trên hub (nhỏ đứng trước). */
  order: number;
  icon: LucideIcon;
  /** Màu thẻ (màu thương hiệu, chữ luôn màu mực). */
  tone: "mint" | "sky" | "pink" | "sun" | "grape";
  /** Số màn hiện có. */
  levels: number;
  /** Đơn vị đếm màn trên hub ("10 vụ"…), khoá trong `hub.units`; mặc định `levels` ("màn"). */
  unit?: keyof ArcadeLocaleMessages["hub"]["units"];
  /** Chữ tiến độ trên hub ("Đã ghép 2/32"…), khoá trong `hub.progress`; mặc định `solved` ("Đã phá"). */
  progress?: keyof ArcadeLocaleMessages["hub"]["progress"];
  /** Kích thước lưới nhỏ nhất – lớn nhất (nếu game có lưới), để hiện nhãn "4×4–6×6". */
  sizes?: readonly [min: number, max: number];
  /**
   * Poster minh hoạ trên thẻ hub (SVG inline nhẹ, đặt ở `hub/posters/`, tự aria-hidden, giãn đầy
   * khung cha). Có poster thì thẻ hiện poster ở nửa trên; game đầu tiên có poster được làm thẻ
   * nổi bật (rộng 2 cột trên màn lớn, poster bên trái). Không có thì thẻ chỉ có chữ + icon.
   */
  poster?: ComponentType;
  /** Số màn đã xong (phá / ghép…) trên máy này (đọc localStorage lúc gọi). */
  solvedCount(): number;
}
