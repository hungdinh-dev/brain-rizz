import { ArrowRightIcon } from "lucide-react";
import { useTranslation } from "react-i18next";
import type { ArcadeGameManifest } from "@/arcade/games/types";
import { ArcadeShell } from "@/arcade/shell/ArcadeShell";
import { cn } from "@/lib/utils";
import { ComingSoonCard } from "./ComingSoonCard";

/*
 * Danh sách game lấy từ manifest nhỏ của từng game (`games/<id>/manifest.ts`), gom lúc build.
 * Thêm game mới: tạo thư mục + manifest, hub tự hiện, không phải sửa file này.
 */
const MANIFESTS = Object.values(
  import.meta.glob<ArcadeGameManifest>("../games/*/manifest.ts", {
    eager: true,
    import: "manifest",
  }),
).sort((a, b) => a.order - b.order);

const TONE: Record<ArcadeGameManifest["tone"], string> = {
  mint: "bg-mint",
  sky: "bg-sky",
  pink: "bg-pink",
  sun: "bg-sun",
  grape: "bg-grape",
};

/** Hub khu Arcade `/arcade/`: thẻ từng game, tiến độ đã phá trên máy này. */
export function HubPage() {
  const { t } = useTranslation("arcade");
  return (
    <ArcadeShell docTitle={t("hub.docTitle")} atHub>
      <main className="flex flex-col gap-5">
        <div className="flex flex-col gap-1">
          <h1 className="font-display text-[34px] leading-none font-extrabold text-chalk lg:text-5xl">
            {t("hub.title")}
          </h1>
          <p className="text-sm text-chalk-muted lg:text-base">{t("hub.subtitle")}</p>
        </div>
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {MANIFESTS.map((m, i) => {
            // Game đầu có poster: thẻ nổi bật rộng 2 cột trên màn lớn
            const featured = i === 0 && m.poster !== undefined;
            return (
              <li key={m.id} className={cn(featured && "lg:col-span-2")}>
                <GameCard manifest={m} featured={featured} />
              </li>
            );
          })}
          <ComingSoonCard />
        </ul>
      </main>
    </ArcadeShell>
  );
}

/**
 * Thẻ một game kiểu nhãn dán. Có poster: poster ở trên (điện thoại, 2 cột), hoặc bên trái khi là
 * thẻ nổi bật trên màn lớn; poster tự cử động khi hover/focus thẻ (class `group`).
 */
function GameCard({ manifest: m, featured }: { manifest: ArcadeGameManifest; featured: boolean }) {
  const { t } = useTranslation("arcade");
  const Icon = m.icon;
  const Poster = m.poster;
  const solved = m.solvedCount();
  const name = t(`games.${m.id}.name`);
  const pct = m.levels > 0 ? Math.round((solved / m.levels) * 100) : 0;
  const progress = t(`hub.progress.${m.progress ?? "solved"}`, { solved, total: m.levels });
  return (
    <a
      href={m.href}
      className={cn(
        "group relative flex h-full flex-col overflow-hidden rounded-3xl border-[3.5px] border-ink text-ink shadow-[0_6px_0_var(--color-ink)] transition-[translate,box-shadow] hover:-translate-y-1 hover:shadow-[0_10px_0_var(--color-ink)] focus-visible:ring-4 focus-visible:ring-ring focus-visible:outline-none active:translate-y-1 active:shadow-[0_2px_0_var(--color-ink)]",
        TONE[m.tone],
        !Poster && "min-h-40",
        featured && "lg:flex-row",
      )}
    >
      {Poster ? (
        <div
          className={cn(
            "shrink-0 border-b-[3.5px] border-ink",
            featured && "lg:w-[58%] lg:border-r-[3.5px] lg:border-b-0",
          )}
        >
          <Poster />
        </div>
      ) : (
        <Icon
          aria-hidden
          className="pointer-events-none absolute -right-5 -bottom-6 size-32 opacity-10"
        />
      )}
      <span
        className={cn(
          "relative flex min-w-0 flex-1 flex-col gap-2 p-4 md:p-5",
          featured && "lg:gap-3 lg:p-6",
        )}
      >
        <span className="flex items-center gap-3">
          <span className="grid size-12 shrink-0 place-items-center rounded-2xl border-[3px] border-ink bg-paper">
            <Icon aria-hidden className="size-7" strokeWidth={2.4} />
          </span>
          <span
            className={cn(
              "font-display text-[28px] leading-none font-extrabold",
              featured && "lg:text-[36px]",
            )}
          >
            {name}
          </span>
        </span>
        <span
          className={cn("text-sm leading-snug text-pretty text-ink/80", featured && "lg:text-base")}
        >
          {t(`games.${m.id}.desc`)}
        </span>
        <span className="flex flex-wrap gap-1.5">
          <Chip>{t(`hub.units.${m.unit ?? "levels"}`, { count: m.levels })}</Chip>
          {m.sizes && (
            <Chip>
              {m.sizes[0] === m.sizes[1]
                ? t("hub.size", { size: m.sizes[0] })
                : t("hub.sizes", { min: m.sizes[0], max: m.sizes[1] })}
            </Chip>
          )}
        </span>
        <span className="mt-auto flex items-center gap-3 pt-1">
          <span className="flex min-w-0 flex-1 flex-col gap-1">
            <span className="text-[13px] font-bold">{progress}</span>
            <span
              role="progressbar"
              aria-label={t("hub.progressAria", { name })}
              aria-valuemin={0}
              aria-valuemax={m.levels}
              aria-valuenow={solved}
              aria-valuetext={progress}
              className="h-3 overflow-hidden rounded-full border-2 border-ink bg-paper"
            >
              <span className="block h-full bg-compute" style={{ width: `${pct}%` }} />
            </span>
          </span>
          <span className="flex h-11 shrink-0 items-center gap-1.5 rounded-full bg-ink px-4 font-display text-lg font-extrabold text-sun">
            {t("hub.play")}
            <ArrowRightIcon aria-hidden className="size-5" strokeWidth={2.8} />
          </span>
        </span>
      </span>
    </a>
  );
}

function Chip({ children }: { children: string }) {
  return (
    <span className="rounded-full bg-ink/12 px-2.5 py-1 text-[13px] font-bold">{children}</span>
  );
}
