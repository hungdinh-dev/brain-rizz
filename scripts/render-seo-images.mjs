// Xuất ảnh SEO (CR-032) từ SVG nguồn: ảnh chia sẻ Open Graph + icon PNG cho PWA / iOS.
// Không thêm dependency vào repo: cài @resvg/resvg-js@2.6.2 vào một thư mục tạm rồi chạy
//   RESVG_PATH=<thư mục tạm>/node_modules/@resvg/resvg-js node scripts/render-seo-images.mjs
// Chữ dùng font hệ thống (Segoe UI trên Windows). Chi tiết: docs/03-guides/seo.md.
import { readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";

const require = createRequire(join(process.cwd(), "noop.js"));
// biome-ignore lint/suspicious/noUndeclaredEnvVars: script chạy tay, không qua task turbo nào.
const { Resvg } = require(process.env.RESVG_PATH ?? "@resvg/resvg-js");

const ROOT = join(import.meta.dirname, "..");
const SRC = join(ROOT, "assets/source/seo");
const PUBLIC = join(ROOT, "apps/web/public");

const JOBS = [
  { src: "og-image.svg", out: "og-image.png", width: 1200 },
  { src: "icon-square.svg", out: "apple-touch-icon.png", width: 180 },
  { src: "icon-square.svg", out: "icon-192.png", width: 192 },
  { src: "icon-square.svg", out: "icon-512.png", width: 512 },
  { src: "icon-maskable.svg", out: "icon-maskable-512.png", width: 512 },
];

for (const job of JOBS) {
  const svg = readFileSync(join(SRC, job.src), "utf8");
  const png = new Resvg(svg, {
    fitTo: { mode: "width", value: job.width },
    font: { loadSystemFonts: true, defaultFontFamily: "Segoe UI" },
  })
    .render()
    .asPng();
  writeFileSync(join(PUBLIC, job.out), png);
  console.log(`${job.out}: ${png.length} byte`);
}
