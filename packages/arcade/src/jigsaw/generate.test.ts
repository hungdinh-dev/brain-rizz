import { deriveSeed } from "@brain-rizz/shared";
import { describe, expect, it } from "vitest";
import { CURSOR_COORD_LIMIT } from "../coop/protocol";
import {
  JIGSAW_SIDES,
  type JigsawCut,
  jigsawCut,
  jigsawEdgeKinds,
  jigsawPieceBounds,
  jigsawPiecePath,
  jigsawSidePoints,
} from "./cut";
import {
  jigsawBodyBox,
  jigsawIsBorder,
  jigsawLayout,
  jigsawRotateVector,
  jigsawScatter,
} from "./layout";
import { createJigsawState } from "./state";
import {
  JIGSAW_COORD_LIMIT,
  JIGSAW_DIFFICULTIES,
  JIGSAW_PICTURES,
  JIGSAW_SNAP,
  JIGSAW_TAB_EXTENT,
  type JigsawBox,
  type JigsawDifficulty,
} from "./types";

/** ≥ 10.000 seed, chia đều 8 tranh × 4 độ khó (313 × 32 = 10 016). */
const SEEDS_PER_LEVEL = 313;
const seedAt = (level: number, i: number) => deriveSeed(0x1a65 + level, i) & 0x7fffffff;
const T0 = 1_700_000_000_000;

/** FNV-1a 32 bit (để so hai lần sinh mà không giữ cả chuỗi trong bộ nhớ). */
function fnv(text: string, h = 0x811c9dc5): number {
  let x = h;
  for (let i = 0; i < text.length; i++) {
    x ^= text.charCodeAt(i);
    x = Math.imul(x, 0x01000193) >>> 0;
  }
  return x;
}

/** Dấu vân tay của cách cắt + chỗ rải (chuỗi path mọi mảnh + tư thế). */
function fingerprint(difficulty: JigsawDifficulty, seed: number): string {
  const cut = jigsawCut(difficulty, seed);
  const s = jigsawScatter(difficulty, seed);
  let a = 0x811c9dc5;
  let b = 0x01234567;
  for (let i = 0; i < cut.cols * cut.rows; i++) {
    const p = jigsawPiecePath(cut, i);
    a = fnv(p, a);
    b = fnv(p, b ^ i);
  }
  const pose = JSON.stringify(s);
  return `${a.toString(16)}:${b.toString(16)}:${fnv(pose).toString(16)}`;
}

const overlaps = (p: JigsawBox, q: JigsawBox) =>
  p.minX < q.maxX && q.minX < p.maxX && p.minY < q.maxY && q.minY < p.maxY;

const sameReversed = (a: number[], b: number[]) => {
  if (a.length !== b.length) return false;
  const n = a.length;
  for (let i = 0; i < n; i += 2) {
    if (a[i] !== b[n - 2 - i] || a[i + 1] !== b[n - 1 - i]) return false;
  }
  return true;
};

