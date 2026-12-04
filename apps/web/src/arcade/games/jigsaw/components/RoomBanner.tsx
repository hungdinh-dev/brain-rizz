import type { ArcadePlayerView } from "@brain-rizz/arcade";
import { ArrowRightIcon, LogOutIcon, UsersIcon } from "lucide-react";
import { useTranslation } from "react-i18next";
import { SeatAvatar, sortedPlayers } from "@/arcade/coop";
import { Button } from "@/components/ui/button";

interface RoomBannerProps {
  code: string;
  players: Readonly<Record<string, ArcadePlayerView>>;
  isHost: boolean;
  /** "Cả phòng đang ghép Rừng nấm · Khó." (không có = phòng chưa mở ván). */
  playing: string | null;
  onBack?: () => void;
  onOpenRoom(): void;
  onLeave(): void;
}

/**
 * Dải đầu màn chọn khi đang ở phòng chơi chung (chủ phòng chọn tranh khác, người khác xem): người
 * trong phòng, ván cả phòng đang ghép, nút về bàn đang ghép / phòng / rời phòng.
 */
export function RoomBanner({
  code,
  players,
  isHost,
  playing,
  onBack,
  onOpenRoom,
  onLeave,
}: RoomBannerProps) {
  const { t } = useTranslation("arcade");
  return (
    <section
      aria-labelledby="jigsaw-room-title"
      className="flex flex-col gap-3 rounded-3xl border-[3px] border-sticker bg-sky p-4 text-ink shadow-sticker-sm"
    >
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={onOpenRoom}
          aria-label={t("coop.roomAria", { code, count: Object.keys(players).length })}
          className="flex cursor-pointer items-center rounded-full pl-1.5 focus-visible:ring-4 focus-visible:ring-ring focus-visible:outline-none"
        >
          {sortedPlayers(players).map(([id, p]) => (
            <SeatAvatar key={id} player={p} className="-ml-1.5 size-9" />
          ))}
        </button>
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <h2 id="jigsaw-room-title" className="font-display text-xl leading-tight font-extrabold">
            {t("jigsaw.coop.browse.title", { code })}
          </h2>
          <p className="text-sm font-semibold">
            {playing ?? t("jigsaw.coop.browse.lobby")}{" "}
            {isHost ? t("jigsaw.coop.browse.host") : t("jigsaw.coop.browse.guest")}
          </p>
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        {onBack && (
          <Button size="sm" className="h-11" onClick={onBack}>
            {t("jigsaw.coop.browse.back")}
            <ArrowRightIcon aria-hidden />
          </Button>
        )}
        <Button variant="outline" size="sm" className="h-11" onClick={onOpenRoom}>
          <UsersIcon aria-hidden />
          {t("coop.room")}
        </Button>
        <Button variant="outline" size="sm" className="h-11" data-sfx="back" onClick={onLeave}>
          <LogOutIcon aria-hidden />
          {t("coop.leave")}
        </Button>
      </div>
    </section>
  );
}
