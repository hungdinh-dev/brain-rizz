import type { Cell, PieceId } from "@brain-rizz/arcade";
import type { PointerEvent as ReactPointerEvent } from "react";
import { useCallback, useEffect, useRef, useState } from "react";

/** Kéo quá chừng này px mới tính là kéo (dưới mức này là chạm thường → onClick lo). */
const DRAG_THRESHOLD = 8;
/** Vùng sát mép khung bản đồ (px) làm khung tự cuộn khi đang kéo quân. */
const EDGE = 36;

export interface DragGhost {
  piece: PieceId;
  x: number;
  y: number;
}

/** Ô dưới điểm (x, y): phần tử gần nhất có `data-cell="hàng,cột"`. */
function cellUnder(x: number, y: number): Cell | null {
  const el = document.elementFromPoint(x, y)?.closest<HTMLElement>("[data-cell]");
  const [r, c] = el?.dataset.cell?.split(",").map(Number) ?? [];
  return r === undefined || c === undefined || Number.isNaN(r) || Number.isNaN(c) ? null : [r, c];
}

/**
 * Kéo-thả quân bằng pointer events (chuột và cảm ứng). Phần tử kéo được cần `touch-none` để
 * trình duyệt không cuộn trang giữa chừng. Bóng quân đi theo ngón tay được dời trực tiếp qua
 * `ghostRef` (không render lại mỗi lần di chuyển). Thả lên ô → `onDrop(piece, ô)`, thả ra ngoài
 * bản đồ → `onDrop(piece, null)`. Sau một lần kéo, `consumeClick()` báo để bỏ qua cú click trình
 * duyệt bắn ra khi nhả chuột. `onLift(piece)` chạy đúng một lần lúc cú kéo bắt đầu (tiếng nhấc quân).
 */
export function usePieceDrag(
  onDrop: (piece: PieceId, cell: Cell | null) => void,
  onLift?: (piece: PieceId) => void,
) {
  const [ghost, setGhost] = useState<DragGhost | null>(null);
  const ghostRef = useRef<HTMLDivElement>(null);
  const onDropRef = useRef(onDrop);
  const onLiftRef = useRef(onLift);
  const justDragged = useRef(false);
  const cleanup = useRef<(() => void) | null>(null);

  useEffect(() => {
    onDropRef.current = onDrop;
    onLiftRef.current = onLift;
  }, [onDrop, onLift]);

  // Rời màn giữa lúc kéo: gỡ listener.
  useEffect(() => () => cleanup.current?.(), []);

  const start = useCallback((piece: PieceId, e: ReactPointerEvent) => {
    if (e.button !== 0 || !e.isPrimary) return;
    cleanup.current?.();
    const { pointerId, clientX: sx, clientY: sy } = e;
    let active = false;
    // Bản đồ đang phóng: kéo quân sát mép khung thì khung tự cuộn theo (vòng rAF tới khi thả).
    let point = { x: sx, y: sy };
    let frame = 0;
    const autoScroll = () => {
      const vp = document.querySelector<HTMLElement>('[data-board-viewport][data-zoomed="true"]');
      if (vp) {
        const r = vp.getBoundingClientRect();
        const inside =
          point.x >= r.left && point.x <= r.right && point.y >= r.top && point.y <= r.bottom;
        const speed = (d: number) => (d < EDGE ? Math.ceil(((EDGE - d) / EDGE) * 12) : 0);
        if (inside) {
          vp.scrollBy(
            speed(r.right - point.x) - speed(point.x - r.left),
            speed(r.bottom - point.y) - speed(point.y - r.top),
          );
        }
      }
      frame = requestAnimationFrame(autoScroll);
    };

    const move = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return;
      if (!active) {
        if (Math.hypot(ev.clientX - sx, ev.clientY - sy) < DRAG_THRESHOLD) return;
        active = true;
        setGhost({ piece, x: ev.clientX, y: ev.clientY });
        onLiftRef.current?.(piece);
        point = { x: ev.clientX, y: ev.clientY };
        frame = requestAnimationFrame(autoScroll);
        return;
      }
      ev.preventDefault();
      const el = ghostRef.current;
      if (el) el.style.translate = `${ev.clientX}px ${ev.clientY}px`;
      point = { x: ev.clientX, y: ev.clientY };
    };
    const end = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return;
      remove();
      if (!active) return;
      setGhost(null);
      justDragged.current = true;
      window.setTimeout(() => {
        justDragged.current = false;
      }, 0);
      if (ev.type === "pointerup") onDropRef.current(piece, cellUnder(ev.clientX, ev.clientY));
    };
    const remove = () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", end);
      window.removeEventListener("pointercancel", end);
      cleanup.current = null;
    };
    window.addEventListener("pointermove", move, { passive: false });
    window.addEventListener("pointerup", end);
    window.addEventListener("pointercancel", end);
    cleanup.current = remove;
  }, []);

  const consumeClick = useCallback(() => justDragged.current, []);

  return { ghost, ghostRef, start, consumeClick };
}
