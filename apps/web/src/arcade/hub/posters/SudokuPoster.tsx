import { useId } from "react";
import { BrainMascot } from "@/components/brand";
import { cn } from "@/lib/utils";

/*
 * Poster thẻ Sudoku trên hub (CR-030): "bảng con" lớp học treo trên nền tím chấm phấn. Mặt bảng mực
 * trong khung gỗ, vẽ phấn góc trên trái một bàn 9×9 (viền khối dày): số cho sẵn màu phấn trắng, số
 * người chơi điền màu mint, ô mình đang chọn màu sun (tô hàng/cột/khối, ghi chú bút chì 1 · 6 · 7),
 * hai lồng Killer nét đứt kèm tổng nhỏ, ô + con trỏ hồng của một bạn cùng phòng. Não Rizz bám góc
 * bảng, đồng hồ bấm giờ dán góc trên.
 *
 * Khung 400×300 (4:3), hai lớp: SVG (bảng, đồng hồ) → linh vật (HTML, BrainMascot).
 * Hover/focus thẻ (thẻ cha có class `group`): viên phấn nhấc khỏi gờ bảng, bay tới ô đang chọn và
 * viết số 7 (ghi chú mờ đi), con trỏ của bạn lướt sang, kim đồng hồ quay, Não Rizz nhún. Giảm
 * chuyển động thì đứng yên (mọi thay đổi khi hover đều `motion-safe:`; linh vật dùng `char-`).
 * Toàn màu thương hiệu (giống nhau ở sáng/tối): nền tím đậm `visualize` khác hẳn mặt bảng ở cả hai
 * chế độ và khác màu thẻ đề xuất (`tone: "grape"`). Chỉ trang trí (aria-hidden), không có chữ.
 */

type Digit = readonly [row: number, col: number, n: number];

/** Ô lưới 36, gốc lưới (56, 44) trong toạ độ bảng (trước khi nghiêng). */
const CELL = 36;
const GX = 56;
const GY = 44;
const cx = (c: number) => GX + CELL * c + CELL / 2;
const cy = (r: number) => GY + CELL * r + CELL / 2;

/** Bảng nghiêng nhẹ quanh tâm. */
const TILT = "rotate(-3 175 150)";

/** Số cho sẵn (phấn trắng) và số người chơi đã điền (mint), khớp một lời giải hợp lệ. */
const GIVENS: readonly Digit[] = [
  [0, 0, 8],
  [0, 2, 5],
  [0, 5, 3],
  [0, 6, 1],
  [1, 1, 1],
  [1, 4, 5],
  [2, 0, 3],
  [3, 1, 9],
  [3, 5, 2],
  [4, 0, 6],
  [4, 3, 9],
  [4, 6, 5],
  [5, 2, 7],
  [5, 4, 8],
];
const ENTRIES: readonly Digit[] = [
  [1, 3, 2],
  [2, 2, 4],
  [2, 4, 9],
  [4, 4, 3],
  [5, 0, 2],
];

/** Ô (3, 4) đang chọn: tô hàng 3, cột 4, khối giữa (một path, tô một lần chỗ chồng nhau). */
const PEERS = "M56 152H308V188H56ZM200 44H236V270H200ZM164 152H272V260H164Z";
const THIN =
  "M92 44V270M128 44V270M200 44V270M236 44V270M56 80H308M56 116H308M56 188H308M56 224H308";
const THICK = "M56 270V44H308M164 44V270M272 44V270M56 152H308M56 260H308";

/**
 * Hai lồng Killer, viền thụt 4 vào trong: lồng chữ L (1,6)+(2,4..6) tổng 24 (số 6 điền sẵn ở ô có
 * tổng, đẩy xuống một chút), lồng dọc (0,3)+(1,3) tổng 8.
 */
const CAGES = [
  { d: "M276 84H304V148H204V120H276Z", x: 277, y: 85, sum: 24 },
  { d: "M168 48H196V112H168Z", x: 169, y: 49, sum: 8 },
] as const;

