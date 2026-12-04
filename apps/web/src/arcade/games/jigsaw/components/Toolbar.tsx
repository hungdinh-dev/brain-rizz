import {
  ImageIcon,
  Maximize2Icon,
  MinusIcon,
  PlusIcon,
  RotateCwIcon,
  ShuffleIcon,
} from "lucide-react";
import { type ComponentType, type ReactNode, useRef } from "react";
import { useTranslation } from "react-i18next";
import { cn } from "@/lib/utils";
import { EdgePiecesIcon, GhostPictureIcon } from "../art";

/*
 * Công cụ màn chơi Ghép Tranh (ui-ux 6.15): hàng công cụ điện thoại (nút phấn icon + nhãn, chia đều)
 * và thanh nổi máy tính (nhãn dán giấy giữa đáy bàn). Công tắc bật = nhãn sun viền `sticker` + chữ
 * "Bật" + `aria-pressed` (không chỉ đổi màu).
 */

export interface ToolState {
  ghost: boolean;
  reference: boolean;
  edges: boolean;
  /** Có nút Xoay (Chuyên gia). */
  rotates: boolean;
  /** Có mảnh đang chọn (nút Xoay dùng được). */
  canRotate: boolean;
  /** Đang cho phép thao tác (không phải đang nối phòng). */
  enabled: boolean;
}

export interface ToolActions {
  onGhost(): void;
  onReference(): void;
  /** Giữ nút Tranh mẫu (điện thoại): xem nhanh khi giữ, thả là đóng. */
  onPeek?(on: boolean): void;
  onEdges(): void;
  onRotate(): void;
  onReset(): void;
}

type IconType = ComponentType<{ className?: string; strokeWidth?: number }>;

/** Giữ quá ngần này (ms) trên nút Tranh mẫu = xem nhanh. */
const PEEK_MS = 300;

function PhoneTool({
  icon: Icon,
  label,
  pressed,
  disabled,
  onClick,
  onPeek,
}: {
  icon: IconType;
  label: string;
  pressed?: boolean;
  disabled?: boolean;
  onClick(): void;
  onPeek?: (on: boolean) => void;
}) {
  const { t } = useTranslation("arcade");
  const peek = useRef<{ timer: number; on: boolean } | null>(null);
  const endPeek = () => {
    const p = peek.current;
    if (!p) return false;
    window.clearTimeout(p.timer);
    peek.current = null;
    if (p.on) onPeek?.(false);
    return p.on;
  };
  return (
    <button
      type="button"
      aria-pressed={pressed}
      disabled={disabled}
      data-sfx={pressed === undefined ? undefined : "toggle"}
      onPointerDown={
        onPeek
          ? () => {
              endPeek();
              const p = {
                timer: window.setTimeout(() => {
                  p.on = true;
                  onPeek(true);
                }, PEEK_MS),
                on: false,
              };
              peek.current = p;
            }
          : undefined
      }
      onPointerLeave={onPeek ? () => endPeek() : undefined}
      onPointerCancel={onPeek ? () => endPeek() : undefined}
      onClick={(e) => {
        // Vừa giữ để xem nhanh: nhả tay là đóng, không bật / tắt.
        if (onPeek && endPeek()) {
          e.preventDefault();
          return;
        }
        onClick();
      }}
      onContextMenu={onPeek ? (e) => e.preventDefault() : undefined}
      className={cn(
        "relative flex h-15 min-w-0 flex-1 cursor-pointer flex-col items-center justify-center gap-0.5 rounded-2xl text-xs leading-tight font-bold outline-none select-none focus-visible:ring-4 focus-visible:ring-ring disabled:cursor-default disabled:opacity-45 [-webkit-touch-callout:none]",
        pressed
          ? "border-[3px] border-sticker bg-sun text-ink shadow-sticker-sm"
          : "border-[2.5px] border-chalk/70 bg-board-shade text-chalk",
      )}
    >
      <Icon className="size-5.5" strokeWidth={2.4} />
      <span className="-my-[0.4em] max-w-full truncate px-1 py-[0.4em]">{label}</span>
      {pressed && (
        <span className="absolute -top-2 right-1 rounded-full border-2 border-sticker bg-card px-1.5 text-[10px] leading-3.5 font-extrabold text-card-foreground">
          {t("jigsaw.tools.on")}
        </span>
      )}
    </button>
  );
}

/** Hàng công cụ điện thoại (60 px, sát đáy): Tranh mờ · Tranh mẫu · Chỉ viền (+ Xoay ở Chuyên gia). */
export function PhoneToolbar({ state, actions }: { state: ToolState; actions: ToolActions }) {
  const { t } = useTranslation("arcade");
  return (
    <div
      role="toolbar"
      aria-label={t("jigsaw.tools.label")}
      className="flex shrink-0 gap-2 pt-1 pb-1"
    >
      <PhoneTool
        icon={GhostPictureIcon}
        label={t("jigsaw.tools.ghost")}
        pressed={state.ghost}
        onClick={actions.onGhost}
      />
      <PhoneTool
        icon={ImageIcon}
        label={t("jigsaw.tools.reference")}
        pressed={state.reference}
        onClick={actions.onReference}
        onPeek={actions.onPeek}
      />
      <PhoneTool
        icon={EdgePiecesIcon}
        label={t("jigsaw.tools.edgesShort")}
        pressed={state.edges}
        onClick={actions.onEdges}
      />
      {state.rotates && (
        <PhoneTool
          icon={RotateCwIcon}
          label={t("jigsaw.tools.rotate")}
          disabled={!state.canRotate || !state.enabled}
          onClick={actions.onRotate}
        />
      )}
    </div>
  );
}

