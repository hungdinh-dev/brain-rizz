import { CURSOR_MAX_PER_SECOND } from "@brain-rizz/arcade";

/**
 * Giới hạn tin con trỏ mỗi người (ADR 0020): trong MỌI khoảng `windowMs` liên tiếp nhận tối đa
 * `max` tin (cửa sổ trượt, nhớ giờ của `max` tin gần nhất), dư thì bỏ. Chặt hơn token bucket (không
 * cho dồn gấp đôi ở mép cửa sổ). Tin bị bỏ không tính lượt.
 */
export class CursorLimiter {
  private stamps = new Map<string, number[]>();

  constructor(
    private readonly max = CURSOR_MAX_PER_SECOND,
    private readonly windowMs = 1_000,
  ) {}

  /** `true` nếu người `id` được gửi lúc `nowMs` (và tính một lượt). */
  consume(id: string, nowMs: number): boolean {
    let stamps = this.stamps.get(id);
    if (!stamps) {
      stamps = [];
      this.stamps.set(id, stamps);
    }
    while (stamps.length > 0 && nowMs - (stamps[0] as number) >= this.windowMs) stamps.shift();
    if (stamps.length >= this.max) return false;
    stamps.push(nowMs);
    return true;
  }

  /** Người đã rời phòng: bỏ trạng thái. */
  forget(id: string) {
    this.stamps.delete(id);
  }
}
