# Architecture Decision Records (ADR)

Mỗi file ghi một quyết định kỹ thuật: bối cảnh, lựa chọn, lý do, hệ quả. Khi đổi ý, **không sửa ADR cũ** — viết ADR mới và đánh dấu ADR cũ là "Bị thay thế bởi …".

| # | Quyết định | Trạng thái |
| --- | --- | --- |
| [0001](0001-monorepo-pnpm-turborepo.md) | Monorepo pnpm + Turborepo, TypeScript toàn bộ | Đã chấp nhận |
| [0002](0002-game-server-colyseus-vs-supabase-realtime.md) | Dùng game server Colyseus thay vì chỉ Supabase Realtime | Đã chấp nhận |
| [0003](0003-seeded-deterministic-puzzles.md) | Câu đố sinh tất định từ seed, server chấm lại | Đã chấp nhận |
| [0004](0004-hosting-strategy.md) | Hosting: Cloudflare Pages + Fly.io tự tắt, Render Free dự phòng | Đã chấp nhận (game server chính thay bởi 0017) |
| [0005](0005-web-vite-spa-vs-nextjs.md) | Web client là SPA Vite + React, không dùng Next.js | Đã chấp nhận |
| [0006](0006-ui-shadcn-and-theme-tokens.md) | Component UI theo shadcn/ui, màu qua token ngữ nghĩa (sáng/tối) | Đã chấp nhận (phần 3D thay bởi 0010) |
| [0007](0007-i18n-inline-resources.md) | Đa ngôn ngữ bằng i18next, bản dịch viết trong code | Đã chấp nhận (thời điểm tải bổ sung bởi 0012) |
| [0008](0008-web-feature-folders-and-game-modules.md) | Web tổ chức theo feature, mỗi minigame một thư mục | Đã chấp nhận (phần 3D thay bởi 0010) |
| [0009](0009-chalkboard-style-and-characters.md) | Phong cách bảng phấn, thẻ nhãn dán và nhân vật SVG thay chấm màu avatar | Đã chấp nhận (phần 3D thay bởi 0010) |
| [0010](0010-drop-3d-2d-lobby-and-podium.md) | Bỏ 3D: phòng chờ và vinh danh chung cuộc bằng 2D | Đã chấp nhận (đã làm 2026-10-12) |
| [0011](0011-supabase-accounts-and-solo-modes.md) | Tài khoản, lịch sử, bảng xếp hạng trên Supabase; Kiểm tra não chấm trên game server | Đã chấp nhận |
| [0012](0012-i18n-lazy-chunks.md) | Tải lười chữ của màn một mình và minigame (bổ sung 0007) | Đã chấp nhận |
| [0013](0013-client-timed-answers.md) | Đáp án đo thời gian phía client (Rót vừa vạch, Nhại nhịp): tin số đo như Luyện ngắm, chấm thời lượng/khoảng cách, server không đổi (bổ sung 0003) | Đã chấp nhận |
| [0014](0014-server-side-bots.md) | Bot chạy trên game server, mô phỏng kết quả (thời gian nghĩ, đúng/sai) và chấm cùng luật với người, không giải câu đố (CR-016) | Đã chấp nhận |
| [0015](0015-admin-console.md) | Trang quản trị: quyền qua bảng `admins` + RPC `security definer`, route admin trên game server xác thực token Supabase, cấu hình trận party có phiên bản, chụp mỗi trận (CR-019) | Đã chấp nhận |
| [0016](0016-chalk-economy-in-postgres.md) | Sổ phấn, trần ngày và máy quay phụ kiện chạy trong Postgres (RPC `security definer`, khoá theo người, idempotent theo `ref`); không tiền thật; hằng số SQL đối chiếu với shared bằng test (CR-023, CR-024) | Đã chấp nhận |
| [0017](0017-first-deploy-render-free.md) | Deploy đầu tiên: game server trên Render Free (Singapore, Docker) bằng Blueprint `render.yaml`, chỉ deploy khi CI xanh và khi code server đổi; Fly.io để dành khi cần | Đã chấp nhận |
| [0018](0018-websocket-close-frames-render.md) | Qua Render khung đóng WebSocket bị nuốt cả hai chiều: rời phòng do client tự đóng, server báo lý do bằng tin `closing`, nối lại bị từ chối thì dừng ngay, ping 1500 ms × 2 | Đã chấp nhận |
| [0019](0019-arcade-multi-page.md) | Khu Arcade (game ngoài vòng chơi Brain Rizz) là các trang HTML riêng trong apps/web (Vite multi-page), logic ở `packages/arcade` (CR-028) | Đã chấp nhận |
| [0020](0020-arcade-coop-rooms.md) | Phòng chơi chung Arcade: một loại phòng Colyseus `arcade` chạy mô-đun game co-op thuần trong `packages/arcade`, con trỏ là tin nhắn tạm theo toạ độ mặt chơi, thống kê ở 2 bảng Supabase qua RPC (CR-029) | Đã chấp nhận |
| [0021](0021-sudoku-bank-fast-rooms.md) | Sudoku Arcade: kho đề dựng sẵn + biến đổi theo seed (O(1) khi tạo phòng), tin `focus` chung cho ô đang chọn, khởi động server sớm (CR-030) | Đã chấp nhận |
| [0022](0022-jigsaw-pieces-drag-sync.md) | Ghép Tranh Arcade: mảnh cắt + rải tất định theo seed, kéo mảnh chơi chung qua `focus` + con trỏ (không thêm loại tin), vẽ bằng DOM + canvas 2D, tranh tải lười (CR-031) | Đã chấp nhận |
| [0023](0023-seo-static-meta-build-plugin.md) | SEO bằng thẻ tĩnh do plugin Vite chèn (Open Graph, JSON-LD, canonical + hreflang `?lang=`, sitemap/robots lúc build), không SSR/prerender (CR-032) | Đã chấp nhận |

Mẫu cho ADR mới: [_template.md](_template.md).

[← Kiến trúc](../README.md) · [Mục lục tài liệu](../../README.md)
