import {
  type JigsawCut,
  type JigsawLayout,
  jigsawHome,
  jigsawPieceBounds,
  jigsawPiecePath,
} from "@brain-rizz/arcade";
import { ZOOM_MAX, ZOOM_MIN } from "./viewport";

/*
 * Vẽ mảnh Ghép Tranh (ADR 0022 mục 4, đặc tả "Ghi chú cho FE"): tranh SVG vẽ một lần ra bitmap phủ
 * đúng bảng; mỗi mảnh một canvas 2D cắt theo đường viền (`clip(Path2D)`), viền mực + bóng cứng vẽ sẵn
 * trong bitmap. Di chuyển mảnh chỉ đổi CSS `transform` của canvas, không vẽ lại. Không WebGL.
 *
 * Độ phân giải `r` (px bitmap / đơn vị bàn) = đủ nét ở mức phóng lớn nhất × `devicePixelRatio`,
 * nhưng tổng điểm ảnh của mọi mảnh không quá `PIXEL_BUDGET` (bộ nhớ vừa phải trên điện thoại).
 */

/** Lề quanh khung bao mảnh (đơn vị bàn) chừa cho viền + bóng vẽ sẵn. */
export const ART_PAD = 5;
/** Tổng điểm ảnh tối đa của bitmap mọi mảnh (~36 MB RGBA). */
export const PIXEL_BUDGET = 9_000_000;
/** Bóng cứng dưới mảnh rời (đơn vị bàn). */
const SHADOW_Y = 3;
/** Viền mực của mảnh rời / đã khoá (đơn vị bàn). */
const OUTLINE = 2.4;
const PLACED_OUTLINE = 1.2;
/**
 * Mép bìa sáng (paper) quanh mảnh rời, vẽ dưới tranh nên chỉ lộ dải phía ngoài viền mực. Viền mực không
 * đủ tách mảnh khỏi bàn (sáng 2,03:1 trên bảng xanh, tối gần như trùng màu) nên mép này là phần đạt
 * WCAG 1.4.11 ≥ 3:1 so với nền bàn (đo trong `piece-art.test.ts`).
 *
 * Mép vẽ sẵn trong bitmap nên rộng theo đơn vị bàn; thu nhỏ thì mỏng theo. Để màn hình luôn có ít nhất
 * một điểm ảnh phủ kín màu mép (dải ≥ 2 px thiết bị thì đặt lệch kiểu gì cũng phủ kín một px), độ rộng
 * chọn theo mức phóng + `devicePixelRatio` (`rimBand`), theo bậc `RIM_STEPS`: bàn chỉ vẽ lại bitmap
 * khi người chơi dừng phóng mà bậc đổi.
 */
export const RIM_MIN_CSS_PX = 1.5;
export const RIM_MIN_DEVICE_PX = 2;
/** Các bậc độ rộng dải mép ngoài viền mực (đơn vị bàn), mỗi bậc ×1,5; bậc cuối đủ cho `ZOOM_MIN`. */
export const RIM_STEPS = [1.6, 2.4, 3.6, 5.4, 8.1, 12.2, 18.3] as const;
/** Độ đậm mép bìa: sáng 3,86:1 trên `--board` #2d6a54, tối 3,78:1 trên #24203f. */
export const RIM_ALPHA = { light: 0.7, dark: 0.42 } as const;

/** Độ rộng dải mép (đơn vị bàn) để mép ở mức phóng `z` đủ `RIM_MIN_CSS_PX` và `RIM_MIN_DEVICE_PX`. */
export function rimBand(z: number, dpr: number): number {
  const px = Math.max(RIM_MIN_CSS_PX, RIM_MIN_DEVICE_PX / Math.max(dpr, 1));
  const need = px / Math.max(z, ZOOM_MIN);
  return RIM_STEPS.find((s) => s >= need - 1e-9) ?? Math.max(...RIM_STEPS);
}

/** Lề thêm quanh canvas mảnh (đơn vị bàn) khi mép rộng quá `ART_PAD` (thu nhỏ nhiều). */
export function rimMargin(band: number): number {
  return Math.max(0, Math.ceil(OUTLINE / 2 + band + 1 - ART_PAD));
}
/** Độ đậm viền mực ngoài cùng của tranh (nằm trong mép bìa). */
const INK_ALPHA = { light: 0.8, dark: 0.75 } as const;

/** Hình một mảnh: đường viền + khung vẽ (cục bộ, đơn vị bàn, đã gồm lề). */
export interface PieceShape {
  index: number;
  /** Path SVG cục bộ (gốc = góc trên-trái ô khi chưa xoay). */
  d: string;
  minX: number;
  minY: number;
  w: number;
  h: number;
}

