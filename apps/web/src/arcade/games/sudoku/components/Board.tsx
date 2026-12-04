import { cageOf, type SudokuPuzzle } from "@brain-rizz/arcade";
import { type CSSProperties, memo, useEffect, useId, useMemo, useRef } from "react";
import { useTranslation } from "react-i18next";
import { cn } from "@/lib/utils";
import {
  type BoardMetrics,
  type CellTone,
  cageOutline,
  cellRC,
  cellTones,
  isWrongAt,
} from "../board-geometry";
import { noteDigits } from "../play-state";

/** Bạn cùng phòng đang chọn một ô (chơi chung, tin `focus`). */
export interface PeerMark {
  id: string;
  name: string;
  /** Màu ghế (CSS). */
  color: string;
}

/** Hiệu ứng một lần trên một ô; `seq` đổi thì chạy lại. */
export interface CellAnim {
  cell: number;
  kind: "pop" | "shake" | "flash";
  seq: number;
}

interface BoardProps {
  puzzle: SudokuPuzzle;
  values: readonly number[];
  /** Chơi chung: ghế người điền từng ô (`SudokuState.by`). */
  by?: readonly (number | null)[];
  /** Ghế của mình (không gạch dưới số mình điền). */
  selfSeat?: number | null;
  /** Màu ghế (CSS) theo số ghế, để gạch dưới số người khác điền. */
  seatColor?: (seat: number) => string;
  notes: readonly number[];
  selected: number | null;
  /** Ô → những người khác đang chọn ô đó. */
  peers?: ReadonlyMap<number, readonly PeerMark[]>;
  metrics: BoardMetrics;
  anim: CellAnim | null;
  /** Hiệu ứng được phép (không giảm chuyển động). */
  motion: boolean;
  /** Đã giải xong: không tô chọn. */
  done: boolean;
  onSelect(cell: number): void;
  className?: string;
}

/**
 * Nền ô theo trạng thái (ui-ux 6.14 "Ô", đã đo tương phản). Ô có số sai luôn để nền thẻ trơn, kể cả
 * khi đang chọn: chữ `destructive` chỉ đạt 4,5:1 trên nền trơn (sáng 4,7 · tối 5,0). Tối: nền chọn /
 * cùng hàng nhạt hơn để ghi chú `muted-foreground` và số `highlight` vẫn ≥ 4,5:1.
 */
const TONE: Record<CellTone, string> = {
  selected: "bg-primary/40 dark:bg-primary/15",
  wrong: "",
  same: "bg-ring/20",
  peer: "bg-card-foreground/8 dark:bg-card-foreground/6",
  plain: "",
};

/** Viền trong của ô đang chọn (mình): 2,5 px màu chữ thẻ. */
const SELF_RING = "inset 0 0 0 2.5px var(--color-card-foreground)";

/**
 * Bảng 9 × 9 (ui-ux 6.14 "Ô"): 81 nút ô (roving tabindex; phím mũi tên do màn chơi xử lý), một
 * `<svg>` vạch lưới và một `<svg>` lồng Killer phủ lên (không nhận chuột). Cỡ ô, cỡ chữ đi vào biến
 * CSS trên khung bảng (giá trị tính lúc chạy). Nền ô theo `cellTones` (chọn > sai > cùng số > cùng
 * hàng / cột / khối / lồng).
 */
