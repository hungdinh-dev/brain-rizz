# SEO và đưa Brain Rizz lên máy tìm kiếm

| | |
| --- | --- |
| Phạm vi | Web `apps/web` (Cloudflare Pages, `https://brain-rizz.pages.dev`) |
| Liên quan | [CR-032](../00-tracking/change-requests.md#cr-032) · [ADR 0023](../02-architecture/decisions/0023-seo-static-meta-build-plugin.md) · [Triển khai](deployment.md) |
| Cập nhật khi | Thêm trang công khai mới, đổi tên miền, đổi ảnh chia sẻ |

Code chỉ lo phần **SEO kỹ thuật** (máy tìm kiếm đọc được, hiểu được, ảnh chia sẻ đẹp). Lên top / "hot search" còn phụ thuộc lượt người tìm, link từ trang khác và thời gian: mục 3 là việc chủ dự án làm, mục 4 là cách kéo người chơi.

## 1. Đã có trong code

| Hạng mục | Ở đâu | Ghi chú |
| --- | --- | --- |
| Tiêu đề + mô tả riêng từng trang (tiếng Việt, có từ khoá "minigame trí tuệ", "Sudoku online", "ghép tranh"…) | `apps/web/index.html`, `apps/web/arcade/**/index.html` | Mô tả ≤ ~160 ký tự, tiêu đề ≤ ~65 ký tự |
| Tiêu đề tab theo màn (Google lấy tiêu đề sau khi chạy JS) | `app.docTitle.*` (`src/i18n/locales`), `docTitle` của từng game Arcade (`src/arcade/i18n`) | |
| Open Graph + Twitter card, ảnh chia sẻ 1200×630 | `build-plugins/seo.ts`, `public/og-image.png` | Dán link vào Facebook / Zalo / Messenger / Discord là có thẻ xem trước |
| JSON-LD (schema.org `WebSite`, `Organization`, `VideoGame`, `BreadcrumbList`) | `build-plugins/seo.ts` | Kiểm bằng [Rich Results Test](https://search.google.com/test/rich-results) |
| Canonical + `hreflang` vi/en (`?lang=vi`, `?lang=en`) | script inline do `build-plugins/seo.ts` chèn | Canonical bỏ tham số như `?room=`; Googlebot báo `en-US` nên cần `?lang=vi` để Google lập chỉ mục bản tiếng Việt |
| `sitemap.xml`, `robots.txt` sinh lúc build | `build-plugins/seo.ts` | Chặn `/admin`, `/account`, `/profile`, `/gacha`, `/r/` (phòng riêng) |
| `<noscript>` có tiêu đề, mô tả, link mọi trang công khai | `build-plugins/seo.ts` | Cho máy không chạy JS (Cốc Cốc, Bing, trình xem trước link) |
| Bản preview `*.brain-rizz.pages.dev` không bị lập chỉ mục | `public/_headers` (`X-Robots-Tag: noindex`) | |
| Cache lâu cho file build có hash (tốc độ = điểm Core Web Vitals) | `public/_headers` | |
| Web manifest + icon PNG (Android, iOS "Thêm vào màn hình chính") | `public/manifest.webmanifest`, `public/icon-*.png`, `public/apple-touch-icon.png` | |

Thêm game Arcade mới (thư mục `apps/web/arcade/<game>/index.html`) thì sitemap, JSON-LD, link `<noscript>` tự có; chỉ cần viết `<title>` + `<meta name="description">` tốt cho trang đó và khoá `docTitle` trong `src/arcade/i18n`.

### Đổi tên miền

Đặt `VITE_SITE_URL=https://ten-mien-moi` trong biến môi trường build của Cloudflare Pages (Settings → Environment variables), build lại. Sửa host trong `public/_headers` và dòng `brain-rizz.pages.dev` trong `assets/source/seo/og-image.svg` rồi xuất lại ảnh (mục 2). Tên miền riêng `.vn` / `.com` dễ nhớ và dễ được tin hơn `pages.dev`.

## 2. Xuất lại ảnh chia sẻ và icon

Nguồn SVG ở `assets/source/seo/` (`og-image.svg`, `icon-square.svg`, `icon-maskable.svg`). Không thêm dependency vào repo — cài renderer vào thư mục tạm:

```bash
mkdir -p /tmp/resvg && (cd /tmp/resvg && npm init -y && npm i @resvg/resvg-js@2.6.2)
RESVG_PATH=/tmp/resvg/node_modules/@resvg/resvg-js node scripts/render-seo-images.mjs
```

Chữ dùng font hệ thống (Segoe UI trên Windows; máy khác thiếu font thì đổi `font-family` trong SVG). Kiểm thẻ xem trước sau khi deploy: [Facebook Sharing Debugger](https://developers.facebook.com/tools/debug/) (bấm "Scrape Again" khi đổi ảnh).

## 3. Việc chủ dự án làm sau khi deploy (một lần)

Các bước cần đăng nhập tài khoản của bạn nên không tự động hoá được.

1. **Google Search Console** — <https://search.google.com/search-console> → *Add property* → **URL prefix** `https://brain-rizz.pages.dev/` → xác minh bằng **thẻ HTML** (`<meta name="google-site-verification" …>`): dán thẻ vào `<head>` của `apps/web/index.html`, deploy, bấm *Verify*. (Kiểu "Domain" cần DNS nên chỉ dùng được khi có tên miền riêng.)
   - *Sitemaps* → nhập `sitemap.xml` → *Submit*.
   - *URL Inspection* → dán từng trang chính (`/`, `/?lang=vi`, `/arcade/`, `/arcade/sudoku/`, `/arcade/jigsaw/`, `/arcade/chalk-detective/`) → *Request indexing*.
2. **Bing Webmaster Tools** — <https://www.bing.com/webmasters> → *Import from Google Search Console* (nhanh nhất). Bing cũng cấp kết quả cho DuckDuckGo, Yahoo và nhiều trợ lý AI.
3. **Cốc Cốc** (trình duyệt + máy tìm kiếm phổ biến ở Việt Nam) — gửi trang ở <https://coccoc.com/webmaster>.
4. Sau 3–7 ngày: xem *Pages* (trang nào đã lập chỉ mục, lỗi gì) và *Performance* (từ khoá nào đã có người tìm thấy) trong Search Console.

## 4. Kéo lượt tìm kiếm ("lên hot search")

Máy tìm kiếm xếp hạng theo độ liên quan, uy tín (link từ nơi khác) và hành vi người dùng. Không có cách kỹ thuật nào ép một trang lên xu hướng; các việc có tác dụng thật:

- **Chia sẻ có thẻ xem trước đẹp**: link phòng Arcade / Brain Rizz gửi qua Zalo, Messenger, Discord giờ có ảnh + mô tả — người chơi rủ nhau chính là kênh tăng trưởng chính của party game.
- **Link từ cộng đồng**: đăng giới thiệu ở nhóm Facebook về Sudoku / trò chơi trí tuệ / giáo viên (game rèn não dùng được trong lớp), Reddit r/WebGames, r/sudoku, itch.io (trang game trỏ về site), Product Hunt. Mỗi link thật từ trang uy tín giúp xếp hạng.
- **Nhắm từ khoá ngách trước**: "sudoku online miễn phí", "ghép tranh online", "game suy luận tìm thủ phạm", "game trí tuệ chơi cùng bạn bè" ít cạnh tranh hơn "game" chung chung. Search Console (mục 3.4) cho biết từ khoá nào đã có hiển thị để tối ưu tiếp.
- **Nội dung mới đều đặn**: mỗi game Arcade mới là một trang có thể được tìm thấy. Nếu muốn mạnh hơn: trang hướng dẫn tĩnh cho từng minigame (cách chơi, mẹo) — cần CR mới vì SPA hiện chưa có trang công khai cho từng minigame (`/practice/<game>` cần hồ sơ trước).
- **Tốc độ trên điện thoại**: giữ gói đầu nhẹ (NFR-PERF-01); kiểm bằng [PageSpeed Insights](https://pagespeed.web.dev/).

[← Hướng dẫn](README.md) · [Mục lục tài liệu](../README.md)