/** Lỗi đầu tiên về cách cắt (cạnh kề khớp, khung bao trong giới hạn tai), hoặc `null`. */
function cutError(cut: JigsawCut): string | null {
  const { cols, rows, pieceW, pieceH } = cut;
  const n = cols * rows;
  for (let i = 0; i < n; i++) {
    const c = i % cols;
    const r = Math.floor(i / cols);
    if (c < cols - 1) {
      const mine = jigsawSidePoints(cut, i, "right");
      const theirs = jigsawSidePoints(cut, i + 1, "left");
      if (mine.length !== 20 || !sameReversed(mine, theirs)) return `cạnh dọc ${i}|${i + 1}`;
    }
    if (r < rows - 1) {
      const mine = jigsawSidePoints(cut, i, "bottom");
      const theirs = jigsawSidePoints(cut, i + cols, "top");
      if (mine.length !== 20 || !sameReversed(mine, theirs)) return `cạnh ngang ${i}|${i + cols}`;
    }
    // Cạnh viền phẳng; dạng cạnh khớp với mảnh kề (lồi ↔ lõm).
    const kinds = jigsawEdgeKinds(cut, i);
    if ((r === 0) !== (kinds[0] === 0) || (c === cols - 1) !== (kinds[1] === 0)) return `viền ${i}`;
    if ((r === rows - 1) !== (kinds[2] === 0) || (c === 0) !== (kinds[3] === 0)) return `viền ${i}`;
    if (c < cols - 1 && kinds[1] !== -(jigsawEdgeKinds(cut, i + 1)[3] ?? 0)) return `lồi/lõm ${i}`;
    if (r < rows - 1 && kinds[2] !== -(jigsawEdgeKinds(cut, i + cols)[0] ?? 0)) {
      return `lồi/lõm ${i}`;
    }
    const b = jigsawPieceBounds(cut, i);
    const e = JIGSAW_TAB_EXTENT;
    if (b.minX < -e || b.minY < -e || b.maxX > pieceW + e || b.maxY > pieceH + e) {
      return `khung bao ${i} ${JSON.stringify(b)}`;
    }
    // Cạnh lồi phải nhô ra ngoài ô (≥ 0,2 mảnh) — mảnh nào cũng có hình rõ.
    if (kinds[0] === 1 && b.minY > -20) return `tai trên ${i}`;
    if (kinds[1] === 1 && b.maxX < pieceW + 20) return `tai phải ${i}`;
    if (kinds[2] === 1 && b.maxY < pieceH + 20) return `tai dưới ${i}`;
    if (kinds[3] === 1 && b.minX > -20) return `tai trái ${i}`;
  }
  return null;
}

