import {
  JIGSAW_DIFFICULTIES,
  jigsawCut,
  jigsawLayout,
  jigsawPieceBounds,
  jigsawScatter,
} from "@brain-rizz/arcade";
import { describe, expect, it } from "vitest";
import { cellCenter } from "./geometry";
import {
  clampView,
  clampZoom,
  countOffscreen,
  DESKTOP_TOOLBAR_BAND,
  edgeScroll,
  fitView,
  initialView,
  NO_OFFSCREEN,
  panBy,
  pinchMinZoom,
  REFIT_MIN_PX,
  revealPoint,
  sameOffscreen,
  toBoard,
  toScreen,
  type View,
  viewAfterResize,
  visibleArea,
  ZOOM_MAX,
  ZOOM_MIN,
  zoomAt,
} from "./viewport";

const PHONE = { width: 375, height: 560 };
const DESKTOP = { width: 1280, height: 720 };
/** Khung bàn đo được ở cửa sổ 1280×800 (máy tính) và vài cỡ màn máy tính khác. */
const DESKTOP_1280x800 = { width: 1232, height: 640 };
const DESKTOPS = [
  DESKTOP_1280x800,
  DESKTOP,
  { width: 980, height: 560 },
  { width: 1440, height: 780 },
  { width: 1880, height: 940 },
];

/** Tâm mảnh lúc mở ván (đơn vị bàn). */
const scatterCenters = (d: (typeof JIGSAW_DIFFICULTIES)[number], seed = 7) => {
  const layout = jigsawLayout(d);
  const s = jigsawScatter(d, seed);
  return s.x.map((x, i) => cellCenter(layout, x, s.y[i] ?? 0));
};

describe("đổi toạ độ", () => {
  it("toBoard ∘ toScreen = đồng nhất", () => {
    const v: View = { z: 0.6, tx: 30, ty: -12 };
    const p = toScreen(v, 250, 410);
    const b = toBoard(v, p.x, p.y);
    expect(b.x).toBeCloseTo(250);
    expect(b.y).toBeCloseTo(410);
  });

  it("zoomAt giữ điểm dưới tay, kẹp mức phóng", () => {
    const v: View = { z: 0.5, tx: 10, ty: 20 };
    const before = toBoard(v, 200, 300);
    const z = zoomAt(v, 1.5, 200, 300);
    const after = toBoard(z, 200, 300);
    expect(z.z).toBe(1.5);
    expect(after.x).toBeCloseTo(before.x);
    expect(after.y).toBeCloseTo(before.y);
    expect(zoomAt(v, 99, 0, 0).z).toBe(ZOOM_MAX);
    expect(zoomAt(v, 0.001, 0, 0).z).toBe(ZOOM_MIN);
    expect(clampZoom(0.2, 0.3)).toBe(0.3);
  });

  it("panBy cộng độ dời", () => {
    expect(panBy({ z: 1, tx: 1, ty: 2 }, 10, -5)).toEqual({ z: 1, tx: 11, ty: -3 });
  });
});

/**
 * Mảnh hàng rải đầu tiên dưới bảng: x + đáy (đơn vị bàn) kể cả tai mảnh. Mảnh xoay (Chuyên gia) thì
 * tai nào cũng có thể quay xuống dưới nên lấy tai dài nhất.
 */
const firstRowBottoms = (d: (typeof JIGSAW_DIFFICULTIES)[number], seed: number) => {
  const layout = jigsawLayout(d);
  const s = jigsawScatter(d, seed);
  const cut = jigsawCut(d, seed);
  const top = Math.min(...s.y.filter((y) => y >= layout.boardH));
  const out: { x: number; bottom: number }[] = [];
  s.y.forEach((y, i) => {
    if (y < layout.boardH || y >= top + 20) return;
    const b = jigsawPieceBounds(cut, i);
    const tab = layout.rotates
      ? Math.max(b.maxY - layout.pieceH, -b.minY, b.maxX - layout.pieceW, -b.minX)
      : b.maxY - layout.pieceH;
    out.push({ x: s.x[i] ?? 0, bottom: y + layout.pieceH + tab });
  });
  return out;
};

/** Khung bàn thấp mà vẫn ở chế độ điện thoại (bề ngang < 1024 px). */
const LOW_COMPACT = [
  { width: 750, height: 560 },
  { width: 900, height: 500 },
];
const PHONE_TALL = { width: 375, height: 700 };

