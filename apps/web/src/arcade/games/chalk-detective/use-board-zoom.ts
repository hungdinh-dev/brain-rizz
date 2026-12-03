import {
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";

/** Lưới từ cỡ này trở lên mới có phóng to (12×12 ở 375 px chỉ ~26 px/ô). */
export const ZOOM_MIN_SIZE = 8;
/** Cỡ ô (px) ở nấc phóng thứ nhất: đủ to để chạm. */
const TOUCH_CELL = 44;
/** Cỡ ô (px) ở nấc phóng lớn nhất. */
const MAX_CELL = 64;
/** Khoảng cách giữa cột số hàng / hàng số cột và bản đồ (gap-1). */
const GAP = 4;
/** Viền khung bản đồ hai bên (border-4). */
const FRAME = 8;
/** Bề rộng cột số hàng = bề cao hàng số cột (px), cố định để tính cạnh bản đồ từ cỡ vùng. */
export const BOARD_LABEL = 20;
/** Chừa chỗ cho bóng đổ dưới bản đồ (shadow-sticker-sm 4px) để khung không cắt mất. */
const SHADOW = 4;
/** Trần cạnh bản đồ (px): lưới nhỏ khỏi to quá trên màn lớn, lưới lớn được to hơn. */
const MAX_FIT_SMALL = 640;
const MAX_FIT_BIG = 900;

/**
 * Cỡ bản đồ + phóng to/kéo bản đồ lưới lớn. Bản đồ nằm trong một vùng (`regionRef`) chiếm phần màn
 * còn lại; lúc vừa khung, cạnh bản đồ = cạnh ngắn của vùng (trừ số hàng/cột). Phóng thì nội dung
 * to ra và cuộn trong khung `viewportRef` phủ đúng vùng đó (trang không cuộn):
 * - Nút +/−: các nấc vừa khung → ô 44 px → ô 64 px, giữ tâm khung đứng yên.
 * - Chụm hai ngón (pinch): phóng liên tục, giữ điểm giữa hai ngón đứng yên.
 * - Kéo bản đồ: cảm ứng dùng cuộn sẵn của trình duyệt (quân có `touch-none` nên kéo quân vẫn là
 *   kéo quân); chuột thì tự kéo ở đây khi nhấn vào chỗ không phải quân.
 * `zoom` là hệ số so với lúc vừa khung (1 = vừa khung). `fit` = cạnh bản đồ (px) lúc vừa khung.
 */
export function useBoardZoom(n: number) {
  const enabled = n >= ZOOM_MIN_SIZE;
  const regionRef = useRef<HTMLDivElement>(null);
  const viewportRef = useRef<HTMLDivElement>(null);
  /** Cột số hàng (đo bề ngang) và hàng số cột (đo bề cao), để quy đổi toạ độ khi giữ tâm. */
  const rowLabelsRef = useRef<HTMLDivElement>(null);
  const colLabelsRef = useRef<HTMLDivElement>(null);
  const [fit, setFit] = useState(0);
  const [zoom, setZoom] = useState(1);
  const anchor = useRef<{ bx: number; by: number; cx: number; cy: number } | null>(null);
  const state = useRef({ fit, zoom });
  state.current = { fit, zoom };

  // Đo cạnh bản đồ lúc vừa khung theo cạnh ngắn của vùng. Nội dung vùng đặt tuyệt đối nên cỡ vùng
  // không phụ thuộc cỡ bản đồ (đo không bị vòng lặp).
  useLayoutEffect(() => {
    const region = regionRef.current;
    if (!region) return;
    const cap = enabled ? MAX_FIT_BIG : MAX_FIT_SMALL;
    const measure = () => {
      const side = Math.min(region.clientWidth, region.clientHeight) - BOARD_LABEL - GAP - SHADOW;
      setFit(Math.max(0, Math.min(cap, Math.floor(side))));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(region);
    return () => ro.disconnect();
  }, [enabled]);

  const levels = useMemo(() => {
    if (!enabled || fit <= 0) return [1];
    // Cạnh bản đồ gồm cả viền khung (border-4 hai bên).
    const touch = (TOUCH_CELL * n + FRAME) / fit;
    const max = (MAX_CELL * n + FRAME) / fit;
    const out = [1];
    if (touch > 1.1) out.push(touch);
    if (max > (out.at(-1) ?? 1) * 1.15) out.push(max);
    return out;
  }, [enabled, fit, n]);
  const maxZoom = levels.at(-1) ?? 1;

  /** Đổi hệ số phóng, giữ điểm (cx, cy) trong khung (toạ độ tính từ góc khung) đứng yên. */
  const zoomAt = useCallback(
    (next: number, cx: number, cy: number) => {
      const vp = viewportRef.current;
      const { fit: f, zoom: z } = state.current;
      const clamped = Math.min(maxZoom, Math.max(1, next));
      if (!vp || f <= 0 || Math.abs(clamped - z) < 0.001) return;
      const lw = (rowLabelsRef.current?.offsetWidth ?? 0) + GAP;
      const lh = (colLabelsRef.current?.offsetHeight ?? 0) + GAP;
      const size = f * z;
      anchor.current = {
        bx: (vp.scrollLeft + cx - lw) / size,
        by: (vp.scrollTop + cy - lh) / size,
        cx,
        cy,
      };
      setZoom(clamped);
    },
    [maxZoom],
  );

  // Sau khi phóng: cuộn để điểm neo về đúng chỗ cũ trong khung.
  useLayoutEffect(() => {
    const vp = viewportRef.current;
    const a = anchor.current;
    if (!vp || !a) return;
    anchor.current = null;
    const lw = (rowLabelsRef.current?.offsetWidth ?? 0) + GAP;
    const lh = (colLabelsRef.current?.offsetHeight ?? 0) + GAP;
    const size = fit * zoom;
    vp.scrollLeft = a.bx * size + lw - a.cx;
    vp.scrollTop = a.by * size + lh - a.cy;
  }, [zoom, fit]);

  // Khung đổi cỡ (xoay máy…) làm số nấc đổi: giữ hệ số trong giới hạn mới.
  useEffect(() => {
    if (zoom > maxZoom) setZoom(maxZoom);
  }, [zoom, maxZoom]);

  const step = useCallback(
    (dir: 1 | -1) => {
      const vp = viewportRef.current;
      if (!vp) return;
      const z = state.current.zoom;
      const next =
        dir > 0
          ? levels.find((l) => l > z + 0.01)
          : [...levels].reverse().find((l) => l < z - 0.01);
      if (next !== undefined) zoomAt(next, vp.clientWidth / 2, vp.clientHeight / 2);
    },
    [levels, zoomAt],
  );

  // Chụm hai ngón: listener gốc (không passive) để chặn trình duyệt cuộn trong lúc chụm.
  useEffect(() => {
    const vp = viewportRef.current;
    if (!vp || !enabled) return;
    let pinch: { d0: number; z0: number } | null = null;
    const dist = (t: TouchList) => {
      const [a, b] = [t[0], t[1]];
      return a && b ? Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY) : 0;
    };
    const onStart = (e: TouchEvent) => {
      if (e.touches.length === 2) pinch = { d0: dist(e.touches) || 1, z0: state.current.zoom };
    };
    const onMove = (e: TouchEvent) => {
      if (!pinch || e.touches.length !== 2) return;
      e.preventDefault();
      const [a, b] = [e.touches[0], e.touches[1]];
      if (!a || !b) return;
      const rect = vp.getBoundingClientRect();
      zoomAt(
        (pinch.z0 * dist(e.touches)) / pinch.d0,
        (a.clientX + b.clientX) / 2 - rect.left,
        (a.clientY + b.clientY) / 2 - rect.top,
      );
    };
    const onEnd = (e: TouchEvent) => {
      if (e.touches.length < 2) pinch = null;
    };
    vp.addEventListener("touchstart", onStart, { passive: true });
    vp.addEventListener("touchmove", onMove, { passive: false });
    vp.addEventListener("touchend", onEnd);
    vp.addEventListener("touchcancel", onEnd);
    return () => {
      vp.removeEventListener("touchstart", onStart);
      vp.removeEventListener("touchmove", onMove);
      vp.removeEventListener("touchend", onEnd);
      vp.removeEventListener("touchcancel", onEnd);
    };
  }, [enabled, zoomAt]);

  // Kéo bản đồ bằng chuột (cảm ứng đã có cuộn sẵn). Kéo xong thì nuốt cú click nhả chuột.
  const panned = useRef(false);
  const onPointerDown = useCallback((e: ReactPointerEvent<HTMLDivElement>) => {
    const vp = viewportRef.current;
    if (!vp || e.pointerType !== "mouse" || e.button !== 0 || state.current.zoom <= 1.001) return;
    if ((e.target as HTMLElement).closest("[data-piece]")) return;
    const { clientX: sx, clientY: sy } = e;
    const { scrollLeft: sl, scrollTop: st } = vp;
    let moving = false;
    const move = (ev: PointerEvent) => {
      const dx = ev.clientX - sx;
      const dy = ev.clientY - sy;
      if (!moving && Math.hypot(dx, dy) < 5) return;
      moving = true;
      vp.scrollLeft = sl - dx;
      vp.scrollTop = st - dy;
    };
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      if (!moving) return;
      panned.current = true;
      window.setTimeout(() => {
        panned.current = false;
      }, 0);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  }, []);
  const onClickCapture = useCallback((e: ReactMouseEvent) => {
    if (!panned.current) return;
    e.stopPropagation();
    e.preventDefault();
  }, []);

  const zoomIn = useCallback(() => step(1), [step]);
  const zoomOut = useCallback(() => step(-1), [step]);
  // Object ổn định: BoardView (memo) nhận nguyên object, chỉ vẽ lại khi cỡ / nấc phóng đổi.
  return useMemo(
    () => ({
      /** Lưới lớn VÀ vùng nhỏ tới mức có nấc phóng (máy tính bản đồ đủ to thì ẩn nút). */
      enabled: enabled && levels.length > 1,
      zoom,
      fit,
      zoomed: zoom > 1.001,
      canZoomIn: zoom < maxZoom - 0.01,
      canZoomOut: zoom > 1.001,
      zoomIn,
      zoomOut,
      regionRef,
      viewportRef,
      rowLabelsRef,
      colLabelsRef,
      viewportHandlers: { onPointerDown, onClickCapture },
    }),
    [enabled, levels, zoom, fit, maxZoom, zoomIn, zoomOut, onPointerDown, onClickCapture],
  );
}

export type BoardZoom = ReturnType<typeof useBoardZoom>;
