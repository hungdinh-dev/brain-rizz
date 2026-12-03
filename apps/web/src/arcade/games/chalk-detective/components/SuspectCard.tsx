import { type CaseDef, clueStatus, type PieceId, type Placement } from "@brain-rizz/arcade";
import { CheckIcon } from "lucide-react";
import type { PointerEvent } from "react";
import { useTranslation } from "react-i18next";
import type { Mood } from "@/components/characters";
import { cn } from "@/lib/utils";
import type { DetectiveText } from "../detective-text";
import { PieceToken } from "./PieceToken";
import { StatusText } from "./StatusMark";

/**
 * `strip`: hàng thẻ cuộn ngang, thẻ gọn (điện thoại dọc, màn ngang thấp). `strip-lg`: hàng thẻ, thẻ to
 * hơn (máy tính bảng dọc). `grid`: lưới thẻ cột phải (máy tính).
 */
export type DeckVariant = "strip" | "strip-lg" | "grid";

/**
 * Độ nghiêng của ảnh dán + màu nền ảnh theo thứ tự thẻ: cố định giữa các lần vẽ (không ngẫu nhiên),
 * nhưng lệch nhau như ảnh dán tay. Nền ảnh là màu phấn cố định trên giấy, sáng/tối như nhau.
 */
const TILTS = [
  "-rotate-2",
  "rotate-[1.5deg]",
  "-rotate-1",
  "rotate-2",
  "-rotate-[1.5deg]",
  "rotate-1",
] as const;
const BACKDROPS = ["bg-sky/45", "bg-pink/45", "bg-mint/45", "bg-grape/40", "bg-sun/50"] as const;

interface SuspectCardProps {
  def: CaseDef;
  text: DetectiveText;
  piece: PieceId;
  /** Thứ tự thẻ (chọn độ nghiêng + màu nền ảnh). */
  index: number;
  placement: Placement;
  variant: DeckVariant;
  selected: boolean;
  dragging: boolean;
  hinted: boolean;
  /** Phá xong: thẻ chỉ để xem; ảnh thủ phạm có con dấu. */
  locked: boolean;
  mood: Mood | undefined;
  onSelect(piece: PieceId): void;
  onPiecePointerDown(piece: PieceId, e: PointerEvent): void;
}

/**
 * Thẻ một quân kiểu ảnh dán (CR-029): ảnh polaroid (khung giấy, chân dung to, tên bên dưới, hơi
 * nghiêng), ngay dưới là bong bóng chứa manh mối của quân đó (dấu ✓ / ✗ / • theo `clueStatus`).
 * Cả thẻ là MỘT nút: chạm để cầm (rồi chạm ô để đặt), kéo thẳng lên bản đồ (`usePieceDrag`), chạm
 * lại thẻ đã đặt đang cầm để cất về. Nhãn đọc gồm tên, vị trí, trạng thái và toàn bộ manh mối.
 * Thẻ đã đặt: ảnh mờ đi + nhãn "Hàng r, cột c".
 */
