import { MAX_ACCESS_TOKEN_LENGTH, MAX_NAME_LENGTH } from "@brain-rizz/shared";
import { describe, expect, it } from "vitest";
import {
  ArcadeActionSchema,
  ArcadeClientMessage,
  ArcadeCursorHideSchema,
  ArcadeCursorSchema,
  ArcadeFocusSchema,
  ArcadeJoinOptionsSchema,
  ArcadePingSchema,
  ArcadeServerMessage,
  ArcadeStartSchema,
  CURSOR_COORD_LIMIT,
  parseSnapshot,
} from "./protocol";

describe("giao thức phòng Arcade", () => {
  it("tuỳ chọn vào phòng: mặc định nhân vật khoi, token sai kiểu thì bỏ, tên/gameId kiểm chặt", () => {
    expect(ArcadeJoinOptionsSchema.parse({ gameId: "chalk-detective", name: "  An " })).toEqual({
      gameId: "chalk-detective",
      name: "An",
      character: "khoi",
    });
    const full = ArcadeJoinOptionsSchema.parse({
      gameId: "chalk-detective",
      params: { caseId: "case-01" },
      name: "Bình",
      character: "mochi",
      accessToken: 42,
    });
    expect(full.params).toEqual({ caseId: "case-01" });
    expect(full.accessToken).toBeUndefined();
    expect(
      ArcadeJoinOptionsSchema.parse({
        gameId: "x",
        name: "A",
        accessToken: "t".repeat(MAX_ACCESS_TOKEN_LENGTH + 1),
      }).accessToken,
    ).toBeUndefined();

    for (const bad of [
      {},
      { name: "An" },
      { gameId: "chalk-detective" },
      { gameId: "chalk-detective", name: "   " },
      { gameId: "chalk-detective", name: "x".repeat(MAX_NAME_LENGTH + 1) },
      { gameId: "Chalk Detective", name: "An" },
      { gameId: "a".repeat(41), name: "An" },
      { gameId: "chalk-detective", name: "An", character: "rong" },
    ]) {
      expect(ArcadeJoinOptionsSchema.safeParse(bad).success, JSON.stringify(bad)).toBe(false);
    }
  });

  it("con trỏ: số hữu hạn trong ±64, surface ngắn chữ thường", () => {
    const L = CURSOR_COORD_LIMIT;
    expect(ArcadeCursorSchema.parse({ x: -L, y: L, surface: "board" })).toEqual({
      x: -L,
      y: L,
      surface: "board",
    });
    expect(ArcadeCursorSchema.parse({ x: 3.25, y: 0.5, surface: "tray", extra: 1 })).toEqual({
      x: 3.25,
      y: 0.5,
      surface: "tray",
    });
    for (const bad of [
      { x: L + 0.01, y: 0, surface: "board" },
      { x: 0, y: -L - 1, surface: "board" },
      { x: Number.NaN, y: 0, surface: "board" },
      { x: Number.POSITIVE_INFINITY, y: 0, surface: "board" },
      { x: "1", y: 0, surface: "board" },
      { x: 0, y: 0 },
      { x: 0, y: 0, surface: "" },
      { x: 0, y: 0, surface: "Board" },
      { x: 0, y: 0, surface: "a".repeat(17) },
      null,
    ]) {
      expect(ArcadeCursorSchema.safeParse(bad).success, String(JSON.stringify(bad))).toBe(false);
    }
    expect(ArcadeCursorHideSchema.parse(undefined)).toEqual({});
    expect(ArcadeCursorHideSchema.parse(null)).toEqual({});
  });

  it("start / action: bọc payload của game, phải là object", () => {
    expect(ArcadeStartSchema.parse({ params: { caseId: "case-02" } }).params).toEqual({
      caseId: "case-02",
    });
    expect(ArcadeActionSchema.parse({ action: { type: "reset" } }).action).toEqual({
      type: "reset",
    });
    for (const bad of [null, "start", 1, []]) {
      expect(ArcadeStartSchema.safeParse(bad).success).toBe(false);
      expect(ArcadeActionSchema.safeParse(bad).success).toBe(false);
    }
  });

  it("ping: chỉ nhận clientTime là số hữu hạn (đo lệch giờ, chung schema với phòng party)", () => {
    expect(ArcadePingSchema.parse({ clientTime: 1_700_000_000_000, extra: 1 })).toEqual({
      clientTime: 1_700_000_000_000,
    });
    for (const bad of [
      null,
      {},
      { clientTime: "1" },
      { clientTime: Number.NaN },
      { clientTime: Number.POSITIVE_INFINITY },
    ]) {
      expect(ArcadePingSchema.safeParse(bad).success).toBe(false);
    }
  });

  it("focus: mã 1–24 ký tự a-z/0-9/gạch ngang hoặc null (bỏ chọn); trường lạ bị bỏ", () => {
    expect(ArcadeFocusSchema.parse({ target: "c40" })).toEqual({ target: "c40" });
    expect(ArcadeFocusSchema.parse({ target: null, id: "gia-mao" })).toEqual({ target: null });
    expect(ArcadeFocusSchema.parse({ target: "a".repeat(24) }).target).toHaveLength(24);
    expect(ArcadeFocusSchema.parse({ target: "piece-bo-2" }).target).toBe("piece-bo-2");
    for (const bad of [
      null,
      undefined,
      {},
      { target: "" },
      { target: "a".repeat(25) },
      { target: "C40" },
      { target: "c 40" },
      { target: "ô-40" },
      { target: "c40\n" },
      { target: 40 },
      { target: ["c40"] },
      "c40",
    ]) {
      expect(ArcadeFocusSchema.safeParse(bad).success, String(JSON.stringify(bad))).toBe(false);
    }
    expect(ArcadeClientMessage.Focus).toBe("focus");
    expect(ArcadeServerMessage.Focus).toBe("focus");
  });

  it("parseSnapshot: chuỗi rỗng (chưa mở ván) → null", () => {
    expect(parseSnapshot("")).toBeNull();
    expect(parseSnapshot<{ a: number }>('{"a":1}')).toEqual({ a: 1 });
  });
});
