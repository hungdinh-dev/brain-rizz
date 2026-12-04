/**
 * Đồng hồ bấm giờ của một ván một mình: cộng dồn thời gian chạy, dừng được (ẩn tab, giải xong).
 * Không phải state React: đồng hồ trên màn tự đọc `elapsed()` mỗi nửa giây. (Cùng cách với Phá Án;
 * mỗi game giữ bản riêng để không phụ thuộc nhau.)
 */
export class Stopwatch {
  private base: number;
  private since: number | null = null;

  constructor(
    initial = 0,
    private readonly now: () => number = () => performance.now(),
  ) {
    this.base = initial;
  }

  start() {
    if (this.since === null) this.since = this.now();
  }

  pause() {
    if (this.since === null) return;
    this.base += this.now() - this.since;
    this.since = null;
  }

  elapsed(): number {
    return this.base + (this.since === null ? 0 : this.now() - this.since);
  }
}
