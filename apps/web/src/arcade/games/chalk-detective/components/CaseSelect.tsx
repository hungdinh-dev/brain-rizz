import type { CaseDef, CaseTier } from "@brain-rizz/arcade";
import { CheckIcon, CircleHelpIcon, HourglassIcon } from "lucide-react";
import { type ReactNode, useState } from "react";
import { useTranslation } from "react-i18next";
import { formatClock } from "@/arcade/shell/time";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { TargetArt } from "../art";
import { caseTitle } from "../detective-text";
import { type DetectiveSave, hasProgress } from "../storage";
import { TIER_TONE, TIERS, TierBadge } from "./TierBadge";

type CaseStatus = "new" | "playing" | "solved";

function statusOf(save: DetectiveSave, id: string): CaseStatus {
  if (save.solved[id]) return "solved";
  const p = save.progress[id];
  return p && hasProgress(p) ? "playing" : "new";
}

interface CaseSelectProps {
  cases: readonly CaseDef[];
  save: DetectiveSave;
  onOpen(caseId: string): void;
  onHowTo(): void;
  /** Phần thêm dưới tiêu đề (thống kê tài khoản, vào phòng bằng mã / khung phòng chơi chung). */
  aside?: ReactNode;
}

/**
 * Màn chọn vụ: mọi vụ mở sẵn, nhóm theo độ khó (chip lọc một mức). Thẻ hiện số vụ, tiêu đề, độ
 * khó, cỡ lưới, tang vật, trạng thái, thời gian tốt nhất. Số vụ ("Vụ N") theo thứ tự trong dữ liệu.
 */
