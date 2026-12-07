import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import { STORAGE_KEYS, safeLocal } from "@/lib/storage";
import { isLanguage, LANGUAGES, type Language } from "./languages";
import { en } from "./locales/en";
import { vi } from "./locales/vi";

/**
 * i18n: bản dịch viết thẳng trong code (src/i18n/locales/*.ts), không tải file JSON qua mạng.
 * Hai namespace:
 *  - `common`: chữ giao diện chung (mặc định, gọi `t("lobby.start")`). Chữ của 4 màn một mình
 *    nằm ở chunk tải lười, gộp vào `common` khi mở màn (`./solo.ts`).
 *  - `games`: tên + cách chơi từng minigame, gom từ `src/games/<id>/locales.ts` khi chunk màn trong
 *    phòng / màn một mình tải xong (`./games.ts`); thường đọc qua hook `useGameText`.
 * Gói đầu chỉ chứa `common` (NFR-PERF-01); xem ADR 0007 và phần bổ sung ở folder-structure.
 */

const COMMON: Record<Language, typeof vi> = { vi, en };

/**
 * Ngôn ngữ lần đầu: `?lang=vi|en` trên đường dẫn → đã chọn trước đó → ngôn ngữ trình duyệt → tiếng
 * Việt. `?lang=` là bản ngôn ngữ cho máy tìm kiếm (hreflang, CR-032): Googlebot báo `en-US` nên không
 * có tham số này thì Google chỉ thấy bản tiếng Anh. Tham số chỉ áp cho lần tải đó, không ghi đè lựa
 * chọn đã lưu.
 */
function detectLanguage(): Language {
  const param = new URLSearchParams(location.search).get("lang");
  if (isLanguage(param)) return param;
  const saved = safeLocal.get(STORAGE_KEYS.language);
  if (isLanguage(saved)) return saved;
  const browser = navigator.language.slice(0, 2);
  return isLanguage(browser) ? browser : LANGUAGES[0];
}

void i18n.use(initReactI18next).init({
  resources: Object.fromEntries(LANGUAGES.map((lang) => [lang, { common: COMMON[lang] }])),
  lng: detectLanguage(),
  fallbackLng: LANGUAGES[0],
  supportedLngs: LANGUAGES,
  defaultNS: "common",
  ns: ["common", "games"],
  // React đã tự escape khi render.
  interpolation: { escapeValue: false },
  // Tài nguyên có sẵn trong bundle nên khởi tạo đồng bộ, không cần Suspense.
  initAsync: false,
});

function syncDocumentLang(lang: string) {
  document.documentElement.lang = lang;
}
syncDocumentLang(i18n.language);
i18n.on("languageChanged", (lang) => {
  syncDocumentLang(lang);
  safeLocal.set(STORAGE_KEYS.language, lang);
  dropLangParam();
});

/**
 * Người dùng tự đổi ngôn ngữ → bỏ `?lang=` khỏi thanh địa chỉ (thay mục, giữ state của nav), để tải
 * lại trang dùng lựa chọn vừa lưu thay vì tham số cũ từ link tìm kiếm.
 */
function dropLangParam() {
  const url = new URL(location.href);
  if (!url.searchParams.has("lang")) return;
  url.searchParams.delete("lang");
  history.replaceState(history.state, "", `${url.pathname}${url.search}${url.hash}`);
}

export function currentLanguage(): Language {
  return isLanguage(i18n.resolvedLanguage) ? i18n.resolvedLanguage : LANGUAGES[0];
}

export { i18n };
