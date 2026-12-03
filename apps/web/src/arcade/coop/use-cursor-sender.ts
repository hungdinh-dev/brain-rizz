import { type RefObject, useEffect, useRef } from "react";
import { sendArcadeCursor, sendArcadeCursorHide } from "./room-api";

/** Vị trí con trỏ trên một mặt chơi (toạ độ do game định nghĩa, ADR 0020 mục 2). */
export interface CursorSpot {
  surface: string;
  x: number;
  y: number;
}

/** Gửi tối đa ~20 tin/giây (server cho tới 30). */
const SEND_INTERVAL_MS = 50;

interface CursorSenderOptions {
  /** Đang ở phòng và kết nối tốt. */
  enabled: boolean;
  /** Vùng chơi: con trỏ ra ngoài vùng này thì ẩn với người khác. */
  areaRef: RefObject<HTMLElement | null>;
  /** Điểm màn hình (clientX/Y) → toạ độ mặt chơi; `null` = không trên mặt nào (ẩn). */
  locate(clientX: number, clientY: number): CursorSpot | null;
  /** Ngón tay đang kéo quân: chỉ lúc này mới gửi vị trí của cảm ứng (chạm thường thì không). */
  touchDragging: boolean;
}

/**
 * Gửi con trỏ của mình cho người cùng phòng: chuột / bút theo `pointermove`, cảm ứng chỉ khi đang
 * kéo quân. Giới hạn bằng requestAnimationFrame (≤ 20 tin/giây, bỏ tin trùng); khung bản đồ / khu
 * thẻ cuộn dưới con trỏ đứng yên thì gửi lại vị trí mới. Ẩn (`cursor-hide`) khi chuột ra khỏi vùng
 * chơi / cửa sổ, nhấc ngón tay, ẩn tab, hoặc rời màn.
 */
export function useCursorSender({ enabled, areaRef, locate, touchDragging }: CursorSenderOptions) {
  const locateRef = useRef(locate);
  const touchRef = useRef(touchDragging);
  /** Ẩn con trỏ hiện tại (gắn trong effect bên dưới). */
  const hideRef = useRef<() => void>(() => {});

  useEffect(() => {
    locateRef.current = locate;
  }, [locate]);

  useEffect(() => {
    const was = touchRef.current;
    touchRef.current = touchDragging;
    // Thả quân xong (ngón tay nhấc lên): con trỏ cảm ứng biến mất.
    if (was && !touchDragging) hideRef.current();
  }, [touchDragging]);

  useEffect(() => {
    if (!enabled) return;
    let point: { x: number; y: number; touch: boolean } | null = null;
    let frame = 0;
    let lastSent = Number.NEGATIVE_INFINITY;
    let lastKey = "";
    let shown = false;

    const inside = (x: number, y: number) => {
      const el = areaRef.current;
      if (!el) return false;
      const r = el.getBoundingClientRect();
      return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
    };

    const hide = () => {
      point = null;
      if (frame) cancelAnimationFrame(frame);
      frame = 0;
      lastKey = "";
      if (!shown) return;
      shown = false;
      sendArcadeCursorHide();
    };
    hideRef.current = hide;

    const flush = (now: number) => {
      frame = 0;
      if (!point) return;
      if (now - lastSent < SEND_INTERVAL_MS) {
        frame = requestAnimationFrame(flush);
        return;
      }
      if (point.touch && !touchRef.current) return hide();
      const spot = inside(point.x, point.y) ? locateRef.current(point.x, point.y) : null;
      if (!spot) return hide();
      const key = `${spot.surface}:${spot.x.toFixed(3)}:${spot.y.toFixed(3)}`;
      if (key === lastKey) return;
      lastKey = key;
      lastSent = now;
      shown = true;
      sendArcadeCursor(spot.x, spot.y, spot.surface);
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(flush);
    };

    const onMove = (e: PointerEvent) => {
      const touch = e.pointerType === "touch";
      if (touch && !touchRef.current) return;
      point = { x: e.clientX, y: e.clientY, touch };
      schedule();
    };
    const onUp = (e: PointerEvent) => {
      if (e.pointerType === "touch") hide();
    };
    // Chuột ra khỏi cửa sổ trình duyệt (không còn phần tử nào bên dưới).
    const onOut = (e: PointerEvent) => {
      if (e.pointerType !== "touch" && e.relatedTarget === null) hide();
    };
    const onScroll = () => {
      if (point) schedule();
    };
    const onVisibility = () => {
      if (document.visibilityState === "hidden") hide();
    };

    window.addEventListener("pointermove", onMove, { passive: true });
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
    document.addEventListener("pointerout", onOut);
    window.addEventListener("scroll", onScroll, { capture: true, passive: true });
    window.addEventListener("blur", hide);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
      document.removeEventListener("pointerout", onOut);
      window.removeEventListener("scroll", onScroll, { capture: true });
      window.removeEventListener("blur", hide);
      document.removeEventListener("visibilitychange", onVisibility);
      hide();
      hideRef.current = () => {};
    };
  }, [enabled, areaRef]);
}
