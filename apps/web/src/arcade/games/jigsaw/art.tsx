import { type ReactNode, useId } from "react";
import { BrainMascot } from "@/components/brand";
import { cn } from "@/lib/utils";

/*
 * Hình vẽ của game Ghép Tranh (CR-031): banner màn chọn tranh, hình hướng dẫn (kéo thả, hít vào
 * bảng, gộp nhóm, xoay mảnh ở Chuyên gia), khung + trang trí màn thắng, hai icon cho thanh công cụ.
 * Phong cách "khay ghép trên bảng phấn": mặt bảng mực (ink) trong khung gỗ (identify), mảnh là một
 * tranh minh hoạ nhỏ (đồi, nhà mái đỏ, khinh khí cầu) cắt lưới 4 × 3, viền mực + bóng kiểu nhãn dán;
 * chỗ trống trên bảng hiện tranh mờ + nét phấn đứt; mảnh bạn cùng phòng đang kéo có viền màu ghế.
 *
 * Mảnh ở đây vẽ bằng `artPiecePath` riêng của file, CHỈ để minh hoạ. Hình mảnh thật của ván do
 * `packages/arcade` sinh theo seed (ADR 0022); bàn chơi không dùng hàm này.
 *
 * Toàn màu thương hiệu (giống nhau ở sáng/tối) và luôn có viền mực, nên đặt được trên thẻ giấy, thẻ
 * tối hay mặt bảng; hai icon dùng `currentColor`. Chỉ trang trí (aria-hidden), không có chữ.
 * Chuyển động dùng lớp `char-` / `fx-` có sẵn (characters.css) nên tự tắt khi giảm chuyển động.
 *
 * Bản mẫu và đặc tả: canvas "Brain Rizz — Arcade", trang Ghép Tranh; ui-ux.md mục 6.15.
 */

/** Nét mực tròn đầu cho mọi hình. */
const INKED = { strokeLinecap: "round", strokeLinejoin: "round" } as const;

/** Tranh minh hoạ 240 × 180 (4:3), cắt 4 × 3 mảnh, cạnh ô 60. */
export const ART_SCENE = { w: 240, h: 180, cols: 4, rows: 3, cell: 60 } as const;

const r1 = (v: number) => Math.round(v * 10) / 10;

/* ------------------------------------------------------------------------------------------------
 * Hình mảnh minh hoạ
 * ---------------------------------------------------------------------------------------------- */

/** Một cạnh mảnh: 0 phẳng (viền tranh), 1 nút lồi ra ngoài, −1 lõm vào. */
export type ArtEdge = -1 | 0 | 1;
/** Bốn cạnh theo chiều kim đồng hồ: trên, phải, dưới, trái. */
export type ArtEdges = readonly [top: ArtEdge, right: ArtEdge, bottom: ArtEdge, left: ArtEdge];

/**
 * Nút lồi kiểu cổ điển (cổ thắt, đầu tròn): mỗi điểm là [lệch khỏi giữa cạnh, nhô ra ngoài], tính
 * theo cạnh ngắn của mảnh. Điểm đầu, rồi 4 đoạn Bézier bậc ba (3 điểm mỗi đoạn).
 */
const TAB: readonly (readonly [number, number])[] = [
  [-0.14, 0],
  [-0.09, 0],
  [-0.06, 0.04],
  [-0.07, 0.09],
  [-0.14, 0.16],
  [-0.1, 0.28],
  [0, 0.28],
  [0.1, 0.28],
  [0.14, 0.16],
  [0.07, 0.09],
  [0.06, 0.04],
  [0.09, 0],
  [0.14, 0],
];

/** Đoạn path từ điểm hiện tại (ax, ay) tới (bx, by), có nút lồi/lõm ở giữa nếu `e` khác 0. */
function edgePath(ax: number, ay: number, bx: number, by: number, e: ArtEdge, m: number): string {
  const end = `L${r1(bx)} ${r1(by)}`;
  if (e === 0) return end;
  const len = Math.hypot(bx - ax, by - ay);
  const ux = (bx - ax) / len;
  const uy = (by - ay) / len;
  // Đi vòng theo chiều kim đồng hồ (trục y hướng xuống): pháp tuyến (uy, −ux) hướng ra ngoài mảnh
  const p = TAB.map(([t, s]) => {
    const along = len / 2 + t * m;
    const out = s * m * e;
    return `${r1(ax + ux * along + uy * out)} ${r1(ay + uy * along - ux * out)}`;
  });
  return `L${p[0]}C${p[1]} ${p[2]} ${p[3]}C${p[4]} ${p[5]} ${p[6]}C${p[7]} ${p[8]} ${p[9]}C${p[10]} ${p[11]} ${p[12]}${end}`;
}

/**
 * Đường viền một mảnh minh hoạ: ô (x, y, w, h), bốn cạnh `edges`. Nút lồi cao 28 % cạnh ngắn, nên
 * mảnh chiếm tới ô + 28 % mỗi phía có nút lồi. CHỈ để vẽ hình minh hoạ (xem chú thích đầu file).
 */
export function artPiecePath(
  x: number,
  y: number,
  w: number,
  h: number,
  [top, right, bottom, left]: ArtEdges,
): string {
  const m = Math.min(w, h);
  return `M${r1(x)} ${r1(y)}${edgePath(x, y, x + w, y, top, m)}${edgePath(x + w, y, x + w, y + h, right, m)}${edgePath(x + w, y + h, x, y + h, bottom, m)}${edgePath(x, y + h, x, y, left, m)}Z`;
}