export const Board = memo(function Board({
  puzzle,
  values,
  by,
  selfSeat,
  seatColor,
  notes,
  selected,
  peers,
  metrics,
  anim,
  motion,
  done,
  onSelect,
  className,
}: BoardProps) {
  const { t } = useTranslation("arcade");
  const gridRef = useRef<HTMLFieldSetElement>(null);
  const killer = puzzle.mode === "killer";
  const cageIds = useMemo(() => (killer ? cageOf(puzzle) : undefined), [puzzle, killer]);
  const sel = done ? null : selected;
  const tones = useMemo(
    () => cellTones({ values, solution: puzzle.solution, selected: sel, cageIds }),
    [values, puzzle.solution, sel, cageIds],
  );
  const selDigit = sel === null ? 0 : (values[sel] ?? 0);
  const { cell: size } = metrics;

  // Phím mũi tên đổi ô chọn: nếu tiêu điểm đang ở trong bảng thì dời theo (roving tabindex).
  useEffect(() => {
    const grid = gridRef.current;
    if (!grid || selected === null || !grid.contains(document.activeElement)) return;
    grid.querySelector<HTMLElement>(`[data-cell="${selected}"]`)?.focus({ preventScroll: true });
  }, [selected]);

  const vars = {
    "--sd-digit": `${metrics.digit}px`,
    "--sd-note": `${metrics.note}px`,
    "--sd-note-top": `${metrics.noteTop * 100}%`,
    "--sd-digit-top": `${(metrics.digitTop - 0.5) * 200}%`,
    "--sd-dot": `${metrics.dot}px`,
    width: metrics.board,
    height: metrics.board,
    borderRadius: metrics.radius,
  } as CSSProperties;

  const focusCell = sel ?? 40;

  return (
    <div
      style={vars}
      className={cn(
        "relative shrink-0 overflow-hidden border-[3.5px] border-sticker bg-card text-card-foreground shadow-sticker-sm select-none",
        className,
      )}
    >
      {/* fieldset = nhóm 81 nút có nhãn (role="group"); preflight đã bỏ viền / lề mặc định */}
      <fieldset
        ref={gridRef}
        aria-label={t("sudoku.board")}
        data-board-grid
        className="grid size-full min-w-0 grid-cols-9 grid-rows-9"
      >
        {values.map((v, i) => {
          const [r, c] = cellRC(i);
          const given = puzzle.givens[i] !== 0;
          const wrong = isWrongAt(values, puzzle.solution, i);
          const mask = v === 0 ? (notes[i] ?? 0) : 0;
          const here = peers?.get(i);
          const seat = by?.[i] ?? null;
          const otherSeat =
            !given && v !== 0 && !wrong && seat !== null && seat !== selfSeat && seatColor
              ? seatColor(seat)
              : null;
          const cageIndex = cageIds?.[i] ?? -1;
          const cage = cageIndex >= 0 ? puzzle.cages[cageIndex] : undefined;
          const isAnim = anim?.cell === i && motion;

          // Nhãn đọc màn hình: "Hàng 5, cột 7: 5, sai, lồng tổng 18, Lan đang chọn".
          const parts: string[] = [];
          if (v === 0) {
            parts.push(t("sudoku.cell.empty"));
            if (mask) parts.push(t("sudoku.cell.notes", { list: noteDigits(mask).join(" ") }));
          } else {
            parts.push(String(v));
            if (given) parts.push(t("sudoku.cell.given"));
            if (wrong) parts.push(t("sudoku.cell.wrong"));
          }
          if (cage && cage.cells[0] === i) parts.push(t("sudoku.cell.cage", { sum: cage.sum }));
          for (const p of here ?? []) parts.push(t("sudoku.cell.peer", { name: p.name }));

          const tone = tones[i] ?? "plain";
          const ring = here?.[0]?.color;
          let shadow: string | undefined;
          if (ring && tone === "selected") shadow = `${SELF_RING}, inset 0 0 0 5.5px ${ring}`;
          else if (ring) shadow = `inset 0 0 0 3px ${ring}`;

          return (
            <button
              // biome-ignore lint/suspicious/noArrayIndexKey: ô cố định theo vị trí 0..80
              key={i}
              type="button"
              data-cell={i}
              data-sfx="none"
              tabIndex={i === focusCell ? 0 : -1}
              aria-label={`${t("sudoku.cell.label", { row: r + 1, col: c + 1 })}: ${parts.join(", ")}`}
              aria-pressed={i === sel}
              onClick={() => onSelect(i)}
              style={shadow ? { boxShadow: shadow } : undefined}
              className={cn(
                "relative cursor-pointer outline-none focus-visible:z-10 focus-visible:ring-3 focus-visible:ring-ring",
                "motion-safe:transition-colors motion-safe:duration-120 motion-safe:ease-out",
                !wrong && TONE[tone],
                tone === "selected" &&
                  !shadow &&
                  "shadow-[inset_0_0_0_2.5px_var(--color-card-foreground)]",
              )}
            >
              {isAnim && anim.kind === "flash" && (
                <span
                  key={anim.seq}
                  aria-hidden
                  className="fx-sudoku-flash pointer-events-none absolute inset-0 bg-primary"
                />
              )}
              {v !== 0 ? (
                <span
                  aria-hidden
                  className="absolute inset-x-0 bottom-0 top-(--sd-digit-top) flex items-center justify-center"
                >
                  <span
                    key={isAnim ? anim.seq : undefined}
                    className={cn(
                      "relative text-(length:--sd-digit) leading-none",
                      given
                        ? "font-display font-extrabold text-card-foreground"
                        : "font-display font-bold text-highlight",
                      wrong &&
                        "text-destructive underline decoration-wavy decoration-[1.5px] underline-offset-[3px]",
                      // Killer: số nằm thấp (56 %), gạch lượn sóng sát chân số để không đè nét lồng.
                      wrong && killer && "underline-offset-[1px]",
                      isAnim && anim.kind === "pop" && "fx-sudoku-pop",
                      isAnim && anim.kind === "shake" && "fx-sudoku-shake",
                    )}
                  >
                    {v}
                    {otherSeat && (
                      <span
                        className="absolute top-full left-1/2 mt-[0.08em] h-[max(4px,0.12em)] w-[0.9em] -translate-x-1/2 rounded-full border border-ink"
                        style={{ backgroundColor: otherSeat }}
                      />
                    )}
                  </span>
                </span>
              ) : (
                mask !== 0 && (
                  <span
                    aria-hidden
                    className="absolute inset-x-[5%] bottom-[4%] top-(--sd-note-top) grid grid-cols-3 grid-rows-3 text-(length:--sd-note) leading-none"
                  >
                    {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((d) => (
                      <span
                        key={d}
                        className={cn(
                          "flex items-center justify-center rounded-[3px]",
                          mask & (1 << (d - 1))
                            ? d === selDigit
                              ? "bg-ring/25 font-extrabold text-card-foreground"
                              : "font-semibold text-muted-foreground"
                            : "invisible",
                        )}
                      >
                        {d}
                      </span>
                    ))}
                  </span>
                )
              )}
              {here && (
                <span aria-hidden className="absolute top-[3px] right-[3px] flex flex-row-reverse">
                  {here.map((p) => (
                    <span
                      key={p.id}
                      className="size-(--sd-dot) rounded-full border-2 border-ink not-first:-mr-1"
                      style={{ backgroundColor: p.color }}
                    />
                  ))}
                </span>
              )}
            </button>
          );
        })}
      </fieldset>
      <GridLines size={size} boxLine={metrics.boxLine} />
      {killer && (
        <CageLayer
          puzzle={puzzle}
          metrics={metrics}
          selectedCage={sel === null ? -1 : (cageIds?.[sel] ?? -1)}
        />
      )}
    </div>
  );
});

