import type { ArcadePlayerView } from "@brain-rizz/arcade";
import { LoaderCircleIcon } from "lucide-react";
import { useTranslation } from "react-i18next";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { SeatAvatar, sortedPlayers } from "./RoomPlayers";

interface RoomChipProps {
  code: string;
  players: Readonly<Record<string, ArcadePlayerView>>;
  /** Đang nối lại: thay avatar đầu bằng vòng quay nhỏ. */
  reconnecting?: boolean;
  className?: string;
  onClick(): void;
}

/**
 * Nút phòng trên thanh tiêu đề màn chơi: avatar những người trong phòng xếp chồng (vòng màu con
 * trỏ) + mã phòng (từ `sm`). Bấm mở khung phòng (mã, link mời, người chơi, rời phòng).
 */
export function RoomChip({ code, players, reconnecting, className, onClick }: RoomChipProps) {
  const { t } = useTranslation("arcade");
  const list = sortedPlayers(players);
  return (
    <button
      type="button"
      aria-label={t("coop.roomAria", { code, count: list.length })}
      title={t("coop.room")}
      onClick={onClick}
      className={cn(
        buttonVariants({ variant: "chalk", size: "sm" }),
        "h-11 shrink-0 gap-2 rounded-full pr-3 pl-2.5 text-base max-sm:px-2",
        className,
      )}
    >
      {reconnecting && (
        // Màn hẹp đã có dải "đang nối lại" phía dưới: bỏ vòng quay để chừa chỗ cho tên vụ.
        <LoaderCircleIcon
          aria-hidden
          className="size-5 text-chalk motion-safe:animate-spin max-sm:hidden"
        />
      )}
      <span aria-hidden className="flex items-center pl-1">
        {list.map(([id, p]) => (
          // Màn hẹp (không hiện mã): xếp chồng sát hơn để chừa chỗ cho tên vụ.
          <SeatAvatar
            key={id}
            player={p}
            className="size-7 not-first:-ml-1.5 max-sm:not-first:-ml-4"
          />
        ))}
      </span>
      <span className="font-display tracking-[0.12em] tabular-nums max-sm:hidden">{code}</span>
    </button>
  );
}