const flip = (e: ArtEdge): ArtEdge => (e === 1 ? -1 : e === -1 ? 1 : 0);
/** Cạnh dọc giữa ô (c, r) và (c + 1, r), nhìn từ ô trái: 1 = lồi sang phải. Mẫu cố định. */
const vEdge = (c: number, r: number): ArtEdge => ((c * 3 + r * 5) % 4 < 2 ? 1 : -1);
/** Cạnh ngang giữa ô (c, r) và (c, r + 1), nhìn từ ô trên: 1 = lồi xuống. Mẫu cố định. */
const hEdge = (c: number, r: number): ArtEdge => ((c * 5 + r * 3 + 1) % 4 < 2 ? 1 : -1);

/** Mảnh (c, r) của tranh minh hoạ 4 × 3 (toạ độ tranh 240 × 180); mảnh kề luôn khớp nhau. */
export function artPiece(c: number, r: number): string {
  const { cols, rows, cell } = ART_SCENE;
  return artPiecePath(c * cell, r * cell, cell, cell, [
    r === 0 ? 0 : flip(hEdge(c, r - 1)),
    c === cols - 1 ? 0 : vEdge(c, r),
    r === rows - 1 ? 0 : hEdge(c, r),
    c === 0 ? 0 : flip(vEdge(c - 1, r)),
  ]);
}

/* ------------------------------------------------------------------------------------------------
 * Tranh minh hoạ + mảnh cắt từ tranh
 * ---------------------------------------------------------------------------------------------- */

/**
 * Tranh minh hoạ 240 × 180: trời, mặt trời, hai đám mây, chim, khinh khí cầu, đồi xa có nhà mái đỏ
 * và bụi cây, đồi gần có cây, đường mòn, hoa. Mỗi mảnh 4 × 3 có một chi tiết riêng để nhận ra. Đặt
 * trong `<defs><g id>` một lần mỗi SVG rồi `<use>` cho từng mảnh (xem `ArtPiece`).
 */
export function JigsawScene() {
  return (
    <g {...INKED}>
      <rect width={240} height={180} className="fill-sky" />
      {/* Mặt trời */}
      <path
        d="M196 9v6M196 69v6M163 42h6M223 42h6M173 19l4 4M215 61l4 4M173 65l4-4M215 23l4-4"
        className="stroke-ink"
        strokeWidth={3}
      />
      <circle cx={196} cy={42} r={19} className="fill-sun stroke-ink" strokeWidth={3} />
      <circle cx={189} cy={35} r={5} className="fill-paper/70" />
      {/* Mây, chim */}
      <path
        d="M18 54a10 10 0 0 1 8-14a14 14 0 0 1 26-4a10 10 0 0 1 13 18Z"
        className="fill-paper stroke-ink"
        strokeWidth={2.5}
      />
      <path
        d="M112 30a8 8 0 0 1 7-11a11 11 0 0 1 20-3a8 8 0 0 1 10 14Z"
        className="fill-paper stroke-ink"
        strokeWidth={2.5}
      />
      <path
        d="M134 48q4-4 8 0q4-4 8 0M152 56q3-3 6 0q3-3 6 0"
        className="stroke-ink"
        strokeWidth={2}
      />
      {/* Khinh khí cầu */}
      <g transform="translate(86 46)">
        <path d="M-9 17l4 13M9 17l-4 13" className="stroke-ink" strokeWidth={1.8} />
        <rect
          x={-7}
          y={29}
          width={14}
          height={10}
          rx={2}
          className="fill-identify stroke-ink"
          strokeWidth={2.2}
        />
        <path
          d="M0 -26C17 -26 23 -11 19 2C16 11 10 15 7 19H-7C-10 15 -16 11 -19 2C-23 -11 -17 -26 0 -26Z"
          className="fill-pink stroke-ink"
          strokeWidth={2.5}
        />
        <path
          d="M0 -26C-7 -15 -7 8 -4 19H4C7 8 7 -15 0 -26Z"
          className="fill-sun stroke-ink"
          strokeWidth={1.8}
        />
      </g>
      {/* Đồi xa: nhà mái đỏ, bụi cây */}
      <path
        d="M0 112C36 90 78 94 118 106S196 84 240 94V180H0Z"
        className="fill-mint stroke-ink"
        strokeWidth={3}
      />
      <rect
        x={171}
        y={64}
        width={6}
        height={12}
        className="fill-paper stroke-ink"
        strokeWidth={2}
      />
      <rect
        x={146}
        y={80}
        width={34}
        height={26}
        className="fill-paper stroke-ink"
        strokeWidth={2.5}
      />
      <path d="M141 82L163 62L185 82Z" className="fill-memorize stroke-ink" strokeWidth={2.5} />
      <rect
        x={158}
        y={92}
        width={9}
        height={14}
        rx={1.5}
        className="fill-identify stroke-ink"
        strokeWidth={2}
      />
      <rect x={170} y={87} width={7} height={7} className="fill-sky stroke-ink" strokeWidth={1.8} />
      <g className="fill-compute stroke-ink" strokeWidth={2}>
        <circle cx={212} cy={94} r={7} />
        <circle cx={223} cy={91} r={8} />
      </g>
      {/* Đồi gần: cây, đường mòn, hoa */}
      <path
        d="M0 138C46 118 92 124 128 140S204 132 240 118V180H0Z"
        className="fill-compute stroke-ink"
        strokeWidth={3}
      />
      <path
        d="M162 106C158 118 138 124 140 140S118 166 112 180"
        className="stroke-ink"
        strokeWidth={8}
      />
      <path
        d="M162 106C158 118 138 124 140 140S118 166 112 180"
        className="stroke-paper"
        strokeWidth={4.5}
      />
      <rect
        x={41}
        y={114}
        width={6}
        height={18}
        className="fill-identify stroke-ink"
        strokeWidth={2.2}
      />
      <circle cx={44} cy={106} r={14} className="fill-compute stroke-ink" strokeWidth={2.5} />
      <circle cx={39} cy={101} r={4} className="fill-mint/80" />
      {(
        [
          [22, 156, "fill-sun"],
          [70, 150, "fill-paper"],
          [100, 168, "fill-sun"],
          [196, 152, "fill-sun"],
          [220, 166, "fill-pink"],
        ] as const
      ).map(([x, y, fill]) => (
        <circle
          key={`${x}-${y}`}
          cx={x}
          cy={y}
          r={3.4}
          className={cn(fill, "stroke-ink")}
          strokeWidth={1.4}
        />
      ))}
    </g>
  );
}