describe("Ghép tranh: 10.000 seed (8 tranh × 4 độ khó)", { timeout: 180_000 }, () => {
  it("tất định, cạnh kề khớp tuyệt đối, mảnh trong khung bàn, rải không đè bảng, Chuyên gia có xoay", () => {
    const first: string[] = [];
    let total = 0;
    let level = 0;
    for (const picture of JIGSAW_PICTURES) {
      for (const difficulty of JIGSAW_DIFFICULTIES) {
        const layout = jigsawLayout(difficulty);
        const { table } = layout;
        const board: JigsawBox = { minX: 0, minY: 0, maxX: layout.boardW, maxY: layout.boardH };
        // Khung bàn trong giới hạn toạ độ (và giới hạn con trỏ chơi chung, theo mảnh).
        for (const v of [table.minX, table.minY, table.maxX, table.maxY]) {
          expect(Math.abs(v)).toBeLessThanOrEqual(JIGSAW_COORD_LIMIT);
          expect(Math.abs(v) / 100).toBeLessThan(CURSOR_COORD_LIMIT - 1);
        }
        for (let k = 0; k < SEEDS_PER_LEVEL; k++) {
          const seed = seedAt(level, k);
          const cut = jigsawCut(difficulty, seed);
          const why = cutError(cut);
          if (why) expect.fail(`${picture}/${difficulty}/seed ${seed}: ${why}`);

          const s = createJigsawState({ picture, difficulty, seed }, T0);
          const bodies: JigsawBox[] = [];
          for (let i = 0; i < layout.count; i++) {
            const x = s.x[i] ?? 0;
            const y = s.y[i] ?? 0;
            const rot = s.rot[i] ?? 0;
            const body = jigsawBodyBox(layout, x, y, rot);
            const e = JIGSAW_TAB_EXTENT;
            const withTabs = {
              minX: body.minX - e,
              minY: body.minY - e,
              maxX: body.maxX + e,
              maxY: body.maxY + e,
            };
            const inside =
              Number.isInteger(x) &&
              Number.isInteger(y) &&
              body.minX >= table.minX &&
              body.maxX <= table.maxX &&
              body.minY >= table.minY &&
              body.maxY <= table.maxY;
            if (!inside)
              expect.fail(`${picture}/${difficulty}/seed ${seed}: mảnh ${i} ngoài khung`);
            if (overlaps(withTabs, board)) {
              expect.fail(`${picture}/${difficulty}/seed ${seed}: mảnh ${i} đè bảng`);
            }
            if (!layout.rotates && rot !== 0) expect.fail(`độ khó ${difficulty} có xoay`);
            bodies.push(body);
          }
          // Thân mảnh rải không chồng nhau.
          for (let i = 0; i < bodies.length; i++) {
            for (let j = i + 1; j < bodies.length; j++) {
              if (overlaps(bodies[i] as JigsawBox, bodies[j] as JigsawBox)) {
                expect.fail(`${picture}/${difficulty}/seed ${seed}: mảnh ${i} chồng ${j}`);
              }
            }
          }
          // Mỗi mảnh một nhóm, chưa mảnh nào khoá, chưa ai thả.
          const fresh =
            s.group.every((g, i) => g === i) && s.placed.every((p) => !p) && s.moves === 0;
          if (!fresh) expect.fail(`${picture}/${difficulty}/seed ${seed}: ván mới đã có nhóm`);
          if (layout.rotates && s.rot.every((r) => r === 0)) {
            expect.fail(`${picture}/${difficulty}/seed ${seed}: Chuyên gia không mảnh nào xoay`);
          }
          first.push(fingerprint(difficulty, seed));
          total++;
        }
        level++;
      }
    }
    expect(total).toBeGreaterThanOrEqual(10_000);

    // Lần hai theo thứ tự ngược: cùng seed → cùng cách cắt + chỗ rải (không phụ thuộc lần gọi trước).
    level = JIGSAW_PICTURES.length * JIGSAW_DIFFICULTIES.length;
    let idx = first.length;
    for (let p = JIGSAW_PICTURES.length - 1; p >= 0; p--) {
      for (let d = JIGSAW_DIFFICULTIES.length - 1; d >= 0; d--) {
        level--;
        const difficulty = JIGSAW_DIFFICULTIES[d] as JigsawDifficulty;
        for (let k = SEEDS_PER_LEVEL - 1; k >= 0; k--) {
          idx--;
          const again = fingerprint(difficulty, seedAt(level, k));
          if (again !== first[idx]) expect.fail(`không tất định: độ khó ${difficulty}, seed #${k}`);
        }
      }
    }
  });

  it("seed khác → cách cắt khác (không lặp lại một mẫu)", () => {
    for (const difficulty of JIGSAW_DIFFICULTIES) {
      const seen = new Set<string>();
      const cuts = new Set<string>();
      for (let k = 0; k < 500; k++) {
        const print = fingerprint(difficulty, seedAt(99, k));
        seen.add(print);
        // Chỉ phần đường viền (bỏ chỗ rải): riêng cách cắt cũng phải khác.
        cuts.add(print.split(":").slice(0, 2).join(":"));
      }
      expect(seen.size).toBe(500);
      expect(cuts.size).toBe(500);
    }
  });

  it("rải mảnh: không cặp mảnh kề nào nằm sẵn trong ngưỡng hít (ván mới không tự dính)", () => {
    for (const difficulty of JIGSAW_DIFFICULTIES) {
      const layout = jigsawLayout(difficulty);
      for (let k = 0; k < 300; k++) {
        const s = jigsawScatter(difficulty, seedAt(7, k));
        for (let i = 0; i < layout.count; i++) {
          // Mảnh phải và mảnh dưới; chỉ hít được khi cùng góc → so với vị trí tương đối đã xoay.
          for (const [q, dx, dy] of [
            [i + 1, layout.pieceW, 0],
            [i + layout.cols, 0, layout.pieceH],
          ] as const) {
            if (q >= layout.count || (dx > 0 && (i + 1) % layout.cols === 0)) continue;
            const rot = s.rot[i] ?? 0;
            if ((s.rot[q] ?? 0) !== rot) continue;
            const off = jigsawRotateVector(dx, dy, rot);
            const ex = (s.x[q] ?? 0) - (s.x[i] ?? 0) - off.x;
            const ey = (s.y[q] ?? 0) - (s.y[i] ?? 0) - off.y;
            expect(ex * ex + ey * ey).toBeGreaterThan(JIGSAW_SNAP * JIGSAW_SNAP);
          }
        }
      }
    }
  });
});

