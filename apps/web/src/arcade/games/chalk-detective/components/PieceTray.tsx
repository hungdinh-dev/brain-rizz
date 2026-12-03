import type { CaseDef, PieceId } from "@brain-rizz/arcade";
import { CheckIcon, Undo2Icon } from "lucide-react";
import { type PointerEvent, useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { Board } from "../play-state";
import { useDetectiveText } from "../use-detective-text";
import { PieceClues } from "./ClueList";
import { PieceToken } from "./PieceToken";

/** Số quân vừa một hàng trên điện thoại hẹp nhất; nhiều hơn thì hàng quân cuộn ngang. */
const ROW_FIT = 5;

interface PieceTrayProps {
  def: CaseDef;
  board: Board;
  selected: PieceId | null;
  dragging: PieceId | null;
  hintPiece: PieceId | null;
  /** Dòng trạng thái (đang cầm / gợi ý / đánh dấu), đọc cho trình đọc màn hình. */
  status: string;
  className?: string;
  onSelect(piece: PieceId): void;
  onPutBack(piece: PieceId): void;
  onPiecePointerDown(piece: PieceId, e: PointerEvent): void;
}

/**
 * Khay quân gọn: một hàng quân (cuộn ngang khi nhiều quân; màn rộng thì xuống dòng), dưới là ô
 * thông tin gồm dòng trạng thái + manh mối của quân đang cầm (chưa cầm: mọi quân). Ô cao cố định
 * (chỉ cao thêm khi màn dư chỗ) để bản đồ không co giãn mỗi lần chọn quân; nội dung dài cuộn bên
 * trong. Màn rộng đã có danh sách manh mối ở cột phải nên ô chỉ còn dòng trạng thái. Chạm để cầm
 * (rồi chạm ô để đặt) hoặc kéo thẳng lên bản đồ.
 */
export function PieceTray({
  def,
  board,
  selected,
  dragging,
  hintPiece,
  status,
  className,
  onSelect,
  onPutBack,
  onPiecePointerDown,
}: PieceTrayProps) {
  const { t } = useTranslation("arcade");
  const text = useDetectiveText(def);
  const placedCount = def.pieces.filter((p) => board.placement[p.id]).length;
  const holdingPlaced = selected !== null && board.placement[selected] !== undefined;
  // Hàng cuộn ngang: vuốt ngang trên quân để cuộn hàng (vuốt lên vẫn là kéo quân lên bản đồ).
  const scrolls = def.pieces.length > ROW_FIT;
  // Đổi quân đang cầm: ô thông tin cuộn về đầu (dòng trạng thái + manh mối quân mới).
  const infoRef = useRef<HTMLDivElement>(null);
  // biome-ignore lint/correctness/useExhaustiveDependencies: chạy lại mỗi khi đổi quân đang cầm
  useEffect(() => {
    infoRef.current?.scrollTo({ top: 0 });
  }, [selected]);

  return (
    <section
      aria-label={t("detective.tray.label")}
      className={cn(
        "flex min-w-0 flex-col gap-2 rounded-3xl border-[3px] border-sticker bg-card p-2 text-card-foreground shadow-sticker-sm sm:p-3",
        className,
      )}
    >
      {/* Hàng quân: chừa đệm trên/dưới cho quân nhấc lên, vòng gợi ý và dấu ✓ (khung cuộn cắt mép) */}
      <div className="-mx-1 -mt-2 -mb-1 flex gap-2 overflow-x-auto px-1 pt-2 pb-1.5 lg:flex-wrap">
        {def.pieces.map(({ id }) => {
          const placed = board.placement[id] !== undefined;
          const name = text.pieceLabel(id);
          const state = [
            name,
            placed && t("detective.tray.onBoard"),
            id === selected && t("detective.tray.selected"),
          ]
            .filter(Boolean)
            .join(", ");
          return (
            <button
              key={id}
              type="button"
              aria-label={state}
              aria-pressed={id === selected}
              title={name}
              onClick={() => onSelect(id)}
              onPointerDown={(e) => onPiecePointerDown(id, e)}
              className={cn(
                "relative grid size-12 shrink-0 cursor-grab place-items-center rounded-xl border-[3px] border-ink bg-paper p-0.5 text-ink transition-[translate,opacity,box-shadow] active:cursor-grabbing sm:size-14 sm:rounded-2xl",
                scrolls ? "touch-pan-x lg:touch-none" : "touch-none",
                placed && "opacity-45",
                id === selected &&
                  "-translate-y-1 bg-sun opacity-100 shadow-[0_4px_0_var(--color-ink)]",
                id === hintPiece && "ring-4 ring-analyze motion-safe:animate-pulse",
                id === dragging && "opacity-30",
              )}
            >
              <PieceToken piece={id} target={def.target} fill />
              {placed && (
                <span
                  aria-hidden
                  className="absolute -top-1.5 -right-1.5 grid size-5 place-items-center rounded-full border-2 border-ink bg-mint"
                >
                  <CheckIcon className="size-3.5" strokeWidth={3.4} />
                </span>
              )}
            </button>
          );
        })}
      </div>
      {/* Ô thông tin: cao cố định dưới `lg` (khay được cấp thêm chỗ thì ô cao theo), nội dung dài
          thì cuộn bên trong */}
      <div
        ref={infoRef}
        className="relative flex h-20 grow flex-col gap-1.5 overflow-y-auto rounded-2xl bg-muted px-2 py-1.5 sm:h-24 lg:h-auto lg:min-h-12"
      >
        <div className="flex items-start gap-2">
          <p
            role="status"
            aria-live="polite"
            className="min-w-0 flex-1 text-sm leading-snug font-semibold first-letter:uppercase"
          >
            {status}
          </p>
          <span className="shrink-0 rounded-full bg-card px-2 py-0.5 text-xs font-bold text-muted-foreground">
            {t("detective.tray.placed", { placed: placedCount, total: def.pieces.length })}
          </span>
        </div>
        {holdingPlaced && selected && (
          <Button
            variant="outline"
            size="sm"
            className="h-8 self-start"
            onClick={() => onPutBack(selected)}
          >
            <Undo2Icon />
            {t("detective.tray.putBack")}
          </Button>
        )}
        {/* Manh mối của quân đang cầm (chưa cầm: manh mối mọi quân, xem nhanh khi ô đủ cao), điện
            thoại khỏi mở hồ sơ. Màn rộng đã có cột manh mối nên ẩn. */}
        <div className="flex flex-col gap-2 lg:hidden">
          {(selected ? [selected] : def.pieces.map((p) => p.id)).map((id) => (
            <div key={id} className="flex flex-col gap-1">
              <p className="font-display text-base leading-none font-extrabold first-letter:uppercase">
                {selected
                  ? t("detective.tray.cluesOf", { name: text.pieceName(id) })
                  : text.pieceName(id)}
              </p>
              <PieceClues def={def} placement={board.placement} piece={id} />
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