describe("khung nhìn ban đầu (ui-ux 6.15)", () => {
  it("điện thoại: mảnh ≥ 36 px (Chuyên gia 40 px), bảng căn giữa, chừa 52 px phía trên", () => {
    for (const d of JIGSAW_DIFFICULTIES) {
      const layout = jigsawLayout(d);
      const v = initialView(layout, PHONE, true);
      expect(layout.pieceW * v.z).toBeGreaterThanOrEqual(d === 3 ? 40 - 1e-9 : 36 - 1e-9);
      expect(v.tx + (layout.boardW * v.z) / 2).toBeCloseTo(PHONE.width / 2);
      expect(v.ty).toBe(52);
    }
  });

  it("điện thoại, Dễ: bảng vừa bề ngang màn hình", () => {
    const layout = jigsawLayout(0);
    const v = initialView(layout, PHONE, true);
    expect(layout.boardW * v.z).toBeCloseTo(PHONE.width - 16);
  });

  it("máy tính: tối đa 100 %, cả dải rải vừa bề ngang", () => {
    for (const d of JIGSAW_DIFFICULTIES) {
      const layout = jigsawLayout(d);
      const v = initialView(layout, DESKTOP, false);
      expect(v.z).toBeLessThanOrEqual(1);
      expect((layout.table.maxX - layout.table.minX) * v.z).toBeLessThanOrEqual(DESKTOP.width);
    }
  });

  it("máy tính: hàng mảnh rời đầu tiên dưới bảng (cả tai mảnh) nằm trọn phía trên thanh công cụ nổi", () => {
    for (const d of JIGSAW_DIFFICULTIES) {
      const layout = jigsawLayout(d);
      for (const seed of [1, 7, 42]) {
        for (const size of DESKTOPS) {
          const v = initialView(layout, size, false);
          const visible = visibleArea(size, false);
          for (const p of firstRowBottoms(d, seed)) {
            expect(toScreen(v, p.x, p.bottom).y).toBeLessThanOrEqual(visible.height);
          }
        }
      }
    }
  });

  it("chế độ điện thoại, khung thấp hay cao: thấy trọn hàng mảnh rời đầu tiên (cả tai mảnh)", () => {
    for (const size of [...LOW_COMPACT, PHONE, PHONE_TALL]) {
      for (const d of JIGSAW_DIFFICULTIES) {
        const layout = jigsawLayout(d);
        const v = initialView(layout, size, true);
        for (const seed of [1, 7, 42]) {
          for (const p of firstRowBottoms(d, seed)) {
            expect(toScreen(v, p.x, p.bottom).y).toBeLessThanOrEqual(size.height);
          }
        }
      }
    }
  });

  it("chế độ điện thoại, khung thấp (750×560, Vừa): thu nhỏ hơn mức vừa bề ngang, mảnh hai bên vào khung", () => {
    const layout = jigsawLayout(1);
    const size = LOW_COMPACT[0] as (typeof LOW_COMPACT)[number];
    const v = initialView(layout, size, true);
    expect(v.z).toBeLessThan((size.width - 16) / layout.boardW);
    expect(v.ty).toBe(52);
    for (const seed of [1, 7, 42]) {
      const off = countOffscreen(v, size, scatterCenters(1, seed));
      expect(off.left).toBe(0);
      expect(off.right).toBe(0);
      // Ít nhất cả hàng mảnh rời đầu tiên hiện trên màn.
      expect(layout.count - off.below).toBeGreaterThanOrEqual(firstRowBottoms(1, seed).length);
    }
  });

  it("chế độ điện thoại, khung thấp tới mức mâu thuẫn mức sàn: ưu tiên thấy hàng đầu", () => {
    const layout = jigsawLayout(3);
    const v = initialView(layout, { width: 700, height: 300 }, true);
    expect(layout.pieceW * v.z).toBeLessThan(40);
    for (const p of firstRowBottoms(3, 7)) {
      expect(toScreen(v, p.x, p.bottom).y).toBeLessThanOrEqual(300);
    }
  });

  it("điện thoại thường (375×560, 375×700): không đổi, vừa bề ngang hoặc mức sàn 36 / 40 px", () => {
    for (const size of [PHONE, PHONE_TALL]) {
      for (const d of JIGSAW_DIFFICULTIES) {
        const layout = jigsawLayout(d);
        const floor = (d === 3 ? 40 : 36) / layout.pieceW;
        const v = initialView(layout, size, true);
        expect(v.z).toBeCloseTo(Math.max((size.width - 16) / layout.boardW, floor));
      }
    }
  });

  it("máy tính 1280×800, Dễ: mở ván thấy đủ 12 mảnh, không mảnh nào khuất dưới thanh công cụ", () => {
    const layout = jigsawLayout(0);
    const v = initialView(layout, DESKTOP_1280x800, false);
    const visible = visibleArea(DESKTOP_1280x800, false);
    for (const seed of [1, 7, 42, 1234]) {
      expect(countOffscreen(v, visible, scatterCenters(0, seed))).toEqual(NO_OFFSCREEN);
    }
    // Thu nhỏ có chừng mực (≥ 70 % mức vừa bảng + hàng đầu, vốn là 100 % ở cỡ này).
    expect(v.z).toBeGreaterThanOrEqual(0.7);
    expect(v.z).toBeLessThan(1);
  });

  it("máy tính, ván nhiều mảnh: không thu nhỏ để thấy hết mà giữ cỡ bảng (chip mép báo phần khuất)", () => {
    const layout = jigsawLayout(3);
    const v = initialView(layout, DESKTOP_1280x800, false);
    const off = countOffscreen(v, visibleArea(DESKTOP_1280x800, false), scatterCenters(3));
    expect(off.below).toBeGreaterThan(0);
    expect(layout.pieceW * v.z).toBeGreaterThan(36);
  });

  it("Vừa màn (điện thoại): cả khung bàn nằm trong khung nhìn", () => {
    for (const d of JIGSAW_DIFFICULTIES) {
      const layout = jigsawLayout(d);
      const v = fitView(layout, PHONE, true);
      const a = toScreen(v, layout.table.minX, layout.table.minY);
      const b = toScreen(v, layout.table.maxX, layout.table.maxY);
      expect(a.x).toBeGreaterThanOrEqual(-1e-6);
      expect(a.y).toBeGreaterThanOrEqual(-1e-6);
      expect(b.x).toBeLessThanOrEqual(PHONE.width + 1e-6);
      expect(b.y).toBeLessThanOrEqual(PHONE.height + 1e-6);
    }
  });

  it("Vừa màn (máy tính): cả khung bàn nằm trên thanh công cụ nổi, không mảnh nào khuất", () => {
    for (const size of DESKTOPS) {
      const room = visibleArea(size, false);
      for (const d of JIGSAW_DIFFICULTIES) {
        const layout = jigsawLayout(d);
        const v = fitView(layout, size, false);
        const a = toScreen(v, layout.table.minX, layout.table.minY);
        const b = toScreen(v, layout.table.maxX, layout.table.maxY);
        expect(a.x).toBeGreaterThanOrEqual(-1e-6);
        expect(a.y).toBeGreaterThanOrEqual(-1e-6);
        expect(b.x).toBeLessThanOrEqual(size.width + 1e-6);
        expect(b.y).toBeLessThanOrEqual(size.height - DESKTOP_TOOLBAR_BAND + 1e-6);
        for (const seed of [1, 7, 42]) {
          expect(countOffscreen(v, room, scatterCenters(d, seed))).toEqual(NO_OFFSCREEN);
        }
      }
    }
  });

  it("chụm không thu nhỏ quá 36 px / mảnh, trừ khi đang nhỏ hơn sẵn", () => {
    const layout = jigsawLayout(3);
    expect(pinchMinZoom(layout, 1)).toBeCloseTo(36 / layout.pieceW);
    expect(pinchMinZoom(layout, 0.2)).toBe(0.2);
  });
});

