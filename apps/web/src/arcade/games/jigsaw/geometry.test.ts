import {
  createJigsawState,
  jigsawHome,
  jigsawLayout,
  jigsawMemberOrigin,
} from "@brain-rizz/arcade";
import { describe, expect, it } from "vitest";
import {
  cellCenter,
  dropOrigin,
  groupKind,
  groupsOf,
  memberPose,
  readingOrder,
  rotateGrip,
  toPieceLocal,
  topHit,
} from "./geometry";

const layout = jigsawLayout(3);
const { pieceW: W, pieceH: H } = layout;

describe("toPieceLocal", () => {
  it("chưa xoay: trừ gốc", () => {
    expect(toPieceLocal(layout, { x: 300, y: 200, rot: 0 }, 310, 250)).toEqual({ x: 10, y: 50 });
  });

  it("tâm ô không đổi khi xoay; góc ô xoay theo chiều kim đồng hồ", () => {
    const pose = { x: 0, y: 0, rot: 1 };
    const c = cellCenter(layout, 0, 0);
    expect(toPieceLocal(layout, pose, c.x, c.y)).toEqual({ x: W / 2, y: H / 2 });
    // Xoay 90° thuận: góc trên-trái của mảnh nằm ở góc trên-phải trên màn hình.
    const local = toPieceLocal(layout, pose, c.x + H / 2 - 1, c.y - W / 2 + 1);
    expect(local.x).toBeCloseTo(1);
    expect(local.y).toBeCloseTo(1);
  });

  it("xoay 4 lần như không xoay", () => {
    const a = toPieceLocal(layout, { x: 40, y: 60, rot: 0 }, 77, 91);
    const b = toPieceLocal(layout, { x: 40, y: 60, rot: 4 }, 77, 91);
    expect(b).toEqual(a);
  });
});

describe("memberPose", () => {
  it("khớp jigsawMemberOrigin của gói arcade, mảnh-mốc giữ nguyên tư thế", () => {
    const pose = { x: 500, y: -120, rot: 2 };
    expect(memberPose(layout, 3, 3, pose)).toBe(pose);
    const o = jigsawMemberOrigin(layout, 3, 16, 500, -120, 2);
    expect(memberPose(layout, 3, 16, pose)).toEqual({ x: o.x, y: o.y, rot: 2 });
  });

  it("nhóm ở đúng chỗ, góc 0: mọi mảnh ở đúng nhà", () => {
    const home = jigsawHome(layout, 0);
    for (const m of [1, 12, 13]) {
      const p = memberPose(layout, 0, m, { x: home.x, y: home.y, rot: 0 });
      expect({ x: p.x, y: p.y }).toEqual(jigsawHome(layout, m));
    }
  });
});

describe("rotateGrip + dropOrigin", () => {
  it("xoay quanh tay: điểm nắm ở tâm ô không đổi, 4 lần quay về như cũ", () => {
    const center = { x: W / 2, y: H / 2 };
    expect(rotateGrip(layout, center, 1)).toEqual(center);
    const g = { x: 12, y: 80 };
    let r = g;
    for (let i = 0; i < 4; i++) r = rotateGrip(layout, r, 1);
    expect(r.x).toBeCloseTo(g.x);
    expect(r.y).toBeCloseTo(g.y);
    const back = rotateGrip(layout, rotateGrip(layout, g, 1), -1);
    expect(back.x).toBeCloseTo(g.x);
    expect(back.y).toBeCloseTo(g.y);
  });

  it("gốc thả là số nguyên, không có -0", () => {
    const o = dropOrigin({ x: 100.4, y: 50.6 }, { x: 100.4, y: 50.6 });
    expect(o).toEqual({ x: 0, y: 0 });
    expect(Object.is(o.x, -0)).toBe(false);
    expect(dropOrigin({ x: 300.7, y: 20 }, { x: 0.2, y: 40 })).toEqual({ x: 301, y: -20 });
  });
});

describe("groupsOf / groupKind", () => {
  const easy = jigsawLayout(0);

  it("gom nhóm theo mảnh-mốc, đánh dấu viền / khoá", () => {
    const state = {
      group: [0, 0, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11],
      placed: [false, false, false, false, false, true, false, false, false, false, false, false],
    };
    const groups = groupsOf(easy, state);
    expect(groups.get(0)).toEqual({ anchor: 0, members: [0, 1], border: true, placed: false });
    expect(groups.get(5)).toMatchObject({ members: [5], border: false, placed: true });
    expect(groups.size).toBe(11);
  });

  it("nhãn đọc màn hình: mảnh viền / mảnh giữa / nhóm n mảnh", () => {
    expect(groupKind({ members: [0], border: true })).toEqual({ kind: "edge" });
    expect(groupKind({ members: [5], border: false })).toEqual({ kind: "inner" });
    expect(groupKind({ members: [5, 6], border: false })).toEqual({
      kind: "group",
      count: 2,
      border: false,
    });
  });
});

describe("readingOrder", () => {
  it("trên → dưới, trái → phải; bỏ mảnh đã khoá, không phải mốc, bị lọc", () => {
    const easy = jigsawLayout(0);
    const state = createJigsawState({ picture: "cat-garden", difficulty: 0, seed: 5 }, 0);
    const order = readingOrder(easy, state);
    expect(order).toHaveLength(12);
    for (let k = 1; k < order.length; k++) {
      const a = order[k - 1] as number;
      const b = order[k] as number;
      const ra = Math.round(cellCenter(easy, state.x[a] ?? 0, state.y[a] ?? 0).y / easy.pieceH);
      const rb = Math.round(cellCenter(easy, state.x[b] ?? 0, state.y[b] ?? 0).y / easy.pieceH);
      expect(ra <= rb).toBe(true);
      if (ra === rb) expect((state.x[a] ?? 0) <= (state.x[b] ?? 0)).toBe(true);
    }
    const placed = state.placed.map((_, i) => i === order[0]);
    expect(readingOrder(easy, { ...state, placed })).not.toContain(order[0]);
    expect(readingOrder(easy, state, (g) => g === order[1])).not.toContain(order[1]);
  });
});

describe("topHit", () => {
  it("lấy mảnh trên cùng trúng điểm chạm", () => {
    expect(topHit([4, 2, 7], (i) => i === 4 || i === 2)).toBe(2);
    expect(topHit([4, 2, 7], () => false)).toBeNull();
  });
});
