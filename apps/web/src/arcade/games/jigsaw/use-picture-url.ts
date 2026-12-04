import type { JigsawPicture } from "@brain-rizz/arcade";
import { type RefObject, useEffect, useState } from "react";
import { loadPictureUrl, pictureUrlNow } from "./pictures";

/** URL đã tải gắn với tranh của nó (đổi tranh thì URL cũ không còn đúng). */
export interface PictureUrlState {
  id: JigsawPicture;
  url: string | null;
}

/**
 * URL hiện cho tranh `id`: URL đã tải chỉ dùng khi đúng tranh đó; đổi tranh thì lấy URL tranh mới
 * nếu đã có sẵn (`now`), chưa có thì `null` (khung xương) chứ không giữ ảnh tranh trước.
 */
export function resolvePictureUrl(
  state: PictureUrlState,
  id: JigsawPicture,
  now: (id: JigsawPicture) => string | null = pictureUrlNow,
): string | null {
  return (state.id === id ? state.url : null) ?? now(id);
}

/** Khung cuộn của trang Arcade (`.chalkboard` trong `ArcadeShell`): gốc cho IntersectionObserver. */
export function scrollRootOf(el: Element): Element | null {
  return el.closest(".chalkboard");
}

/** Tải thêm ảnh khi thẻ còn cách mép khung cuộn ngần này. */
const LAZY_MARGIN = "240px";

/**
 * Blob URL của tranh `id` khi `enabled` (tranh mẫu, màn thắng, ảnh thu nhỏ); tải chunk tranh nếu chưa
 * có. Có `lazy` (phần tử ảnh) thì chỉ tải khi phần tử sắp hiện trong khung cuộn của trang.
 */
export function usePictureUrl(
  id: JigsawPicture,
  enabled = true,
  lazy?: RefObject<Element | null>,
): string | null {
  const [state, setState] = useState<PictureUrlState>(() => ({ id, url: pictureUrlNow(id) }));
  const url = resolvePictureUrl(state, id);
  useEffect(() => {
    if (!enabled || url) return;
    let alive = true;
    const load = () =>
      loadPictureUrl(id).then(
        (u) => alive && setState({ id, url: u }),
        () => {},
      );
    const el = lazy?.current;
    if (!el || typeof IntersectionObserver === "undefined") {
      void load();
      return () => {
        alive = false;
      };
    }
    // Trang cuộn trong khung `.chalkboard` chứ không phải cửa sổ: lấy khung đó làm gốc để
    // `rootMargin` có tác dụng (tải trước khi thẻ cuộn tới).
    const io = new IntersectionObserver(
      (entries) => {
        if (!entries.some((e) => e.isIntersecting)) return;
        io.disconnect();
        void load();
      },
      { root: scrollRootOf(el), rootMargin: LAZY_MARGIN },
    );
    io.observe(el);
    return () => {
      alive = false;
      io.disconnect();
    };
  }, [id, enabled, url, lazy]);
  return url;
}