interface ArtPieceProps {
  /** id của `<g>` chứa `JigsawScene` trong `<defs>` của cùng SVG. */
  scene: string;
  /** id clipPath riêng của mảnh này (duy nhất trong trang, ghép từ `useId`). */
  clipId: string;
  /** Cột, hàng của mảnh trong tranh 4 × 3. */
  c: number;
  r: number;
  /** Góc trên trái ô của mảnh (chưa tính nút lồi), toạ độ SVG cha. */
  x: number;
  y: number;
  /** Tỉ lệ so với tranh 240 × 180 (1 = ô 60). */
  scale?: number;
  /** Góc xoay quanh tâm ô (độ). */
  angle?: number;
  /** Nổi lên bao nhiêu (px, toạ độ cha): bóng lệch 3 + `lift`. */
  lift?: number;
  /** Lớp tô viền ngoài (vd `stroke-pink`: bạn cùng phòng đang kéo). */
  ring?: string;
  className?: string;
}

/** Một mảnh cắt từ tranh minh hoạ, viền mực + bóng kiểu nhãn dán. */
export function ArtPiece({
  scene,
  clipId,
  c,
  r,
  x,
  y,
  scale = 1,
  angle = 0,
  lift = 0,
  ring,
  className,
}: ArtPieceProps) {
  const { cell } = ART_SCENE;
  const d = artPiece(c, r);
  const rot = angle ? `rotate(${angle} ${c * cell + cell / 2} ${r * cell + cell / 2})` : undefined;
  return (
    <g
      transform={`translate(${r1(x - c * cell * scale)} ${r1(y - r * cell * scale)}) scale(${scale})`}
      className={className}
    >
      <clipPath id={clipId}>
        <path d={d} transform={rot} />
      </clipPath>
      <path
        d={d}
        transform={`translate(0 ${r1((3 + lift) / scale)})${rot ? ` ${rot}` : ""}`}
        className={lift > 0 ? "fill-ink/25" : "fill-ink/30"}
      />
      {ring && <path d={d} transform={rot} className={ring} strokeWidth={8 / scale} />}
      <g clipPath={`url(#${clipId})`}>
        <use href={`#${scene}`} transform={rot} />
      </g>
      <path d={d} transform={rot} className="stroke-ink" strokeWidth={2.2 / scale} {...INKED} />
    </g>
  );
}

/** Chỗ trống trên bảng: mặt bảng mực, tranh mờ, nét phấn đứt theo hình mảnh (toạ độ tranh). */
function ArtHole({
  scene,
  clipId,
  c,
  r,
  scale = 1,
}: {
  scene: string;
  clipId: string;
  c: number;
  r: number;
  scale?: number;
}) {
  const d = artPiece(c, r);
  return (
    <g>
      <clipPath id={clipId}>
        <path d={d} />
      </clipPath>
      <path d={d} className="fill-ink" />
      <g clipPath={`url(#${clipId})`} opacity={0.2}>
        <use href={`#${scene}`} />
      </g>
      <path
        d={d}
        className="stroke-paper/60"
        strokeWidth={1.6 / scale}
        strokeDasharray={`${r1(4 / scale)} ${r1(4 / scale)}`}
        {...INKED}
      />
    </g>
  );
}

/** Nét nối giữa các mảnh đã nằm trên bảng (đường viền mọi mảnh, mực nhạt). */
function seams(): string {
  const out: string[] = [];
  for (let r = 0; r < ART_SCENE.rows; r++) {
    for (let c = 0; c < ART_SCENE.cols; c++) out.push(artPiece(c, r));
  }
  return out.join("");
}

/* ------------------------------------------------------------------------------------------------
 * Chi tiết nhỏ dùng chung
 * ---------------------------------------------------------------------------------------------- */

