import { describe, expect, it } from "vitest";
import { inviteUrl, readInviteCode, withRoomParam } from "./invite";

describe("link mời phòng Arcade", () => {
  it("đọc mã phòng từ query, chuẩn hoá chữ thường / ký tự thừa", () => {
    expect(readInviteCode("?room=ABCD")).toBe("ABCD");
    expect(readInviteCode("?room=ab-cd")).toBe("ABCD");
    expect(readInviteCode("?x=1&room=k7m2")).toBe("K7M2");
  });

  it("mã sai dạng hoặc không có → null", () => {
    expect(readInviteCode("")).toBeNull();
    expect(readInviteCode("?room=")).toBeNull();
    expect(readInviteCode("?room=AB")).toBeNull();
    // Chữ O, I, số 0, 1 không có trong bảng chữ mã phòng.
    expect(readInviteCode("?room=OI01")).toBeNull();
  });

  it("dựng link mời đầy đủ", () => {
    expect(inviteUrl("https://brain.test", "/arcade/chalk-detective/", "K7M2")).toBe(
      "https://brain.test/arcade/chalk-detective/?room=K7M2",
    );
  });

  it("đặt / bỏ tham số room, giữ tham số khác và hash", () => {
    const href = "https://brain.test/arcade/chalk-detective/?lang=en#top";
    expect(withRoomParam(href, "K7M2")).toBe("/arcade/chalk-detective/?lang=en&room=K7M2#top");
    expect(withRoomParam("https://brain.test/a/?room=K7M2&lang=en", null)).toBe("/a/?lang=en");
    expect(withRoomParam("https://brain.test/a/?room=K7M2", null)).toBe("/a/");
    // Đổi mã: thay mã cũ, không thêm tham số thứ hai.
    expect(withRoomParam("https://brain.test/a/?room=ABCD", "K7M2")).toBe("/a/?room=K7M2");
  });
});
