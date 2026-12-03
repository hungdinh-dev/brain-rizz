/*
 * Con trỏ của người cùng phòng (ADR 0020 mục 2): vị trí mới nhất theo toạ độ mặt chơi, KHÔNG nằm
 * trong React state — tin `cursor` tới ~20 lần/giây mỗi người, nên chỉ ghi vào Map; lớp vẽ
 * (`CursorLayer`) tự đọc mỗi frame. React chỉ render lại khi có người hiện / ẩn con trỏ.
 */

export interface RemoteCursor {
  x: number;
  y: number;
  surface: string;
  /** `performance.now()` lúc nhận tin gần nhất (ẩn con trỏ sau `CURSOR_STALE_MS` không cập nhật). */
  at: number;
}

/** Không nhận tin mới quá ngần này (ms) thì con trỏ mờ dần rồi ẩn. */
export const CURSOR_STALE_MS = 5_000;

const cursors = new Map<string, RemoteCursor>();
const listeners = new Set<() => void>();
/** Nghe MỌI tin vị trí (lớp vẽ dùng để chạy lại vòng frame khi đang nghỉ). */
const activity = new Set<() => void>();
/** Danh sách id đang có (mảng mới mỗi lần đổi, cho `useSyncExternalStore`). */
let ids: readonly string[] = [];

function changed() {
  ids = [...cursors.keys()];
  for (const listener of [...listeners]) listener();
}

const now = () => (typeof performance === "undefined" ? Date.now() : performance.now());

export const cursorBus = {
  /** Tin `cursor` của người `id`. */
  update(id: string, x: number, y: number, surface: string, at = now()) {
    const fresh = !cursors.has(id);
    cursors.set(id, { x, y, surface, at });
    if (fresh) changed();
    for (const listener of [...activity]) listener();
  },
  /** Tin `cursor-hide` (họ rời mặt chơi, ẩn tab, rớt mạng, rời phòng). */
  hide(id: string) {
    if (cursors.delete(id)) changed();
  },
  /** Rời phòng / rớt mạng: bỏ hết (vào lại thì người khác gửi tiếp vị trí mới). */
  clear() {
    if (cursors.size === 0) return;
    cursors.clear();
    changed();
  },
  get(id: string): RemoteCursor | undefined {
    return cursors.get(id);
  },
  /** Đăng ký nghe danh sách id đổi; trả hàm huỷ. */
  subscribe(listener: () => void): () => void {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },
  ids(): readonly string[] {
    return ids;
  },
  /** Nghe mọi lần có vị trí mới (không render React); trả hàm huỷ. */
  onActivity(listener: () => void): () => void {
    activity.add(listener);
    return () => {
      activity.delete(listener);
    };
  },
};

/**
 * Bước nội suy mượt về đích (hàm thuần, có test): hệ số theo thời gian thực giữa hai frame nên
 * máy 60 Hz hay 120 Hz đi cùng tốc độ. `tau` (ms) càng nhỏ càng bám sát; ≤ 0 = nhảy thẳng tới đích.
 */
export function approach(current: number, target: number, dtMs: number, tau: number): number {
  if (tau <= 0 || dtMs <= 0) return tau <= 0 ? target : current;
  const k = 1 - Math.exp(-dtMs / tau);
  const next = current + (target - current) * k;
  return Math.abs(target - next) < 0.05 ? target : next;
}
