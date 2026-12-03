# ADR 0019: Khu Arcade là các trang HTML riêng trong apps/web (Vite multi-page)

- Trạng thái: Đã chấp nhận
- Ngày: 2026-12-03

## Bối cảnh

Chủ dự án muốn thêm các game nằm ngoài vòng chơi Brain Rizz (game suy luận, Sudoku, bài…) ở một đường dẫn riêng, nhưng giao diện phải đồng bộ Brain Rizz (bảng phấn, nhân vật, sáng/tối, tài khoản). Game đầu tiên là Phá Án (id `chalk-detective`, tên làm việc ban đầu "Thám tử Phấn"; [CR-028](../../00-tracking/change-requests.md#cr-028)).

Ràng buộc: gói JS ban đầu của Brain Rizz ≤ 300 KB gzip (NFR-PERF-01, hiện khoảng 259 KB); một game Arcade hỏng không được kéo Brain Rizz hỏng theo; thêm game sau phải ít đụng vào app chính. Phố Game (pumgames.vercel.app) dùng mỗi game một trang build riêng và đạt được hai điều sau, nhưng mỗi game tự mang font/CSS nên trình duyệt tải lặp lại.

## Quyết định

Mỗi trang Arcade là một entry HTML riêng trong chính `apps/web` (`arcade/index.html`, `arcade/<game>/index.html`), Vite build cùng lúc với `index.html` của Brain Rizz. Logic game nằm ở package mới `packages/arcade` (TS thuần, có test), tách khỏi `packages/shared/src/games` để không lọt vào trống quay, bot, Kiểm tra não.

## Các phương án đã cân nhắc

| Phương án | Ưu | Nhược |
| --- | --- | --- |
| Trang HTML riêng trong apps/web (chọn) | Dùng thẳng `@/components/ui`, token, nhân vật, i18n; Vite tự tách chunk chung (React, UI, CSS, font tải một lần cho mọi trang); gói đầu Brain Rizz không đổi; cùng origin nên phiên Supabase dùng chung | Chuyển giữa Brain Rizz và Arcade là tải lại trang; cấu hình Vite + `_redirects` phải biết thư mục `arcade/` |
| Màn mới trong SPA (`/arcade` qua nav.store) | Chuyển màn mượt | Arcade dính vào nav, registry, App.tsx; lỗi một game có thể ảnh hưởng cả app; phải canh từng chunk lười |
| App riêng `apps/arcade` + subdomain | Tách hẳn, deploy riêng | Phải tách UI kit thành package hoặc chép; khác origin nên không dùng chung phiên tài khoản |
| Nhúng game bên ngoài bằng iframe | Nhanh | Lệch phong cách, không có tài khoản, rủi ro bản quyền |

## Hệ quả

- Thêm game Arcade: thư mục `apps/web/src/arcade/games/<id>/` + `apps/web/arcade/<id>/index.html` + logic ở `packages/arcade/src/<id>/`; Vite tự quét entry.
- Trang Arcade không chạy `nav.store`, nhạc nền, kết nối Colyseus; lối vào từ menu Brain Rizz là link thường.
- `_redirects` (Cloudflare Pages) phải có rule `/arcade/...` trước rule SPA `/*`.
- Xem xét lại khi: Arcade cần chơi online (thêm room Colyseus riêng, server làm trọng tài), hoặc số game đủ lớn để tách deploy.
