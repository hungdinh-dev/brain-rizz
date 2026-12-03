import { CalendarDaysIcon, SearchCheckIcon, UsersIcon } from "lucide-react";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import type { ArcadeMyStats } from "@/arcade/stats";
import { cn } from "@/lib/utils";

interface AccountStatsProps {
  stats: ArcadeMyStats;
  /** Số vụ đã phá (bản lưu trên máy đã gộp với tài khoản, khớp danh sách vụ bên dưới). */
  solved: number;
  className?: string;
}

/** Ngày theo ngôn ngữ đang chọn ("3 tháng 12, 2026" / "December 3, 2026"). */
function formatDate(iso: string, lang: string): string {
  try {
    return new Intl.DateTimeFormat(lang, { day: "numeric", month: "long", year: "numeric" }).format(
      new Date(iso),
    );
  } catch {
    return iso.slice(0, 10);
  }
}

/**
 * Thống kê trên tài khoản (chỉ hiện khi đã đăng nhập, CR-029): chơi từ ngày nào, số vụ đã phá, số
 * lần phá cùng bạn. Viết phấn thẳng trên bảng (chip `bg-board-shade`), ngay dưới tiêu đề trang.
 */
export function AccountStats({ stats, solved, className }: AccountStatsProps) {
  const { t, i18n } = useTranslation("arcade");
  return (
    <section
      aria-label={t("detective.stats.label")}
      className={cn("flex flex-wrap gap-2", className)}
    >
      {stats.firstPlayedAt && (
        <Chip icon={<CalendarDaysIcon aria-hidden className="size-4" />}>
          {t("detective.stats.since", { date: formatDate(stats.firstPlayedAt, i18n.language) })}
        </Chip>
      )}
      <Chip icon={<SearchCheckIcon aria-hidden className="size-4" />}>
        {t("detective.stats.solved", { count: solved })}
      </Chip>
      <Chip icon={<UsersIcon aria-hidden className="size-4" />}>
        {t("detective.stats.coop", { count: stats.coopSolves })}
      </Chip>
    </section>
  );
}

function Chip({ icon, children }: { icon: ReactNode; children: ReactNode }) {
  return (
    <span className="flex items-center gap-1.5 rounded-full border-[2.5px] border-chalk/40 bg-board-shade px-3 py-1 text-[13px] font-bold text-chalk tabular-nums">
      {icon}
      {children}
    </span>
  );
}
