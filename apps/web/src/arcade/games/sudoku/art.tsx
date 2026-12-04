import { type ReactNode, useId } from "react";
import { BrainMascot } from "@/components/brand";
import { cn } from "@/lib/utils";
import { cageOutline, type GridCell } from "./board-geometry";

/*
 * Hình vẽ của game Sudoku (CR-030): banner màn chọn, minh hoạ luật cho hộp "Cách chơi", hình màn
 * thắng. Phong cách "bảng con": mặt bảng mực (ink) trong khung gỗ (identify), số viết phấn (paper),
 * số người chơi điền màu mint (khớp `text-highlight` ở chế độ tối), ô đang chọn màu sun, lồng Killer
 * nét đứt kèm tổng nhỏ ở góc trên trái, ô / con trỏ của bạn cùng phòng theo màu avatar.
 *
 * Toàn màu thương hiệu (giống nhau ở sáng/tối) và luôn có viền mực, nên đặt được trên thẻ giấy, thẻ
 * tối hay mặt bảng. Chỉ trang trí (aria-hidden): không có chữ, chữ (nếu cần) nhận qua props.
 * Chuyển động dùng lớp `char-` / `fx-` có sẵn (characters.css) nên tự tắt khi giảm chuyển động.
 *
 * Bản mẫu và đặc tả: canvas "Brain Rizz — Arcade", trang Sudoku; ui-ux.md mục 6.14.
 */

/** Lời giải mẫu (hợp lệ) dùng chung cho mọi hình: hàng 0 → 8, mỗi hàng 9 chữ số. */
const SOL = "825643197719258643364197258193572486648931572257486931571824369482369715936715824";
const sol = (r: number, c: number) => Number(SOL[r * 9 + c]);

/**
 * Chia lồng Killer khớp `SOL` (mỗi ký tự là mã lồng của một ô, base 36), dùng cho hình màn thắng.
 * Mỗi lồng 1–4 ô liền nhau, không trùng chữ số.
 */
const CAGE_MAP =
  "oo7d000aaoo7dcciaahh73iii8rhgp3qq888fgpp5jjj4fg555nnj4fg6ll1144f966kk1b299eeemmb2";

/** Nét mực tròn đầu cho mọi hình. */
const INKED = { strokeLinecap: "round", strokeLinejoin: "round" } as const;

type Cell = GridCell;

/** Ô trên cùng bên trái của lồng (chỗ đặt tổng). */
function cageAnchor(cells: readonly Cell[]): Cell {
  return [...cells].sort((a, b) => a[0] - b[0] || a[1] - b[1])[0] ?? [0, 0];
}

/** Chữ số viết tay (Baloo 2), căn giữa theo tâm (dy ≈ nửa chiều cao chữ số). */
function Digit({
  x,
  y,
  n,
  size,
  className,
}: {
  x: number;
  y: number;
  n: number | string;
  size: number;
  className?: string;
}) {
  return (
    <text
      x={x}
      y={y}
      dy="0.35em"
      textAnchor="middle"
      fontSize={size}
      fontWeight={800}
      stroke="none"
      className={cn("font-display", className)}
    >
      {n}
    </text>
  );
}

