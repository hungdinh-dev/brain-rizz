import type { LucideIcon } from "lucide-react";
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
  /** Kích thước lưới nhỏ nhất – lớn nhất (nếu game có lưới), để hiện nhãn "4×4–6×6". */
  sizes?: readonly [min: number, max: number];
  /** Số màn đã phá trên máy này (đọc localStorage lúc gọi). */
  solvedCount(): number;
}
