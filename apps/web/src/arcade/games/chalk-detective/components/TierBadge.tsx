import type { CaseTier } from "@brain-rizz/arcade";
import { useTranslation } from "react-i18next";
import { cn } from "@/lib/utils";

/** Màu nhãn độ khó (màu thương hiệu, chữ luôn màu mực): dễ → khó đi từ xanh mát sang tím rồi đỏ (mức 6). */
export const TIER_TONE: Record<CaseTier, string> = {
  1: "bg-mint",
  2: "bg-sky",
  3: "bg-sun",
  4: "bg-pink",
  5: "bg-grape",
  6: "bg-memorize",
};

export const TIERS: readonly CaseTier[] = [1, 2, 3, 4, 5, 6];

/** Nhãn độ khó của vụ: chấm theo mức (1–6) + chữ. */
export function TierBadge({
  tier,
  compact = false,
  className,
}: {
  tier: CaseTier;
  /** Màn hẹp chỉ hiện chấm độ khó (chữ vẫn đọc được bằng trình đọc màn hình). */
  compact?: boolean;
  className?: string;
}) {
  const { t } = useTranslation("arcade");
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full border-2 border-ink px-2 py-0.5 text-xs leading-none font-bold whitespace-nowrap text-ink",
        TIER_TONE[tier],
        className,
      )}
    >
      <span aria-hidden className="flex gap-px">
        {TIERS.map((n) => (
          <span
            key={n}
            className={cn("size-1.5 rounded-full", n <= tier ? "bg-ink" : "bg-ink/20")}
          />
        ))}
      </span>
      <span className={cn(compact && "max-sm:sr-only")}>{t(`detective.tier.${tier}`)}</span>
    </span>
  );
}
