import { useEffect, useLayoutEffect, useRef, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { useReducedMotion } from "@/features/motion";
import { avatarColor } from "@/lib/avatar";
import { approach, CURSOR_STALE_MS, cursorBus } from "./cursor-bus";

/** Điểm trên màn hình (px, cùng hệ với `clientX` / `clientY`). */
export interface CursorPoint {
  x: number;
  y: number;
}

interface CursorPlayer {
  name: string;
  /** Chỉ số màu (`AVATAR_COLORS`), cũng là màu viền avatar trong khung phòng. */
  color: number;
  connected: boolean;
}

interface CursorLayerProps {
  /** Người trong phòng (sessionId → tên, màu). Con trỏ của người không còn trong phòng không vẽ. */
  players: Readonly<Record<string, CursorPlayer>>;
  /** sessionId của mình (không vẽ con trỏ của chính mình). */
  self: string | null;
  /**
   * Toạ độ mặt chơi → điểm trên màn hình của MÁY NÀY (mỗi máy bố cục khác nhau), `null` = không
   * vẽ (vd. khu thẻ đang bị khung buộc tội che). Gọi mỗi frame, nên chỉ đọc vị trí phần tử.
   */
  resolve(surface: string, x: number, y: number): CursorPoint | null;
}

/**
 * Hằng thời gian nội suy (ms): con trỏ đi được ~95% quãng đường sau 3τ ≈ 0,2 s — đủ mượt giữa hai
 * tin (≤ 20 tin/giây) mà không trễ nhiều. Giảm chuyển động thì nhảy thẳng tới vị trí mới.
 */
const TAU_MS = 70;
/** Chỗ cần bên phải / bên dưới mũi tên cho nhãn tên (px); ít hơn thì nhãn lật sang trái / lên trên. */
const LABEL_ROOM_X = 150;
const LABEL_ROOM_Y = 48;

/**
 * Con trỏ trực tiếp của người cùng phòng kiểu Figma (ADR 0020 mục 2, CR-029): mũi tên màu của
 * người chơi + nhãn tên cùng màu, phủ lên vùng chơi. Vẽ bằng DOM + SVG + `transform` (không canvas,
 * bất biến 4), `pointer-events: none` nên không chặn thao tác.
 *
 * Hiệu năng: vị trí không qua React state. Mỗi frame đọc vị trí mới nhất trong `cursorBus`, quy đổi
 * sang màn hình qua `resolve` rồi nội suy và ghi thẳng `style.transform`. React chỉ render lại khi
 * có người hiện / ẩn con trỏ. Vòng frame chỉ chạy khi có con trỏ còn "tươi" (< 5 s), nghỉ thì tự
 * thức dậy khi có tin mới; quá 5 s không cập nhật thì con trỏ mờ dần.
 */
export function CursorLayer({ players, self, resolve }: CursorLayerProps) {
  const ids = useSyncExternalStore(cursorBus.subscribe, cursorBus.ids, cursorBus.ids);
  const reduced = useReducedMotion();
  const resolveRef = useRef(resolve);
  const reducedRef = useRef(reduced);
  const nodes = useRef(new Map<string, HTMLDivElement>());

  useLayoutEffect(() => {
    resolveRef.current = resolve;
    reducedRef.current = reduced;
  });

  const shown = ids.filter((id) => id !== self && players[id]?.connected);
  const key = shown.join("|");

  useEffect(() => {
    if (!key) return;
    const pos = new Map<string, { x: number; y: number; on: boolean }>();
    let frame = 0;
    let last = 0;

    const tick = (t: number) => {
      const dt = last ? Math.min(100, t - last) : 16;
      last = t;
      let active = false;
      for (const [id, el] of nodes.current) {
        const c = cursorBus.get(id);
        // Giờ frame (rAF) và `at` (performance.now) cùng một trục thời gian.
        const target =
          c !== undefined && t - c.at < CURSOR_STALE_MS
            ? resolveRef.current(c.surface, c.x, c.y)
            : null;
        let p = pos.get(id);
        if (!target) {
          if (p?.on) {
            p.on = false;
            el.dataset.on = "false";
          }
          continue;
        }
        active = true;
        if (!p?.on) {
          // Mới hiện (hoặc hiện lại sau khi ẩn): đặt thẳng vào chỗ, không bay từ chỗ cũ.
          p = { x: target.x, y: target.y, on: true };
          pos.set(id, p);
          el.dataset.on = "true";
        } else {
          const tau = reducedRef.current ? 0 : TAU_MS;
          p.x = approach(p.x, target.x, dt, tau);
          p.y = approach(p.y, target.y, dt, tau);
        }
        el.style.transform = `translate3d(${p.x}px, ${p.y}px, 0)`;
        // Sát mép phải / mép dưới: nhãn tên lật sang trái / lên trên mũi tên để không bị cắt.
        const flipX = String(p.x > window.innerWidth - LABEL_ROOM_X);
        const flipY = String(p.y > window.innerHeight - LABEL_ROOM_Y);
        if (el.dataset.flipX !== flipX) el.dataset.flipX = flipX;
        if (el.dataset.flipY !== flipY) el.dataset.flipY = flipY;
      }
      if (active) {
        frame = requestAnimationFrame(tick);
      } else {
        frame = 0;
        last = 0;
      }
    };
    const wake = () => {
      if (!frame) frame = requestAnimationFrame(tick);
    };
    const off = cursorBus.onActivity(wake);
    wake();
    return () => {
      off();
      cancelAnimationFrame(frame);
    };
  }, [key]);

  if (shown.length === 0 || typeof document === "undefined") return null;
  // Gắn vào body: vùng chơi có `container-type: size` (tạo khối chứa cho phần tử `fixed` bên trong).
  return createPortal(
    <div aria-hidden className="pointer-events-none fixed inset-0 z-40 overflow-hidden">
      {shown.map((id) => {
        const p = players[id];
        if (!p) return null;
        const color = avatarColor(p.color);
        return (
          <div
            key={id}
            ref={(el) => {
              if (!el) return;
              nodes.current.set(id, el);
              return () => {
                nodes.current.delete(id);
              };
            }}
            data-on="false"
            className="group absolute top-0 left-0 opacity-0 transition-opacity duration-200 will-change-transform data-[on=true]:opacity-100"
            style={{ transform: "translate3d(-200px, -200px, 0)" }}
          >
            {/* Mũi tên: đầu nhọn đúng gốc toạ độ của phần tử */}
            <svg
              aria-hidden
              viewBox="0 0 24 26"
              className="absolute -top-px -left-px size-6 drop-shadow-[0_2px_0_var(--color-ink)]"
            >
              <path
                d="M2 2 L2 20.5 L7.2 15.8 L10.6 23.4 L14.2 21.8 L10.9 14.4 L18 14.4 Z"
                // Màu người chơi tính lúc chạy (do server cấp ghế)
                fill={color}
                className="stroke-ink"
                strokeWidth={2.2}
                strokeLinejoin="round"
              />
            </svg>
            {/* Đệm trên dày hơn đệm dưới: dấu chồng trên chữ hoa (Ổ, Ữ…) không bị `truncate` cắt. */}
            <span
              className="absolute top-5 left-4 max-w-36 truncate group-data-[flip-x=true]:right-1 group-data-[flip-x=true]:left-auto group-data-[flip-y=true]:top-auto group-data-[flip-y=true]:bottom-1 rounded-full border-2 border-ink px-2 pt-1 pb-px font-display text-[13px] leading-4 font-extrabold whitespace-nowrap text-ink shadow-[0_2px_0_var(--color-ink)]"
              style={{ background: color }}
            >
              {p.name}
            </span>
          </div>
        );
      })}
    </div>,
    document.body,
  );
}
