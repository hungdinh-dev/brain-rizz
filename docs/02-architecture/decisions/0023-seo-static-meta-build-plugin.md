# ADR 0023: SEO bằng thẻ tĩnh do plugin Vite chèn, không SSR/prerender

- Trạng thái: Đã chấp nhận
- Ngày: 2026-12-07

## Bối cảnh

Web là SPA Vite ([ADR 0005](0005-web-vite-spa-vs-nextjs.md)) cộng các trang Arcade riêng ([ADR 0019](0019-arcade-multi-page.md)), deploy tĩnh trên Cloudflare Pages. Trước CR-032 mỗi trang chỉ có `<title>` ngắn và một mô tả: không Open Graph (link chia sẻ qua Zalo/Facebook không có ảnh), không sitemap/robots, không dữ liệu có cấu trúc. Thêm nữa, ngôn ngữ chọn theo `navigator.language` mà Googlebot báo `en-US`, nên Google chỉ thấy bản tiếng Anh dù người chơi chủ yếu là người Việt.

Ràng buộc: không đổi nền tảng (không Next.js), không thêm server render, chi phí 0, thêm game Arcade mới không phải sửa cấu hình SEO.

## Quyết định

Một plugin Vite (`apps/web/build-plugins/seo.ts`) đọc `<title>` + mô tả của từng trang HTML rồi chèn Open Graph/Twitter, JSON-LD, `<noscript>` có link nội bộ, và một script inline tính canonical + `hreflang` lúc tải; lúc build sinh `sitemap.xml` + `robots.txt`. Bản ngôn ngữ phân biệt bằng tham số `?lang=vi|en` (ưu tiên hơn ngôn ngữ đã lưu / của trình duyệt, không ghi đè lựa chọn đã lưu).

## Các phương án đã cân nhắc

| Phương án | Ưu | Nhược |
| --- | --- | --- |
| **Thẻ tĩnh + plugin build (chọn)** | Không đổi kiến trúc, 0 đồng, trang Arcade mới tự có SEO, Google vẫn render JS để đọc nội dung | Nội dung chính của SPA chỉ có sau khi chạy JS; máy không chạy JS chỉ thấy tiêu đề, mô tả, `<noscript>` |
| Prerender (vd. chạy trình duyệt headless lúc build) | HTML đầy đủ cho mọi máy | Thêm Chromium vào build/CI, dễ vỡ với Phaser/WebSocket; nội dung trang chủ ít, lợi không đáng |
| Chuyển sang Next.js / SSR | SEO tốt nhất | Viết lại khung app, đi ngược ADR 0005, cần server |
| Ngôn ngữ theo đường dẫn (`/en/…`) | Chuẩn hreflang nhất | Đụng toàn bộ bản đồ URL của CR-022 và `_redirects`; `?lang=` đủ cho Google |
| Canonical tĩnh trong HTML | Máy không chạy JS cũng đọc được | Một file HTML phục vụ nhiều đường dẫn SPA và hai bản ngôn ngữ → canonical sai; hreflang tĩnh có sẵn trong sitemap |

## Hệ quả

- Thêm trang công khai của SPA cần thêm đường dẫn vào `SPA_PUBLIC_PATHS` trong plugin; trang Arcade mới thì tự có.
- Địa chỉ gốc lấy từ `VITE_SITE_URL` (mặc định `https://brain-rizz.pages.dev`); đổi tên miền chỉ cần đặt biến này và sửa `public/_headers`.
- Bản preview của Cloudflare Pages gửi `X-Robots-Tag: noindex` nên không trùng nội dung với bản chính.
- Xem lại nếu muốn trang công khai riêng cho từng minigame (hướng dẫn, mẹo) — khi đó prerender các trang đó, hoặc sinh HTML tĩnh như trang Arcade, là bước tiếp hợp lý.