/** Mũi tên con trỏ của người cùng phòng (cùng hình với CursorLayer), đầu nhọn tại (0, 0). */
function CursorArrow({
  x,
  y,
  fill,
  scale = 1,
  className,
}: {
  x: number;
  y: number;
  /** Lớp tô (vd `fill-pink`) hoặc mã màu avatar (chơi chung, tính lúc chạy). */
  fill: string;
  scale?: number;
  className?: string;
}) {
  const isHex = fill.startsWith("#");
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`}>
      <g className={className}>
        <path d="M0 3.2V21.7L5.2 17l3.4 7.6 3.6-1.6-3.3-7.4h7.1z" className="fill-ink" />
        <path
          d="M0 0V18.5L5.2 13.8l3.4 7.6 3.6-1.6-3.3-7.4h7.1z"
          fill={isHex ? fill : undefined}
          className={cn("stroke-ink", !isHex && fill)}
          strokeWidth={2.2}
          {...INKED}
        />
      </g>
    </g>
  );
}

/** Ngôi sao 4 cánh lấp lánh (tâm 0, 0). */
function Sparkle({ r, className }: { r: number; className?: string }) {
  const k = r * 0.28;
  return (
    <path
      d={`M0 ${-r}C${k} ${-k} ${k} ${-k} ${r} 0C${k} ${k} ${k} ${k} 0 ${r}C${-k} ${k} ${-k} ${k} ${-r} 0C${-k} ${-k} ${-k} ${-k} 0 ${-r}Z`}
      className={cn("fill-sun stroke-ink", className)}
      strokeWidth={1.8}
      {...INKED}
    />
  );
}

/** id an toàn cho SVG từ `useId` (bỏ dấu ":" của React). */
function useSvgId(): string {
  return useId().replace(/[^A-Za-z0-9_-]/g, "");
}

/* ------------------------------------------------------------------------------------------------
 * Banner màn chọn tranh
 * ---------------------------------------------------------------------------------------------- */

/** Khay trong banner: khung 250 × 200, tranh 4 × 3 ô 42 (tỉ lệ 0,7) đặt ở (30, 38). */
const BT = { s: 0.7, ox: 30, oy: 38 } as const;
const btx = (c: number) => BT.ox + ART_SCENE.cell * BT.s * c;
const bty = (r: number) => BT.oy + ART_SCENE.cell * BT.s * r;

function BannerTray({ uid }: { uid: string }) {
  const scene = `${uid}-scene`;
  const s = BT.s;
  return (
    <svg viewBox="0 0 250 200" aria-hidden fill="none" className="block h-full w-auto" {...INKED}>
      <defs>
        <g id={scene}>
          <JigsawScene />
        </g>
      </defs>
      <g transform="rotate(3 118 100)">
        {/* Khung gỗ + bóng nhãn dán */}
        <rect x={14} y={29} width={200} height={156} rx={14} className="fill-ink/30" />
        <rect
          x={14}
          y={23}
          width={200}
          height={156}
          rx={14}
          className="fill-identify stroke-ink"
          strokeWidth={3.5}
        />
        <path
          d="M34 29q30-3 60 0M124 173q34 3 66-1M19 64q-2 22 0 44M209 74q2 30 0 56"
          className="stroke-ink/20"
          strokeWidth={1.6}
        />
        <rect x={30} y={38} width={168} height={126} rx={5} className="fill-ink" />
        {/* Tranh trên bảng: mảnh đã ghép, nét nối mờ, 3 chỗ trống */}
        <g transform={`translate(${BT.ox} ${BT.oy}) scale(${s})`}>
          <use href={`#${scene}`} />
          <path d={seams()} className="stroke-ink/25" strokeWidth={1.2 / s} />
          <ArtHole scene={scene} clipId={`${uid}-h11`} c={1} r={1} scale={s} />
          <ArtHole scene={scene} clipId={`${uid}-h32`} c={3} r={2} scale={s} />
          <ArtHole scene={scene} clipId={`${uid}-h00`} c={0} r={0} scale={s} />
        </g>
        {/* Mảnh (3, 2) nằm lệch trên mép khung; mảnh (0, 0) bị xoay (Chuyên gia) */}
        <ArtPiece
          scene={scene}
          clipId={`${uid}-p32`}
          c={3}
          r={2}
          x={btx(3) + 34}
          y={bty(2) + 20}
          scale={s}
          angle={-14}
        />
        <ArtPiece
          scene={scene}
          clipId={`${uid}-p00`}
          c={0}
          r={0}
          x={182}
          y={2}
          scale={s}
          angle={90}
        />
        {/* Mảnh (1, 1) đang được bạn kéo: nổi lên, viền màu ghế (sky), con trỏ bám theo */}
        <ArtPiece
          scene={scene}
          clipId={`${uid}-p11`}
          c={1}
          r={1}
          x={btx(1) + 22}
          y={bty(1) - 30}
          scale={s}
          lift={7}
          ring="stroke-sky"
        />
        <CursorArrow x={btx(2) + 14} y={bty(1) - 2} fill="fill-sky" className="fx fx-float" />
        <g transform={`translate(${btx(1) + 6} ${bty(1) + 22})`}>
          <Sparkle r={6} className="fx fx-sparkle" />
        </g>
      </g>
    </svg>
  );
}

/** Mảnh rời vẽ phấn trôi ở dải giữa banner (màn rộng): x, y, góc, bốn cạnh. */
const FLOATERS: readonly { x: number; y: number; a: number; e: ArtEdges }[] = [
  { x: 40, y: 70, a: -12, e: [1, -1, 0, 1] },
  { x: 120, y: 36, a: 10, e: [-1, 1, 1, 0] },
  { x: 200, y: 78, a: -4, e: [1, 1, -1, -1] },
  { x: 282, y: 40, a: 16, e: [0, -1, 1, 1] },
  { x: 360, y: 74, a: -18, e: [-1, 1, 1, -1] },
];

