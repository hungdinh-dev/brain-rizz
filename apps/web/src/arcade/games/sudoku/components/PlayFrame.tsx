import { ArrowLeftIcon, CircleHelpIcon, WandSparklesIcon, XIcon } from "lucide-react";
import { type ReactNode, type Ref, useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { DESKTOP_QUERY, SHORT_LANDSCAPE_QUERY, useMediaQuery } from "@/hooks/use-media-query";
import { cn } from "@/lib/utils";
import { type BoardMetrics, boardMetrics, cellSizeFor } from "../board-geometry";

/** Bố cục hai cột (bảng trái, cột công cụ phải): máy tính hoặc màn ngang thấp. */
export function useSideLayout(): boolean {
  const desktop = useMediaQuery(DESKTOP_QUERY);
  const short = useMediaQuery(SHORT_LANDSCAPE_QUERY);
  return desktop || short;
}

/**
 * Cỡ (px) của một phần tử, theo dõi bằng ResizeObserver. Ref dạng hàm: phần tử hiện / ẩn theo bố
 * cục (vd. dòng trạng thái chỉ có trên điện thoại) vẫn được theo dõi; mất phần tử thì về 0.
 */
function useElementSize<T extends HTMLElement>() {
  const [size, setSize] = useState({ width: 0, height: 0 });
  const ref = useCallback((el: T | null) => {
    if (!el) return;
    const read = () => {
      const r = el.getBoundingClientRect();
      setSize((s) =>
        Math.round(s.width) === Math.round(r.width) && Math.round(s.height) === Math.round(r.height)
          ? s
          : { width: r.width, height: r.height },
      );
    };
    read();
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => {
      ro.disconnect();
      setSize({ width: 0, height: 0 });
    };
  }, []);
  return [ref, size] as const;
}

/** Dòng trạng thái dưới bảng (điện thoại) cao ít nhất 32; khoảng cách với bảng 8. */
const STATUS_MIN = 32;
const STATUS_GAP = 8;

// Chữ có `truncate` (cắt theo khung chữ): thêm `py-[0.4em] -my-[0.4em]` (chữ nhỏ `leading-none`:
// 0.5em) để nới khung cắt cho dấu chồng tiếng Việt (ễ, ữ, Ổ…) không bị mất phần trên, bố cục không đổi.

interface PlayFrameProps {
  /** "Killer · Khó" (chơi chung thêm "· chơi cùng bạn" trên máy tính). */
  line: string;
  lineWide?: string;
  killer: boolean;
  side: boolean;
  backLabel: string;
  onBack(): void;
  onHowTo(): void;
  /** Nút phụ trên hàng đầu (Chơi cùng bạn / chip phòng / đang nối). */
  headerExtra?: ReactNode;
  clock: ReactNode;
  board(metrics: BoardMetrics): ReactNode;
  /** Dưới bảng (điện thoại): dòng trạng thái hoặc dải đang nối. */
  status: ReactNode;
  /** Đầu cột phải (máy tính): khung thống kê hoặc dải đang nối. */
  statsBox: ReactNode;
  /** Công cụ + phím số, hoặc thẻ thắng / lỗi thay chỗ. */
  controls: ReactNode;
  /** Cuối cột phải (máy tính, chơi chung): thẻ người chơi. */
  players?: ReactNode;
  /** Câu đọc cho trình đọc màn hình (lỗi mới, gợi ý, thắng). */
  live: string;
  playRef?: Ref<HTMLDivElement>;
}

/**
 * Khung màn chơi (ui-ux 6.14): hàng đầu cao 44 (quay lại, chế độ · độ khó + h1, nút phụ, đồng hồ,
 * Cách chơi) → bảng + dòng trạng thái canh giữa phần còn lại → công cụ → phím số sát đáy. Máy tính /
 * màn ngang thấp: bảng bên trái, cột phải 380 px. Cỡ ô = phần còn lại chia 9, px nguyên.
 */
export function PlayFrame({
  line,
  lineWide,
  killer,
  side,
  backLabel,
  onBack,
  onHowTo,
  headerExtra,
  clock,
  board,
  status,
  statsBox,
  controls,
  players,
  live,
  playRef,
}: PlayFrameProps) {
  const { t } = useTranslation("arcade");
  const [areaRef, area] = useElementSize<HTMLDivElement>();
  // Dòng trạng thái co giãn theo nội dung (dải "đang nối" tiếng Anh có thể 2 dòng): bảng nhường đúng
  // chiều cao đo được, không đè lên nhau.
  const [statusRef, statusBox] = useElementSize<HTMLDivElement>();
  const statusRoom = side ? 0 : Math.max(STATUS_MIN, statusBox.height) + STATUS_GAP;
  const cell = cellSizeFor(area.width, area.height - statusRoom, { max: side ? 76 : 64 });
  const metrics = boardMetrics(cell, killer);

  return (
    <div
      ref={playRef}
      className="mx-auto flex min-h-0 w-full max-w-[1120px] flex-1 flex-col gap-2 lg:gap-4"
    >
      <header className="flex h-11 shrink-0 items-center gap-1.5 sm:gap-2">
        <Button
          variant="chalk"
          size="icon-chalk"
          data-sfx="back"
          aria-label={backLabel}
          title={backLabel}
          onClick={onBack}
        >
          <ArrowLeftIcon aria-hidden />
        </Button>
        <div className="flex min-w-0 flex-1 flex-col gap-0.5 pl-0.5">
          <p className="-my-[0.5em] truncate py-[0.5em] text-xs leading-none font-bold text-chalk-muted">
            <span className={lineWide ? "lg:hidden" : undefined}>{line}</span>
            {lineWide && <span className="max-lg:hidden">{lineWide}</span>}
          </p>
          <h1 className="-my-[0.4em] truncate py-[0.4em] font-display text-xl leading-none font-extrabold text-chalk sm:text-2xl">
            {t("sudoku.title")}
          </h1>
        </div>
        {headerExtra}
        {clock}
        <Button
          variant="chalk"
          size="icon-chalk"
          aria-label={t("sudoku.howToAria")}
          title={t("sudoku.howToAria")}
          onClick={onHowTo}
        >
          <CircleHelpIcon aria-hidden />
        </Button>
      </header>

      <div className={cn("flex min-h-0 flex-1", side ? "flex-row gap-6" : "flex-col gap-2")}>
        <div
          ref={areaRef}
          className="flex min-h-0 min-w-0 flex-1 flex-col items-center justify-center gap-2"
        >
          {area.width > 0 && board(metrics)}
          {!side && (
            <div
              ref={statusRef}
              className="flex min-h-8 w-full shrink-0 items-center"
              style={{ maxWidth: metrics.board }}
            >
              {status}
            </div>
          )}
        </div>
        <div
          className={cn(
            "flex shrink-0 flex-col",
            side ? "w-[380px] justify-center gap-3 overflow-y-auto" : "gap-2 pb-1",
          )}
        >
          {side && statsBox}
          {controls}
          {side && players}
        </div>
      </div>
      <p aria-live="polite" className="sr-only">
        {live}
      </p>
    </div>
  );
}

interface StatusLineProps {
  mistakes: number;
  empty: number;
  /** Chơi chung: bạn cùng phòng (chấm màu ghế + tên). */
  peers?: readonly { id: string; name: string; color: string }[];
  /** Có khi đang bật ghi chú: nút Ghi chú tự động. */
  onAutoNotes?: () => void;
}

/** Dòng trạng thái viết phấn dưới bảng (điện thoại): ✗ lỗi · còn N ô · bạn cùng phòng. */
export function StatusLine({ mistakes, empty, peers, onAutoNotes }: StatusLineProps) {
  const { t } = useTranslation("arcade");
  return (
    <div className="flex w-full min-w-0 items-center gap-2 text-sm font-bold text-chalk">
      <span className="flex shrink-0 items-center gap-1 tabular-nums">
        <XIcon aria-hidden className="size-4" strokeWidth={3} />
        {t("sudoku.mistakes", { count: mistakes })}
      </span>
      <span aria-hidden className="text-chalk-muted">
        ·
      </span>
      <span className="shrink-0 tabular-nums">{t("sudoku.left", { count: empty })}</span>
      {peers && peers.length > 0 && (
        <span className="-my-[0.4em] flex min-w-0 items-center gap-2 overflow-hidden py-[0.4em]">
          {peers.map((p) => (
            <span key={p.id} className="flex min-w-0 items-center gap-1">
              <span
                aria-hidden
                className="size-2.5 shrink-0 rounded-full border-2 border-ink"
                style={{ backgroundColor: p.color }}
              />
              <span className="-my-[0.4em] truncate py-[0.4em] text-xs">{p.name}</span>
            </span>
          ))}
        </span>
      )}
      <span className="flex-1" />
      {onAutoNotes && <AutoNotesButton onClick={onAutoNotes} />}
    </div>
  );
}

/**
 * Nút "Tự ghi" (ghi chú tự động), chỉ hiện khi đang bật ghi chú. Vùng chạm nới dọc ra 44 px (không
 * nới ngang để khỏi tràn cột phải máy tính).
 */
export function AutoNotesButton({ onClick, className }: { onClick(): void; className?: string }) {
  const { t } = useTranslation("arcade");
  return (
    <Button
      variant="chalk"
      size="sm"
      data-sfx="none"
      aria-label={t("sudoku.tools.autoNotesAria")}
      title={t("sudoku.tools.autoNotesAria")}
      onClick={onClick}
      className={cn(
        "relative h-8 shrink-0 px-2.5 text-sm after:absolute after:inset-x-0 after:-inset-y-1.5 after:content-['']",
        className,
      )}
    >
      <WandSparklesIcon aria-hidden />
      {t("sudoku.tools.autoNotes")}
    </Button>
  );
}

interface StatsBoxProps {
  mistakes: number;
  hints: number;
  empty: number;
  /** Có khi đang bật ghi chú: nút Ghi chú tự động. */
  onAutoNotes?: () => void;
}

/** Khung thống kê đầu cột phải (máy tính): lỗi · gợi ý đã dùng · ô trống. */
export function StatsBox({ mistakes, hints, empty, onAutoNotes }: StatsBoxProps) {
  const { t } = useTranslation("arcade");
  const cells = [
    { key: "m", n: mistakes, label: t("sudoku.mistakesLabel") },
    { key: "h", n: hints, label: t("sudoku.hintsUsed") },
    { key: "e", n: empty, label: t("sudoku.emptyCells") },
  ];
  return (
    <div className="flex flex-col gap-2">
      <dl className="grid h-16 grid-cols-3 divide-x-2 divide-dashed divide-chalk/40 rounded-2xl border-[2.5px] border-chalk/70 bg-board-shade text-chalk">
        {cells.map((c) => (
          <div key={c.key} className="flex flex-col-reverse items-center justify-center gap-0.5">
            <dt className="text-xs font-bold text-chalk-muted">{c.label}</dt>
            <dd className="font-display text-2xl leading-none font-extrabold tabular-nums">
              {c.n}
            </dd>
          </div>
        ))}
      </dl>
      {onAutoNotes && (
        <AutoNotesButton onClick={onAutoNotes} className="h-11 self-end after:hidden" />
      )}
    </div>
  );
}
