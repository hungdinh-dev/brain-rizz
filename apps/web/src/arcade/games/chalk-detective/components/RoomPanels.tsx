import type { ArcadePlayerView } from "@brain-rizz/arcade";
import { ArrowRightIcon, LogOutIcon, UsersIcon } from "lucide-react";
import { useTranslation } from "react-i18next";
import { JoinRoomForm, SeatAvatar, sortedPlayers } from "@/arcade/coop";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface JoinPanelProps {
  busy: boolean;
  onJoin(code: string): void;
  className?: string;
}

/**
 * Thẻ "Chơi cùng bạn" ở danh sách vụ (chơi một mình): ô nhập mã phòng để vào phòng bạn mời, và
 * câu nhắc cách tạo phòng (mở một vụ rồi bấm "Chơi cùng bạn").
 */
export function JoinPanel({ busy, onJoin, className }: JoinPanelProps) {
  const { t } = useTranslation("arcade");
  return (
    <section
      aria-labelledby="detective-join-title"
      className={cn(
        "flex flex-col gap-3 rounded-3xl border-[3px] border-sticker bg-card p-4 text-card-foreground shadow-sticker-sm sm:flex-row sm:items-end sm:gap-5",
        className,
      )}
    >
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <h2
          id="detective-join-title"
          className="flex items-center gap-2 font-display text-xl leading-none font-extrabold"
        >
          <UsersIcon aria-hidden className="size-5" />
          {t("coop.join.title")}
        </h2>
        <p className="text-sm text-muted-foreground">{t("detective.coop.joinHint")}</p>
      </div>
      <JoinRoomForm busy={busy} onJoin={onJoin} className="shrink-0" />
    </section>
  );
}

interface CoopBannerProps {
  code: string;
  players: Readonly<Record<string, ArcadePlayerView>>;
  isHost: boolean;
  /** Câu "Cả phòng đang chơi Vụ N · …" (không có = phòng chưa mở vụ nào). */
  playing: string | null;
  onBack?: () => void;
  onOpenRoom(): void;
  onLeave(): void;
  className?: string;
}

/**
 * Khung đầu danh sách vụ khi đang ở phòng chơi chung (chủ phòng đổi vụ, người khác xem): mã phòng,
 * người trong phòng, vụ cả phòng đang chơi, nút về vụ đang chơi / rời phòng.
 */
export function CoopBanner({
  code,
  players,
  isHost,
  playing,
  onBack,
  onOpenRoom,
  onLeave,
  className,
}: CoopBannerProps) {
  const { t } = useTranslation("arcade");
  return (
    <section
      aria-labelledby="detective-coop-title"
      className={cn(
        "flex flex-col gap-3 rounded-3xl border-[3px] border-sticker bg-sky p-4 text-ink shadow-sticker-sm",
        className,
      )}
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
          <h2
            id="detective-coop-title"
            className="font-display text-xl leading-tight font-extrabold"
          >
            {t("detective.coop.browse.title", { code })}
          </h2>
          <p className="text-sm font-semibold">
            {playing ?? t("detective.coop.browse.lobby")}{" "}
            {isHost ? t("detective.coop.browse.host") : t("detective.coop.browse.guest")}
          </p>
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        {onBack && (
          <Button size="sm" onClick={onBack}>
            {t("detective.coop.browse.back")}
            <ArrowRightIcon />
          </Button>
        )}
        <Button variant="outline" size="sm" onClick={onOpenRoom}>
          <UsersIcon />
          {t("coop.room")}
        </Button>
        <Button variant="outline" size="sm" data-sfx="back" onClick={onLeave}>
          <LogOutIcon />
          {t("coop.leave")}
        </Button>
      </div>
    </section>
  );
}