describe("Ghép tranh: độ khó tăng dần đo được", () => {
  it("số mảnh tăng, mảnh nhỏ dần, tỉ lệ mảnh viền giảm, chỉ Chuyên gia xoay (~3/4 mảnh lệch góc)", () => {
    const stats = JIGSAW_DIFFICULTIES.map((difficulty) => {
      const layout = jigsawLayout(difficulty);
      let border = 0;
      for (let i = 0; i < layout.count; i++) if (jigsawIsBorder(layout, i)) border++;
      let rotated = 0;
      const seeds = 400;
      for (let k = 0; k < seeds; k++) {
        for (const r of jigsawScatter(difficulty, seedAt(3, k)).rot) if (r !== 0) rotated++;
      }
      return {
        count: layout.count,
        share: 1 / layout.cols,
        borderShare: border / layout.count,
        rotatedShare: rotated / (layout.count * seeds),
        // Bảng đúng tỉ lệ 4:3 (sai số làm tròn chiều cao mảnh ≤ 0,2%).
        aspect: layout.boardW / layout.boardH,
      };
    });
    expect(stats.map((s) => s.count)).toEqual([12, 35, 70, 108]);
    for (let d = 1; d < stats.length; d++) {
      const prev = stats[d - 1];
      const cur = stats[d];
      if (!prev || !cur) continue;
      expect(cur.count).toBeGreaterThan(prev.count);
      expect(cur.share).toBeLessThan(prev.share);
      expect(cur.borderShare).toBeLessThan(prev.borderShare);
    }
    for (const s of stats) expect(Math.abs(s.aspect - 4 / 3)).toBeLessThan(0.003);
    expect(stats.slice(0, 3).every((s) => s.rotatedShare === 0)).toBe(true);
    const expertRotated = stats[3]?.rotatedShare ?? 0;
    expect(expertRotated).toBeGreaterThan(0.7);
    expect(expertRotated).toBeLessThan(0.8);
  });
});

