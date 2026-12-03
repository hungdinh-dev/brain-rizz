import { isValidRoomCode, normalizeRoomCode } from "@brain-rizz/shared";

/*
 * Link mời phòng chơi chung Arcade: `/arcade/<gameId>/?room=<MÃ>` (ADR 0020 mục 2). Hàm thuần, có test.
 */

/** Tham số đường dẫn mang mã phòng. */
export const ROOM_PARAM = "room";

/** Mã phòng trong `location.search` (đã chuẩn hoá), hoặc `null` khi không có / sai dạng. */
export function readInviteCode(search: string): string | null {
  const raw = new URLSearchParams(search).get(ROOM_PARAM);
  if (raw === null) return null;
  const code = normalizeRoomCode(raw);
  return isValidRoomCode(code) ? code : null;
}

/** Link mời đầy đủ: `origin` + đường dẫn trang game + `?room=MÃ`. */
export function inviteUrl(origin: string, pathname: string, code: string): string {
  return `${origin}${pathname}?${ROOM_PARAM}=${encodeURIComponent(code)}`;
}

/**
 * URL hiện tại (đường dẫn + query + hash) sau khi đặt (hoặc bỏ, khi `code` là `null`) tham số
 * `room`, giữ nguyên các tham số khác. Dùng với `history.replaceState`.
 */
export function withRoomParam(href: string, code: string | null): string {
  const url = new URL(href);
  if (code) url.searchParams.set(ROOM_PARAM, code);
  else url.searchParams.delete(ROOM_PARAM);
  return `${url.pathname}${url.search}${url.hash}`;
}