function DeskTool({
  icon: Icon,
  label,
  hint,
  pressed,
  disabled,
  ariaLabel,
  onClick,
}: {
  icon: IconType;
  label: ReactNode;
  hint?: string;
  pressed?: boolean;
  disabled?: boolean;
  ariaLabel?: string;
  onClick(): void;
}) {
  const { t } = useTranslation("arcade");
  return (
    <button
      type="button"
      aria-pressed={pressed}
      aria-label={ariaLabel}
      aria-keyshortcuts={hint}
      disabled={disabled}
      title={hint ? t("jigsaw.tools.key", { key: hint }) : undefined}
      data-sfx={pressed === undefined ? undefined : "toggle"}
      onClick={onClick}
      className={cn(
        "flex h-11 shrink-0 cursor-pointer items-center gap-1.5 rounded-xl px-2.5 text-sm font-bold whitespace-nowrap outline-none focus-visible:ring-4 focus-visible:ring-ring disabled:cursor-default disabled:opacity-45",
        pressed
          ? "border-2 border-sticker bg-sun text-ink"
          : "border-2 border-transparent hover:bg-muted",
      )}
    >
      <Icon className="size-5" strokeWidth={2.4} />
      {label}
      {pressed && (
        <span className="rounded-full bg-card px-1.5 text-[10px] font-extrabold text-card-foreground">
          {t("jigsaw.tools.on")}
        </span>
      )}
      {hint && (
        <kbd
          aria-hidden
          className="rounded-md border-[1.5px] border-current/40 px-1 font-sans text-[11px] leading-4 font-bold opacity-70"
        >
          {hint}
        </kbd>
      )}
    </button>
  );
}

const Divider = () => (
  <span aria-hidden className="mx-0.5 h-7 w-0.5 shrink-0 rounded-full bg-border" />
);

/**
 * Thanh nổi máy tính (giữa đáy bàn): 3 công tắc có gợi ý phím (G / P / E) │ − mức phóng + Vừa màn │
 * Xoay R (Chuyên gia) │ Rải lại.
 */
export function DesktopToolbar({
  state,
  actions,
  zoom,
  onZoomIn,
  onZoomOut,
  onFit,
  className,
}: {
  state: ToolState;
  actions: ToolActions;
  /** Mức phóng (px / đơn vị bàn). */
  zoom: number;
  onZoomIn(): void;
  onZoomOut(): void;
  onFit(): void;
  className?: string;
}) {
  const { t } = useTranslation("arcade");
  const pct = Math.round(zoom * 100);
  return (
    <div
      role="toolbar"
      aria-label={t("jigsaw.tools.label")}
      className={cn(
        "pointer-events-auto flex max-w-full items-center gap-1 overflow-x-auto rounded-2xl border-[3px] border-sticker bg-card p-1.5 text-card-foreground shadow-sticker",
        className,
      )}
    >
      <DeskTool
        icon={GhostPictureIcon}
        label={t("jigsaw.tools.ghost")}
        hint="G"
        pressed={state.ghost}
        onClick={actions.onGhost}
      />
      <DeskTool
        icon={ImageIcon}
        label={t("jigsaw.tools.reference")}
        hint="P"
        pressed={state.reference}
        onClick={actions.onReference}
      />
      <DeskTool
        icon={EdgePiecesIcon}
        label={t("jigsaw.tools.edgesShort")}
        ariaLabel={t("jigsaw.tools.edges")}
        hint="E"
        pressed={state.edges}
        onClick={actions.onEdges}
      />
      <Divider />
      <DeskTool
        icon={MinusIcon}
        label={null}
        ariaLabel={t("jigsaw.tools.zoomOut")}
        hint="−"
        onClick={onZoomOut}
      />
      <span
        role="status"
        aria-label={t("jigsaw.tools.zoom", { pct })}
        className="w-11 shrink-0 text-center text-sm font-extrabold tabular-nums"
      >
        {pct}%
      </span>
      <DeskTool
        icon={PlusIcon}
        label={null}
        ariaLabel={t("jigsaw.tools.zoomIn")}
        hint="+"
        onClick={onZoomIn}
      />
      <DeskTool icon={Maximize2Icon} label={t("jigsaw.tools.fit")} hint="0" onClick={onFit} />
      {state.rotates && (
        <>
          <Divider />
          <DeskTool
            icon={RotateCwIcon}
            label={t("jigsaw.tools.rotate")}
            ariaLabel={t("jigsaw.tools.rotateAria")}
            hint="R"
            disabled={!state.canRotate || !state.enabled}
            onClick={actions.onRotate}
          />
        </>
      )}
      <Divider />
      <DeskTool
        icon={ShuffleIcon}
        label={t("jigsaw.tools.reset")}
        disabled={!state.enabled}
        onClick={actions.onReset}
      />
    </div>
  );
}