describe("clampView", () => {
  it("không cho khung bàn trôi hẳn ra ngoài", () => {
    const layout = jigsawLayout(1);
    const far = clampView({ z: 0.5, tx: -50_000, ty: 50_000 }, layout, PHONE);
    const right = toScreen(far, layout.table.maxX, 0).x;
    const top = toScreen(far, 0, layout.table.minY).y;
    expect(right).toBeGreaterThanOrEqual(80 - 1e-6);
    expect(top).toBeLessThanOrEqual(PHONE.height - 80 + 1e-6);
  });

  it("đang trong giới hạn thì giữ đúng tham chiếu", () => {
    const layout = jigsawLayout(1);
    const v = initialView(layout, PHONE, true);
    expect(clampView(v, layout, PHONE)).toBe(v);
  });
});

describe("đổi cỡ khung (viewAfterResize)", () => {
  const layout = jigsawLayout(1);
  const phone = { size: PHONE, compact: true };
  const desk = { size: DESKTOP_1280x800, compact: false };
  const phoneView = initialView(layout, PHONE, true);

  /** Điểm bàn ở giữa phần còn thấy của khung. */
  const centerOf = (v: View, f: { size: typeof PHONE; compact: boolean }) => {
    const a = visibleArea(f.size, f.compact);
    return toBoard(v, a.width / 2, a.height / 2);
  };

  it("initial: điện thoại → máy tính → điện thoại mở lại đúng khung nhìn đầu mỗi cỡ", () => {
    const wide = viewAfterResize(phoneView, layout, phone, desk, phone, "initial");
    expect(wide.refit).toBe(true);
    expect(wide.view).toEqual(
      clampView(initialView(layout, DESKTOP_1280x800, false), layout, DESKTOP_1280x800),
    );
    const back = viewAfterResize(wide.view, layout, desk, phone, desk, "initial");
    expect(back.refit).toBe(true);
    expect(back.view).toEqual(clampView(phoneView, layout, PHONE));
  });

  it("initial: xoay điện thoại (đổi bề ngang, vẫn bố cục điện thoại) thì tính lại", () => {
    const landscape = { size: { width: 740, height: 300 }, compact: true };
    const r = viewAfterResize(phoneView, layout, phone, landscape, phone, "initial");
    expect(r.refit).toBe(true);
    expect(r.view.z).toBeCloseTo(initialView(layout, landscape.size, true).z);
  });

  it("initial: đổi nhỏ (thanh địa chỉ hiện / ẩn) không tính lại, giữ mức phóng và điểm giữa", () => {
    const taller = {
      size: { width: PHONE.width, height: PHONE.height + REFIT_MIN_PX - 1 },
      compact: true,
    };
    const r = viewAfterResize(phoneView, layout, phone, taller, phone, "initial");
    expect(r.refit).toBe(false);
    expect(r.view.z).toBe(phoneView.z);
    const c0 = centerOf(phoneView, phone);
    const c1 = centerOf(r.view, taller);
    expect(c1.x).toBeCloseTo(c0.x);
    expect(c1.y).toBeCloseTo(c0.y);
    expect(viewAfterResize(phoneView, layout, phone, phone, phone, "initial").view).toBe(phoneView);
  });

  it("fit: đổi cỡ (lớn hay nhỏ) thì vừa màn lại cho khung mới", () => {
    for (const d of JIGSAW_DIFFICULTIES) {
      const l = jigsawLayout(d);
      const fitted = fitView(l, DESKTOP_1280x800, false);
      const small = { size: { width: 1232, height: 640 - 20 }, compact: false };
      for (const to of [phone, small, { size: { width: 740, height: 300 }, compact: true }]) {
        const r = viewAfterResize(fitted, l, desk, to, phone, "fit");
        expect(r.refit).toBe(true);
        expect(r.view).toEqual(clampView(fitView(l, to.size, to.compact), l, to.size));
      }
    }
  });

  it("manual: đổi cỡ lớn cũng không tính lại", () => {
    const mine: View = { z: 1.4, tx: -260, ty: 30 };
    const r = viewAfterResize(mine, layout, phone, desk, phone, "manual");
    expect(r.refit).toBe(false);
    expect(r.view.z).toBe(1.4);
  });

  it("manual: phóng ở máy tính rồi thu về điện thoại thì điểm bàn đang xem vẫn nằm giữa", () => {
    // Phóng vào quanh tâm bảng trên máy tính (giữa phần trên thanh công cụ).
    const a = visibleArea(desk.size, false);
    const z = 1.2;
    const mine: View = {
      z,
      tx: a.width / 2 - (layout.boardW / 2) * z,
      ty: a.height / 2 - (layout.boardH / 2) * z,
    };
    const r = viewAfterResize(mine, layout, desk, phone, phone, "manual");
    expect(r.refit).toBe(false);
    expect(r.view.z).toBe(z);
    const c = centerOf(r.view, phone);
    expect(c.x).toBeCloseTo(layout.boardW / 2);
    expect(c.y).toBeCloseTo(layout.boardH / 2);
    // Mở lại lên máy tính: tâm bảng vẫn ở giữa, về đúng khung nhìn cũ.
    const back = viewAfterResize(r.view, layout, phone, desk, phone, "manual");
    expect(back.view.tx).toBeCloseTo(mine.tx);
    expect(back.view.ty).toBeCloseTo(mine.ty);
  });

  it("manual: đổi cỡ vẫn kẹp cho bàn không trôi hẳn ra ngoài", () => {
    const far: View = { z: 1.4, tx: 40_000, ty: 30 };
    const clamped = viewAfterResize(far, layout, desk, phone, phone, "manual");
    expect(clamped.refit).toBe(false);
    expect(clamped.view.z).toBe(1.4);
    expect(toScreen(clamped.view, layout.table.minX, 0).x).toBeLessThanOrEqual(
      PHONE.width - 80 + 1e-6,
    );
  });
});

