import { STORAGE_KEYS, safeSession } from "@/lib/storage";

/** Giữ tối đa ngần này khoá gần nhất (một tab chơi vài chục ván là cùng). */
const MAX_KEYS = 50;

/** Bản trong bộ nhớ: sessionStorage bị chặn (chế độ riêng tư) vẫn không tính trùng khi trang còn mở. */
const memory = new Set<string>();

function read(): string[] {
  try {
    const raw = JSON.parse(safeSession.get(STORAGE_KEYS.arcadeCountedPlays) ?? "[]") as unknown;
    return Array.isArray(raw) ? raw.filter((k): k is string => typeof k === "string") : [];
  } catch {
    return [];
  }
}

/**
 * Đánh dấu ván `key` đã tính một lần chơi trên tài khoản (`arcade_record_play`). Trả `true` nếu là
 * lần đầu trong tab này → nơi gọi mới ghi. Lưu ở sessionStorage nên tải lại trang (F5) rồi tự nối
 * lại cùng phòng chơi chung không bị tính thêm; tab mới thì tính như ván mới của người mới.
 */
export function claimArcadePlay(key: string): boolean {
  if (memory.has(key)) return false;
  memory.add(key);
  const keys = read();
  if (keys.includes(key)) return false;
  keys.push(key);
  safeSession.set(STORAGE_KEYS.arcadeCountedPlays, JSON.stringify(keys.slice(-MAX_KEYS)));
  return true;
}

/** Chỉ cho test: quên các khoá đã đánh dấu trong bộ nhớ (giả lập tải lại trang). */
export function resetClaimedArcadePlays() {
  memory.clear();
}