/** Tổng lồng ở góc trên trái, có mảng nền cùng màu mặt bảng để "cắt" nét đứt. */
function CageSum({
  x,
  y,
  sum,
  size,
  plate,
  className,
}: {
  /** Góc trên trái của viền lồng (đã thụt). */
  x: number;
  y: number;
  sum: number;
  size: number;
  /** Lớp tô mảng nền (màu mặt bảng / giấy); nhiều lớp thì chồng theo thứ tự (vd. giấy + tô sun). */
  plate: string | readonly string[];
  className?: string;
}) {
  const w = String(sum).length * size * 0.58 + size * 0.36;
  return (
    <g stroke="none">
      {(typeof plate === "string" ? [plate] : plate).map((fill) => (
        <rect
          key={fill}
          x={x - size * 0.18}
          y={y - size * 0.22}
          width={w}
          height={size * 1.06}
          className={fill}
        />
      ))}
      <text
        x={x}
        y={y}
        dy="0.62em"
        fontSize={size}
        fontWeight={800}
        className={cn("font-display", className)}
      >
        {sum}
      </text>
    </g>
  );
}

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
  /** Lớp tô màu người chơi (vd. `fill-pink`) hoặc mã màu avatar (chơi chung, tính lúc chạy). */
  fill: string;
  scale?: number;
  className?: string;
}) {
  const isHex = fill.startsWith("#");
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`}>
      <g className={className}>
        <path
          d="M0 3.2V21.7L5.2 17l3.4 7.6 3.6-1.6-3.3-7.4h7.1z"
          className="fill-ink"
          stroke="none"
        />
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

/** Viên phấn nằm ngang, đầu viết tại (0, 0), thân kéo về bên phải. */
function ChalkStick({ length = 34, thick = 9 }: { length?: number; thick?: number }) {
  return (
    <>
      <rect
        x={0}
        y={-thick / 2}
        width={length}
        height={thick}
        rx={thick / 2}
        className="fill-paper stroke-ink"
        strokeWidth={2.2}
      />
      <path
        d={`M${thick * 0.75} ${-thick / 2 + 1.2}v${thick - 2.4}`}
        className="stroke-ink/25"
        strokeWidth={1.4}
      />
    </>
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

/* ------------------------------------------------------------------------------------------------
 * Banner màn chọn chế độ / độ khó
 * ---------------------------------------------------------------------------------------------- */

/** Bảng con trong banner: khung 220×200, góc trên trái của một bàn 9×9 (khối 3×3 + một cột). */
const BN = { cell: 40, gx: 34, gy: 40 } as const;
const bx = (c: number) => BN.gx + BN.cell * c;
const by = (r: number) => BN.gy + BN.cell * r;

const BANNER_GIVENS: readonly Cell[] = [
  [0, 2],
  [1, 2],
  [2, 0],
  [2, 3],
];
const BANNER_ENTRIES: readonly Cell[] = [
  [0, 0],
  [1, 3],
  [2, 1],
];
const BANNER_CAGES: readonly (readonly Cell[])[] = [
  [
    [0, 0],
    [0, 1],
    [1, 0],
    [1, 1],
  ],
  [
    [0, 3],
    [1, 3],
  ],
];
/** Ô mình đang chọn (1, 1): tô hàng / cột / khối. */
const BANNER_PEERS = `M${bx(0)} ${by(1)}H${bx(4) + 2}V${by(2)}H${bx(0)}Z M${bx(1)} ${by(0)}H${bx(2)}V${by(3) + 14}H${bx(1)}Z M${bx(0)} ${by(0)}H${bx(3)}V${by(3)}H${bx(0)}Z`;

function BannerSlate({ uid }: { uid: string }) {
  const clip = `${uid}-face`;
  return (
    <svg viewBox="0 0 220 200" aria-hidden fill="none" className="block h-full w-auto" {...INKED}>
      <defs>
        <clipPath id={clip}>
          <rect x={24} y={30} width={172} height={144} rx={7} />
        </clipPath>
      </defs>
      <g transform="rotate(3 110 104)">
        {/* Khung gỗ + bóng nhãn dán */}
        <rect x={12} y={24} width={196} height={168} rx={14} className="fill-ink/30" />
        <rect
          x={12}
          y={18}
          width={196}
          height={168}
          rx={14}
          className="fill-identify stroke-ink"
          strokeWidth={3.5}
        />
        <path
          d="M30 24q30-3 60 0M120 181q34 3 66-1M17 60q-2 22 0 44M203 70q2 30 0 56"
          className="stroke-ink/20"
          strokeWidth={1.6}
        />
        <rect x={24} y={30} width={172} height={144} rx={7} className="fill-ink" />
        <g clipPath={`url(#${clip})`}>
          {/* Bụi phấn loang */}
          <ellipse cx={70} cy={150} rx={46} ry={14} className="fill-paper/6" />
          <ellipse cx={160} cy={58} rx={30} ry={12} className="fill-paper/5" />
          <path d={BANNER_PEERS} className="fill-paper/10" />
          {/* Ô mình chọn (sun) */}
          <rect
            x={bx(1) + 2}
            y={by(1) + 2}
            width={BN.cell - 4}
            height={BN.cell - 4}
            rx={4}
            className="fill-sun/30 stroke-sun"
            strokeWidth={3}
          />
          {/* Lưới: nét mảnh, rồi viền khối dày */}
          <path
            d={`M${bx(1)} ${by(0)}V174M${bx(2)} ${by(0)}V174M${bx(0)} ${by(1)}H196M${bx(0)} ${by(2)}H196`}
            className="stroke-paper/25"
            strokeWidth={1.4}
          />
          <path
            d={`M${bx(0)} 174V${by(0)}H196M${bx(3)} ${by(0)}V174M${bx(0)} ${by(3)}H196`}
            className="stroke-paper/80"
            strokeWidth={3}
          />
          {/* Lồng Killer nét đứt + tổng */}
          {BANNER_CAGES.map((cells) => {
            const [r, c] = cageAnchor(cells);
            const sum = cells.reduce((t, [rr, cc]) => t + sol(rr, cc), 0);
            return (
              <g key={`${r}-${c}`}>
                <path
                  d={cageOutline(cells, BN.cell, BN.gx, BN.gy, 4)}
                  className="stroke-paper/70"
                  strokeWidth={1.8}
                  strokeDasharray="5 4"
                />
                <CageSum
                  x={bx(c) + 5}
                  y={by(r) + 5}
                  sum={sum}
                  size={9.5}
                  plate="fill-ink"
                  className="fill-paper"
                />
              </g>
            );
          })}
          {BANNER_GIVENS.map(([r, c]) => (
            <Digit
              key={`g${r}${c}`}
              x={bx(c) + 20}
              y={by(r) + 21}
              n={sol(r, c)}
              size={22}
              className="fill-paper"
            />
          ))}
          {BANNER_ENTRIES.map(([r, c]) => (
            <Digit
              key={`e${r}${c}`}
              x={bx(c) + 20}
              y={by(r) + 21}
              n={sol(r, c)}
              size={22}
              className="fill-mint"
            />
          ))}
          {/* Ghi chú bút chì của mình trong ô (0, 3): 6 và 9 (dưới tổng lồng) */}
          <Digit x={bx(3) + 31} y={by(0) + 21} n={6} size={9} className="fill-paper/70" />
          <Digit x={bx(3) + 31} y={by(0) + 33} n={9} size={9} className="fill-paper/70" />
          {/* Ô bạn cùng phòng đang chọn: viền màu + chấm ở góc */}
          <rect
            x={bx(2) + 2.5}
            y={by(2) + 2.5}
            width={BN.cell - 5}
            height={BN.cell - 5}
            rx={4}
            className="stroke-pink"
            strokeWidth={3.5}
          />
          <circle
            cx={bx(3) - 3}
            cy={by(2) + 3}
            r={5}
            className="fill-pink stroke-ink"
            strokeWidth={2}
          />
          <rect
            x={bx(3) + 2.5}
            y={by(0) + 2.5}
            width={BN.cell - 5}
            height={BN.cell - 5}
            rx={4}
            className="stroke-sky"
            strokeWidth={3.5}
          />
          <circle
            cx={bx(4) - 3}
            cy={by(0) + 3}
            r={5}
            className="fill-sky stroke-ink"
            strokeWidth={2}
          />
        </g>
        {/* Viên phấn nằm trên gờ khung dưới */}
        <g transform="translate(44 180) rotate(-4)">
          <ChalkStick length={32} thick={8} />
        </g>
        <CursorArrow x={142} y={150} fill="fill-pink" className="fx fx-float" />
        <CursorArrow x={176} y={66} fill="fill-sky" scale={0.92} />
      </g>
    </svg>
  );
}

