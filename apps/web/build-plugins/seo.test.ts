import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { HtmlTagDescriptor } from "vite";
import { describe, expect, it } from "vitest";
import { absoluteUrl, buildRobots, buildSitemap, readHtmlMeta, seo, shortName } from "./seo";

describe("readHtmlMeta", () => {
  it("đọc title + description, giải thực thể, gộp khoảng trắng của thẻ nhiều dòng", () => {
    const html = `<head>
      <meta
        name="description"
        content="Cổ điển &amp; Killer"
      />
      <title>Sudoku — online &amp; miễn phí · Brain Rizz</title>
    </head>`;
    expect(readHtmlMeta(html)).toEqual({
      title: "Sudoku — online & miễn phí · Brain Rizz",
      description: "Cổ điển & Killer",
    });
  });

  it("thiếu thẻ → tên site, mô tả rỗng", () => {
    expect(readHtmlMeta("<head></head>")).toEqual({ title: "Brain Rizz", description: "" });
  });
});

describe("shortName", () => {
  it("lấy phần trước ' — ' hoặc ' · '", () => {
    expect(shortName("Phá Án — game suy luận · Brain Rizz")).toBe("Phá Án");
    expect(shortName("Arcade · Brain Rizz")).toBe("Arcade");
    expect(shortName("Brain Rizz")).toBe("Brain Rizz");
  });
});

describe("absoluteUrl", () => {
  it("bỏ '/' thừa của địa chỉ gốc", () => {
    expect(absoluteUrl("https://x.dev/", "/arcade/")).toBe("https://x.dev/arcade/");
    expect(absoluteUrl("https://x.dev", "/")).toBe("https://x.dev/");
  });
});

describe("buildSitemap", () => {
  const xml = buildSitemap("https://x.dev", ["/", "/arcade/sudoku/"]);

  it("mỗi đường dẫn một <url>, kèm bản vi/en/x-default", () => {
    expect(xml.match(/<url>/g)).toHaveLength(2);
    expect(xml).toContain("<loc>https://x.dev/arcade/sudoku/</loc>");
    expect(xml).toContain('hreflang="vi" href="https://x.dev/arcade/sudoku/?lang=vi"');
    expect(xml).toContain('hreflang="en" href="https://x.dev/?lang=en"');
    expect(xml).toContain('hreflang="x-default" href="https://x.dev/"');
  });

  it("là XML có khai báo namespace xhtml", () => {
    expect(xml.startsWith('<?xml version="1.0" encoding="UTF-8"?>')).toBe(true);
    expect(xml).toContain('xmlns:xhtml="http://www.w3.org/1999/xhtml"');
  });
});

describe("buildRobots", () => {
  const robots = buildRobots("https://x.dev/");

  it("chặn trang riêng tư, trỏ tới sitemap", () => {
    for (const path of ["/admin", "/account", "/profile", "/gacha", "/r/"]) {
      expect(robots).toContain(`Disallow: ${path}\n`);
    }
    expect(robots).toContain("Sitemap: https://x.dev/sitemap.xml");
  });

  it("không chặn trang công khai", () => {
    expect(robots).not.toMatch(/Disallow: \/(arcade|leaderboard|practice)/);
  });
});

describe("plugin seo()", () => {
  const dir = mkdtempSync(join(tmpdir(), "seo-"));
  const page = (name: string, title: string, description: string) => {
    const file = join(dir, `${name}.html`);
    const html = `<head><meta name="description" content="${description}" /><title>${title}</title></head>`;
    writeFileSync(file, html);
    return { file, html };
  };
  const home = page("home", "Brain Rizz — chơi &amp; vui", "Mô tả trang chủ");
  const game = page(
    "game",
    "Sudoku — Cổ điển &amp; Killer · Brain Rizz",
    "Điền số &lt;/script&gt;",
  );
  const plugin = seo(
    [
      { path: "/", file: home.file },
      { path: "/arcade/sudoku/", file: game.file },
    ],
    "https://x.dev/",
  );
  type Transform = (
    html: string,
    ctx: { path: string },
  ) => string | { html: string; tags: HtmlTagDescriptor[] };
  const transform = plugin.transformIndexHtml as unknown as Transform;

  it("trang lạ: không chèn gì", () => {
    expect(transform("<head></head>", { path: "/other/index.html" })).toBe("<head></head>");
  });

  it("chèn OG theo trang, JSON-LD parse được và không lọt </script>", () => {
    const out = transform(game.html, { path: "/arcade/sudoku/index.html" });
    if (typeof out === "string") throw new Error("thiếu thẻ");
    const attr = (key: string) => out.tags.find((t) => t.attrs?.property === key)?.attrs?.content;
    expect(attr("og:url")).toBe("https://x.dev/arcade/sudoku/");
    expect(attr("og:title")).toBe("Sudoku — Cổ điển & Killer · Brain Rizz");
    const ld = out.tags.find((t) => t.attrs?.type === "application/ld+json")?.children;
    expect(typeof ld).toBe("string");
    expect(ld).not.toContain("</script>");
    const graph = JSON.parse(ld as string)["@graph"];
    expect(graph[0]).toMatchObject({ "@type": "VideoGame", name: "Sudoku" });
    expect(graph[1].itemListElement.map((i: { item: string }) => i.item)).toEqual([
      "https://x.dev/",
      "https://x.dev/arcade/sudoku/",
    ]);
    const canonical = out.tags.find((t) => t.tag === "script" && !t.attrs)?.children;
    expect(canonical).toContain(`"https://x.dev"+u.pathname`);
  });
});