/** Số 7 viết trong ô đang chọn khi hover (nét phấn vẽ dần); dài ≈ 39. */
const SEVEN = "M211 160H226L215 181";

/**
 * Viên phấn: lúc nghỉ nằm trên gờ khung dưới, đầu viết ở (121, 277); hover bay tới cuối nét số 7
 * (215, 181), tức dời (94, −96), và xoay 28° quanh đầu viết (thân phấn chĩa xuống phải, không che số vừa viết). Số viết tay vì class Tailwind
 * phải tĩnh; đổi SEVEN hay chỗ nghỉ thì tính lại.
 */
const GLIDE =
  "motion-safe:transition-[translate,rotate] motion-safe:duration-[900ms] motion-safe:ease-glide";
const CHALK_MOVE =
  "motion-safe:group-hover:translate-x-[94px] motion-safe:group-hover:-translate-y-[96px] motion-safe:group-focus-visible:translate-x-[94px] motion-safe:group-focus-visible:-translate-y-[96px]";
const CHALK_TILT =
  "[transform-box:fill-box] origin-left motion-safe:group-hover:rotate-[28deg] motion-safe:group-focus-visible:rotate-[28deg]";
const WRITE =
  "[stroke-dasharray:40] [stroke-dashoffset:40] motion-safe:transition-[stroke-dashoffset] motion-safe:delay-500 motion-safe:duration-500 motion-safe:group-hover:[stroke-dashoffset:0] motion-safe:group-focus-visible:[stroke-dashoffset:0]";
const NOTES_FADE =
  "motion-safe:transition-opacity motion-safe:delay-300 motion-safe:duration-300 motion-safe:group-hover:opacity-0 motion-safe:group-focus-visible:opacity-0";
/** Con trỏ của bạn lướt từ ô (4,5) lên gần ô đang chọn. */
const PEER_MOVE =
  "motion-safe:group-hover:-translate-x-[24px] motion-safe:group-hover:-translate-y-[16px] motion-safe:group-focus-visible:-translate-x-[24px] motion-safe:group-focus-visible:-translate-y-[16px]";
/** Kim đồng hồ quay quanh tâm (vòng tròn rỗng trong nhóm giữ tâm khung bao ở 0, 0). */
const HAND_SPIN =
  "[transform-box:fill-box] origin-center motion-safe:transition-[rotate] motion-safe:duration-[1100ms] motion-safe:ease-glide motion-safe:group-hover:rotate-[300deg] motion-safe:group-focus-visible:rotate-[300deg]";

const INKED = { strokeLinecap: "round", strokeLinejoin: "round" } as const;

function DigitText({ x, y, n, className }: { x: number; y: number; n: number; className: string }) {
  return (
    <text
      x={x}
      y={y}
      dy="0.35em"
      textAnchor="middle"
      fontSize={22}
      fontWeight={800}
      stroke="none"
      className={cn("font-display", className)}
    >
      {n}
    </text>
  );
}

function Sparkle({ x, y, r }: { x: number; y: number; r: number }) {
  const k = r * 0.28;
  return (
    <path
      transform={`translate(${x} ${y})`}
      d={`M0 ${-r}C${k} ${-k} ${k} ${-k} ${r} 0C${k} ${k} ${k} ${k} 0 ${r}C${-k} ${k} ${-k} ${k} ${-r} 0C${-k} ${-k} ${-k} ${-k} 0 ${-r}Z`}
      className="fill-sun stroke-ink"
      strokeWidth={2}
    />
  );
}

