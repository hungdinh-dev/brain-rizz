import { i18n } from "@/i18n";
import { enArcade } from "./en";
import { viArcade } from "./vi";

/**
 * Nạp namespace `arcade` (chữ khu Arcade) vào i18n dùng chung của Brain Rizz. Gọi một lần trong
 * `shell/boot.tsx` trước khi render; bản dịch nằm sẵn trong gói của trang Arcade nên đồng bộ.
 */
export function registerArcadeLocales() {
  i18n.addResourceBundle("vi", "arcade", viArcade, true, true);
  i18n.addResourceBundle("en", "arcade", enArcade, true, true);
}
