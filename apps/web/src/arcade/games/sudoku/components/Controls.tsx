import {
  CheckIcon,
  EraserIcon,
  LightbulbIcon,
  LoaderCircleIcon,
  PencilIcon,
  TimerIcon,
  Undo2Icon,
} from "lucide-react";
import { type ComponentProps, type ReactNode, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { formatClock } from "@/arcade/shell/time";
import { cn } from "@/lib/utils";

const DIGITS = [1, 2, 3, 4, 5, 6, 7, 8, 9] as const;

interface NumberPadProps {
  /** Số ô còn thiếu của từng chữ số (chỉ số 1..9, `digitsLeft`). */
  left: readonly number[];
  notesMode: boolean;
  /** Đang nối phòng: phím điền mờ và khoá (ghi chú vẫn dùng được). */
  fillLocked?: boolean;
  /** Bố cục cột phải (máy tính): lưới 3 × 3 cao 84. */
  side: boolean;
  onDigit(d: number): void;
  className?: string;
}

/**
 * Phím số (ui-ux 6.14): nút giấy, số còn thiếu ở góc dưới phải; đủ 9 ô thì mờ + ✓ và khoá. Bật ghi
 * chú: nền `bg-muted`, số nhỏ, bút chì ở góc. Điện thoại 5 + 4 trên lưới 10 cột (hàng dưới lệch nửa
 * phím), máy tính 3 × 3. `data-sudoku-pad` / `data-pad-key` cho con trỏ chơi chung (mặt `pad`).
 */
export function NumberPad({
  left,
  notesMode,
  fillLocked,
  side,
  onDigit,
  className,
}: NumberPadProps) {
  const { t } = useTranslation("arcade");
  return (
    <fieldset
      aria-label={t("sudoku.pad")}
      data-sudoku-pad
      className={cn(
        "min-w-0",
        side ? "grid grid-cols-3 gap-2.5" : "grid grid-cols-10 gap-1.5",
        className,
      )}
    >
      {DIGITS.map((d) => {
        const remaining = left[d] ?? 0;
        const complete = remaining === 0;
        const locked = complete || (fillLocked && !notesMode);
        return (
          <button
            key={d}
            type="button"
            data-pad-key={d}
            data-sfx="none"
            disabled={locked}
            aria-label={t(notesMode ? "sudoku.keyNote" : "sudoku.key", { n: d, left: remaining })}
            onClick={() => onDigit(d)}
            className={cn(
              "relative flex cursor-pointer items-center justify-center rounded-2xl border-[3px] border-sticker font-display font-extrabold shadow-sticker-sm outline-none select-none",
              "focus-visible:ring-3 focus-visible:ring-ring/60 active:translate-y-0.5 active:shadow-none disabled:cursor-default disabled:opacity-42 disabled:active:translate-y-0",
              notesMode ? "bg-muted text-muted-foreground" : "bg-card text-card-foreground",
              side ? "h-21" : "col-span-2 h-16",
              !side && d === 6 && "col-start-2",
            )}
          >
            {notesMode && <PencilIcon aria-hidden className="absolute top-1.5 left-1.5 size-3" />}
            <span
              aria-hidden
              className={cn(
                "leading-none",
                notesMode ? (side ? "text-3xl" : "text-[22px]") : side ? "text-[40px]" : "text-3xl",
              )}
            >
              {d}
            </span>
            <span
              aria-hidden
              className={cn(
                "absolute right-1.5 bottom-1 font-sans font-bold text-muted-foreground tabular-nums",
                side ? "text-[13px]" : "text-[11px]",
              )}
            >
              {complete ? (
                <CheckIcon className="size-3.5 text-highlight" strokeWidth={3.5} />
              ) : (
                remaining
              )}
            </span>
          </button>
        );
      })}
    </fieldset>
  );
}

/** Nút công cụ phấn: biểu tượng + nhãn nhỏ. */
function ToolButton({
  icon,
  label,
  side,
  active,
  className,
  children,
  ...props
}: ComponentProps<"button"> & {
  icon: ReactNode;
  label: string;
  side: boolean;
  /** Nhãn dán `bg-primary` khi đang bật (Ghi chú). */
  active?: boolean;
}) {
  return (
    <button
      type="button"
      className={cn(
        "relative flex cursor-pointer flex-col items-center justify-center gap-1 rounded-2xl font-bold outline-none select-none",
        "focus-visible:ring-3 focus-visible:ring-ring/60 active:scale-95 disabled:cursor-default disabled:opacity-40",
        active
          ? "border-[3px] border-sticker bg-primary text-primary-foreground shadow-sticker-sm"
          : "border-[2.5px] border-chalk/70 bg-board-shade text-chalk hover:border-chalk",
        side ? "h-18 text-[13px] [&_svg]:size-6" : "h-15 text-xs [&_svg]:size-5.5",
        className,
      )}
      {...props}
    >
      {icon}
      <span className="leading-none">{label}</span>
      {children}
    </button>
  );
}

interface ToolsProps {
  /** Chơi một mình: có Hoàn tác. */
  undo?: { enabled: boolean; run(): void };
  notesMode: boolean;
  /** Gợi ý khoá (đang nối phòng). */
  hintLocked?: boolean;
  side: boolean;
  onErase(): void;
  onToggleNotes(): void;
  onHint(): void;
  className?: string;
}

/**
 * Công cụ (ui-ux 6.14): Hoàn tác (chỉ chơi một mình), Xoá, Ghi chú (bật/tắt, `aria-pressed`, nhãn
 * Bật / Tắt ở góc), Gợi ý (không giới hạn). Lưới 4 cột (chơi chung 3).
 */
export function Tools({
  undo,
  notesMode,
  hintLocked,
  side,
  onErase,
  onToggleNotes,
  onHint,
  className,
}: ToolsProps) {
  const { t } = useTranslation("arcade");
  return (
    <fieldset
      aria-label={t("sudoku.tools.label")}
      className={cn("grid min-w-0 gap-2", undo ? "grid-cols-4" : "grid-cols-3", className)}
    >
      {undo && (
        <ToolButton
          icon={<Undo2Icon aria-hidden />}
          label={t("sudoku.tools.undo")}
          side={side}
          data-sfx="none"
          disabled={!undo.enabled}
          onClick={undo.run}
        />
      )}
      <ToolButton
        icon={<EraserIcon aria-hidden />}
        label={t("sudoku.tools.erase")}
        side={side}
        data-sfx="none"
        onClick={onErase}
      />
      <ToolButton
        icon={<PencilIcon aria-hidden />}
        label={t("sudoku.tools.notes")}
        side={side}
        active={notesMode}
        aria-pressed={notesMode}
        data-sfx="toggle"
        onClick={onToggleNotes}
      >
        {/* Nhãn dán đè lên mép trên nút (không nằm trong góc): nút hẹp 360–390 px thì góc trên
            phải trùng chỗ biểu tượng bút chì. */}
        <span
          aria-hidden
          className={cn(
            "absolute -top-2.5 right-2 rounded-full border-2 px-1.5 text-[10px] leading-3.5 font-extrabold uppercase",
            notesMode
              ? "border-sticker bg-card text-card-foreground"
              : "border-chalk/70 bg-board text-chalk-muted",
          )}
        >
          {notesMode ? t("sudoku.tools.on") : t("sudoku.tools.off")}
        </span>
      </ToolButton>
      <ToolButton
        icon={<LightbulbIcon aria-hidden />}
        label={t("sudoku.tools.hint")}
        side={side}
        data-sfx="none"
        disabled={hintLocked}
        onClick={onHint}
      />
    </fieldset>
  );
}

/**
 * Đồng hồ ván: tự đọc `watch.elapsed()` mỗi nửa giây (chỉ component này render lại theo giờ). Một
 * mình: `Stopwatch` trên máy; chơi chung: tính từ giờ server mở ván. `null` = chưa biết giờ (F5 trong
 * phòng, chờ state phòng): hiện "--:--".
 */
export function Clock({
  watch,
  className,
}: {
  watch: { elapsed(): number | null };
  className?: string;
}) {
  const { t } = useTranslation("arcade");
  const [ms, setMs] = useState(() => watch.elapsed());
  useEffect(() => {
    setMs(watch.elapsed());
    const id = window.setInterval(() => setMs(watch.elapsed()), 500);
    return () => window.clearInterval(id);
  }, [watch]);
  return (
    <span
      role="timer"
      aria-label={t("sudoku.timer")}
      className={cn(
        "flex h-11 shrink-0 items-center gap-1 rounded-full border-[2.5px] border-chalk/70 bg-board-shade px-2.5 font-display text-base font-extrabold text-chalk tabular-nums sm:gap-1.5 sm:px-3.5 sm:text-lg",
        className,
      )}
    >
      <TimerIcon aria-hidden className="size-4.5 sm:size-5" />
      {ms === null ? t("sudoku.timerUnknown") : formatClock(ms)}
    </span>
  );
}

/** Dải `bg-primary` báo đang nối phòng / đang nối lại (thay chỗ dòng trạng thái). */
export function ConnectBanner({ text, className }: { text: string; className?: string }) {
  return (
    <div
      role="status"
      className={cn(
        "flex min-h-9 w-full items-center justify-center gap-2 rounded-2xl bg-primary px-3 py-1.5 text-center text-sm leading-tight font-bold text-primary-foreground",
        className,
      )}
    >
      <LoaderCircleIcon aria-hidden className="size-4.5 shrink-0 motion-safe:animate-spin" />
      {text}
    </div>
  );
}