export function SudokuPoster() {
  const uid = useId().replace(/[^A-Za-z0-9_-]/g, "");
  const faceId = `${uid}-face`;

  return (
    <div
      aria-hidden
      className="relative flex h-full items-center overflow-hidden bg-visualize [background-image:radial-gradient(ellipse_at_80%_10%,rgb(255_255_255/0.18),transparent_55%),radial-gradient(rgb(255_255_255/0.22)_1.4px,transparent_1.6px)] [background-size:100%_100%,16px_16px]"
    >
      <div className="relative aspect-[4/3] w-full">
        <svg
          aria-hidden
          viewBox="0 0 400 300"
          className="absolute inset-0 size-full"
          fill="none"
          {...INKED}
        >
          <defs>
            <clipPath id={faceId}>
              <rect x={42} y={32} width={266} height={238} rx={8} />
            </clipPath>
          </defs>

          {/* Đồng hồ bấm giờ dán góc trên phải (không nghiêng theo bảng) */}
          <g transform="translate(362 60)">
            <rect
              x={-5}
              y={-35}
              width={10}
              height={9}
              rx={2}
              className="fill-sun stroke-ink"
              strokeWidth={2.5}
            />
            <path d="M15 -20l5 -5" className="stroke-ink" strokeWidth={4} />
            <circle r={26} cy={4} className="fill-ink/30" />
            <circle r={26} className="fill-paper stroke-ink" strokeWidth={3.5} />
            <path
              d="M0 -21V-16M21 0H16M0 21V16M-21 0H-16"
              className="stroke-ink"
              strokeWidth={2.6}
            />
            <path
              d="M10.5 -18.2l-1.6 2.8M18.2 -10.5l-2.8 1.6M18.2 10.5l-2.8 -1.6M10.5 18.2l-1.6 -2.8M-10.5 18.2l1.6 -2.8M-18.2 10.5l2.8 -1.6M-18.2 -10.5l2.8 1.6M-10.5 -18.2l1.6 2.8"
              className="stroke-ink/40"
              strokeWidth={1.8}
            />
            <g className={HAND_SPIN}>
              <circle r={18} />
              <path d="M0 3V-15" className="stroke-memorize" strokeWidth={3.2} />
            </g>
            <circle r={3.2} className="fill-ink" />
          </g>
          <Sparkle x={326} y={22} r={8} />
          <Sparkle x={392} y={112} r={6} />

          <g transform={TILT}>
            {/* Dây treo + khung gỗ + bóng nhãn dán */}
            <rect x={28} y={25} width={294} height={266} rx={18} className="fill-ink/30" />
            <rect
              x={28}
              y={18}
              width={294}
              height={266}
              rx={18}
              className="fill-identify stroke-ink"
              strokeWidth={4}
            />
            <path
              d="M60 24q50-3 80 0M232 25q40-2 70 1M80 279q60 3 110 0M33 70q-2 40 0 80M317 120q2 50 0 90"
              className="stroke-ink/20"
              strokeWidth={1.8}
            />
            <circle cx={150} cy={25} r={2.8} className="fill-ink/70" />
            <circle cx={200} cy={25} r={2.8} className="fill-ink/70" />
            <path d="M150 25C152 -8 198 -8 200 25" className="stroke-ink" strokeWidth={2.5} />

            {/* Mặt bảng */}
            <rect x={42} y={32} width={266} height={238} rx={8} className="fill-ink" />
            <g clipPath={`url(#${faceId})`}>
              <ellipse cx={110} cy={236} rx={70} ry={20} className="fill-paper/6" />
              <ellipse cx={250} cy={70} rx={50} ry={16} className="fill-paper/5" />
              <path d={PEERS} className="fill-paper/10" />
              <rect
                x={202}
                y={154}
                width={32}
                height={32}
                rx={4}
                className="fill-sun/30 stroke-sun"
                strokeWidth={3}
              />
              <path d={THIN} className="stroke-paper/25" strokeWidth={1.4} />
              <path d={THICK} className="stroke-paper/80" strokeWidth={3.2} />

              {CAGES.map((g) => (
                <g key={g.sum}>
                  <path
                    d={g.d}
                    className="stroke-paper/70"
                    strokeWidth={1.8}
                    strokeDasharray="5 4"
                  />
                  <rect
                    x={g.x - 2}
                    y={g.y - 2}
                    width={String(g.sum).length * 5.2 + 3.6}
                    height={10.5}
                    className="fill-ink"
                  />
                  <text
                    x={g.x}
                    y={g.y}
                    dy="0.62em"
                    fontSize={9}
                    fontWeight={800}
                    stroke="none"
                    className="fill-paper font-display"
                  >
                    {g.sum}
                  </text>
                </g>
              ))}

              {GIVENS.map(([r, c, n]) => (
                <DigitText key={`g${r}${c}`} x={cx(c)} y={cy(r)} n={n} className="fill-paper" />
              ))}
              {ENTRIES.map(([r, c, n]) => (
                <DigitText key={`e${r}${c}`} x={cx(c)} y={cy(r)} n={n} className="fill-mint" />
              ))}
              {/* Số 6 điền ở ô có tổng lồng: hạ thấp 2,5 để không chạm tổng */}
              <DigitText x={cx(6)} y={cy(1) + 2.5} n={6} className="fill-mint" />

              {/* Ghi chú bút chì trong ô đang chọn (mờ đi khi số 7 được viết) */}
              <g className={NOTES_FADE}>
                {(
                  [
                    [206, 158, 1],
                    [230, 170, 6],
                    [206, 182, 7],
                  ] as const
                ).map(([x, y, n]) => (
                  <text
                    key={n}
                    x={x}
                    y={y}
                    dy="0.35em"
                    textAnchor="middle"
                    fontSize={10.5}
                    fontWeight={700}
                    stroke="none"
                    className="fill-paper/85 font-display"
                  >
                    {n}
                  </text>
                ))}
              </g>
              <path d={SEVEN} className={cn("stroke-mint", WRITE)} strokeWidth={4.2} />

              {/* Ô bạn cùng phòng đang chọn: viền + chấm màu của bạn */}
              <rect
                x={238.5}
                y={190.5}
                width={31}
                height={31}
                rx={4}
                className="stroke-pink"
                strokeWidth={3.5}
              />
              <circle cx={268} cy={192} r={5} className="fill-pink stroke-ink" strokeWidth={2} />
            </g>

            {/* Con trỏ trực tiếp của bạn (hình như CursorLayer) */}
            <g className={cn(GLIDE, PEER_MOVE)}>
              <g transform="translate(258 213)">
                <path d="M0 3.2V21.7L5.2 17l3.4 7.6 3.6-1.6-3.3-7.4h7.1z" className="fill-ink" />
                <path
                  d="M0 0V18.5L5.2 13.8l3.4 7.6 3.6-1.6-3.3-7.4h7.1z"
                  className="fill-pink stroke-ink"
                  strokeWidth={2.2}
                />
              </g>
            </g>

            {/* Viên phấn: nằm trên gờ khung, hover bay lên viết số 7 */}
            <g className={cn(GLIDE, CHALK_MOVE)}>
              <g transform="translate(121 277)">
                <g className={cn(GLIDE, CHALK_TILT)}>
                  <rect
                    x={0}
                    y={-4.5}
                    width={36}
                    height={9}
                    rx={4.5}
                    className="fill-paper stroke-ink"
                    strokeWidth={2.2}
                  />
                  <path d="M7 -3.3v6.6" className="stroke-ink/25" strokeWidth={1.4} />
                </g>
              </g>
            </g>
          </g>
        </svg>

        {/* Não Rizz bám góc dưới phải của bảng; nhún khi hover/focus thẻ */}
        <span className="char-happy absolute top-[62%] left-[74%] block aspect-square w-[27%] [animation-play-state:paused]! group-hover:[animation-play-state:running]! group-focus-visible:[animation-play-state:running]!">
          <BrainMascot mood="grin" className="size-full" />
        </span>
      </div>
    </div>
  );
}