interface SudokuBannerProps {
  /**
   * Chữ đặt bên trái (tiêu đề `h1`, mô tả…, do màn chọn truyền vào, chữ màu `text-ink` sẵn). Không
   * có thì banner chỉ còn hình, căn giữa.
   */
  children?: ReactNode;
  className?: string;
}

/**
 * Banner đầu màn chọn chế độ / độ khó: dải nhãn dán màu grape (giống nhau ở sáng/tối, chữ mực
 * 7,7:1), bên phải là bảng con Sudoku (lồng Killer, ô mình chọn, ô + con trỏ của hai bạn) và linh
 * vật Não Rizz (từ `sm`). Cao 136 px trên điện thoại, 176 px từ `sm`, 208 px từ `lg`.
 */
export function SudokuBanner({ children, className }: SudokuBannerProps) {
  const uid = useId().replace(/[^A-Za-z0-9_-]/g, "");
  return (
    <div
      className={cn(
        "relative isolate flex h-34 overflow-hidden rounded-3xl border-[3.5px] border-sticker bg-grape text-ink shadow-sticker sm:h-44 lg:h-52",
        className,
      )}
    >
      {/* Nền: lưới chấm phấn + vệt sáng */}
      <div
        aria-hidden
        className="absolute inset-0 -z-10 [background-image:radial-gradient(ellipse_at_12%_10%,rgb(255_255_255/0.32),transparent_55%),radial-gradient(rgb(255_255_255/0.32)_1.4px,transparent_1.6px)] [background-size:100%_100%,16px_16px]"
      />
      {/* Màn rộng: dải số phấn mờ giữa chữ và hình */}
      <svg
        aria-hidden
        viewBox="0 0 400 120"
        className="pointer-events-none absolute inset-y-0 left-[38%] -z-10 hidden h-full w-[30%] lg:block"
        preserveAspectRatio="xMidYMid meet"
      >
        <path
          d="M10 86C70 30 120 104 190 58S320 20 390 70"
          fill="none"
          className="stroke-paper/45"
          strokeWidth={2.5}
          strokeDasharray="2 9"
          strokeLinecap="round"
        />
        {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n, i) => (
          <Digit
            key={n}
            x={22 + i * 44}
            y={70 - Math.sin(i * 0.9) * 26}
            n={n}
            size={i % 3 === 1 ? 30 : 24}
            className="fill-paper/45"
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
        <BannerSlate uid={uid} />
        <BrainMascot
          mood="grin"
          className="char-idle mb-1 -ml-7 hidden h-[72%] w-auto sm:block lg:-ml-5"
        />
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------------------------------------
 * Minh hoạ luật (hộp "Cách chơi")
 * ---------------------------------------------------------------------------------------------- */

/** Ô giấy viền mực làm nền chung cho hình luật (116×116). */
function RuleTile({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <svg
      viewBox="0 0 116 116"
      aria-hidden
      fill="none"
      className={cn("block", className)}
      {...INKED}
    >
      <rect
        x={1.5}
        y={1.5}
        width={113}
        height={113}
        rx={10}
        className="fill-paper stroke-ink"
        strokeWidth={3}
      />
      {children}
    </svg>
  );
}

export type ClassicRule = "row" | "column" | "box" | "all";

/** Bàn 9×9 nhỏ trong hình luật cổ điển: ô 11, gốc (8, 8). */
const CR = { cell: 11, o: 8 } as const;
const crx = (c: number) => CR.o + CR.cell * c;

/**
 * Luật Sudoku cổ điển trên một bàn 9×9 nhỏ: mỗi **hàng** (sky), mỗi **cột** (mint), mỗi **khối 3×3**
 * (sun) có đủ 1–9, không lặp. `rule` chọn phần tô (mặc định `all`: cả ba, ô giao viền đậm), số chỉ
 * hiện trong phần được tô. Nên đặt cỡ 96–128 px (`size-24`…`size-32`).
 */
export function ClassicRuleArt({
  rule = "all",
  className,
}: {
  rule?: ClassicRule;
  className?: string;
}) {
  const R = 4;
  const C = 4;
  const inRow = (r: number) => r === R;
  const inCol = (_r: number, c: number) => c === C;
  const inBox = (r: number, c: number) => Math.floor(r / 3) === 1 && Math.floor(c / 3) === 1;
  const shown = (r: number, c: number) =>
    (rule === "row" || rule === "all") && inRow(r)
      ? true
      : (rule === "column" || rule === "all") && inCol(r, c)
        ? true
        : (rule === "box" || rule === "all") && inBox(r, c);
  const cells = Array.from({ length: 81 }, (_, i) => [Math.floor(i / 9), i % 9] as const).filter(
    ([r, c]) => shown(r, c),
  );
  const end = CR.o + CR.cell * 9;
  return (
    <RuleTile className={className}>
      {(rule === "row" || rule === "all") && (
        <rect x={CR.o} y={crx(R)} width={CR.cell * 9} height={CR.cell} className="fill-sky/70" />
      )}
      {(rule === "column" || rule === "all") && (
        <rect x={crx(C)} y={CR.o} width={CR.cell} height={CR.cell * 9} className="fill-mint/75" />
      )}
      {(rule === "box" || rule === "all") && (
        <rect
          x={crx(3)}
          y={crx(3)}
          width={CR.cell * 3}
          height={CR.cell * 3}
          className="fill-sun/85"
        />
      )}
      <path
        d={[1, 2, 4, 5, 7, 8]
          .map((k) => `M${crx(k)} ${CR.o}V${end}M${CR.o} ${crx(k)}H${end}`)
          .join("")}
        className="stroke-ink/25"
        strokeWidth={0.8}
      />
      <path
        d={`M${crx(3)} ${CR.o}V${end}M${crx(6)} ${CR.o}V${end}M${CR.o} ${crx(3)}H${end}M${CR.o} ${crx(6)}H${end}`}
        className="stroke-ink"
        strokeWidth={1.6}
      />
      <rect
        x={CR.o}
        y={CR.o}
        width={CR.cell * 9}
        height={CR.cell * 9}
        rx={1.5}
        className="stroke-ink"
        strokeWidth={2.2}
      />
      {rule === "all" && (
        <rect
          x={crx(C) + 0.8}
          y={crx(R) + 0.8}
          width={CR.cell - 1.6}
          height={CR.cell - 1.6}
          rx={1.5}
          className="stroke-ink"
          strokeWidth={1.8}
        />
      )}
      {cells.map(([r, c]) => (
        <Digit
          key={`${r}${c}`}
          x={crx(c) + CR.cell / 2}
          y={crx(r) + CR.cell / 2 + 0.3}
          n={sol(r, c)}
          size={8.5}
          className="fill-ink"
        />
      ))}
    </RuleTile>
  );
}

export type KillerRule = "sum" | "unique" | "all";

/** Một khối 3×3 phóng to trong hình luật Killer: ô 33, gốc (8, 8). */
const KR = { cell: 33, o: 8 } as const;
const krx = (c: number) => KR.o + KR.cell * c;

interface KillerCage {
  cells: readonly Cell[];
  sum: number;
  /** Chữ số hiện trong từng ô (cùng thứ tự `cells`); thiếu = ô trống. */
  digits?: readonly number[];
  /** Ô số sai trong lồng (chỉ số trong `cells`). */
  wrong?: number;
  tone?: "focus" | "faint";
  mark?: "ok" | "bad";
}

const KILLER_RULES: Record<KillerRule, readonly KillerCage[]> = {
  // Khối trên trái của SOL (8 2 5 / 7 1 9 / 3 6 4) chia 4 lồng, đã điền đủ
  all: [
    {
      cells: [
        [0, 0],
        [1, 0],
      ],
      sum: 15,
      digits: [8, 7],
    },
    {
      cells: [
        [0, 1],
        [0, 2],
      ],
      sum: 7,
      digits: [2, 5],
    },
    {
      cells: [
        [1, 1],
        [2, 1],
        [2, 0],
      ],
      sum: 10,
      digits: [1, 6, 3],
    },
    {
      cells: [
        [1, 2],
        [2, 2],
      ],
      sum: 13,
      digits: [9, 4],
    },
  ],
  // Tổng: một lồng 3 ô được tô, 1 + 6 + 3 = 10; các lồng khác chỉ có tổng
  sum: [
    {
      cells: [
        [0, 0],
        [1, 0],
      ],
      sum: 15,
      tone: "faint",
    },
    {
      cells: [
        [0, 1],
        [0, 2],
      ],
      sum: 7,
      tone: "faint",
    },
    {
      cells: [
        [1, 1],
        [2, 1],
        [2, 0],
      ],
      sum: 10,
      digits: [1, 6, 3],
      tone: "focus",
      mark: "ok",
    },
    {
      cells: [
        [1, 2],
        [2, 2],
      ],
      sum: 13,
      tone: "faint",
    },
  ],
  // Không lặp: hai lồng cùng tổng 8, "4 + 4" sai, "3 + 5" đúng
  unique: [
    {
      cells: [
        [0, 0],
        [0, 1],
      ],
      sum: 8,
      digits: [4, 4],
      wrong: 1,
      mark: "bad",
    },
    {
      cells: [
        [1, 0],
        [2, 0],
      ],
      sum: 8,
      digits: [3, 5],
      mark: "ok",
    },
    {
      cells: [
        [0, 2],
        [1, 2],
      ],
      sum: 11,
      tone: "faint",
    },
    {
      cells: [
        [1, 1],
        [2, 1],
        [2, 2],
      ],
      sum: 12,
      tone: "faint",
    },
  ],
};

/** Huy hiệu ✓ / ✗ nhỏ ở góc lồng. */
function Mark({ x, y, ok }: { x: number; y: number; ok: boolean }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <circle
        r={7}
        className={cn(ok ? "fill-mint" : "fill-memorize", "stroke-ink")}
        strokeWidth={2}
      />
      <path
        d={ok ? "M-3.4 0.2l2.3 2.4 4.4-4.8" : "M-2.8-2.8l5.6 5.6M2.8-2.8l-5.6 5.6"}
        className={ok ? "stroke-ink" : "stroke-paper"}
        strokeWidth={2.2}
      />
    </g>
  );
}

/**
 * Luật Killer trên một khối 3×3 phóng to: lồng nét đứt có tổng ở góc trên trái. `rule`: `sum`
 * (tổng các số trong lồng bằng số ở góc), `unique` (số trong một lồng không lặp: "4 + 4" sai,
 * "3 + 5" đúng), `all` (mặc định: khối đã điền xong). Nên đặt cỡ 96–128 px.
 */
export function KillerRuleArt({
  rule = "all",
  className,
}: {
  rule?: KillerRule;
  className?: string;
}) {
  const cages = KILLER_RULES[rule];
  const end = KR.o + KR.cell * 3;
  return (
    <RuleTile className={className}>
      {cages
        .filter((g) => g.tone === "focus")
        .map((g) =>
          g.cells.map(([r, c]) => (
            <rect
              key={`f${r}${c}`}
              x={krx(c)}
              y={krx(r)}
              width={KR.cell}
              height={KR.cell}
              className="fill-sun/70"
            />
          )),
        )}
      <path
        d={`M${krx(1)} ${KR.o}V${end}M${krx(2)} ${KR.o}V${end}M${KR.o} ${krx(1)}H${end}M${KR.o} ${krx(2)}H${end}`}
        className="stroke-ink/25"
        strokeWidth={1}
      />
      <rect
        x={KR.o}
        y={KR.o}
        width={KR.cell * 3}
        height={KR.cell * 3}
        rx={2}
        className="stroke-ink"
        strokeWidth={2.4}
      />
      {cages.map((g) => {
        const [ar, ac] = cageAnchor(g.cells);
        const faint = g.tone === "faint";
        return (
          <g key={`${ar}${ac}`}>
            <path
              d={cageOutline(g.cells, KR.cell, KR.o, KR.o, 3.5)}
              className={faint ? "stroke-ink/35" : "stroke-ink/80"}
              strokeWidth={1.5}
              strokeDasharray="3.5 2.5"
            />
            <CageSum
              x={krx(ac) + 5}
              y={krx(ar) + 5}
              sum={g.sum}
              size={9.5}
              plate={g.tone === "focus" ? ["fill-paper", "fill-sun/70"] : "fill-paper"}
              className={faint ? "fill-ink/55" : "fill-ink"}
            />
            {g.digits?.map((n, i) => {
              const cell = g.cells[i];
              if (!cell) return null;
              const [r, c] = cell;
              const bad = g.wrong === i;
              return (
                <g key={`${r}${c}`}>
                  <Digit
                    x={krx(c) + KR.cell / 2 + 2}
                    y={krx(r) + KR.cell / 2 + 3}
                    n={n}
                    size={19}
                    className={bad ? "fill-memorize" : "fill-ink"}
                  />
                  {/* Số sai: màu đỏ + gạch chân lượn sóng (dấu hiệu không chỉ dựa vào màu, như màn chơi) */}
                  {bad && (
                    <path
                      d={`M${krx(c) + 10} ${krx(r) + 29}q2-2.4 4 0t4 0 4 0 4 0`}
                      className="stroke-memorize"
                      strokeWidth={2}
                    />
                  )}
                </g>
              );
            })}
            {g.mark &&
              (() => {
                const last = g.cells.at(-1) ?? [0, 0];
                const right = Math.max(...g.cells.map(([, c]) => c));
                return (
                  <Mark x={krx(right + 1) - 1.5} y={krx(last[0] + 1) - 1.5} ok={g.mark === "ok"} />
                );
              })()}
          </g>
        );
      })}
    </RuleTile>
  );
}

/* ------------------------------------------------------------------------------------------------
 * Màn thắng
 * ---------------------------------------------------------------------------------------------- */

/** Bảng con lời giải trong hình thắng: khung 240×170, bàn 9×9 ô 11,5 gốc (37, 40). */
const SV = { cell: 11.5, ox: 37, oy: 40 } as const;
const svx = (c: number) => SV.ox + SV.cell * c;
const svy = (r: number) => SV.oy + SV.cell * r;

/** Mọi lồng của CAGE_MAP (tính một lần khi nạp mô-đun). */
const SOLVED_CAGES: readonly (readonly Cell[])[] = (() => {
  const groups = new Map<string, Cell[]>();
  for (let i = 0; i < 81; i++) {
    const id = CAGE_MAP[i] ?? "0";
    const list = groups.get(id) ?? [];
    list.push([Math.floor(i / 9), i % 9]);
    groups.set(id, list);
  }
  return [...groups.values()];
})();

/** Chỗ đặt con trỏ các bạn quanh bảng (tối đa 4), góc nghiêng nhẹ khác nhau. */
const WIN_CURSORS = [
  { x: 24, y: 30, r: -14 },
  { x: 140, y: 128, r: 10 },
  { x: 18, y: 132, r: -4 },
  { x: 128, y: 26, r: 16 },
] as const;

/** Hạt bụi phấn: toạ độ, cỡ, màu + độ trễ (class tĩnh để Tailwind sinh được). */
const CONFETTI: readonly { x: number; y: number; s: number; c: string }[] = [
  { x: 30, y: 8, s: 5, c: "fill-pink" },
  { x: 72, y: 2, s: 4, c: "fill-sky [animation-delay:0.7s]" },
  { x: 118, y: 10, s: 5, c: "fill-sun [animation-delay:1.3s]" },
  { x: 168, y: 4, s: 4.5, c: "fill-mint [animation-delay:0.4s]" },
  { x: 206, y: 12, s: 5, c: "fill-grape [animation-delay:1.8s]" },
  { x: 226, y: 44, s: 4, c: "fill-pink [animation-delay:1s]" },
  { x: 150, y: 30, s: 4, c: "fill-sky [animation-delay:1.6s]" },
];

interface SolvedArtProps {
  /** Killer: vẽ thêm lồng nét đứt trên bảng lời giải. */
  mode?: "classic" | "killer";
  /**
   * Chơi chung: màu avatar của những người trong phòng (`avatarColor(seat)`, tối đa 4), vẽ thành
   * con trỏ nhảy múa quanh bảng.
   */
  cursors?: readonly string[];
  className?: string;
}

/**
 * Hình màn thắng: bảng con đã điền kín (Killer có lồng), dấu ✓ phấn vàng đóng lên bảng, Não Rizz
 * nhảy mừng, sao lấp lánh, bụi phấn rơi; chơi chung thêm con trỏ màu từng người. Khung 240×170, nên
 * rộng 200–280 px. Chuyển động (`fx-crown-drop`, `char-win`, `fx-sparkle`, `fx-confetti`) tự tắt
 * khi giảm chuyển động.
 */
export function SolvedArt({ mode = "classic", cursors, className }: SolvedArtProps) {
  const end = { x: svx(9), y: svy(9) };
  return (
    <svg
      viewBox="0 0 240 170"
      aria-hidden
      fill="none"
      className={cn("block", className)}
      {...INKED}
    >
      {/* Bụi phấn rơi */}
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
      <g transform="rotate(-5 90 98)">
        <rect x={22} y={33} width={136} height={132} rx={12} className="fill-ink/30" />
        <rect
          x={22}
          y={27}
          width={136}
          height={132}
          rx={12}
          className="fill-identify stroke-ink"
          strokeWidth={3}
        />
        <rect x={31} y={34} width={115} height={115} rx={6} className="fill-ink" />
        <path
          d={[1, 2, 4, 5, 7, 8]
            .map((k) => `M${svx(k)} ${SV.oy}V${end.y}M${SV.ox} ${svy(k)}H${end.x}`)
            .join("")}
          className="stroke-paper/20"
          strokeWidth={0.8}
        />
        <path
          d={`M${svx(3)} ${SV.oy}V${end.y}M${svx(6)} ${SV.oy}V${end.y}M${SV.ox} ${svy(3)}H${end.x}M${SV.ox} ${svy(6)}H${end.x}`}
          className="stroke-paper/70"
          strokeWidth={1.6}
        />
        <rect
          x={SV.ox}
          y={SV.oy}
          width={SV.cell * 9}
          height={SV.cell * 9}
          className="stroke-paper/80"
          strokeWidth={1.8}
        />
        {mode === "killer" &&
          SOLVED_CAGES.map((cells) => {
            const [r, c] = cageAnchor(cells);
            return (
              <path
                key={`${r}-${c}`}
                d={cageOutline(cells, SV.cell, SV.ox, SV.oy, 1.6)}
                className="stroke-paper/45"
                strokeWidth={0.8}
                strokeDasharray="2 1.6"
              />
            );
          })}
        {Array.from({ length: 81 }, (_, i) => {
          const r = Math.floor(i / 9);
          const c = i % 9;
          return (
            <Digit
              // biome-ignore lint/suspicious/noArrayIndexKey: 81 ô cố định
              key={i}
              x={svx(c) + SV.cell / 2}
              y={svy(r) + SV.cell / 2 + 0.3}
              n={sol(r, c)}
              size={7.5}
              className={(r * 7 + c * 3) % 5 === 0 ? "fill-mint" : "fill-paper/85"}
            />
          );
        })}
        {/* Dấu ✓ phấn vàng đóng lên bảng */}
        <g className="fx fx-crown-drop">
          <path d="M56 92l26 26 52-58" className="stroke-ink" strokeWidth={17} />
          <path d="M56 92l26 26 52-58" className="stroke-sun" strokeWidth={10} />
        </g>
      </g>
      {/* Não Rizz nhảy mừng (lồng trong khung 220 của linh vật) */}
      <g transform="translate(148 52) scale(0.44)">
        <g className="char-win [transform-box:fill-box]">
          <BrainMascot size={220} mood="grin" />
        </g>
      </g>
      <g transform="translate(212 34)">
        <Sparkle r={11} className="fx fx-sparkle" />
      </g>
      <g transform="translate(162 44)">
        <Sparkle r={7} className="fx fx-sparkle [animation-delay:0.5s]" />
      </g>
      <g transform="translate(228 104)">
        <Sparkle r={6} className="fx fx-sparkle [animation-delay:0.9s]" />
      </g>
      {cursors?.slice(0, 4).map((color, i) => {
        const p = WIN_CURSORS[i] ?? WIN_CURSORS[0];
        return (
          <g key={`${color}-${p.x}`} transform={`rotate(${p.r} ${p.x} ${p.y})`}>
            <CursorArrow x={p.x} y={p.y} fill={color} className="fx fx-float" />
          </g>
        );
      })}
    </svg>
  );
}
