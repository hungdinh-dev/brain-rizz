import type { CaseDef, Hint, PieceId, Placement } from "@brain-rizz/arcade";
import { type PointerEvent, useCallback, useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import type { Mood } from "@/components/characters";
import { useReducedMotion } from "@/features/motion";
import { cn } from "@/lib/utils";
import { useDetectiveText } from "../use-detective-text";
import { CaseNote } from "./CaseNote";
import { type DeckVariant, SuspectCard } from "./SuspectCard";

interface SuspectDeckProps {
  def: CaseDef;
  placement: Placement;
  variant: DeckVariant;
  /** Quân đang cầm: thẻ nhấc lên và được cuộn vào tầm nhìn (vd. vừa chạm quân trên bản đồ). */
  selected: PieceId | null;
  dragging: PieceId | null;
  hintPiece: PieceId | null;
  /** Gợi ý vừa hiện (object mới mỗi lần bấm): cuộn tới thẻ được gợi ý, kể cả bấm lại. */
  hint: Hint | null;
  locked: boolean;
  moods: Partial<Record<PieceId, Mood>>;
  className?: string;
  onSelect(piece: PieceId): void;
  onPiecePointerDown(piece: PieceId, e: PointerEvent): void;
}

/**
 * Khu thẻ (CR-029), thay khay quân + danh sách manh mối cũ: mảnh giấy ghi chú (lời dẫn + dữ kiện)
 * rồi một thẻ ảnh dán cho mỗi quân. `strip` / `strip-lg`: một hàng cuộn ngang có snap (điện thoại, màn ngang
 * thấp), thẻ cao theo hàng. `grid`: lưới 2–3 cột cuộn dọc bên trong cột phải (máy tính). Chỉ khung
 * cuộn của khu thẻ cuộn, trang không cuộn.
 */
export function SuspectDeck({
  def,
  placement,
  variant,
  selected,
  dragging,
  hintPiece,
  hint,
  locked,
  moods,
  className,
  onSelect,
  onPiecePointerDown,
}: SuspectDeckProps) {
  const { t } = useTranslation("arcade");
  const text = useDetectiveText(def);
  const strip = variant !== "grid";
  const scrollerRef = useRef<HTMLDivElement>(null);
  const reduced = useReducedMotion();

  // Cuộn riêng khung thẻ (không dùng scrollIntoView: nó cuộn cả mặt bảng phía ngoài) để thẻ nằm
  // giữa khung, chỉ khi thẻ đang khuất.
  const reveal = useCallback(
    (piece: PieceId) => {
      const box = scrollerRef.current;
      const card = box?.querySelector<HTMLElement>(`[data-card="${piece}"]`);
      if (!box || !card) return;
      const b = box.getBoundingClientRect();
      const c = card.getBoundingClientRect();
      const behavior = reduced ? "auto" : "smooth";
      if (strip) {
        if (c.left >= b.left && c.right <= b.right) return;
        box.scrollBy({ left: c.left + c.width / 2 - (b.left + b.width / 2), behavior });
      } else {
        if (c.top >= b.top && c.bottom <= b.bottom) return;
        box.scrollBy({ top: c.top + c.height / 2 - (b.top + b.height / 2), behavior });
      }
    },
    [strip, reduced],
  );

  useEffect(() => {
    if (selected) reveal(selected);
  }, [selected, reveal]);

  useEffect(() => {
    if (hint && hint.type !== "none") reveal(hint.piece);
  }, [hint, reveal]);

  return (
    <section
      aria-label={t("detective.deck.label")}
      className={cn("flex min-h-0 min-w-0 flex-col", !strip && "@container", className)}
    >
      {/* Đệm quanh khung cuộn: chừa chỗ cho thẻ nghiêng, vòng chọn, nhãn tang vật và bóng đổ */}
      <div
        ref={scrollerRef}
        // Khung thẻ: con trỏ chơi chung trên mặt "tray" quy đổi theo thẻ trong khung này
        data-deck-scroller
        className={cn(
          "min-h-0 flex-1 overscroll-contain",
          strip
            ? "flex snap-x snap-mandatory scroll-px-2 gap-3 overflow-x-auto overflow-y-hidden px-2 pt-3.5 pb-2"
            : "overflow-y-auto px-2 pt-4 pb-3",
        )}
      >
        <CaseNote def={def} placement={placement} variant={variant} />
        <ul
          className={cn(
            strip
              ? "flex shrink-0 gap-3"
              : "mt-7 grid grid-cols-2 gap-x-4 gap-y-6 @[40rem]:grid-cols-3",
          )}
        >
          {def.pieces.map(({ id }, i) => (
            <SuspectCard
              key={id}
              def={def}
              text={text}
              piece={id}
              index={i}
              placement={placement}
              variant={variant}
              selected={id === selected}
              dragging={id === dragging}
              hinted={id === hintPiece}
              locked={locked}
              mood={moods[id]}
              onSelect={onSelect}
              onPiecePointerDown={onPiecePointerDown}
            />
          ))}
        </ul>
      </div>
    </section>
  );
}
