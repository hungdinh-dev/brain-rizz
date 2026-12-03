import {
  type CaseDef,
  type ClueStatus,
  clueStatus,
  type Fact,
  factStatus,
  type PieceId,
  type Placement,
} from "@brain-rizz/arcade";
import { CheckIcon, DotIcon, XIcon } from "lucide-react";
import { memo, useEffect, useId, useRef } from "react";
import { useTranslation } from "react-i18next";
import { useReducedMotion } from "@/features/motion";
import { cn } from "@/lib/utils";
import { useDetectiveText } from "../use-detective-text";
import { PieceToken } from "./PieceToken";

const STATUS_ICON: Record<ClueStatus, { Icon: typeof CheckIcon; className: string }> = {
  ok: { Icon: CheckIcon, className: "bg-mint text-ink" },
  violated: { Icon: XIcon, className: "bg-destructive text-destructive-foreground" },
  unknown: { Icon: DotIcon, className: "bg-muted text-muted-foreground" },
};

interface ClueListProps {
  def: CaseDef;
  placement: Placement;
  selected: PieceId | null;
  className?: string;
}

/**
 * Danh sách manh mối: mỗi quân một dòng, từng câu có dấu ✓ / ✗ / • theo `clueStatus`. Chọn quân
 * thì dòng của quân đó được tô và cuộn vào tầm nhìn (danh sách nằm trong khung cuộn riêng).
 */
export const ClueList = memo(function ClueList({
  def,
  placement,
  selected,
  className,
}: ClueListProps) {
  const { t } = useTranslation("arcade");
  const text = useDetectiveText(def);
  const titleId = useId();
  const listRef = useRef<HTMLUListElement>(null);
  const reduced = useReducedMotion();

  useEffect(() => {
    if (!selected) return;
    listRef.current
      ?.querySelector<HTMLElement>(`[data-clues-of="${selected}"]`)
      ?.scrollIntoView({ block: "nearest", behavior: reduced ? "auto" : "smooth" });
  }, [selected, reduced]);

  return (
    <section
      aria-labelledby={titleId}
      className={cn(
        "flex flex-col gap-2 rounded-3xl border-[3px] border-sticker bg-card p-3 text-card-foreground shadow-sticker-sm md:p-4",
        className,
      )}
    >
      {def.facts && def.facts.length > 0 && (
        <FactList def={def} placement={placement} facts={def.facts} />
      )}
      <h2 id={titleId} className="font-display text-2xl leading-none font-extrabold">
        {t("detective.clues.title")}
      </h2>
      <ul ref={listRef} className="flex flex-col gap-1">
        {def.pieces.map((piece) => {
          const name = text.pieceName(piece.id);
          return (
            <li
              key={piece.id}
              data-clues-of={piece.id}
              className={cn(
                "flex gap-3 rounded-2xl p-2 transition-colors",
                piece.id === selected && "bg-accent",
              )}
            >
              <span className="grid size-11 shrink-0 place-items-center rounded-full border-[3px] border-ink bg-paper">
                <PieceToken piece={piece.id} target={def.target} size={34} />
              </span>
              <div className="flex min-w-0 flex-1 flex-col gap-1">
                <p className="flex flex-wrap items-center gap-1.5 font-display text-lg leading-none font-extrabold">
                  <span className="inline-block first-letter:uppercase">{name}</span>
                  {piece.id === "target" && (
                    <span className="rounded-md bg-sun px-1.5 py-0.5 font-sans text-[11px] font-bold text-ink">
                      {t("detective.clues.evidence")}
                    </span>
                  )}
                </p>
                <PieceClues def={def} placement={placement} piece={piece.id} />
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
});

/**
 * Các câu manh mối của một quân kèm dấu ✓ / ✗ / • theo `clueStatus`. Dùng ở danh sách manh mối và
 * trong khay (quân đang cầm) để điện thoại không phải cuộn xuống danh sách.
 */
export function PieceClues({
  def,
  placement,
  piece,
}: {
  def: CaseDef;
  placement: Placement;
  piece: PieceId;
}) {
  const { t } = useTranslation("arcade");
  const text = useDetectiveText(def);
  const clues = def.pieces.find((p) => p.id === piece)?.clues ?? [];
  if (clues.length === 0) {
    return <p className="text-sm text-muted-foreground">{t("detective.clue.none")}</p>;
  }
  return (
    <ul className="flex flex-col gap-1">
      {clues.map((clue, i) => (
        <StatusItem
          // biome-ignore lint/suspicious/noArrayIndexKey: manh mối cố định theo vụ
          key={i}
          status={clueStatus(def, placement, piece, i)}
          text={text.clueText(clue)}
        />
      ))}
    </ul>
  );
}

/** Một câu (manh mối / dữ kiện) kèm dấu ✓ / ✗ / •. */
function StatusItem({ status, text }: { status: ClueStatus; text: string }) {
  const { t } = useTranslation("arcade");
  const { Icon, className } = STATUS_ICON[status];
  return (
    <li className="flex items-start gap-2 text-sm leading-snug">
      <span
        className={cn(
          "mt-px grid size-5 shrink-0 place-items-center rounded-full border-2 border-ink",
          className,
        )}
      >
        <Icon aria-hidden className="size-3.5" strokeWidth={3.2} />
        <span className="sr-only">{t(`detective.clueState.${status}`)}</span>
      </span>
      <span className={cn(status === "violated" && "font-semibold")}>{text}</span>
    </li>
  );
}

/** Khối "Dữ kiện vụ án": dữ kiện chung (không gắn quân nào), dấu theo `factStatus`. */
function FactList({
  def,
  placement,
  facts,
}: {
  def: CaseDef;
  placement: Placement;
  facts: readonly Fact[];
}) {
  const { t } = useTranslation("arcade");
  const text = useDetectiveText(def);
  return (
    <div className="flex flex-col gap-1.5 rounded-2xl border-2 border-dashed border-border bg-muted p-2.5">
      <h2 className="font-display text-lg leading-none font-extrabold">
        {t("detective.fact.title")}
      </h2>
      <ul className="flex flex-col gap-1">
        {facts.map((fact, i) => (
          <StatusItem
            // biome-ignore lint/suspicious/noArrayIndexKey: dữ kiện cố định theo vụ
            key={i}
            status={factStatus(def, placement, i)}
            text={text.factText(fact)}
          />
        ))}
      </ul>
      <p className="text-xs text-muted-foreground">{t("detective.fact.note")}</p>
    </div>
  );
}