/** Vạch ô (1 px) và vạch khối 3 × 3 (2,5 / 3 px), một `<svg>` phủ, không nhận chuột. */
function GridLines({ size, boxLine }: { size: number; boxLine: number }) {
  const full = size * 9;
  const thin: string[] = [];
  const thick: string[] = [];
  for (let k = 1; k < 9; k++) {
    const p = k * size;
    (k % 3 === 0 ? thick : thin).push(`M${p} 0V${full}M0 ${p}H${full}`);
  }
  return (
    <svg
      aria-hidden
      viewBox={`0 0 ${full} ${full}`}
      className="pointer-events-none absolute inset-0 size-full"
    >
      <path d={thin.join("")} className="stroke-card-foreground/15" strokeWidth={1} />
      <path d={thick.join("")} className="stroke-card-foreground/80" strokeWidth={boxLine} />
    </svg>
  );
}

/**
 * Lồng Killer: đường khép kín nét đứt lùi vào trong ô, tổng ở góc trên trái ô đầu của lồng; đoạn nét
 * chạy qua tổng bị đục bằng `<mask>`. Lồng của ô đang chọn đậm hơn.
 */
function CageLayer({
  puzzle,
  metrics,
  selectedCage,
}: {
  puzzle: SudokuPuzzle;
  metrics: BoardMetrics;
  selectedCage: number;
}) {
  const maskId = useId();
  const { cell: size, inset, sum: fs, dash } = metrics;
  const full = size * 9;
  const shapes = useMemo(
    () =>
      puzzle.cages.map((cage) => {
        const first = cage.cells[0] ?? 0;
        const [r, c] = cellRC(first);
        const x = c * size + inset + 1;
        const y = r * size + inset + fs * 0.86;
        const w = String(cage.sum).length * fs * 0.6 + 3;
        return {
          d: cageOutline(cage.cells.map(cellRC), size, 0, 0, inset),
          sum: cage.sum,
          x,
          y,
          hole: { x: x - 1.5, y: y - fs * 0.92, w, h: fs + 2 },
        };
      }),
    [puzzle, size, inset, fs],
  );
  return (
    <svg
      aria-hidden
      viewBox={`0 0 ${full} ${full}`}
      className="pointer-events-none absolute inset-0 size-full"
    >
      <defs>
        <mask id={maskId} maskUnits="userSpaceOnUse" x={0} y={0} width={full} height={full}>
          <rect width={full} height={full} fill="white" />
          {shapes.map((s, k) => (
            <rect
              // biome-ignore lint/suspicious/noArrayIndexKey: lồng cố định theo đề
              key={k}
              x={s.hole.x}
              y={s.hole.y}
              width={s.hole.w}
              height={s.hole.h}
              fill="black"
            />
          ))}
        </mask>
      </defs>
      <g mask={`url(#${maskId})`} fill="none" strokeWidth={1.5} strokeDasharray={dash}>
        {shapes.map((s, k) => (
          <path
            // biome-ignore lint/suspicious/noArrayIndexKey: lồng cố định theo đề
            key={k}
            d={s.d}
            className={k === selectedCage ? "stroke-card-foreground" : "stroke-card-foreground/55"}
            strokeWidth={k === selectedCage ? 2 : 1.5}
          />
        ))}
      </g>
      {shapes.map((s, k) => (
        <text
          // biome-ignore lint/suspicious/noArrayIndexKey: lồng cố định theo đề
          key={k}
          x={s.x}
          y={s.y}
          fontSize={fs}
          className="fill-card-foreground font-display font-extrabold"
        >
          {s.sum}
        </text>
      ))}
    </svg>
  );
}
