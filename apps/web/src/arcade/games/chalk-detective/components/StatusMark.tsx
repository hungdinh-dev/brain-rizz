import type { ClueStatus } from "@brain-rizz/arcade";
import { CheckIcon, DotIcon, XIcon } from "lucide-react";
import { useTranslation } from "react-i18next";
import { cn } from "@/lib/utils";

const STATUS_ICON: Record<ClueStatus, { Icon: typeof CheckIcon; className: string }> = {
  ok: { Icon: CheckIcon, className: "bg-mint text-ink" },
  violated: { Icon: XIcon, className: "bg-destructive text-destructive-foreground" },
  unknown: { Icon: DotIcon, className: "bg-muted text-muted-foreground" },
};

/**
 * Dấu ✓ / ✗ / • trước một câu manh mối hoặc dữ kiện (theo `clueStatus` / `factStatus`), kèm chữ ẩn
 * cho trình đọc màn hình. Không chỉ báo bằng màu: mỗi trạng thái một hình.
 */
export function StatusMark({ status, small = false }: { status: ClueStatus; small?: boolean }) {
  const { t } = useTranslation("arcade");
  const { Icon, className } = STATUS_ICON[status];
  return (
    <span
      className={cn(
        "mt-px grid shrink-0 place-items-center rounded-full border-2 border-ink",
        small ? "size-4" : "size-5",
        className,
      )}
    >
      <Icon aria-hidden className={small ? "size-3" : "size-3.5"} strokeWidth={3.2} />
      <span className="sr-only">{t(`detective.clueState.${status}`)}</span>
    </span>
  );
}

/** Một câu (manh mối / dữ kiện) kèm dấu trạng thái. Dùng `span` để đặt được trong nút (thẻ). */
export function StatusText({
  status,
  text,
  small = false,
}: {
  status: ClueStatus;
  text: string;
  small?: boolean;
}) {
  return (
    <span className={cn("flex items-start", small ? "gap-1" : "gap-1.5")}>
      <StatusMark status={status} small={small} />
      <span className={cn("min-w-0", status === "violated" && "font-semibold")}>{text}</span>
    </span>
  );
}