export function SuspectCard({
  def,
  text,
  piece,
  index,
  placement,
  variant,
  selected,
  dragging,
  hinted,
  locked,
  mood,
  onSelect,
  onPiecePointerDown,
}: SuspectCardProps) {
  const { t } = useTranslation("arcade");
  const strip = variant !== "grid";
  const roomy = variant === "strip-lg";
  const name = text.pieceLabel(piece);
  const cell = placement[piece];
  const isTarget = piece === "target";
  const culprit = locked && piece === def.culprit;
  const clues = def.pieces.find((p) => p.id === piece)?.clues ?? [];
  const items = clues.map((clue, i) => ({
    status: clueStatus(def, placement, piece, i),
    text: text.clueText(clue),
  }));
  const at = cell && { row: cell[0] + 1, col: cell[1] + 1 };

  // Nhãn đọc: "Tên, tang vật, hàng r, cột c, đang cầm. Manh mối: câu 1 (Đúng) câu 2 (Chưa rõ)"
  const state = [
    name,
    isTarget && t("detective.deck.evidence"),
    culprit && t("detective.deck.culprit"),
    at ? t("detective.deck.at", at) : t("detective.deck.notPlaced"),
    selected && t("detective.deck.selected"),
  ]
    .filter(Boolean)
    .join(", ");
  const cluesLabel =
    items.length > 0
      ? t("detective.deck.clues", {
          list: items
            .map((c) =>
              t("detective.deck.clueWithState", {
                text: c.text,
                state: t(`detective.clueState.${c.status}`),
              }),
            )
            .join(" "),
        })
      : t("detective.clue.none");
  const label = `${state}. ${cluesLabel}`;

  return (
    <li
      data-card={piece}
      className={cn(
        strip ? cn("flex shrink-0 snap-start", roomy ? "w-44" : "w-[9.5rem]") : "flex min-w-0",
      )}
    >
      <button
        type="button"
        // Tiếng nhấc / đặt / cất do màn chơi tự phát (`sound.ts`)
        data-sfx="none"
        aria-label={label}
        aria-pressed={selected}
        disabled={locked}
        onClick={() => onSelect(piece)}
        onPointerDown={locked ? undefined : (e) => onPiecePointerDown(piece, e)}
        className={cn(
          "group flex w-full flex-col text-left outline-none disabled:cursor-default",
          strip ? (roomy ? "gap-2" : "gap-1.5") : "gap-3",
          !locked && "cursor-grab active:cursor-grabbing",
          // Hàng cuộn ngang: vuốt ngang để cuộn hàng, vuốt lên là kéo quân. Lưới cuộn dọc: ngược lại.
          strip ? "touch-pan-x" : "touch-pan-y",
        )}
      >
        {/* Ảnh dán */}
        <span
          className={cn(
            "relative block shrink-0 rounded-md border-[3px] border-sticker bg-paper text-ink shadow-sticker-sm transition-[translate,rotate,box-shadow] motion-reduce:transition-none",
            strip ? "p-1.5 pb-1" : "p-2 pb-1.5",
            selected ? "-translate-y-1 rotate-0 ring-4 ring-sun" : TILTS[index % TILTS.length],
            hinted && "ring-4 ring-analyze motion-safe:animate-pulse",
            !locked && !selected && "group-hover:-translate-y-0.5",
            "group-focus-visible:ring-4 group-focus-visible:ring-ring",
          )}
        >
          <span
            className={cn(
              "relative grid place-items-center overflow-hidden rounded-sm",
              BACKDROPS[index % BACKDROPS.length],
              strip ? (roomy ? "h-16" : "h-12") : "h-24 xl:h-28",
            )}
          >
            <span
              className={cn(
                "block transition-opacity",
                strip ? (roomy ? "size-14" : "size-11") : "size-20 xl:size-24",
                isTarget && "p-1",
                dragging ? "opacity-30" : cell && !locked && "opacity-45",
              )}
            >
              <PieceToken piece={piece} target={def.target} mood={mood} fill />
            </span>
            {at && !culprit && (
              <span
                className={cn(
                  "absolute bottom-1 left-1/2 flex -translate-x-1/2 items-center gap-0.5 rounded-full border-2 border-ink bg-mint px-1.5 font-bold whitespace-nowrap text-ink",
                  strip ? "text-[10px] leading-4" : "text-xs leading-5",
                )}
              >
                <CheckIcon aria-hidden className="size-3" strokeWidth={3.4} />
                {t(strip ? "detective.deck.atShort" : "detective.deck.at", at)}
              </span>
            )}
            {culprit && (
              <span
                className={cn(
                  "fx-tag-pop absolute rotate-[-12deg] rounded-md border-[3px] border-destructive bg-paper/80 px-1.5 font-display font-extrabold tracking-wide text-destructive uppercase",
                  strip ? "text-xs" : "text-lg",
                )}
              >
                {t("detective.deck.culprit")}
              </span>
            )}
          </span>
          <span
            className={cn(
              "block truncate text-center font-display leading-tight font-extrabold",
              strip ? cn("pt-0.5", roomy ? "text-sm" : "text-[13px]") : "pt-1 text-xl",
            )}
          >
            {name}
          </span>
          {isTarget && (
            <span
              className={cn(
                "absolute -top-2.5 -left-2 -rotate-6 rounded-md border-2 border-ink bg-sun px-1.5 font-bold text-ink",
                strip ? "text-[10px] leading-4" : "text-xs leading-5",
              )}
            >
              {t("detective.deck.evidence")}
            </span>
          )}
        </span>

        {/* Bong bóng manh mối: đuôi chỉ lên ảnh; hàng thẻ thì cao theo thẻ, chữ dài cuộn bên trong */}
        <span
          className={cn(
            "relative flex flex-col rounded-2xl border-[3px] border-sticker bg-card text-card-foreground shadow-sticker-sm",
            strip ? "min-h-0 flex-1" : "mx-1",
          )}
        >
          <span
            aria-hidden
            className="absolute -top-[9px] left-5 size-3.5 rotate-45 border-t-[3px] border-l-[3px] border-sticker bg-card"
          />
          <span
            className={cn(
              "relative flex flex-col",
              strip
                ? "min-h-0 flex-1 gap-1 overflow-y-auto overscroll-contain px-1.5 py-1 text-[11px] leading-[14px]"
                : "gap-1.5 p-2.5 text-sm leading-snug",
            )}
          >
            {items.length > 0 ? (
              items.map((c, i) => (
                // biome-ignore lint/suspicious/noArrayIndexKey: manh mối cố định theo vụ
                <StatusText key={i} status={c.status} text={c.text} small={strip} />
              ))
            ) : (
              <span className="text-muted-foreground">{t("detective.clue.none")}</span>
            )}
          </span>
        </span>
      </button>
    </li>
  );
}