describe("phần khung bàn còn thấy (visibleArea)", () => {
  it("máy tính bỏ dải thanh công cụ ở đáy; điện thoại thấy cả khung", () => {
    expect(visibleArea(PHONE, true)).toBe(PHONE);
    expect(visibleArea(DESKTOP, false)).toEqual({
      width: DESKTOP.width,
      height: DESKTOP.height - DESKTOP_TOOLBAR_BAND,
    });
    expect(visibleArea({ width: 100, height: 20 }, false).height).toBe(1);
  });

  it("mảnh có tâm dưới thanh công cụ nổi tính là khuất phía dưới", () => {
    const v: View = { z: 1, tx: 0, ty: 0 };
    const underBar = { x: 300, y: DESKTOP.height - DESKTOP_TOOLBAR_BAND / 2 };
    const above = { x: 300, y: DESKTOP.height - DESKTOP_TOOLBAR_BAND - 10 };
    expect(countOffscreen(v, DESKTOP, [underBar, above]).below).toBe(0);
    expect(countOffscreen(v, visibleArea(DESKTOP, false), [underBar, above])).toEqual({
      left: 0,
      right: 0,
      below: 1,
    });
  });
});

describe("chip mép", () => {
  it("đếm mảnh ngoài khung theo trái / phải / dưới (trên không đếm)", () => {
    const v: View = { z: 1, tx: 0, ty: 0 };
    const centers = [
      { x: -10, y: 50 },
      { x: 400, y: 50 },
      { x: 500, y: 50 },
      { x: 100, y: 900 },
      { x: 100, y: -40 },
      { x: 100, y: 100 },
    ];
    const off = countOffscreen(v, { width: 375, height: 560 }, centers);
    expect(off).toEqual({ left: 1, right: 2, below: 1 });
    expect(sameOffscreen(off, { left: 1, right: 2, below: 1 })).toBe(true);
    expect(sameOffscreen(off, NO_OFFSCREEN)).toBe(false);
  });
});

