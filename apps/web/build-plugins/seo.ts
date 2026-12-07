import { readFileSync } from "node:fs";
import type { HtmlTagDescriptor, Plugin } from "vite";

/**
 * SEO cho web tĩnh (CR-032, ADR 0023). Web là SPA + vài trang Arcade (ADR 0005, 0019), không có SSR,
 * nên phần máy tìm kiếm / mạng xã hội đọc được phải nằm sẵn trong HTML:
 *
 * - Mỗi trang HTML tự ghi `<title>` + `<meta name="description">` (nội dung riêng của trang). Plugin
 *   đọc hai thẻ đó rồi chèn phần chung: Open Graph / Twitter card, `hreflang` (vi/en qua `?lang=`),
 *   canonical (tính lúc tải, bỏ tham số như `?room=`), JSON-LD và khối `<noscript>` có link nội bộ.
 * - Lúc build sinh `robots.txt` + `sitemap.xml` từ danh sách trang, nên thêm game Arcade mới là tự có.
 *
 * Địa chỉ gốc lấy từ `VITE_SITE_URL` (mặc định bản production). Bản preview của Cloudflare Pages vẫn
 * trỏ canonical về bản chính và có `X-Robots-Tag: noindex` (public/_headers).
 */

export const DEFAULT_SITE_URL = "https://brain-rizz.pages.dev";

const SITE_NAME = "Brain Rizz";
/** Ảnh chia sẻ 1200×630 (public/og-image.png, nguồn assets/source/seo/og-image.svg). */
const OG_IMAGE = { path: "/og-image.png", width: 1200, height: 630 };
/** Các trang của SPA Brain Rizz công khai, có nội dung không cần đăng nhập/hồ sơ (đưa vào sitemap). */
const SPA_PUBLIC_PATHS = ["/", "/leaderboard"];
/** Phần riêng tư hoặc chỉ có nghĩa với từng người: không cho máy tìm kiếm thu thập. */
const ROBOTS_DISALLOW = ["/admin", "/account", "/profile", "/gacha", "/r/"];

export interface SeoPage {
  /** Đường dẫn công khai, có "/" cuối với trang Arcade (vd. `/arcade/sudoku/`). */
  path: string;
  /** File HTML trên đĩa. */
  file: string;
}

interface PageMeta extends SeoPage {
  title: string;
  description: string;
  /** Tên ngắn (phần trước " · " / " — " của title), dùng cho link và JSON-LD. */
  name: string;
}

/** Giải các thực thể HTML hay gặp trong title/description (`&amp;`…); chuỗi trả về là chữ thường. */
function decodeEntities(value: string): string {
  return value
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&quot;", '"')
    .replaceAll("&#39;", "'")
    .replaceAll("&amp;", "&");
}

/** Đọc `<title>` và `<meta name="description">` của một trang HTML (đã giải thực thể). */
export function readHtmlMeta(html: string): { title: string; description: string } {
  const title = /<title>([^<]*)<\/title>/.exec(html)?.[1]?.trim() ?? SITE_NAME;
  const description =
    /<meta\s+name="description"\s+content="([^"]*)"/.exec(html.replace(/\s+/g, " "))?.[1]?.trim() ??
    "";
  return { title: decodeEntities(title), description: decodeEntities(description) };
}

export function shortName(title: string): string {
  return title.split(/ · | — /)[0]?.trim() || title;
}

function pageMeta(page: SeoPage): PageMeta {
  const meta = readHtmlMeta(readFileSync(page.file, "utf8"));
  return { ...page, ...meta, name: page.path === "/" ? SITE_NAME : shortName(meta.title) };
}

/** `https://x.dev/` + `/a/` → `https://x.dev/a/`; bỏ "/" thừa ở cuối địa chỉ gốc. */
export function absoluteUrl(site: string, path: string): string {
  return `${site.replace(/\/+$/, "")}${path}`;
}

function escapeXml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

/** JSON đặt trong `<script>`: chặn `</script>` trong chuỗi. */
function inlineJson(value: unknown): string {
  return JSON.stringify(value).replaceAll("<", "\\u003c");
}

