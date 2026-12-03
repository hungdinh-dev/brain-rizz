import { type CaseDef, factStatus, type Placement } from "@brain-rizz/arcade";
import { useId } from "react";
import { useTranslation } from "react-i18next";
import { cn } from "@/lib/utils";
import { TargetArt } from "../art";
import { caseIntro } from "../detective-text";
import { useDetectiveText } from "../use-detective-text";
import { StatusText } from "./StatusMark";
import type { DeckVariant } from "./SuspectCard";

interface CaseNoteProps {
  def: CaseDef;
  placement: Placement;
  variant: DeckVariant;
  className?: string;
}

/**
 * Mảnh giấy ghi chú vàng dán chéo ở đầu khu thẻ (CR-029): câu hỏi của vụ, lời dẫn và dữ kiện vụ án
 * (kèm dấu ✓ / ✗ / • theo `factStatus`). Hàng thẻ trên điện thoại: thẻ đầu hàng, cao bằng các thẻ
 * khác, chữ dài thì cuộn bên trong. Lưới thẻ máy tính: trải hết bề ngang phía trên các thẻ.
 */
export function CaseNote({ def, placement, variant, className }: CaseNoteProps) {
  const { t } = useTranslation("arcade");
  const text = useDetectiveText(def);
  const titleId = useId();
  const strip = variant !== "grid";
  const facts = def.facts ?? [];

  return (
    <section
      aria-labelledby={titleId}
      className={cn(
        "relative flex flex-col rounded-sm border-[3px] border-sticker bg-sun text-ink shadow-sticker-sm",
        strip
          ? cn("shrink-0 -rotate-1 snap-start", variant === "strip-lg" ? "w-64" : "w-[13.5rem]")
          : "-rotate-[0.6deg]",
        className,
      )}
    >
      {/* Mẩu băng dính giữ tờ giấy */}
      <span
        aria-hidden
        className="absolute -top-3 left-1/2 h-5 w-16 -translate-x-1/2 rotate-[-4deg] rounded-[2px] border border-ink/15 bg-paper/75"
      />
      {/* relative: chữ ẩn (sr-only, đặt tuyệt đối) nằm trong khung cuộn, không làm hàng thẻ cuộn dọc */}
      <div
        className={cn(
          "relative flex flex-col",
          strip
            ? "min-h-0 flex-1 gap-1 overflow-y-auto overscroll-contain px-2 pt-2.5 pb-1.5 text-xs leading-snug"
            : "gap-2 px-4 pt-4 pb-3 text-sm leading-snug",
        )}
      >
        <div className="flex items-center gap-2">
          <span
            className={cn(
              "grid shrink-0 place-items-center rounded-xl border-2 border-ink bg-paper p-1",
              strip ? "size-9" : "size-12",
            )}
          >
            <TargetArt kind={def.target} className="size-full" />
          </span>
          <h2
            id={titleId}
            className={cn(
              "font-display leading-tight font-extrabold",
              strip ? "text-sm" : "text-xl",
            )}
          >
            {t(`detective.mystery.${def.target}`)}
          </h2>
        </div>
        <p>{caseIntro(t, def.id)}</p>
        {facts.length > 0 && (
          <div className="mt-0.5 flex flex-col gap-1 border-t-2 border-dashed border-ink/30 pt-1.5">
            <h3
              className={cn(
                "font-display leading-none font-extrabold",
                strip ? "text-sm" : "text-base",
              )}
            >
              {t("detective.fact.title")}
            </h3>
            <ul className="flex flex-col gap-1">
              {facts.map((fact, i) => (
                // biome-ignore lint/suspicious/noArrayIndexKey: dữ kiện cố định theo vụ
                <li key={i}>
                  <StatusText
                    status={factStatus(def, placement, i)}
                    text={text.factText(fact)}
                    small={strip}
                  />
                </li>
              ))}
            </ul>
            <p className={cn("text-ink/70", strip ? "text-[11px]" : "text-xs")}>
              {t("detective.fact.note")}
            </p>
          </div>
        )}
      </div>
    </section>
  );
}