export function pieceShapes(layout: JigsawLayout, cut: JigsawCut): PieceShape[] {
  const out: PieceShape[] = [];
  for (let i = 0; i < layout.count; i++) {
    const b = jigsawPieceBounds(cut, i);
    out.push({
      index: i,
      d: jigsawPiecePath(cut, i),
      minX: b.minX - ART_PAD,
      minY: b.minY - ART_PAD,
      w: b.maxX - b.minX + 2 * ART_PAD,
      h: b.maxY - b.minY + 2 * ART_PAD,
    });
  }
  return out;
}

/**
 * Độ phân giải khi canvas nới lề cho mép `band` (thu nhỏ nhiều): giữ tổng điểm ảnh trong
 * `PIXEL_BUDGET`, không quá `r`. Lúc đó mảnh nhỏ trên màn nên bớt nét không thấy.
 */
export function rimResolution(shapes: readonly PieceShape[], r: number, band: number): number {
  const m = rimMargin(band);
  if (m === 0) return r;
  const area = shapes.reduce((n, s) => n + (s.w + 2 * m) * (s.h + 2 * m), 0) || 1;
  return Math.min(r, Math.sqrt(PIXEL_BUDGET / area));
}

/** Độ phân giải bitmap (px / đơn vị bàn) cho bộ mảnh `shapes` trên màn có `dpr`. */
export function artResolution(shapes: readonly PieceShape[], dpr: number): number {
  const area = shapes.reduce((n, s) => n + s.w * s.h, 0) || 1;
  const wanted = ZOOM_MAX * Math.min(Math.max(dpr, 1), 3);
  return Math.min(4, Math.max(0.75, Math.min(wanted, Math.sqrt(PIXEL_BUDGET / area))));
}

/**
 * Vẽ tranh SVG (1200 × 900, tự chứa) ra canvas `boardW·r × boardH·r`: đổi `width` / `height` của thẻ
 * `<svg>` gốc thành cỡ đích để trình duyệt vẽ vector đúng độ nét, rồi `drawImage`.
 */