interface JigsawBannerProps {
  /**
   * Chữ đặt bên trái (tiêu đề `h1`, mô tả…, do màn chọn truyền vào, chữ màu `text-ink` sẵn). Không
   * có thì banner chỉ còn hình, căn giữa.
   */
  children?: ReactNode;
  className?: string;
}

/**
 * Banner đầu màn chọn tranh: dải nhãn dán màu pink (giống nhau ở sáng/tối, chữ mực 8,9:1), bên phải
 * là khay ghép (tranh minh hoạ trên mặt bảng mực, 3 chỗ trống, một mảnh xoay, một mảnh đang được
 * bạn kéo bằng con trỏ sky) và linh vật Não Rizz (từ `sm`). Cao 136 px trên điện thoại, 176 px từ
 * `sm`, 208 px từ `lg` (thêm dải mảnh phấn trôi giữa chữ và hình).
 */
export function JigsawBanner({ children, className }: JigsawBannerProps) {
  const uid = useSvgId();
  return (
    <div
      className={cn(
        "relative isolate flex h-34 overflow-hidden rounded-3xl border-[3.5px] border-sticker bg-pink text-ink shadow-sticker sm:h-44 lg:h-52",
        className,
      )}
    >
      {/* Nền: lưới chấm phấn + vệt sáng */}
      <div
        aria-hidden
        className="absolute inset-0 -z-10 [background-image:radial-gradient(ellipse_at_12%_10%,rgb(255_255_255/0.34),transparent_55%),radial-gradient(rgb(255_255_255/0.34)_1.4px,transparent_1.6px)] [background-size:100%_100%,16px_16px]"
      />
      {/* Màn rộng: dải mảnh phấn trôi giữa chữ và hình */}
      <svg
        aria-hidden
        viewBox="0 0 400 120"
        className="pointer-events-none absolute inset-y-0 left-[38%] -z-10 hidden h-full w-[30%] lg:block"
        preserveAspectRatio="xMidYMid meet"
        fill="none"
        {...INKED}
      >
        <path
          d="M10 86C70 30 120 104 190 58S320 20 390 70"
          className="stroke-paper/45"
          strokeWidth={2.5}
          strokeDasharray="2 9"
        />
        {FLOATERS.map((f) => (
          <path
            key={f.x}
            transform={`translate(${f.x} ${f.y}) rotate(${f.a})`}
            d={artPiecePath(-15, -15, 30, 30, f.e)}
            className="fill-paper/12 stroke-paper/55"
            strokeWidth={2.5}
          />
        ))}
      </svg>
      {children && (
        <div className="flex min-w-0 flex-1 flex-col justify-center gap-1 py-3 pr-1 pl-4 sm:pl-6 lg:pl-8">
          {children}
        </div>
      )}
      <div
        aria-hidden
        className={cn("flex h-full shrink-0 items-end pr-2 sm:pr-4", !children && "mx-auto")}
      >
        <BannerTray uid={uid} />
        <BrainMascot
          mood="grin"
          className="char-idle mb-1 -ml-6 hidden h-[72%] w-auto sm:block lg:-ml-4"
        />
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------------------------------------
 * Hình hướng dẫn (hộp "Cách chơi")
 * ---------------------------------------------------------------------------------------------- */

/** Ô giấy viền mực 116 × 116 làm nền chung cho hình hướng dẫn; tranh minh hoạ nằm sẵn trong defs. */
function RuleTile({
  uid,
  children,
  className,
}: {
  uid: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 116 116"
      aria-hidden
      fill="none"
      className={cn("block", className)}
      {...INKED}
    >
      <defs>
        <g id={`${uid}-scene`}>
          <JigsawScene />
        </g>
        <clipPath id={`${uid}-tile`}>
          <rect x={3} y={3} width={110} height={110} rx={8.5} />
        </clipPath>
      </defs>
      <rect x={1.5} y={1.5} width={113} height={113} rx={10} className="fill-paper" />
      <g clipPath={`url(#${uid}-tile)`}>{children}</g>
      <rect
        x={1.5}
        y={1.5}
        width={113}
        height={113}
        rx={10}
        className="stroke-ink"
        strokeWidth={3}
      />
    </svg>
  );
}

export type JigsawRule = "drag" | "snap" | "group" | "rotate";

/** Mũi tên xoay theo chiều kim đồng hồ quanh (cx, cy), nét mực + sun. */
function RotateArrow({ cx, cy, r }: { cx: number; cy: number; r: number }) {
  const at = (deg: number) => {
    const a = (deg * Math.PI) / 180;
    return [r1(cx + r * Math.cos(a)), r1(cy + r * Math.sin(a))] as const;
  };
  const [sx, sy] = at(200);
  const [ex, ey] = at(320);
  const d = `M${sx} ${sy}A${r} ${r} 0 0 1 ${ex} ${ey}M${ex} ${ey}l-8.7 -2.3M${ex} ${ey}l-0.8 -9`;
  return (
    <>
      <path d={d} className="stroke-ink" strokeWidth={6.5} />
      <path d={d} className="stroke-sun" strokeWidth={3.2} />
    </>
  );
}

/**
 * Hình hướng dẫn trên ô giấy 116 × 116, mảnh cắt từ tranh minh hoạ:
 * - `drag`: kéo mảnh từ chỗ cũ (nét đứt) theo đường cong, con trỏ đang nắm.
 * - `snap`: mảnh tới gần đúng chỗ trên bảng thì hít vào (vạch hút sun, chỗ trống nét phấn đứt).
 * - `group`: hai mảnh kề đúng đã dính thành nhóm (khung nét đứt), kéo một mảnh là cả nhóm đi theo.
 * - `rotate`: Chuyên gia — mảnh bị xoay; chạm nhẹ (không kéo) để xoay 90° theo chiều kim đồng hồ.
 * Nên đặt cỡ 96–128 px (`size-24`…`size-32`).
 */
export function JigsawRuleArt({ rule, className }: { rule: JigsawRule; className?: string }) {
  const uid = useSvgId();
  const scene = `${uid}-scene`;
  const id = (k: string) => `${uid}-${k}`;

  if (rule === "drag") {
    const s = 0.62;
    return (
      <RuleTile uid={uid} className={className}>
        {/* Chỗ cũ (nét đứt) → đường kéo → mảnh đang nắm */}
        <g transform={`translate(${r1(12 - 120 * s)} ${r1(62 - 60 * s)}) scale(${s})`}>
          <path
            d={artPiece(2, 1)}
            className="fill-ink/8 stroke-ink/45"
            strokeWidth={2 / s}
            strokeDasharray={`${r1(4 / s)} ${r1(3.5 / s)}`}
          />
        </g>
        <path
          d="M32 80Q30 40 66 36"
          className="stroke-ink/45"
          strokeWidth={2.2}
          strokeDasharray="3 5"
        />
        <path d="M50 20l-8-3M46 30h-9" className="stroke-ink/45" strokeWidth={2.2} />
        <ArtPiece
          scene={scene}
          clipId={id("p")}
          c={2}
          r={1}
          x={60}
          y={18}
          scale={s}
          angle={-6}
          lift={4}
        />
        <CursorArrow x={84} y={44} fill="fill-sun" scale={0.95} />
      </RuleTile>
    );
  }

  if (rule === "snap") {
    // Góc trên phải bảng (ô 30): mảnh (1..3, 0..1) đã ghép, chỗ (3, 0) còn trống, mảnh mặt trời tới gần
    const s = 0.5;
    const cell = ART_SCENE.cell * s;
    const gx = 14;
    const gy = 50;
    const px = (c: number) => gx + (c - 1) * cell;
    const py = (r: number) => gy + r * cell;
    return (
      <RuleTile uid={uid} className={className}>
        {/* Khung gỗ + mặt bảng, chạy ra ngoài mép trái và mép dưới ô giấy */}
        <rect
          x={-20}
          y={42}
          width={132}
          height={100}
          rx={9}
          className="fill-identify stroke-ink"
          strokeWidth={2.5}
        />
        <rect x={-20} y={gy} width={px(4) + 20} height={90} rx={3} className="fill-ink" />
        {(
          [
            [1, 0],
            [2, 0],
            [1, 1],
            [2, 1],
            [3, 1],
          ] as const
        ).map(([c, r]) => (
          <ArtPiece
            key={`${c}${r}`}
            scene={scene}
            clipId={id(`b${c}${r}`)}
            c={c}
            r={r}
            x={px(c)}
            y={py(r)}
            scale={s}
            lift={-3}
          />
        ))}
        {/* Chỗ trống: tranh mờ + nét phấn đứt, viền sun = đích sẽ hít vào */}
        <g transform={`translate(${r1(gx - ART_SCENE.cell * s)} ${gy}) scale(${s})`}>
          <ArtHole scene={scene} clipId={id("h")} c={3} r={0} scale={s} />
          <path d={artPiece(3, 0)} className="stroke-sun" strokeWidth={3.2 / s} />
        </g>
        {/* Mảnh tới gần (lệch chưa tới 1/3 mảnh) + vạch hút */}
        <ArtPiece
          scene={scene}
          clipId={id("p")}
          c={3}
          r={0}
          x={px(3) - 7}
          y={py(0) - 13}
          scale={s}
          angle={-5}
          lift={4}
        />
        <path d="M99 64q5 3 5 9M91 72q4 4 3 9" className="stroke-ink" strokeWidth={5.5} />
        <path d="M99 64q5 3 5 9M91 72q4 4 3 9" className="stroke-sun" strokeWidth={2.6} />
        <g transform="translate(30 24)">
          <Sparkle r={8} className="fx fx-sparkle" />
        </g>
      </RuleTile>
    );
  }

  if (rule === "group") {
    const s = 0.55;
    const cell = ART_SCENE.cell * s;
    return (
      <RuleTile uid={uid} className={className}>
        {/* Khung nét đứt quanh cả nhóm + vệt chuyển động phía sau */}
        <rect
          x={18}
          y={30}
          width={88}
          height={58}
          rx={12}
          className="stroke-ink/45"
          strokeWidth={2}
          strokeDasharray="5 4"
        />
        <path d="M13 48h-6M14 58H4M13 68h-6" className="stroke-ink/45" strokeWidth={2.2} />
        <ArtPiece scene={scene} clipId={id("a")} c={0} r={1} x={28} y={42} scale={s} lift={4} />
        <ArtPiece
          scene={scene}
          clipId={id("b")}
          c={1}
          r={1}
          x={28 + cell}
          y={42}
          scale={s}
          lift={4}
        />
        <g transform={`translate(${r1(28 + cell)} 40)`}>
          <Sparkle r={7} className="fx fx-sparkle" />
        </g>
        <CursorArrow x={44} y={60} fill="fill-sun" scale={0.95} />
        {/* Mũi tên: cả nhóm đi cùng nhau */}
        <path d="M70 102h28m0 0-6-5m6 5-6 5" className="stroke-ink" strokeWidth={2.6} />
        <path d="M26 102h28" className="stroke-ink/35" strokeWidth={2.6} strokeDasharray="3 5" />
      </RuleTile>
    );
  }

  // rotate
  const s = 0.62;
  const half = (ART_SCENE.cell * s) / 2;
  const cx = 58;
  const cy = 62;
  return (
    <RuleTile uid={uid} className={className}>
      <ArtPiece
        scene={scene}
        clipId={id("p")}
        c={2}
        r={1}
        x={cx - half}
        y={cy - half}
        scale={s}
        angle={-90}
      />
      <RotateArrow cx={cx} cy={cy} r={38} />
      {/* Chạm nhẹ: điểm chạm + vòng sóng ở góc dưới phải mảnh */}
      <circle cx={cx + 16} cy={cy + 18} r={5} className="fill-paper stroke-ink" strokeWidth={2} />
      <circle
        cx={cx + 16}
        cy={cy + 18}
        r={10}
        className="stroke-ink/55"
        strokeWidth={2}
        strokeDasharray="3 3"
      />
    </RuleTile>
  );
}

/* ------------------------------------------------------------------------------------------------
 * Màn thắng
 * ---------------------------------------------------------------------------------------------- */

/** Hạt bụi phấn rơi quanh khung (toạ độ lớp trang trí 400 × 330). */
const CONFETTI: readonly { x: number; y: number; s: number; c: string }[] = [
  { x: 48, y: 6, s: 6, c: "fill-pink" },
  { x: 104, y: 2, s: 5, c: "fill-sky [animation-delay:0.7s]" },
  { x: 168, y: 10, s: 6, c: "fill-sun [animation-delay:1.3s]" },
  { x: 236, y: 4, s: 5.5, c: "fill-mint [animation-delay:0.4s]" },
  { x: 300, y: 12, s: 6, c: "fill-grape [animation-delay:1.8s]" },
  { x: 372, y: 40, s: 5, c: "fill-pink [animation-delay:1s]" },
  { x: 14, y: 70, s: 5, c: "fill-sun [animation-delay:1.6s]" },
  { x: 386, y: 150, s: 5, c: "fill-sky [animation-delay:2.1s]" },
];

/** Chỗ con trỏ các bạn quanh khung (tối đa 4), % theo khung ngoài + góc nghiêng. */
const WIN_CURSORS = [
  { left: "2%", top: "40%", r: -14 },
  { left: "90%", top: "30%", r: 12 },
  { left: "8%", top: "84%", r: -6 },
  { left: "58%", top: "1%", r: 18 },
] as const;

/** Huy hiệu hoa hồng (rosette) sun có hai dải ruy băng và một mảnh ghép giấy ở giữa. */
function Rosette() {
  const ring = Array.from({ length: 24 }, (_, i) => {
    const a = (i * Math.PI) / 12;
    const rr = i % 2 === 0 ? 34 : 29.5;
    return `${r1(40 + rr * Math.cos(a))} ${r1(40 + rr * Math.sin(a))}`;
  }).join("L");
  return (
    <svg viewBox="0 0 80 100" aria-hidden fill="none" className="block size-full" {...INKED}>
      <path d="M26 58L14 94l13-5 8 10 7-36Z" className="fill-memorize stroke-ink" strokeWidth={3} />
      <path d="M54 58l12 36-13-5-8 10-7-36Z" className="fill-pink stroke-ink" strokeWidth={3} />
      <path d={`M${ring}Z`} className="fill-sun stroke-ink" strokeWidth={3} />
      <circle
        cx={40}
        cy={40}
        r={22}
        className="stroke-ink/40"
        strokeWidth={2}
        strokeDasharray="3 3.5"
      />
      <path
        d={artPiecePath(29, 29, 22, 22, [1, -1, 1, 1])}
        className="fill-paper stroke-ink"
        strokeWidth={2.6}
      />
    </svg>
  );
}

interface JigsawWinFrameProps {
  /**
   * Cả bức tranh đã ghép (tỉ lệ 4:3, màn thắng tự vẽ: canvas / `<img>` / SVG), giãn đầy ô 4:3 bên
   * trong khung. Khung chỉ lo viền gỗ và trang trí.
   */
  children: ReactNode;
  /**
   * Chơi chung: màu avatar của những người trong phòng (`avatarColor(seat)`, tối đa 4), vẽ thành
   * con trỏ bay lượn quanh khung.
   */
  cursors?: readonly string[];
  className?: string;
}

/**
 * Khung tranh màn thắng: khung gỗ (identify, viền + bóng `sticker`) bật lên (`fx-win-pop`), viền mực
 * quanh tranh, huy hiệu rosette rơi xuống góc trên trái (`fx-crown-drop`), Não Rizz nhảy mừng góc
 * dưới phải (`char-win`), lấp lánh và bụi phấn rơi; chơi chung thêm con trỏ màu từng người. Tự chừa
 * lề cho trang trí (khung ngoài ≈ 400 : 330), nên rộng 240–560 px. Chuyển động tự tắt khi giảm
 * chuyển động.
 */
export function JigsawWinFrame({ children, cursors, className }: JigsawWinFrameProps) {
  return (
    <div className={cn("relative isolate px-[6%] pt-[7%] pb-[8%]", className)}>
      {/* Bụi phấn + lấp lánh (sau khung) */}
      <svg
        aria-hidden
        viewBox="0 0 400 330"
        fill="none"
        className="pointer-events-none absolute inset-0 -z-10 size-full"
        {...INKED}
      >
        {CONFETTI.map((p) => (
          <rect
            key={`${p.x}-${p.y}`}
            x={p.x}
            y={p.y}
            width={p.s}
            height={p.s * 1.6}
            rx={1}
            className={cn("fx fx-confetti stroke-ink", p.c)}
            strokeWidth={1.2}
          />
        ))}
        <g transform="translate(378 22)">
          <Sparkle r={12} className="fx fx-sparkle" />
        </g>
        <g transform="translate(22 300)">
          <Sparkle r={9} className="fx fx-sparkle [animation-delay:0.6s]" />
        </g>
        <g transform="translate(330 318)">
          <Sparkle r={6} className="fx fx-sparkle [animation-delay:1.1s]" />
        </g>
      </svg>

      <div className="fx-win-pop relative rounded-[22px] border-[3.5px] border-sticker bg-identify p-[3.5%] shadow-sticker">
        {/* Vân gỗ dọc bốn cạnh */}
        <svg
          aria-hidden
          viewBox="0 0 100 75"
          preserveAspectRatio="none"
          className="pointer-events-none absolute inset-0 size-full"
          fill="none"
        >
          <path
            d="M10 1.4q18-.8 34 0M60 1.6q14-.6 30 .2M14 73.6q20 .8 40 0M66 73.4q12 .6 22-.2M1.2 14q-.4 10 0 20M98.8 40q.4 12 0 22"
            className="stroke-ink/20"
            strokeWidth={1.6}
            vectorEffect="non-scaling-stroke"
            strokeLinecap="round"
          />
        </svg>
        <div className="relative aspect-[4/3] overflow-hidden rounded-xl border-[3px] border-ink bg-ink">
          {children}
        </div>
      </div>

      {/* Huy hiệu rơi xuống góc trên trái */}
      <div
        aria-hidden
        className="fx-crown-drop pointer-events-none absolute top-0 left-[1%] aspect-[4/5] w-[17%]"
      >
        <Rosette />
      </div>
      {/* Não Rizz nhảy mừng góc dưới phải */}
      <span
        aria-hidden
        className="char-win pointer-events-none absolute right-0 bottom-0 block aspect-square w-[23%]"
      >
        <BrainMascot mood="grin" className="size-full" />
      </span>
      {cursors?.slice(0, 4).map((color, i) => {
        const p = WIN_CURSORS[i] ?? WIN_CURSORS[0];
        return (
          <svg
            key={`${color}-${p.left}`}
            aria-hidden
            viewBox="-2 -2 24 30"
            className="pointer-events-none absolute w-[6%]"
            style={{ left: p.left, top: p.top, rotate: `${p.r}deg` }}
          >
            <CursorArrow x={0} y={0} fill={color} className="fx fx-float" />
          </svg>
        );
      })}
    </div>
  );
}

/* ------------------------------------------------------------------------------------------------
 * Icon thanh công cụ (nét như lucide: 24 × 24, `currentColor`)
 * ---------------------------------------------------------------------------------------------- */

interface ToolIconProps {
  className?: string;
  /** Độ dày nét, mặc định 2 (như lucide); nút công cụ của Arcade dùng 2,4. */
  strokeWidth?: number;
}

/**
 * Icon lọc "chỉ mảnh viền": khung vuông chia 4 mảnh viền (có nút lồi nhỏ), ô giữa nét đứt (mảnh
 * giữa bị ẩn). Lucide không có icon hợp nghĩa.
 */
export function EdgePiecesIcon({ className, strokeWidth = 2 }: ToolIconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      className={cn("size-6", className)}
      {...INKED}
    >
      <rect x={3} y={3} width={18} height={18} rx={2.5} />
      <rect x={8} y={8} width={8} height={8} rx={1} strokeDasharray="2 2.6" />
      <path d="M12 3v1.3a1.3 1.3 0 0 1 0 2.4V8M12 16v1.3a1.3 1.3 0 0 0 0 2.4V21M3 12h1.3a1.3 1.3 0 0 0 2.4 0H8M16 12h1.3a1.3 1.3 0 0 1 2.4 0H21" />
    </svg>
  );
}

/** Icon bật/tắt "tranh mờ trên bảng": khung tranh, mặt trời + đồi vẽ nét đứt. */
export function GhostPictureIcon({ className, strokeWidth = 2 }: ToolIconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      className={cn("size-6", className)}
      {...INKED}
    >
      <rect x={3} y={4} width={18} height={16} rx={2.5} />
      <circle cx={15.5} cy={9.5} r={1.9} strokeDasharray="1.5 1.7" />
      <path d="m3.5 17 4.8-4.8 4 4 2.4-2.4 5 5" strokeDasharray="2 2.4" />
    </svg>
  );
}
