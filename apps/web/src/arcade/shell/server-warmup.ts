import { STORAGE_KEYS, safeSession } from "@/lib/storage";
import { SERVER_HTTP_URL } from "@/net/server-url";

/*
 * Khởi động game server sớm (ADR 0021 mục 5). Render Free ngủ khi vắng người; lần tạo phòng đầu
 * phải chờ server thức dậy (vài chục giây). Mở trang Arcade là gọi `/healthz` (không đọc kết quả)
 * để thời gian thức dậy trùng lúc người chơi đọc / chọn; rê / chạm nút chơi chung thì mở sẵn kết nối
 * (`preconnect`, qua `prepareArcadeRoom` của `@/arcade/coop`). Đặt ở shell (không ở coop) để trang
 * hub gọi được mà không kéo theo giao diện phòng chơi chung; file này không kéo Colyseus SDK.
 */

/** Gọi `/healthz` tối đa một lần mỗi ngần này (ms) cho cả tab (mọi trang Arcade chung một mốc). */
export const WARMUP_INTERVAL_MS = 5 * 60_000;
/** Chờ trình duyệt rảnh tối đa ngần này (ms) sau khi mở trang rồi gọi luôn. */
const IDLE_TIMEOUT_MS = 1_000;
/** Không có `requestIdleCallback` (Safari cũ): gọi sau ngần này (ms). */
const IDLE_FALLBACK_MS = 300;
/** Chrome đóng kết nối mở sẵn không dùng sau ~10 s: rê lại sau ngần này (ms) thì mở lại. */
const PRECONNECT_REFRESH_MS = 10_000;

/** Mốc trong bộ nhớ, phòng khi sessionStorage bị chặn (chế độ riêng tư). */
let lastWarmAt = 0;

function canWarm(): boolean {
  if (import.meta.env.MODE === "test") return false;
  if (typeof fetch !== "function") return false;
  return typeof navigator === "undefined" || navigator.onLine !== false;
}

/**
 * Gọi `/healthz` của game server NGAY nếu tab này chưa gọi trong `WARMUP_INTERVAL_MS`; bỏ qua mọi
 * lỗi. Trả `true` nếu đã gửi. Không chạy trong test. Thường không cần gọi trực tiếp:
 * `startArcadeWarmup` (mở trang) và `prepareArcadeRoom` (rê nút chơi chung) đã gọi.
 */
export function warmArcadeServer(): boolean {
  if (!canWarm()) return false;
  const at = Date.now();
  const stored = Number(safeSession.get(STORAGE_KEYS.arcadeWarmup));
  const last = Math.max(lastWarmAt, Number.isFinite(stored) ? stored : 0);
  // `at < last`: đồng hồ máy bị chỉnh lùi → coi như đã quá hạn.
  if (last > 0 && at >= last && at - last < WARMUP_INTERVAL_MS) return false;
  lastWarmAt = at;
  safeSession.set(STORAGE_KEYS.arcadeWarmup, String(at));
  try {
    // no-cors: không cần đọc kết quả, khỏi preflight. credentials "include" giống SDK Colyseus nên
    // kết nối vừa mở dùng lại được cho lần tạo phòng ngay sau đó.
    void fetch(`${SERVER_HTTP_URL}/healthz`, {
      mode: "no-cors",
      credentials: "include",
      cache: "no-store",
    }).catch(() => {});
  } catch {
    /* bỏ qua */
  }
  return true;
}

let started = false;

/**
 * Gọi một lần lúc khởi động mọi trang Arcade (`bootArcade`): đánh thức server khi trình duyệt rảnh
 * (chậm nhất ~1 s sau khi mở trang), và mỗi lần tab hiện lại (để lâu rồi quay lại) — cả hai đều theo
 * mốc 5 phút của `warmArcadeServer`.
 */
export function startArcadeWarmup() {
  if (started || typeof window === "undefined") return;
  started = true;
  const run = () => void warmArcadeServer();
  if (typeof window.requestIdleCallback === "function") {
    window.requestIdleCallback(run, { timeout: IDLE_TIMEOUT_MS });
  } else {
    setTimeout(run, IDLE_FALLBACK_MS);
  }
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") run();
  });
}

let preconnectLink: HTMLLinkElement | null = null;
let preconnectAt = Number.NEGATIVE_INFINITY;

/**
 * Mở sẵn kết nối (DNS + TCP + TLS) tới game server bằng `<link rel="preconnect">` (kèm
 * `dns-prefetch` cho trình duyệt không hỗ trợ). Không đặt `crossorigin`: SDK Colyseus gọi HTTP có
 * cookie (`credentials: "include"`), phải cùng nhóm kết nối. Server cùng nguồn với trang thì bỏ qua.
 */
export function preconnectArcadeServer() {
  if (typeof document === "undefined" || import.meta.env.MODE === "test") return;
  const at = typeof performance === "undefined" ? Date.now() : performance.now();
  if (at - preconnectAt < PRECONNECT_REFRESH_MS) return;
  let origin: string;
  try {
    origin = new URL(SERVER_HTTP_URL).origin;
  } catch {
    return;
  }
  if (typeof location !== "undefined" && origin === location.origin) return;
  preconnectAt = at;
  if (!document.querySelector(`link[rel="dns-prefetch"][href="${origin}"]`)) {
    const dns = document.createElement("link");
    dns.rel = "dns-prefetch";
    dns.href = origin;
    document.head.append(dns);
  }
  // Thay thẻ cũ bằng thẻ mới để trình duyệt mở lại kết nối (thẻ cũ có thể đã hết tác dụng).
  preconnectLink?.remove();
  preconnectLink = document.createElement("link");
  preconnectLink.rel = "preconnect";
  preconnectLink.href = origin;
  document.head.append(preconnectLink);
}