export async function rasterPicture(
  svg: string,
  layout: JigsawLayout,
  r: number,
): Promise<HTMLCanvasElement> {
  const w = Math.max(1, Math.round(layout.boardW * r));
  const h = Math.max(1, Math.round(layout.boardH * r));
  const sized = svg.replace(/<svg\b[^>]*>/, (tag) =>
    tag
      .replace(/\swidth="[^"]*"/, ` width="${w}"`)
      .replace(/\sheight="[^"]*"/, ` height="${h}"`)
      .replace(/\spreserveAspectRatio="[^"]*"/, "")
      .replace(/^<svg\b/, '<svg preserveAspectRatio="none"'),
  );
  const url = URL.createObjectURL(new Blob([sized], { type: "image/svg+xml" }));
  try {
    const img = new Image();
    img.decoding = "async";
    img.src = url;
    await img.decode();
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("jigsaw: không có canvas 2D");
    ctx.drawImage(img, 0, 0, w, h);
    return canvas;
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Kiểu vẽ một mảnh: rời (viền + bóng), đã khoá (đường nối mờ), khung xương (đang tải tranh). */
export type PieceLook = "loose" | "placed" | "skeleton";

/** Màu đọc từ token CSS lúc vẽ (canvas không dùng được `var()`). */
export interface ArtColors {
  ink: string;
  paper: string;
  chalk: string;
  dark: boolean;
}

export function readArtColors(): ArtColors {
  const css = getComputedStyle(document.documentElement);
  const get = (name: string, fallback: string) => css.getPropertyValue(name).trim() || fallback;
  return {
    ink: get("--color-ink", "#1f1b3a"),
    paper: get("--color-paper", "#fff8ef"),
    chalk: get("--chalk", "#f6f3ea"),
    dark: document.documentElement.classList.contains("dark"),
  };
}

const pathCache = new WeakMap<PieceShape, Path2D>();
export function shapePath(shape: PieceShape): Path2D {
  let p = pathCache.get(shape);
  if (!p) {
    p = new Path2D(shape.d);
    pathCache.set(shape, p);
  }
  return p;
}

/** Tâm xoay của mảnh, tính từ góc trên-trái hộp vẽ (hộp nới thêm `margin` mỗi phía). */
export function pieceOrigin(layout: JigsawLayout, shape: PieceShape, margin = 0): string {
  return `${layout.pieceW / 2 - shape.minX + margin}px ${layout.pieceH / 2 - shape.minY + margin}px`;
}

/**
 * Đặt cỡ canvas của mảnh theo độ phân giải `r` (CSS: đơn vị bàn = px trong lớp đã phóng) và dải mép
 * `band`: mép rộng quá lề sẵn thì canvas nới ra mỗi phía (`left` / `top` âm, `transform` giữ nguyên).
 */
export function sizePieceCanvas(
  canvas: HTMLCanvasElement,
  layout: JigsawLayout,
  shape: PieceShape,
  r: number,
  band: number,
) {
  const m = rimMargin(band);
  const cw = Math.max(1, Math.ceil((shape.w + 2 * m) * r));
  const ch = Math.max(1, Math.ceil((shape.h + 2 * m) * r));
  if (canvas.width !== cw) canvas.width = cw;
  if (canvas.height !== ch) canvas.height = ch;
  canvas.style.width = `${shape.w + 2 * m}px`;
  canvas.style.height = `${shape.h + 2 * m}px`;
  canvas.style.left = m ? `${-m}px` : "";
  canvas.style.top = m ? `${-m}px` : "";
  canvas.style.transformOrigin = pieceOrigin(layout, shape, m);
}

/**
 * Vẽ mảnh vào canvas của nó (đã `sizePieceCanvas` cùng `band`). `picture` = bitmap cả bảng
 * (`rasterPicture`), `null` khi chưa tải xong (vẽ khung xương phấn).
 */
export function paintPiece(
  canvas: HTMLCanvasElement,
  shape: PieceShape,
  layout: JigsawLayout,
  look: PieceLook,
  picture: HTMLCanvasElement | null,
  colors: ArtColors,
  band: number = RIM_STEPS[0],
) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const m = rimMargin(band);
  const sx = canvas.width / (shape.w + 2 * m);
  const sy = canvas.height / (shape.h + 2 * m);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.setTransform(sx, 0, 0, sy, (m - shape.minX) * sx, (m - shape.minY) * sy);
  ctx.lineJoin = "round";
  const path = shapePath(shape);

  if (look === "skeleton" || !picture) {
    ctx.globalAlpha = 0.12;
    ctx.fillStyle = colors.chalk;
    ctx.fill(path);
    ctx.globalAlpha = 0.35;
    ctx.strokeStyle = colors.chalk;
    ctx.lineWidth = 2;
    ctx.stroke(path);
    ctx.globalAlpha = 1;
    return;
  }

  if (look === "loose") {
    ctx.save();
    ctx.translate(0, SHADOW_Y);
    ctx.globalAlpha = colors.dark ? 0.5 : 0.3;
    ctx.fillStyle = "#000";
    ctx.fill(path);
    ctx.restore();
    // Mép bìa sáng: vẽ trước tranh, tranh phủ nửa trong nên chỉ còn dải ngoài viền mực.
    ctx.globalAlpha = colors.dark ? RIM_ALPHA.dark : RIM_ALPHA.light;
    ctx.strokeStyle = colors.paper;
    ctx.lineWidth = OUTLINE + 2 * band;
    ctx.stroke(path);
    ctx.globalAlpha = 1;
  }

  // Phần tranh của mảnh: vùng bảng dưới khung vẽ, cắt theo đường viền.
  const home = jigsawHome(layout, shape.index);
  const rp = picture.width / layout.boardW;
  const bx0 = Math.max(0, home.x + shape.minX);
  const by0 = Math.max(0, home.y + shape.minY);
  const bx1 = Math.min(layout.boardW, home.x + shape.minX + shape.w);
  const by1 = Math.min(layout.boardH, home.y + shape.minY + shape.h);
  ctx.save();
  ctx.clip(path);
  ctx.fillStyle = colors.ink;
  ctx.fill(path);
  if (bx1 > bx0 && by1 > by0) {
    ctx.drawImage(
      picture,
      bx0 * rp,
      by0 * rp,
      (bx1 - bx0) * rp,
      (by1 - by0) * rp,
      bx0 - home.x,
      by0 - home.y,
      bx1 - bx0,
      by1 - by0,
    );
  }
  ctx.restore();

  if (look === "placed") {
    ctx.globalAlpha = 0.14;
    ctx.strokeStyle = colors.ink;
    ctx.lineWidth = PLACED_OUTLINE;
    ctx.stroke(path);
    ctx.globalAlpha = 1;
    return;
  }
  // Rời: viền mực nằm giữa tranh và mép bìa sáng.
  ctx.globalAlpha = colors.dark ? INK_ALPHA.dark : INK_ALPHA.light;
  ctx.strokeStyle = colors.ink;
  ctx.lineWidth = OUTLINE;
  ctx.stroke(path);
  ctx.globalAlpha = 1;
}
