import { playSfx } from "@/features/sfx";

/**
 * Tiếng hiệu ứng của Sudoku (CR-030), dùng các tiếng tổng hợp sẵn có của Brain Rizz như Phá Án
 * (`features/sfx`, không tải file; tự im khi người chơi tắt âm thanh hiệu ứng). Ô bảng và phím số
 * gắn `data-sfx="none"` rồi gọi tiếng riêng ở đây để khỏi kêu hai lần.
 */
export const sudokuSfx = {
  /** Chọn ô: "tách" rất nhẹ. */
  select: () => playSfx("tick", { volume: 0.35 }),
  /** Điền số (đúng hay sai đều chưa lộ): phấn gõ bảng. */
  fill: () => playSfx("drum-high", { volume: 0.5 }),
  /** Số sai. */
  wrong: () => playSfx("wrong", { volume: 0.8 }),
  /** Bạn cùng phòng điền sai (nhỏ hơn). */
  peerWrong: () => playSfx("wrong", { volume: 0.4 }),
  /** Bút chì ghi chú. */
  note: () => playSfx("tick", { volume: 0.6 }),
  /** Xoá / hoàn tác. */
  erase: () => playSfx("back", { volume: 0.7 }),
  /** Gợi ý hiện ra. */
  hint: () => playSfx("reveal"),
  /** Đủ chín ô của một chữ số. */
  digitDone: () => playSfx("correct", { volume: 0.7 }),
  /** Không làm được (ô cho sẵn / đã đúng). */
  blocked: () => playSfx("error", { volume: 0.4 }),
  /** Giải xong. */
  solved: () => playSfx("fanfare"),
};
