import type { ArcadePlayerView } from "@brain-rizz/arcade";
import { CrownIcon } from "lucide-react";
import { useTranslation } from "react-i18next";
import { PlayerAvatar } from "@/components/common/PlayerAvatar";
import { avatarColor } from "@/lib/avatar";
import { cn } from "@/lib/utils";

/** Người trong phòng theo thứ tự ghế (cũng là màu con trỏ). */
export function sortedPlayers(players: Readonly<Record<string, ArcadePlayerView>>) {
  return Object.entries(players).sort(([, a], [, b]) => a.color - b.color);
}

interface SeatAvatarProps {
  player: ArcadePlayerView;
  className?: string;
}

/**
 * Avatar nhân vật trên nền màu ghế, thêm vòng ngoài cùng màu con trỏ của người đó (nhận ra con trỏ
 * nào của ai), chấm xám góc dưới khi mất kết nối.
 */
export function SeatAvatar({ player, className }: SeatAvatarProps) {
  return (
    <span className={cn("relative inline-flex shrink-0 rounded-full", className)}>
      <PlayerAvatar
        avatar={player.character}
        colorIndex={player.color}
        size="sm"
        className={cn("size-full", !player.connected && "opacity-45 grayscale")}
      />
      <span
        aria-hidden
        className="pointer-events-none absolute -inset-[3px] rounded-full border-[3px]"
        // Màu ghế do server cấp lúc chạy
        style={{ borderColor: avatarColor(player.color) }}
      />
      {!player.connected && (
        <span
          aria-hidden
          className="absolute -right-0.5 -bottom-0.5 size-3 rounded-full border-2 border-ink bg-muted-foreground"
        />
      )}
    </span>
  );
}

interface RoomPlayersProps {
  players: Readonly<Record<string, ArcadePlayerView>>;
  selfId: string | null;
  hostId: string;
  className?: string;
}

/**
 * Danh sách người trong phòng: avatar + vòng màu con trỏ, tên, (bạn), vương miện chủ phòng, mất kết nối.
 * Tên `truncate` có `py-[0.4em] -my-[0.4em]`: nới khung cắt cho dấu chồng tiếng Việt (Ữ, ễ…), bố cục
 * không đổi.
 */
export function RoomPlayers({ players, selfId, hostId, className }: RoomPlayersProps) {
  const { t } = useTranslation("arcade");
  return (
    <ul className={cn("flex flex-col gap-2", className)}>
      {sortedPlayers(players).map(([id, p]) => (
        <li key={id} className="flex min-w-0 items-center gap-3">
          <SeatAvatar player={p} className="size-9" />
          <span className="flex min-w-0 flex-1 flex-col leading-tight">
            <span className="flex min-w-0 items-center gap-1.5 font-display text-base font-extrabold">
              <span className="-my-[0.4em] truncate py-[0.4em]">{p.name}</span>
              {id === selfId && (
                <span className="shrink-0 font-sans text-xs font-semibold text-muted-foreground">
                  {t("coop.you")}
                </span>
              )}
            </span>
            {!p.connected && (
              <span className="text-xs font-semibold text-muted-foreground">
                {t("coop.offline")}
              </span>
            )}
          </span>
          {id === hostId && (
            <span
              title={t("coop.host")}
              className="flex shrink-0 items-center gap-1 rounded-full border-2 border-ink bg-sun px-2 py-0.5 text-xs font-bold text-ink"
            >
              <CrownIcon aria-hidden className="size-3.5" strokeWidth={2.6} />
              {t("coop.host")}
            </span>
          )}
        </li>
      ))}
    </ul>
  );
}
