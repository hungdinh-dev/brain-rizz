/**
 * Đồng hồ bấm giờ của một ván: cộng dồn thời gian chạy, dừng được (ẩn tab, phá án xong).
 * Không phải state React: component đồng hồ tự đọc `elapsed()` mỗi giây.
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

  get running() {
    return this.since !== null;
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
