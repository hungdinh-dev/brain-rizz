import { jigsawFocusTarget } from "@brain-rizz/arcade";
import { describe, expect, it } from "vitest";
import {
  anchorPose,
  heldGroups,
  isPeerGroupValid,
  LINGER_MS,
  liveHolds,
  poseFromCursor,
  updateHolds,
} from "./peer-holds";
import { act, fresh, placeHome, T0, withPair } from "./test-fixtures";

const PEERS = new Set(["bob"]);

describe("isPeerGroupValid (không tin focus máy khác)", () => {
  it("nhận nhóm rời có thật của ván", () => {
    const s = withPair();
    expect(isPeerGroupValid(s, 0)).toBe(true);
    expect(isPeerGroupValid(s, 5)).toBe(true);
  });

  it("bỏ nhóm ≥ số mảnh (mã focus nhận tới 107 bất kể độ khó), số âm, số lẻ", () => {
    const s = fresh(0);
    expect(isPeerGroupValid(s, 12)).toBe(false);
    expect(isPeerGroupValid(s, 107)).toBe(false);
    expect(isPeerGroupValid(s, -1)).toBe(false);
    expect(isPeerGroupValid(s, 1.5)).toBe(false);
  });

  it("bỏ mảnh không phải mảnh-mốc (đã gộp vào nhóm khác)", () => {
    const s = withPair();
    expect(s.group[1]).toBe(0);
    expect(isPeerGroupValid(s, 1)).toBe(false);
  });

  it("bỏ nhóm đã khoá vào bảng", () => {
    const s = placeHome(fresh(0), 5).state;
    expect(s.placed[5]).toBe(true);
    expect(isPeerGroupValid(s, 5)).toBe(false);
    expect(anchorPose(s, 5)).toBeNull();
  });

  it("bỏ nhóm mình đang cầm", () => {
    const s = fresh(0);
    expect(isPeerGroupValid(s, 3, 3)).toBe(false);
    expect(isPeerGroupValid(s, 3, 4)).toBe(true);
  });
});

describe("updateHolds", () => {
  const game = withPair();
  const target = jigsawFocusTarget(0, 40, 30);

  it("bạn nhấc nhóm: vết mới nhớ tư thế mảnh-mốc", () => {
    const t = updateHolds([], { bob: target }, PEERS, game, T0);
    expect(t).toHaveLength(1);
    expect(t[0]).toMatchObject({
      id: "bob",
      group: 0,
      dx: 40,
      dy: 30,
      done: false,
      released: null,
    });
    expect(t[0]?.base).toEqual(anchorPose(game, 0));
    expect(heldGroups(t)).toEqual(new Map([[0, "bob"]]));
  });

  it("focus trỏ nhóm không hợp lệ hoặc nhóm mình cầm: vết xong ngay (không vẽ, không chặn)", () => {
    for (const [focus, own] of [
      [jigsawFocusTarget(1, 0, 0), null],
      [jigsawFocusTarget(90, 0, 0), null],
      [target, 0],
    ] as const) {
      const t = updateHolds([], { bob: focus }, PEERS, game, T0, own);
      expect(t[0]?.done).toBe(true);
      expect(liveHolds(t, game, T0)).toEqual([]);
      expect(heldGroups(t).size).toBe(0);
    }
  });

  it("mã lạ / người không còn trong phòng: bỏ qua", () => {
    expect(updateHolds([], { bob: "abc" }, PEERS, game, T0)).toEqual([]);
    expect(updateHolds([], { eve: target }, PEERS, game, T0)).toEqual([]);
  });

  it("state tới trước focus null: mảnh-mốc đã dời → vết xong", () => {
    const held = updateHolds([], { bob: target }, PEERS, game, T0);
    const moved = act(game, { type: "drop", group: 0, x: game.x[0] ?? 0, y: (game.y[0] ?? 0) - 5 });
    const t = updateHolds(held, { bob: target }, PEERS, moved.state, T0 + 50);
    expect(t[0]?.done).toBe(true);
    // Mã focus vẫn còn: không bám con trỏ lại.
    expect(updateHolds(t, { bob: target }, PEERS, moved.state, T0 + 80)[0]?.done).toBe(true);
  });

  it("focus null tới trước state: giữ chỗ thả tới khi state đổi hoặc quá hạn", () => {
    const held = updateHolds([], { bob: target }, PEERS, game, T0);
    const released = updateHolds(held, {}, PEERS, game, T0 + 10);
    expect(released[0]?.released).toEqual({ at: T0 + 10, game });
    expect(liveHolds(released, game, T0 + 10 + LINGER_MS)).toHaveLength(1);
    expect(liveHolds(released, game, T0 + 11 + LINGER_MS)).toHaveLength(0);
    expect(heldGroups(released).size).toBe(0);
    const still = updateHolds(released, {}, PEERS, game, T0 + 100);
    expect(still).toHaveLength(1);
    const next = act(game, { type: "drop", group: 0, x: game.x[0] ?? 0, y: (game.y[0] ?? 0) - 5 });
    expect(liveHolds(still, next.state, T0 + 120)).toHaveLength(0);
    expect(updateHolds(still, {}, PEERS, next.state, T0 + 120)).toEqual([]);
  });

  it("cầm lại (mã mới) sau khi thả: vết mới", () => {
    const held = updateHolds([], { bob: target }, PEERS, game, T0);
    const again = jigsawFocusTarget(0, 10, 10);
    const t = updateHolds(held, { bob: again }, PEERS, game, T0 + 5);
    expect(t).toHaveLength(1);
    expect(t[0]).toMatchObject({ target: again, dx: 10, dy: 10, done: false });
  });
});

describe("poseFromCursor", () => {
  it("gốc mảnh-mốc = con trỏ (mảnh) · 100 − điểm nắm; góc theo mã focus nếu có", () => {
    const game = fresh(3);
    const [t] = updateHolds([], { bob: jigsawFocusTarget(0, 40, 30, 2) }, PEERS, game, T0);
    expect(t).toBeDefined();
    if (!t) return;
    expect(poseFromCursor(t, game, 3.5, 2)).toEqual({ x: 310, y: 170, rot: 2 });
    const [u] = updateHolds([], { bob: jigsawFocusTarget(0, 0, 0) }, PEERS, game, T0);
    if (!u) return;
    expect(poseFromCursor(u, game, 1, 1).rot).toBe(game.rot[0]);
  });
});
