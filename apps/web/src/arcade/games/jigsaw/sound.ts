import { playSfx } from "@/features/sfx";

/**
 * Tiếng hiệu ứng Ghép Tranh (CR-031), dùng các tiếng tổng hợp sẵn có của Brain Rizz như Sudoku
 * (`features/sfx`, không tải file; tự im khi người chơi tắt âm thanh hiệu ứng).
 */
export const jigsawSfx = {
  /** Nhấc mảnh / nhóm. */
  lift: () => playSfx("tick", { volume: 0.3 }),
  /** Thả xuống bàn (không hít). */
  drop: () => playSfx("tick", { volume: 0.45 }),
  /** Dính vào mảnh kề: "tách". */
  snap: () => playSfx("drum-high", { volume: 0.55 }),
  /** Vào bảng, khoá: "cạch". */
  place: () => playSfx("drum-low", { volume: 0.75 }),
  /** Bạn cùng phòng ghép (nhỏ hơn). */
  peerPlace: () => playSfx("drum-low", { volume: 0.4 }),
  rotate: () => playSfx("tick", { volume: 0.5 }),
  /** Chạm nhóm bạn đang cầm. */
  blocked: () => playSfx("error", { volume: 0.4 }),
  reset: () => playSfx("back", { volume: 0.7 }),
  solved: () => playSfx("fanfare"),
};