export function CaseSelect({ cases, save, onOpen, onHowTo, aside }: CaseSelectProps) {
  const { t } = useTranslation("arcade");
  const [filter, setFilter] = useState<CaseTier | "all">("all");
  const numbered = cases.map((def, i) => ({ def, n: i + 1 }));
  const groups = TIERS.map((tier) => ({
    tier,
    items: numbered.filter(({ def }) => def.tier === tier),
  })).filter((g) => g.items.length > 0);
  const shown = filter === "all" ? groups : groups.filter((g) => g.tier === filter);

  return (
    <main className="flex flex-col gap-4">
      <header className="flex flex-wrap items-end gap-x-4 gap-y-2">
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <h1 className="font-display text-[34px] leading-none font-extrabold text-chalk lg:text-5xl">
            {t("detective.title")}
          </h1>
          <p className="text-sm text-chalk-muted lg:text-base">{t("detective.subtitle")}</p>
        </div>
        <Button variant="chalk" className="h-11 rounded-full px-4 text-base" onClick={onHowTo}>
          <CircleHelpIcon />
          {t("detective.actions.howTo")}
        </Button>
      </header>

      {aside}

      {groups.length > 1 && (
        // Điện thoại: một hàng chip cuộn ngang sát mép màn; màn rộng: xuống dòng khi thiếu chỗ
        <fieldset className="-mx-4 flex min-w-0 gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:px-0">
          <legend className="sr-only">{t("detective.filter.label")}</legend>
          <FilterChip pressed={filter === "all"} onClick={() => setFilter("all")}>
            {t("detective.filter.all")}
            <span className="tabular-nums opacity-70">{cases.length}</span>
          </FilterChip>
          {groups.map(({ tier, items }) => (
            <FilterChip
              key={tier}
              pressed={filter === tier}
              tone={TIER_TONE[tier]}
              onClick={() => setFilter(tier)}
            >
              {t(`detective.tier.${tier}`)}
              <span className="tabular-nums opacity-70">{items.length}</span>
            </FilterChip>
          ))}
        </fieldset>
      )}

      <h2 className="sr-only">{t("detective.cases")}</h2>
      {shown.map(({ tier, items }) => {
        const solved = items.filter(({ def }) => save.solved[def.id]).length;
        const headingId = `tier-${tier}`;
        return (
          <section key={tier} aria-labelledby={headingId} className="flex flex-col gap-2.5">
            <h3 id={headingId} className="flex items-center gap-2.5">
              <span
                aria-hidden
                className={cn("size-3.5 rounded-full border-2 border-ink", TIER_TONE[tier])}
              />
              <span className="font-display text-xl leading-none font-extrabold text-chalk">
                {t(`detective.tier.${tier}`)}
              </span>
              <span className="text-[13px] font-bold text-chalk-muted tabular-nums">
                {t("detective.filter.groupProgress", { solved, total: items.length })}
              </span>
            </h3>
            <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5 lg:gap-4">
              {items.map(({ def, n }) => (
                <li key={def.id}>
                  <CaseCard def={def} n={n} save={save} onOpen={onOpen} />
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </main>
  );
}

function FilterChip({
  pressed,
  tone,
  onClick,
  children,
}: {
  pressed: boolean;
  /** Màu nền khi đang chọn (mặc định màu phấn). */
  tone?: string;
  onClick(): void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      onClick={onClick}
      className={cn(
        "flex h-10 shrink-0 cursor-pointer items-center gap-1.5 rounded-full border-[2.5px] px-3.5 text-sm font-bold whitespace-nowrap transition-colors focus-visible:ring-4 focus-visible:ring-ring focus-visible:outline-none",
        pressed
          ? cn("border-ink text-ink", tone ?? "bg-chalk")
          : "border-chalk/70 bg-board-shade text-chalk hover:border-chalk",
      )}
    >
      {children}
    </button>
  );
}

function CaseCard({
  def,
  n,
  save,
  onOpen,
}: {
  def: CaseDef;
  n: number;
  save: DetectiveSave;
  onOpen(caseId: string): void;
}) {
  const { t } = useTranslation("arcade");
  const status = statusOf(save, def.id);
  const best = save.solved[def.id]?.best;
  const title = caseTitle(t, def.id);
  return (
    <button
      type="button"
      onClick={() => onOpen(def.id)}
      aria-label={t("detective.caseAria", {
        n,
        title,
        tier: t(`detective.tier.${def.tier}`),
        size: def.size,
        status: t(`detective.status.${status}`),
      })}
      className={cn(
        "flex h-full w-full cursor-pointer flex-col items-start gap-2 rounded-3xl border-[3px] border-sticker p-3 text-left shadow-sticker-sm transition-[translate,box-shadow] hover:-translate-y-1 focus-visible:ring-4 focus-visible:ring-ring focus-visible:outline-none active:translate-y-1 active:shadow-none",
        status === "solved" ? "bg-mint text-ink" : "bg-card text-card-foreground",
      )}
    >
      <span className="flex w-full items-center justify-between gap-2">
        <span className="font-display text-xl leading-none font-extrabold">
          {t("detective.caseNo", { n })}
        </span>
        <span className="grid size-10 shrink-0 place-items-center rounded-xl border-[2.5px] border-ink bg-paper p-1">
          <TargetArt kind={def.target} className="size-full" />
        </span>
      </span>
      {/* Tiêu đề chiếm cả bề ngang thẻ (thẻ điện thoại chỉ ~140 px) */}
      <span className="line-clamp-3 w-full font-display text-base leading-tight font-extrabold">
        {title}
      </span>
      <span className="mt-auto flex w-full flex-col items-start gap-1.5">
        <span className="flex flex-wrap items-center gap-1">
          <TierBadge tier={def.tier} />
          <span className="rounded-full border-2 border-current px-1.5 py-0.5 text-xs leading-none font-bold">
            {t("detective.grid", { size: def.size })}
          </span>
        </span>
        <StatusLine status={status} best={best} />
      </span>
    </button>
  );
}

function StatusLine({ status, best }: { status: CaseStatus; best: number | undefined }) {
  const { t } = useTranslation("arcade");
  if (status === "solved") {
    return (
      <span className="flex flex-col text-[13px] leading-tight font-bold">
        <span className="flex items-center gap-1">
          <CheckIcon aria-hidden className="size-4" strokeWidth={3} />
          {t("detective.status.solved")}
        </span>
        {best !== undefined && (
          <span className="font-semibold tabular-nums">
            {t("detective.best", { time: formatClock(best) })}
          </span>
        )}
      </span>
    );
  }
  return (
    <span
      className={cn(
        "flex items-center gap-1 text-[13px] font-bold",
        status === "new" && "text-muted-foreground",
      )}
    >
      {status === "playing" && <HourglassIcon aria-hidden className="size-4" />}
      {t(`detective.status.${status}`)}
    </span>
  );
}
