import { afterEach, describe, expect, it, vi } from "vitest";

/**
 * Ngôn ngữ lần đầu (CR-032): `?lang=vi|en` → đã lưu → ngôn ngữ trình duyệt → tiếng Việt. Tham số
 * `?lang=` chỉ áp cho lần tải đó, không ghi đè lựa chọn đã lưu.
 */

const LANG_KEY = "brain-rizz:lang";

async function boot({
  search = "",
  saved = null,
  browser = "en-US",
}: {
  search?: string;
  saved?: string | null;
  browser?: string;
}) {
  const store = new Map<string, string>();
  if (saved !== null) store.set(LANG_KEY, saved);
  const location = { search, href: `https://x.dev/arcade/${search}` };
  const history = {
    state: { idx: 3 },
    replaceState: vi.fn((_state: unknown, _title: string, url: string) => {
      location.href = `https://x.dev${url}`;
      location.search = new URL(location.href).search;
    }),
  };
  vi.stubGlobal("location", location);
  vi.stubGlobal("history", history);
  vi.stubGlobal("navigator", { language: browser });
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => void store.set(key, value),
    removeItem: (key: string) => void store.delete(key),
  });
  vi.stubGlobal("document", { documentElement: { lang: "" } });
  vi.resetModules();
  // i18next (node_modules) không bị resetModules nạp lại: bỏ listener của lần boot trước, nếu không
  // nó ghi localStorage ngay lúc init lại (trên trình duyệt chỉ init một lần nên không có chuyện này).
  (await import("i18next")).default.off("languageChanged");
  const { i18n } = await import("./index");
  return { i18n, store, location, history };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("detectLanguage", () => {
  it("?lang= thắng lựa chọn đã lưu và ngôn ngữ trình duyệt, không ghi vào localStorage", async () => {
    const { i18n, store } = await boot({ search: "?lang=vi", saved: "en", browser: "en-US" });
    expect(i18n.language).toBe("vi");
    expect(document.documentElement.lang).toBe("vi");
    expect(store.get(LANG_KEY)).toBe("en");
  });

  it("?lang=en cho Googlebot (en-US) hay người Việt đều ra tiếng Anh", async () => {
    const { i18n } = await boot({ search: "?room=AB12&lang=en", browser: "vi-VN" });
    expect(i18n.language).toBe("en");
  });

  it("?lang= lạ bị bỏ qua: dùng lựa chọn đã lưu, rồi tới ngôn ngữ trình duyệt", async () => {
    expect((await boot({ search: "?lang=fr", saved: "vi", browser: "en-US" })).i18n.language).toBe(
      "vi",
    );
    expect((await boot({ search: "?lang=fr", browser: "en-GB" })).i18n.language).toBe("en");
  });

  it("không có gì → tiếng Việt", async () => {
    const { i18n } = await boot({ browser: "ja-JP" });
    expect(i18n.language).toBe("vi");
  });

  it("đổi ngôn ngữ bằng tay thì mới lưu, và bỏ ?lang= khỏi địa chỉ (giữ tham số khác + state)", async () => {
    const { i18n, store, location, history } = await boot({ search: "?room=AB12&lang=en" });
    expect(store.has(LANG_KEY)).toBe(false);
    await i18n.changeLanguage("vi");
    expect(store.get(LANG_KEY)).toBe("vi");
    expect(location.href).toBe("https://x.dev/arcade/?room=AB12");
    expect(history.replaceState).toHaveBeenCalledWith({ idx: 3 }, "", "/arcade/?room=AB12");
  });
});
