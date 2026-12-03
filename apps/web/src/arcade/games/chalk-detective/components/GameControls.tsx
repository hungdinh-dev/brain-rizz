import {
  EraserIcon,
  LightbulbIcon,
  NotebookTextIcon,
  Redo2Icon,
  TimerIcon,
  Undo2Icon,
  ZoomInIcon,
  ZoomOutIcon,
} from "lucide-react";
import { type ComponentProps, type ReactNode, type Ref, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { formatClock } from "@/arcade/shell/time";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { MarkArt } from "../art";
import type { Stopwatch } from "../stopwatch";
import type { BoardZoom } from "../use-board-zoom";

interface ToolbarProps {
  markMode: boolean;
  canUndo: boolean;
  canRedo: boolean;
  canReset: boolean;
  /** Nút −/+ phóng bản đồ (chỉ hiện khi lưới lớn có nấc phóng). */
  zoom: BoardZoom;
  /** Nút Hồ sơ: đóng hồ sơ thì tiêu điểm trở về đây. */
  caseFileRef?: Ref<HTMLButtonElement>;
  className?: string;
  onToggleMark(): void;
  onUndo(): void;
  onRedo(): void;
  onHint(): void;
  onReset(): void;
  /** Mở hồ sơ vụ án (lời dẫn + toàn bộ manh mối). Nút chỉ hiện dưới `lg`: màn rộng đã có cột phải. */
  onCaseFile(): void;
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
 * Hàng nút hình (một dòng): Đánh dấu ✗ (bật/tắt), Hoàn tác, Làm lại, Gợi ý, Xoá hết; bên phải là
 * −/+ phóng bản đồ (lưới lớn) và Hồ sơ vụ án (dưới `lg`).
 */
export function Toolbar({
  markMode,
  canUndo,
  canRedo,
  canReset,
  zoom,
  caseFileRef,
  className,
  onToggleMark,
  onUndo,
  onRedo,
  onHint,
  onReset,
  onCaseFile,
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
      <ToolButton label={t("detective.actions.undo")} disabled={!canUndo} onClick={onUndo}>
        <Undo2Icon />
      </ToolButton>
      <ToolButton label={t("detective.actions.redo")} disabled={!canRedo} onClick={onRedo}>
        <Redo2Icon />
      </ToolButton>
      <ToolButton label={t("detective.actions.hint")} onClick={onHint}>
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
      <ToolButton
        ref={caseFileRef}
        label={t("detective.actions.caseFile")}
        variant="secondary"
        className="lg:hidden"
        onClick={onCaseFile}
      >
        <NotebookTextIcon />
      </ToolButton>
    </div>
  );
}

/** Đồng hồ ván: tự đọc `Stopwatch` mỗi giây (chỉ component này render lại theo giờ). */
export function Clock({ watch, className }: { watch: Stopwatch; className?: string }) {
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
