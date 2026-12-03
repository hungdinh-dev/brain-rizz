import type { CaseDef } from "@brain-rizz/arcade";
import { useTranslation } from "react-i18next";
import { cn } from "@/lib/utils";
import { TargetArt } from "../art";
import { caseIntro } from "../detective-text";

/**
 * Lời dẫn đầu vụ: hình tang vật + câu hỏi của vụ + lời dẫn. Không chiếm chỗ cố định trên màn chơi:
 * màn rộng đặt ở đầu cột phải, màn hẹp nằm trong hồ sơ vụ án (`CaseFileSheet`).
 */
export function CaseIntro({ def, className }: { def: CaseDef; className?: string }) {
  const { t } = useTranslation("arcade");
  return (
    <section
      aria-label={t("detective.intro.label")}
      className={cn(
        "flex items-start gap-3 rounded-3xl border-[3px] border-sticker bg-card p-3 text-card-foreground shadow-sticker-sm",
        className,
      )}
    >
      <span className="grid size-12 shrink-0 place-items-center rounded-2xl border-[3px] border-ink bg-paper p-1">
        <TargetArt kind={def.target} className="size-full" />
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <p className="pt-0.5 font-display text-lg leading-tight font-extrabold">
          {t(`detective.mystery.${def.target}`)}
        </p>
        <p className="text-sm leading-snug text-muted-foreground">{caseIntro(t, def.id)}</p>
      </div>
    </section>
  );
}
