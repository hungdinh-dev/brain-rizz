import { describe, expect, it } from "vitest";
import { Stopwatch } from "./stopwatch";

/** Đồng hồ giả: tự đặt "bây giờ" để test không phụ thuộc thời gian thật. */
function fakeClock(start = 1000) {
  let now = start;
  return { now: () => now, advance: (ms: number) => (now += ms) };
}

describe("Stopwatch", () => {
  it("cộng dồn từ thời gian đã lưu, chỉ chạy khi start", () => {
    const clock = fakeClock();
    const watch = new Stopwatch(5000, clock.now);
    expect(watch.running).toBe(false);
    clock.advance(1000);
    expect(watch.elapsed()).toBe(5000);
    watch.start();
    clock.advance(2500);
    expect(watch.running).toBe(true);
    expect(watch.elapsed()).toBe(7500);
  });

  it("pause giữ thời gian, start lại thì chạy tiếp; gọi lặp không cộng sai", () => {
    const clock = fakeClock();
    const watch = new Stopwatch(0, clock.now);
    watch.start();
    clock.advance(1000);
    watch.start(); // gọi lặp (vd. StrictMode chạy effect hai lần) không đặt lại mốc
    clock.advance(1000);
    watch.pause();
    watch.pause();
    expect(watch.elapsed()).toBe(2000);
    clock.advance(10_000); // ẩn tab: không tính
    expect(watch.elapsed()).toBe(2000);
    watch.start();
    clock.advance(500);
    expect(watch.elapsed()).toBe(2500);
  });
});