export function buildSitemap(site: string, paths: readonly string[]): string {
  const urls = paths
    .map((path) => {
      const loc = absoluteUrl(site, path);
      const alternates = (["vi", "en"] as const)
        .map(
          (lang) =>
            `    <xhtml:link rel="alternate" hreflang="${lang}" href="${escapeXml(`${loc}?lang=${lang}`)}"/>`,
        )
        .concat(`    <xhtml:link rel="alternate" hreflang="x-default" href="${escapeXml(loc)}"/>`)
        .join("\n");
      return `  <url>\n    <loc>${escapeXml(loc)}</loc>\n${alternates}\n  </url>`;
    })
    .join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${urls}\n</urlset>\n`;
}

export function buildRobots(site: string): string {
  return [
    "User-agent: *",
    "Allow: /",
    ...ROBOTS_DISALLOW.map((path) => `Disallow: ${path}`),
    "",
    `Sitemap: ${absoluteUrl(site, "/sitemap.xml")}`,
    "",
  ].join("\n");
}

/**
 * Canonical + hreflang tính lúc tải trang (inline, chạy trước React): địa chỉ gốc production +
 * pathname, canonical giữ `?lang=vi|en` (bản ngôn ngữ), bỏ mọi tham số khác (vd. `?room=`). Không ghi
 * tĩnh trong HTML vì một file HTML phục vụ nhiều đường dẫn của SPA (`/`, `/leaderboard`…) và cả hai
 * bản ngôn ngữ; máy không chạy JS đọc hreflang trong sitemap.xml.
 */
function canonicalScript(site: string): string {
  return `(()=>{const u=new URL(location.href),l=u.searchParams.get("lang"),b=${JSON.stringify(site.replace(/\/+$/, ""))}+u.pathname,a=(r,h,x)=>{const e=document.createElement("link");e.rel=r;e.href=h;if(x)e.hreflang=x;document.head.append(e)};a("canonical",b+(l==="vi"||l==="en"?"?lang="+l:""));a("alternate",b+"?lang=vi","vi");a("alternate",b+"?lang=en","en");a("alternate",b,"x-default")})();`;
}

function jsonLd(site: string, page: PageMeta, pages: readonly PageMeta[]): unknown {
  const url = absoluteUrl(site, page.path);
  const image = absoluteUrl(site, OG_IMAGE.path);
  const home = absoluteUrl(site, "/");
  const game = {
    "@type": "VideoGame",
    "@id": `${url}#game`,
    name: page.name,
    url,
    description: page.description,
    image,
    inLanguage: ["vi", "en"],
    genre: ["Puzzle", "Brain training", "Party game"],
    gamePlatform: "Web browser",
    applicationCategory: "GameApplication",
    operatingSystem: "Any",
    playMode: ["SinglePlayer", "MultiPlayer"],
    isAccessibleForFree: true,
    offers: { "@type": "Offer", price: 0, priceCurrency: "VND" },
    publisher: { "@id": `${home}#org` },
  };
  if (page.path === "/") {
    return {
      "@context": "https://schema.org",
      "@graph": [
        {
          "@type": "Organization",
          "@id": `${home}#org`,
          name: SITE_NAME,
          url: home,
          logo: absoluteUrl(site, "/icon-512.png"),
        },
        {
          "@type": "WebSite",
          "@id": `${home}#website`,
          name: SITE_NAME,
          url: home,
          description: page.description,
          inLanguage: ["vi", "en"],
          publisher: { "@id": `${home}#org` },
        },
        game,
      ],
    };
  }
  // Trang Arcade: đường dẫn breadcrumb theo các trang cha có thật (/, /arcade/, /arcade/<game>/).
  const trail = pages
    .filter((p) => page.path.startsWith(p.path))
    .sort((a, b) => a.path.length - b.path.length);
  // Trang có trang con (hub `/arcade/`) là danh mục game, không phải một game.
  const children = pages.filter((p) => p.path !== page.path && p.path.startsWith(page.path));
  const main =
    children.length > 0
      ? {
          "@type": "CollectionPage",
          "@id": `${url}#page`,
          name: page.name,
          url,
          description: page.description,
          inLanguage: ["vi", "en"],
          isPartOf: { "@id": `${home}#website` },
          hasPart: children.map((p) => ({
            "@type": "VideoGame",
            name: p.name,
            url: absoluteUrl(site, p.path),
          })),
        }
      : game;
  return {
    "@context": "https://schema.org",
    "@graph": [
      main,
      {
        "@type": "BreadcrumbList",
        itemListElement: trail.map((p, i) => ({
          "@type": "ListItem",
          position: i + 1,
          name: p.name,
          item: absoluteUrl(site, p.path),
        })),
      },
    ],
  };
}

