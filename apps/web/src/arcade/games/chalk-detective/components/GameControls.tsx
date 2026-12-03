import {
  EraserIcon,
  LightbulbIcon,
  LoaderCircleIcon,
  Redo2Icon,
  TimerIcon,
  Undo2Icon,
  ZoomInIcon,
  ZoomOutIcon,
} from "lucide-react";
import { type ComponentProps, type ReactNode, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { formatClock } from "@/arcade/shell/time";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { MarkArt } from "../art";
import type { BoardHistory } from "../CaseBoard";
import type { BoardZoom } from "../use-board-zoom";

interface ToolbarProps {
  markMode: boolean;
  /** Hoàn tác / Làm lại; không có (chơi chung) thì ẩn hai nút. */
  history?: BoardHistory;
  canReset: boolean;
  /** Nút −/+ phóng bản đồ (chỉ hiện khi lưới lớn có nấc phóng). */
  zoom: BoardZoom;
  className?: string;
  onToggleMark(): void;
  onHint(): void;
  onReset(): void;
}

/** Nút vuông chỉ có hình: tên nút cho trình đọc màn hình + chú thích khi rê chuột. */
function ToolButton({
  label,
  className,
  children,
  ...props
}: Omit<ComponentProps<typeof Button>, "aria-label" | "title" | "size"> & {
  label: string;
  children: ReactNode;
}) {
  return (
    <Button
      variant="outline"
      size="icon-sm"
      aria-label={label}
      title={label}
      className={cn("sm:size-10", className)}
      {...props}
    >
      {children}
    </Button>
  );
}

/**
 * Hàng nút hình (một dòng): Đánh dấu ✗ (bật/tắt), Hoàn tác, Làm lại (chỉ chơi một mình), Gợi ý,
 * Xoá hết; bên phải là −/+ phóng bản đồ (lưới lớn). Tiếng: nút thường kêu qua `data-sfx`; Gợi ý tự
 * phát tiếng riêng.
 */
export function Toolbar({
  markMode,
  history,
  canReset,
  zoom,
  className,
  onToggleMark,
  onHint,
  onReset,
}: ToolbarProps) {
  const { t } = useTranslation("arcade");
  return (
    <div className={cn("flex flex-wrap items-center gap-1 pb-1", className)}>
      <ToolButton
        label={t("detective.actions.mark")}
        variant={markMode ? "default" : "outline"}
        aria-pressed={markMode}
        onClick={onToggleMark}
      >
        {/* Nét theo màu chữ của nút: nét mực cố định của MarkArt gần như vô hình trên nút tối */}
        <MarkArt className="size-6 stroke-current" />
      </ToolButton>
      {history && (
        <>
          <ToolButton
            label={t("detective.actions.undo")}
            data-sfx="back"
            disabled={!history.canUndo}
            onClick={history.undo}
          >
            <Undo2Icon />
          </ToolButton>
          <ToolButton
            label={t("detective.actions.redo")}
            disabled={!history.canRedo}
            onClick={history.redo}
          >
            <Redo2Icon />
          </ToolButton>
        </>
      )}
      <ToolButton label={t("detective.actions.hint")} data-sfx="none" onClick={onHint}>
        <LightbulbIcon />
      </ToolButton>
      <ToolButton label={t("detective.actions.reset")} disabled={!canReset} onClick={onReset}>
        <EraserIcon />
      </ToolButton>
      <span className="flex-1" />
      {zoom.enabled && (
        <>
          <ToolButton
            label={t("detective.board.zoomOut")}
            disabled={!zoom.canZoomOut}
            onClick={zoom.zoomOut}
          >
            <ZoomOutIcon />
          </ToolButton>
          <ToolButton
            label={t("detective.board.zoomIn")}
            disabled={!zoom.canZoomIn}
            onClick={zoom.zoomIn}
          >
            <ZoomInIcon />
          </ToolButton>
        </>
      )}
    </div>
  );
}

interface StatusBarProps {
  /** Dòng trạng thái (đang cầm / đánh dấu / gợi ý), đọc cho trình đọc màn hình. */
  status: string;
  placed: number;
  total: number;
  /** Có khi đang cầm một quân đã đặt: nút cất quân về. */
  onPutBack?: () => void;
  /** Chơi chung: lệnh vừa gửi đang chờ server (vòng quay nhỏ, chỉ hiện khi chờ lâu hơn ~0,3 s). */
  busy?: boolean;
  className?: string;
}

/**
 * Dòng trạng thái viết phấn ngay trên bảng: hướng dẫn thao tác hiện tại, nút "Cất về" khi đang cầm
 * quân đã đặt, số quân đã đặt. Dưới `lg` cao cố định hai dòng chữ nhỏ để bản đồ không co giãn mỗi
 * lần đổi trạng thái.
 */
export function StatusBar({ status, placed, total, onPutBack, busy, className }: StatusBarProps) {
  const { t } = useTranslation("arcade");
  return (
    <div className={cn("flex h-8 items-center gap-2 lg:h-auto lg:min-h-9", className)}>
      <p
        role="status"
        aria-live="polite"
        className="line-clamp-2 min-w-0 flex-1 text-xs leading-4 font-semibold text-chalk lg:text-sm lg:leading-5"
      >
        {status}
      </p>
      {onPutBack && (
        <Button
          variant="chalk"
          size="sm"
          // Tiếng cất quân do màn chơi tự phát
          data-sfx="none"
          className="h-8 shrink-0 px-2.5"
          onClick={onPutBack}
        >
          <Undo2Icon />
          {t("detective.deck.putBack")}
        </Button>
      )}
      {busy !== undefined && (
        <LoaderCircleIcon
          role="img"
          aria-label={t("detective.coop.sending")}
          aria-hidden={!busy}
          className={cn(
            "size-4 shrink-0 text-chalk transition-opacity",
            busy ? "opacity-100 delay-300 motion-safe:animate-spin" : "opacity-0",
          )}
        />
      )}
      <span className="shrink-0 rounded-full bg-board-shade px-2.5 py-1 text-xs font-bold text-chalk tabular-nums">
        {t("detective.deck.placed", { placed, total })}
      </span>
    </div>
  );
}

/**
 * Đồng hồ ván: tự đọc `watch.elapsed()` mỗi nửa giây (chỉ component này render lại theo giờ).
 * Một mình: `Stopwatch` trên máy; chơi chung: tính từ giờ server bắt đầu ván.
 */
export function Clock({ watch, className }: { watch: { elapsed(): number }; className?: string }) {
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
      aria-label={t("detective.actions.timer")}
      className={cn(
        "flex h-11 shrink-0 items-center gap-1 rounded-full border-[2.5px] border-chalk/70 bg-board-shade px-2.5 font-display text-base font-extrabold text-chalk tabular-nums sm:gap-1.5 sm:px-3.5 sm:text-lg",
        className,
      )}
    >
      <TimerIcon aria-hidden className="size-4.5 sm:size-5" />
      {formatClock(ms)}
    </span>
  );
}