describe("đường viền SVG", () => {
  it("bắt đầu ở gốc, đúng số đoạn, đóng kín; cạnh viền là đoạn thẳng", () => {
    const cut = jigsawCut(1, 4242);
    const layout = jigsawLayout(1);
    for (let i = 0; i < layout.count; i++) {
      const path = jigsawPiecePath(cut, i);
      expect(path.startsWith("M0 0")).toBe(true);
      expect(path.endsWith("Z")).toBe(true);
      const curved = jigsawEdgeKinds(cut, i).filter((k) => k !== 0).length;
      expect(path.match(/C/g)?.length ?? 0).toBe(3 * curved);
      expect(path.match(/L/g)?.length ?? 0).toBe(4 - curved);
      // Số theo đơn vị bàn, tối đa 2 chữ số thập phân.
      for (const n of path.match(/-?\d+(\.\d+)?/g) ?? []) {
        expect(n).toMatch(/^-?\d+(\.\d{1,2})?$/);
      }
    }
    // Mảnh góc trên-trái: cạnh trên và cạnh trái phẳng; mảnh góc dưới-phải: cạnh phải, dưới phẳng.
    expect(jigsawPiecePath(cut, 0)).toMatch(/^M0 0L100 0C.*L0 0Z$/);
    expect(jigsawPiecePath(cut, layout.count - 1)).toMatch(/^M0 0C.*L100 105L0 105C.*Z$/);
  });

  it("đường viền không tự cắt (mẫu ngẫu nhiên + tham số ở biên)", () => {
    /** Điểm rời rạc hoá (toạ độ cục bộ, 1/100 đơn vị bàn) của mọi cạnh của mảnh. */
    const outline = (cut: JigsawCut, index: number): [number, number][] => {
      const pts: [number, number][] = [];
      for (const side of JIGSAW_SIDES) {
        const p = jigsawSidePoints(cut, index, side);
        if (p.length === 4) {
          pts.push([p[0] ?? 0, p[1] ?? 0]);
          continue;
        }
        for (let k = 0; k + 7 < p.length; k += 6) {
          for (let j = 0; j < 10; j++) {
            const s = j / 10;
            const m = 1 - s;
            const w = [m * m * m, 3 * m * m * s, 3 * m * s * s, s * s * s];
            const x = w.reduce((acc, wi, q) => acc + wi * (p[k + 2 * q] ?? 0), 0);
            const y = w.reduce((acc, wi, q) => acc + wi * (p[k + 2 * q + 1] ?? 0), 0);
            pts.push([x, y]);
          }
        }
      }
      return pts;
    };
    const cross = (a: number[], b: number[], c: number[], d: number[]) => {
      const o = (p: number[], q: number[], r: number[]) =>
        Math.sign(
          ((q[0] ?? 0) - (p[0] ?? 0)) * ((r[1] ?? 0) - (p[1] ?? 0)) -
            ((q[1] ?? 0) - (p[1] ?? 0)) * ((r[0] ?? 0) - (p[0] ?? 0)),
        );
      return o(a, b, c) * o(a, b, d) < 0 && o(c, d, a) * o(c, d, b) < 0;
    };
    const simple = (pts: [number, number][]) => {
      const n = pts.length;
      for (let i = 0; i < n; i++) {
        for (let j = i + 2; j < n; j++) {
          if (i === 0 && j === n - 1) continue;
          const a = pts[i] as number[];
          const b = pts[(i + 1) % n] as number[];
          const c = pts[j] as number[];
          const d = pts[(j + 1) % n] as number[];
          if (cross(a, b, c, d)) return false;
        }
      }
      return true;
    };

    // Đối chứng: tai quá to (t = 0,4 mảnh) thì bộ kiểm phải bắt được chỗ tự cắt.
    const base = jigsawCut(0, 1);
    const huge = (sign: 1 | -1) => ({ sign, t: 400, a: 0, b: -40, c: 0, d: 0, e: 0 });
    const broken: JigsawCut = {
      ...base,
      h: base.h.map(() => huge(1)),
      v: base.v.map(() => huge(1)),
    };
    expect(simple(outline(broken, 5))).toBe(false);

    // Mảnh giữa của lưới 4×3 với mọi cạnh ở tham số cực trị (lồi/lõm, cổ lệch về góc chung…).
    const extremes = (k: number) => ({
      sign: (k & 1 ? 1 : -1) as 1 | -1,
      t: 105,
      a: k & 2 ? 25 : -25,
      b: k & 4 ? 40 : -40,
      c: 20,
      d: k & 8 ? 20 : -20,
      e: k & 16 ? 25 : -25,
    });
    for (let k = 0; k < 256; k++) {
      const cut: JigsawCut = {
        ...base,
        h: base.h.map((_, i) => extremes((k * 7 + i * 13) % 32)),
        v: base.v.map((_, i) => extremes((k * 11 + i * 5) % 32)),
      };
      for (const i of [5, 6]) {
        if (!simple(outline(cut, i))) expect.fail(`tự cắt: tổ hợp ${k}, mảnh ${i}`);
      }
    }
    // Mẫu ngẫu nhiên mọi độ khó.
    for (const difficulty of JIGSAW_DIFFICULTIES) {
      for (let k = 0; k < 15; k++) {
        const cut = jigsawCut(difficulty, seedAt(42, k));
        for (let i = 0; i < cut.cols * cut.rows; i++) {
          if (!simple(outline(cut, i))) expect.fail(`tự cắt: độ khó ${difficulty}, mảnh ${i}`);
        }
      }
    }
  });
});