function seoTags(site: string, page: PageMeta, pages: readonly PageMeta[]): HtmlTagDescriptor[] {
  const url = absoluteUrl(site, page.path);
  const image = absoluteUrl(site, OG_IMAGE.path);
  const meta = (key: "name" | "property", id: string, content: string): HtmlTagDescriptor => ({
    tag: "meta",
    attrs: { [key]: id, content },
    injectTo: "head",
  });
  const link = (attrs: Record<string, string>): HtmlTagDescriptor => ({
    tag: "link",
    attrs,
    injectTo: "head",
  });
  return [
    meta("name", "robots", "index, follow, max-image-preview:large"),
    meta("name", "application-name", SITE_NAME),
    meta("name", "apple-mobile-web-app-title", SITE_NAME),
    link({ rel: "manifest", href: "/manifest.webmanifest" }),
    link({ rel: "apple-touch-icon", href: "/apple-touch-icon.png" }),
    { tag: "script", children: canonicalScript(site), injectTo: "head" },
    meta("property", "og:type", "website"),
    meta("property", "og:site_name", SITE_NAME),
    meta("property", "og:locale", "vi_VN"),
    meta("property", "og:locale:alternate", "en_US"),
    meta("property", "og:url", url),
    meta("property", "og:title", page.title),
    meta("property", "og:description", page.description),
    meta("property", "og:image", image),
    meta("property", "og:image:type", "image/png"),
    meta("property", "og:image:width", String(OG_IMAGE.width)),
    meta("property", "og:image:height", String(OG_IMAGE.height)),
    meta("property", "og:image:alt", page.title),
    meta("name", "twitter:card", "summary_large_image"),
    meta("name", "twitter:title", page.title),
    meta("name", "twitter:description", page.description),
    meta("name", "twitter:image", image),
    {
      tag: "script",
      attrs: { type: "application/ld+json" },
      children: inlineJson(jsonLd(site, page, pages)),
      injectTo: "head",
    },
    {
      // Cho máy tìm kiếm / trình xem trước không chạy JS: tiêu đề, mô tả và link tới mọi trang công khai.
      tag: "noscript",
      injectTo: "body-prepend",
      children: [
        { tag: "h1", children: escapeXml(page.title) },
        { tag: "p", children: escapeXml(page.description) },
        {
          tag: "ul",
          children: [pages[0], { path: "/leaderboard", name: "Bảng xếp hạng" }, ...pages.slice(1)]
            .filter((p) => p !== undefined)
            .map((p) => ({
              tag: "li",
              children: [{ tag: "a", attrs: { href: p.path }, children: escapeXml(p.name) }],
            })),
        },
      ],
    },
  ];
}

/**
 * @param pages trang HTML của app: `/` (index.html) và các trang Arcade (thứ tự = thứ tự link).
 * @param siteUrl địa chỉ gốc production (`VITE_SITE_URL`), không có "/" cuối.
 */
export function seo(pages: readonly SeoPage[], siteUrl: string): Plugin {
  const site = siteUrl.replace(/\/+$/, "");
  const metas = pages.map(pageMeta);
  const byPath = new Map(metas.map((p) => [p.path, p]));
  return {
    name: "brain-rizz:seo",
    transformIndexHtml(html, ctx) {
      // ctx.path: "/index.html", "/arcade/sudoku/index.html" → "/", "/arcade/sudoku/".
      const path = ctx.path.replace(/index\.html$/, "");
      const known = byPath.get(path);
      if (!known) return html;
      // Đọc lại title/description từ HTML đang biến đổi (dev server: sửa file là thấy ngay).
      const fresh = readHtmlMeta(html);
      const page: PageMeta = {
        ...known,
        ...fresh,
        name: path === "/" ? SITE_NAME : shortName(fresh.title),
      };
      return { html, tags: seoTags(site, page, metas) };
    },
    generateBundle() {
      const paths = [...SPA_PUBLIC_PATHS, ...metas.map((p) => p.path).filter((p) => p !== "/")];
      this.emitFile({ type: "asset", fileName: "sitemap.xml", source: buildSitemap(site, paths) });
      this.emitFile({ type: "asset", fileName: "robots.txt", source: buildRobots(site) });
    },
  };
}
