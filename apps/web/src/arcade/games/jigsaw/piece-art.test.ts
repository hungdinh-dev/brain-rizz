import { readFileSync } from "node:fs";
import { JIGSAW_DIFFICULTIES, jigsawCut, jigsawLayout } from "@brain-rizz/arcade";
import { describe, expect, it } from "vitest";
import {
  ART_PAD,
  artResolution,
  PIXEL_BUDGET,
  pieceShapes,
  RIM_ALPHA,
  RIM_MIN_CSS_PX,
  RIM_MIN_DEVICE_PX,
  RIM_STEPS,
  rimBand,
  rimMargin,
  rimResolution,
} from "./piece-art";
import { ZOOM_MAX, ZOOM_MIN } from "./viewport";

/*
 * Tương phản viền mảnh / vòng focus trên mặt bàn Ghép Tranh (WCAG 1.4.11, ≥ 3:1 so với nền bàn,
 * ui-ux 6.15 "Trạng thái mảnh"). Đọc token thật trong `globals.css` để đổi màu bảng là test báo.
 */

const css = readFileSync(new URL("../../../styles/globals.css", import.meta.url), "utf8");
const block = (from: string, to: string) => css.slice(css.indexOf(from), css.indexOf(to));
const tokensOf = (src: string) =>
  Object.fromEntries(
    [...src.matchAll(/--([\w-]+):\s*(#[0-9a-f]{6})\b/gi)].map((m) => [m[1], m[2]]),
  );

const theme = tokensOf(block("@theme {", "@theme inline"));
const MODES = {
  light: tokensOf(block(":root {", ".dark {")),
  dark: tokensOf(block(".dark {", "@layer base")),
} as const;

type Rgb = [number, number, number];
const hex = (h: string | undefined): Rgb => {
  if (!h) throw new Error("thiếu token");
  return [1, 3, 5].map((i) => Number.parseInt(h.slice(i, i + 2), 16)) as Rgb;
};
const lin = (c: number) => {
  const v = c / 255;
  return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
};
const luminance = ([r, g, b]: Rgb) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
const contrast = (a: Rgb, b: Rgb) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
};
/** Trộn `fg` độ đậm `alpha` lên `bg` (sRGB, như canvas 2D / trình duyệt). */
const mix = (fg: Rgb, bg: Rgb, alpha: number): Rgb =>
  fg.map((c, i) => Math.round(alpha * c + (1 - alpha) * (bg[i] ?? 0))) as Rgb;
/** Nền bàn kể cả chỗ sáng nhất của bụi phấn `.chalkboard` (trắng 7 %). */
const tableBgs = (bg: Rgb): Rgb[] => [bg, mix([255, 255, 255], bg, 0.07)];

describe("tương phản trên mặt bàn (≥ 3:1)", () => {
  for (const [mode, t] of Object.entries(MODES)) {
    const bg = hex(t.background);
    const paper = hex(theme["color-paper"]);
    const alpha = mode === "dark" ? RIM_ALPHA.dark : RIM_ALPHA.light;

    it(`${mode}: mép bìa sáng của mảnh rời tách khỏi nền bàn`, () => {
      expect(t.background).toBe(t.board);
      for (const b of tableBgs(bg)) {
        expect(contrast(mix(paper, b, alpha), b)).toBeGreaterThanOrEqual(3);
      }
    });

    it(`${mode}: vòng focus (mảnh + cả bàn) có một nét ≥ 3:1 so với nền bàn`, () => {
      // Sáng: lót phấn mang tương phản; tối: nét `--ring` tự đạt, lót sticker giữ nét đứt rõ.
      const carrier = mode === "dark" ? hex(t.ring) : hex(t.chalk);
      for (const b of tableBgs(bg)) expect(contrast(carrier, b)).toBeGreaterThanOrEqual(3);
      if (mode === "dark") expect(contrast(hex(t.ring), hex(t.sticker))).toBeGreaterThanOrEqual(3);
    });

    it(`${mode}: viền đang chọn (sun) ≥ 3:1 so với nền bàn`, () => {
      for (const b of tableBgs(bg)) {
        expect(contrast(hex(theme["color-sun"]), b)).toBeGreaterThanOrEqual(3);
      }
    });
  }

  it("chỉ `--ring` chung thì không đủ trên bảng xanh (lý do có lót phấn)", () => {
    expect(contrast(hex(MODES.light.ring), hex(MODES.light.background))).toBeLessThan(3);
  });
});

describe("mép bìa đủ dày trên màn ở mọi mức phóng (rimBand)", () => {
  const DPRS = [1, 1.25, 1.5, 2, 3];
  const zooms: number[] = [];
  for (let z = ZOOM_MIN; z <= ZOOM_MAX + 1e-9; z *= 1.02) zooms.push(z);
  zooms.push(ZOOM_MAX);

  /** Phần phủ lớn nhất của một px khi dải rộng `w` px bắt đầu lệch `o` px (0 ≤ o < 1). */
  const bestCover = (w: number, o: number) => {
    let best = 0;
    for (let k = 0; k <= Math.ceil(o + w); k++) {
      best = Math.max(best, Math.min(k + 1, o + w) - Math.max(k, o));
    }
    return best;
  };

  it("≥ 1,5 px CSS và ≥ 2 px thiết bị từ ZOOM_MIN tới ZOOM_MAX, chỉ dùng các bậc có sẵn", () => {
    for (const dpr of DPRS) {
      for (const z of zooms) {
        const band = rimBand(z, dpr);
        expect(RIM_STEPS).toContain(band);
        expect(band * z).toBeGreaterThanOrEqual(RIM_MIN_CSS_PX - 1e-9);
        expect(band * z * dpr).toBeGreaterThanOrEqual(RIM_MIN_DEVICE_PX - 1e-9);
      }
    }
  });

  it("đặt lệch kiểu gì cũng có ít nhất một px thiết bị phủ kín màu mép (đạt đủ số ≥ 3:1 ở trên)", () => {
    for (const dpr of DPRS) {
      for (const z of zooms) {
        const w = rimBand(z, dpr) * z * dpr;
        for (let o = 0; o < 1; o += 0.05) expect(bestCover(w, o)).toBeGreaterThanOrEqual(1 - 1e-9);
      }
    }
  });

  it("phóng to thì mép không dày thêm (đổi theo bậc, ít lần vẽ lại)", () => {
    for (const dpr of DPRS) {
      let prev = Number.POSITIVE_INFINITY;
      for (const z of zooms) {
        const band = rimBand(z, dpr);
        expect(band).toBeLessThanOrEqual(prev);
        prev = band;
      }
    }
  });

  it("canvas mảnh đủ lề cho mép rộng nhất (nửa viền mực + mép + 1 khử răng cưa)", () => {
    for (const band of RIM_STEPS)
      expect(ART_PAD + rimMargin(band)).toBeGreaterThanOrEqual(band + 2.2);
    expect(rimMargin(RIM_STEPS[0])).toBe(0);
  });

  it("canvas nới lề cho mép vẫn trong ngân sách điểm ảnh (bớt độ phân giải khi thu nhỏ)", () => {
    for (const d of JIGSAW_DIFFICULTIES) {
      const shapes = pieceShapes(jigsawLayout(d), jigsawCut(d, 7));
      for (const dpr of [1, 2, 3]) {
        const r = artResolution(shapes, dpr);
        for (const band of RIM_STEPS) {
          const rr = rimResolution(shapes, r, band);
          const m = rimMargin(band);
          expect(rr).toBeLessThanOrEqual(r);
          if (m === 0) expect(rr).toBe(r);
          const area = shapes.reduce((n, s) => n + (s.w + 2 * m) * (s.h + 2 * m), 0);
          expect(area * rr * rr).toBeLessThanOrEqual(Math.max(PIXEL_BUDGET, area * r * r) + 1);
          if (area * r * r > PIXEL_BUDGET)
            expect(area * rr * rr).toBeLessThanOrEqual(PIXEL_BUDGET + 1);
        }
      }
    }
  });
});
