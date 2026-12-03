import { playSfx } from "@/features/sfx";

/**
 * Tiếng hiệu ứng của Phá Án (CR-029), dùng các tiếng tổng hợp sẵn có của Brain Rizz
 * (`features/sfx`, không tải file). `playSfx` tự im khi người chơi đã tắt âm thanh hiệu ứng hoặc
 * trình duyệt chưa mở khoá âm thanh. Nút thường (hoàn tác, xoá hết…) kêu qua `data-sfx` của
 * `useSfxEffects`; các nút dưới đây gắn `data-sfx="none"` rồi gọi tiếng riêng để khỏi kêu hai lần.
 */
export const detectiveSfx = {
  /** Nhấc quân (chạm thẻ / quân trên bản đồ, bắt đầu kéo): blip cao ngắn. */
  pick: () => playSfx("tick", { volume: 0.8 }),
  /** Bỏ cầm quân (chạm lại thẻ đang cầm). */
  drop: () => playSfx("click", { volume: 0.6 }),
  /** Đặt quân xuống ô: "tùng" trầm như đặt quân cờ. */
  place: () => playSfx("drum-low", { volume: 0.55 }),
  /** Cất quân khỏi bản đồ. */
  remove: () => playSfx("back"),
  /** Gạch ✗ / bỏ gạch một ô: "tách" như phấn gõ bảng. */
  mark: () => playSfx("drum-high", { volume: 0.45 }),
  /** Hoàn tác / làm lại bằng phím tắt (nút trên thanh công cụ đã kêu qua `data-sfx`). */
  undo: () => playSfx("back"),
  redo: () => playSfx("click"),
  /** Gợi ý hiện ra. */
  hint: () => playSfx("reveal"),
  /** Xếp đúng hết, sang bước "Ai là thủ phạm?". */
  allPlaced: () => playSfx("correct"),
  /** Buộc tội sai. */
  wrong: () => playSfx("wrong"),
  /** Phá án thành công: khúc kèn mừng. */
  solved: () => playSfx("fanfare"),
};