describe("lướt khi kéo sát mép", () => {
  it("giữa khung: đứng yên; sát mép: nhanh dần, có trần", () => {
    const size = { width: 400, height: 600 };
    expect(edgeScroll({ x: 200, y: 300 }, size, 16)).toEqual({ dx: 0, dy: 0 });
    const near = edgeScroll({ x: 30, y: 300 }, size, 16);
    const nearer = edgeScroll({ x: 5, y: 300 }, size, 16);
    expect(near.dx).toBeGreaterThan(0);
    expect(nearer.dx).toBeGreaterThan(near.dx);
    expect(edgeScroll({ x: 395, y: 300 }, size, 16).dx).toBeLessThan(0);
    expect(edgeScroll({ x: 200, y: 598 }, size, 16).dy).toBeLessThan(0);
    // Khung hình dài (tab vừa hiện lại) không làm bàn nhảy xa.
    expect(edgeScroll({ x: 0, y: 300 }, size, 5_000).dx).toBeLessThanOrEqual(600 * 0.05 + 1e-9);
  });
});

describe("revealPoint", () => {
  it("điểm đã trong khung thì giữ nguyên, ngoài khung thì lướt vào", () => {
    const v: View = { z: 1, tx: 0, ty: 0 };
    expect(revealPoint(v, PHONE, 100, 100)).toBe(v);
    const moved = revealPoint(v, PHONE, 1000, 2000);
    const p = toScreen(moved, 1000, 2000);
    expect(p.x).toBeCloseTo(PHONE.width - 60);
    expect(p.y).toBeCloseTo(PHONE.height - 60);
  });
});
