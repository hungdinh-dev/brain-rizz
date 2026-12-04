import { useSyncExternalStore } from "react";

/*
 * Ô / đối tượng NGƯỜI KHÁC trong phòng đang chọn (tin `focus`, ADR 0021 mục 3). Như `cursor-bus`,
 * KHÔNG nằm trong state đồng bộ của phòng: lớp kết nối ghi vào đây, giao diện đọc bằng
 * `useArcadeFocus()`. Mã `target` do game đặt (vd. Sudoku `"c40"` = ô 40) và game tự kiểm ý nghĩa.
 *
 * Xoá theo người khi nhận `target: null` (họ bỏ chọn / rớt mạng / rời phòng) hoặc khi họ rời
 * `players`; xoá hết khi mình rớt mạng, rời hoặc đổi phòng (server gửi lại toàn bộ lúc vào / nối lại).
 */

/** sessionId → mã đang chọn. Không có khoá = người đó không chọn gì. */
export type ArcadeFocusMap = Readonly<Record<string, string>>;

const EMPTY: ArcadeFocusMap = Object.freeze({});

/** Bản chụp hiện tại: object MỚI mỗi lần đổi, giữ nguyên tham chiếu khi không đổi. */
let current: ArcadeFocusMap = EMPTY;
const listeners = new Set<() => void>();

function publish(next: ArcadeFocusMap) {
  current = Object.keys(next).length === 0 ? EMPTY : Object.freeze(next);
  for (const listener of [...listeners]) listener();
}

export const focusBus = {
  /** Tin `focus` của người `id`; `null` = bỏ chọn. Không đổi thì không báo. */
  set(id: string, target: string | null) {
    if (target === null) {
      focusBus.remove(id);
      return;
    }
    if (current[id] === target) return;
    publish({ ...current, [id]: target });
  },
  /** Bỏ ô đang chọn của `id` (nếu có). */
  remove(id: string) {
    if (!(id in current)) return;
    publish(Object.fromEntries(Object.entries(current).filter(([key]) => key !== id)));
  },
  /** Chỉ giữ người còn trong `ids` (vd. khoá của `players`), bỏ người đã rời phòng. */
  retain(ids: Iterable<string>) {
    const keep = new Set(ids);
    const entries = Object.entries(current);
    const kept = entries.filter(([id]) => keep.has(id));
    if (kept.length !== entries.length) publish(Object.fromEntries(kept));
  },
  /** Mình rớt mạng / rời / đổi phòng: bỏ hết. */
  clear() {
    if (current !== EMPTY) publish({});
  },
  get(id: string): string | undefined {
    return current[id];
  },
  /** Bản chụp hiện tại (dùng cho `useSyncExternalStore`). */
  snapshot(): ArcadeFocusMap {
    return current;
  },
  /** Nghe mọi thay đổi; trả hàm huỷ. */
  subscribe(listener: () => void): () => void {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },
};

/**
 * Ô người khác đang chọn: `{ [sessionId]: target }` (không có mình). Render lại khi có người đổi ô.
 * Ghép với `useArcadeRoom((s) => s.players)` để lấy màu (`color`) / tên của từng người.
 *
 * @example
 * const focus = useArcadeFocus();
 * const players = useArcadeRoom((s) => s.players);
 * const others = Object.entries(focus).filter(([, target]) => target === `c${index}`);
 */
export function useArcadeFocus(): ArcadeFocusMap {
  return useSyncExternalStore(focusBus.subscribe, focusBus.snapshot, focusBus.snapshot);
}
