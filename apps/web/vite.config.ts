import { readdirSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { type Connect, defineConfig, loadEnv, type Plugin } from "vite";
import { DEFAULT_SITE_URL, seo } from "./build-plugins/seo";

// Vite chặn Host lạ. Cho phép link Cloudflare Quick Tunnel (`pnpm share`, scripts/share.mjs)
// để bạn bè mở được bản preview/dev qua Internet.
const TUNNEL_HOSTS = [".trycloudflare.com"];

const ROOT = import.meta.dirname;

/**
 * Nhiều trang (CR-028): ngoài `index.html` (Brain Rizz), mỗi `arcade/<...>/index.html` là một trang
 * riêng của khu Arcade (hub + từng game) với entry JS riêng, nên gói đầu của Brain Rizz không tăng.
 * Quét thư mục để thêm game mới không phải sửa file này. Mỗi phần tử: thư mục so với gốc app
 * (vd. `arcade/chalk-detective`, dấu "/") + đường dẫn file HTML.
 */
const ARCADE_PAGES = readdirSync(join(ROOT, "arcade"), { recursive: true, withFileTypes: true })
  .filter((e) => e.isFile() && e.name === "index.html")
  .map((e) => {
    const file = join(e.parentPath, e.name);
    return { dir: relative(ROOT, dirname(file)).split(/[\\/]/).join("/"), file };
  })
  .sort((a, b) => a.dir.localeCompare(b.dir));

/** Trang cho SEO (CR-032): `/` rồi hub `/arcade/` và từng game, theo thứ tự link trong `<noscript>`. */
const SEO_PAGES = [
  { path: "/", file: join(ROOT, "index.html") },
  ...ARCADE_PAGES.map((p) => ({ path: `/${p.dir}/`, file: p.file })),
];

/** Input build: khoá = thư mục nối bằng "-" (vd. `arcade-chalk-detective`). */
function pageInputs(): Record<string, string> {
  return Object.fromEntries([
    ["index", join(ROOT, "index.html")],
    ...ARCADE_PAGES.map((p) => [p.dir.replaceAll("/", "-"), p.file]),
  ]);
}

/**
 * Dev/preview server: `/arcade`, `/arcade/<game>` thiếu "/" cuối thì Vite trả index.html của Brain Rizz.
 * Chuyển hướng 301 sang bản có "/" (giống rule trong public/_redirects khi deploy).
 */
function arcadeTrailingSlash(): Plugin {
  const paths = new Set(ARCADE_PAGES.map((p) => `/${p.dir}`));
  const redirect: Connect.NextHandleFunction = (req, res, next) => {
    const [path = "", query] = (req.url ?? "").split("?", 2);
    if (!paths.has(path)) return next();
    res.statusCode = 301;
    res.setHeader("Location", `${path}/${query === undefined ? "" : `?${query}`}`);
    res.end();
  };
  return {
    name: "brain-rizz:arcade-trailing-slash",
    configureServer: (server) => void server.middlewares.use(redirect),
    configurePreviewServer: (server) => void server.middlewares.use(redirect),
  };
}

export default defineConfig(({ mode }) => ({
  plugins: [
    react(),
    tailwindcss(),
    arcadeTrailingSlash(),
    // Địa chỉ gốc cho canonical / Open Graph / sitemap (.env.example). Đổi khi gắn tên miền riêng.
    seo(SEO_PAGES, loadEnv(mode, ROOT, "VITE_").VITE_SITE_URL || DEFAULT_SITE_URL),
  ],
  resolve: {
    // Đọc "paths" trong tsconfig.json: import "@/components/ui/button" → src/components/ui/button
    tsconfigPaths: true,
  },
  server: {
    port: 5173,
    allowedHosts: TUNNEL_HOSTS,
  },
  preview: {
    allowedHosts: TUNNEL_HOSTS,
  },
  build: {
    target: "es2022",
    // Phaser (~1 MB) và từng minigame được tách chunk riêng nhờ import() động,
    // nên màn hình đầu chỉ tải React + UI.
    chunkSizeWarningLimit: 1500,
    rolldownOptions: {
      input: pageInputs(),
      output: {
        // Entry của trang con được đặt tên theo thư mục (vd. "arcade/chalk-detective", trên Windows
        // là dấu "\"): làm phẳng thành "arcade-chalk-detective" cho đường dẫn gọn và giống nhau
        // trên mọi máy build.
        entryFileNames: (chunk) => `assets/${chunk.name.replace(/[\\/]/g, "-")}-[hash].js`,
      },
    },
  },
}));
