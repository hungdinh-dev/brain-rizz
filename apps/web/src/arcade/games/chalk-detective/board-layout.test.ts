import { type CaseDef, CHALK_DETECTIVE_CASES } from "@brain-rizz/arcade";
import { describe, expect, it } from "vitest";
import { buildLayout, ROOM_TINT_FAMILIES } from "./board-layout";

/**
 * Màu phòng trên bản đồ: hai phòng kề nhau không cùng họ màu (vàng/cam, xanh trời/xanh dương…),
 * kể cả vụ lưới 12×12 có 10 phòng. Vụ thử dựng tại chỗ, không đưa vào bộ vụ thật.
 */

/** Vụ thử 12×12, 10 phòng (chỉ phần bản đồ có ý nghĩa với bài test này). */
const BIG: CaseDef = {
  id: "test-12",
  size: 12,
  tier: 5,
  target: "cake",
  rooms: {
    A: "living",
    B: "kitchen",
    C: "bedroom",
    D: "attic",
    E: "hall",
    F: "garden",
    G: "garage",
    H: "office",
    I: "playroom",
    J: "art",
  },
  layout: [
    "AAAABBBBCCCC",
    "AAAABBBBCCCC",
    "AAAABBBBCCCC",
    "DDDDDEEECCCC",
    "DDDDDEEEFFFF",
    "DDDDDEEEFFFF",
    "GGGHHHEEFFFF",
    "GGGHHHIIIIII",
    "GGGHHHIIIIII",
    "GGGJJJJJJIII",
    "GGGJJJJJJIII",
    "GGGJJJJJJIII",
  ],
  items: Array.from({ length: 12 }, () => ".".repeat(12)),
  pieces: [],
  solution: {},
  culprit: "khoi",
};

function expectAdjacentDiffer(def: CaseDef) {
  const layout = buildLayout(def);
  for (const [room, others] of layout.neighbors) {
    for (const other of others) {
      expect(layout.families.get(room), `${def.id}: ${room}–${other}`).not.toBe(
        layout.families.get(other),
      );
    }
  }
  return layout;
}

describe("buildLayout: màu phòng", () => {
  it("vụ 12×12, 10 phòng: phòng kề nhau khác họ màu, mỗi phòng một nhãn, ô nào cũng có màu", () => {
    const layout = expectAdjacentDiffer(BIG);
    expect(layout.labels).toHaveLength(10);
    expect(layout.cells).toHaveLength(144);
    for (const c of layout.cells) expect(c.tint).not.toBe("");
    // Không phải dùng tới họ xám dự phòng.
    expect([...layout.families.values()]).not.toContain(ROOM_TINT_FAMILIES.length - 1);
    // 10 phòng thì hầu như mỗi phòng một màu riêng.
    const tints = new Set(layout.cells.map((c) => c.tint));
    expect(tints.size).toBeGreaterThanOrEqual(8);
  });

  it("mọi vụ hiện có: phòng kề nhau khác họ màu", () => {
    for (const def of CHALK_DETECTIVE_CASES) expectAdjacentDiffer(def);
  });

  it("đường viền phòng có cho mọi phòng", () => {
    const layout = buildLayout(BIG);
    for (const room of Object.values(BIG.rooms)) expect(layout.outlines.get(room)).toBeTruthy();
  });
});
