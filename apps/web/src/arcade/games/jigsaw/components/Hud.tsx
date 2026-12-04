import type { ArcadePlayerView } from "@brain-rizz/arcade";
import {
  ChevronDownIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  HandIcon,
  LoaderCircleIcon,
  Maximize2Icon,
  MinusIcon,
  PlusIcon,
  TimerIcon,
  XIcon,
} from "lucide-react";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { SeatAvatar, sortedPlayers } from "@/arcade/coop";
import { formatClock } from "@/arcade/shell/time";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { Offscreen } from "../viewport";

/*
 * Lớp nổi trên bàn Ghép Tranh (ui-ux 6.15): đồng hồ, viên đếm mảnh, cột phóng, chip mảnh ngoài khung,
 * dải gợi ý / đang nối, thẻ tranh mẫu, danh sách người trong phòng. Chữ có `truncate` thêm
 * `py-[0.4em] -my-[0.4em]` để dấu chồng tiếng Việt không bị cắt.
 */

/** Viên phấn nổi trên bàn (chữ phấn trên nền bảng mờ). */
const PILL =
  "flex items-center rounded-full border-[2.5px] border-chalk/70 bg-board-shade text-chalk backdrop-blur-[2px]";

/** Đồng hồ đếm lên; `elapsed()` = `null` khi chưa biết (đang nối phòng sau F5). */
export function Clock({
  watch,
  className,
}: {
  watch: { elapsed(): number | null };
  className?: string;
}) {
  const { t } = useTranslation("arcade");
  const [ms, setMs] = useState(() => watch.elapsed());
  useEffect(() => {
    setMs(watch.elapsed());
    const id = window.setInterval(() => setMs(watch.elapsed()), 500);
    return () => window.clearInterval(id);
  }, [watch]);
  return (
    <span
      role="timer"
      aria-label={t("jigsaw.timer")}
      className={cn(
        PILL,
        "h-11 shrink-0 gap-1 px-2.5 font-display text-base font-extrabold tabular-nums sm:gap-1.5 sm:px-3.5 sm:text-lg",
        className,
      )}
    >
      <TimerIcon aria-hidden className="size-4.5 sm:size-5" />
      {ms === null ? t("jigsaw.timerUnknown") : formatClock(ms)}
    </span>
  );
}

/** Dải sun "Đang nối phòng…" / "Mất kết nối…" ở đầu bàn. */
export function ConnectBanner({ text, className }: { text: string; className?: string }) {
  return (
    <div
      role="status"
      className={cn(
        "flex min-h-9 items-center justify-center gap-2 rounded-2xl border-[2.5px] border-sticker bg-primary px-3 py-1.5 text-center text-sm leading-tight font-bold text-primary-foreground shadow-sticker-sm",
        className,
      )}
    >
      <LoaderCircleIcon aria-hidden className="size-4.5 shrink-0 motion-safe:animate-spin" />
      {text}
    </div>
  );
}

/** Viên đếm "28/70 mảnh" + vạch tiến độ; đang tải tranh thì thành vạch khung xương. */
export function ProgressPill({
  placed,
  count,
  loading,
  className,
}: {
  placed: number;
  count: number;
  loading?: boolean;
  className?: string;
}) {
  const { t } = useTranslation("arcade");
  const pct = count > 0 ? Math.round((placed / count) * 100) : 0;
  return (
    <div
      role="status"
      aria-label={t("jigsaw.progressAria", { placed, count })}
      className={cn(PILL, "h-9 shrink-0 gap-2 px-3 text-sm font-extrabold tabular-nums", className)}
    >
      {loading ? (
        <span
          aria-hidden
          className="h-2.5 w-16 rounded-full bg-chalk/25 motion-safe:animate-pulse"
        />
      ) : (
        <>
          <span aria-hidden>{t("jigsaw.progress", { placed, count })}</span>
          <span
            aria-hidden
            className="h-2 w-12 overflow-hidden rounded-full bg-chalk/25 lg:w-[120px]"
          >
            <span className="block h-full rounded-full bg-sun" style={{ width: `${pct}%` }} />
          </span>
        </>
      )}
    </div>
  );
}

/** Cột phóng + − ⤢ (điện thoại, dưới phải bàn). */
export function ZoomColumn({
  onIn,
  onOut,
  onFit,
  className,
}: {
  onIn(): void;
  onOut(): void;
  onFit(): void;
  className?: string;
}) {
  const { t } = useTranslation("arcade");
  const items = [
    { key: "in", icon: PlusIcon, label: t("jigsaw.tools.zoomIn"), run: onIn },
    { key: "out", icon: MinusIcon, label: t("jigsaw.tools.zoomOut"), run: onOut },
    { key: "fit", icon: Maximize2Icon, label: t("jigsaw.tools.fit"), run: onFit },
  ];
  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      {items.map((it) => (
        <Button
          key={it.key}
          variant="chalk"
          size="icon-chalk"
          data-sfx="none"
          aria-label={it.label}
          title={it.label}
          onClick={it.run}
          className="bg-board-shade backdrop-blur-[2px]"
        >
          <it.icon aria-hidden />
        </Button>
      ))}
    </div>
  );
}

/** Chip mép: "‹ 15 mảnh" bên trái / phải / dưới khi có mảnh ngoài khung nhìn; chạm để lướt tới. */
export function EdgeChips({
  offscreen,
  onGlide,
  bottomOffset = 0,
}: {
  offscreen: Offscreen;
  onGlide(dir: "left" | "right" | "below"): void;
  /** Chừa chỗ phía dưới (thanh công cụ nổi trên máy tính). */
  bottomOffset?: number;
}) {
  const { t } = useTranslation("arcade");
  const chip =
    "pointer-events-auto absolute flex h-11 cursor-pointer items-center gap-1 rounded-full border-[2.5px] border-dashed border-chalk/80 bg-board-shade px-2.5 text-sm font-extrabold text-chalk tabular-nums backdrop-blur-[2px] outline-none hover:border-chalk focus-visible:ring-4 focus-visible:ring-ring";
  return (
    <>
      {offscreen.left > 0 && (
        <button
          type="button"
          data-sfx="none"
          aria-label={t("jigsaw.offscreen.left", { count: offscreen.left })}
          onClick={() => onGlide("left")}
          className={cn(chip, "top-1/2 left-2 -translate-y-1/2")}
        >
          <ChevronLeftIcon aria-hidden className="size-4.5" />
          {t("jigsaw.offscreen.short", { count: offscreen.left })}
        </button>
      )}
      {offscreen.right > 0 && (
        <button
          type="button"
          data-sfx="none"
          aria-label={t("jigsaw.offscreen.right", { count: offscreen.right })}
          onClick={() => onGlide("right")}
          className={cn(chip, "top-1/2 right-2 -translate-y-1/2")}
        >
          {t("jigsaw.offscreen.short", { count: offscreen.right })}
          <ChevronRightIcon aria-hidden className="size-4.5" />
        </button>
      )}
      {offscreen.below > 0 && (
        <button
          type="button"
          data-sfx="none"
          aria-label={t("jigsaw.offscreen.below", { count: offscreen.below })}
          onClick={() => onGlide("below")}
          className={cn(chip, "left-1/2 -translate-x-1/2")}
          style={{ bottom: 8 + bottomOffset }}
        >
          <ChevronDownIcon aria-hidden className="size-4.5" />
          {t("jigsaw.offscreen.short", { count: offscreen.below })}
        </button>
      )}
    </>
  );
}

/** Dải gợi ý lần đầu (nét đứt phấn) trên đáy bàn; tắt sau lần kéo đầu. */
export function HintBand({ text, className }: { text: string; className?: string }) {
  return (
    <p
      className={cn(
        "pointer-events-none flex items-center gap-2 rounded-2xl border-[2.5px] border-dashed border-chalk/70 bg-board-shade px-3 py-2 text-sm leading-snug font-semibold text-chalk backdrop-blur-[2px]",
        className,
      )}
    >
      <HandIcon aria-hidden className="size-4.5 shrink-0" />
      {text}
    </p>
  );
}

/** Thẻ tranh mẫu nổi (giấy, ảnh 4:3 + nút đóng). */
export function ReferenceCard({
  url,
  name,
  onClose,
  className,
}: {
  url: string | null;
  name: string;
  onClose?: () => void;
  className?: string;
}) {
  const { t } = useTranslation("arcade");
  return (
    <figure
      aria-label={name}
      className={cn(
        "pointer-events-auto relative rounded-2xl border-[3px] border-sticker bg-card p-1.5 shadow-sticker-sm",
        className,
      )}
    >
      <div className="aspect-[4/3] overflow-hidden rounded-xl border-2 border-ink bg-muted">
        {url && <img src={url} alt="" className="size-full object-cover" draggable={false} />}
      </div>
      {onClose && (
        <button
          type="button"
          data-sfx="back"
          aria-label={t("jigsaw.tools.closeReference")}
          title={t("jigsaw.tools.closeReference")}
          onClick={onClose}
          className="absolute -top-3 -right-3 grid size-9 cursor-pointer place-items-center rounded-full border-[2.5px] border-sticker bg-card text-card-foreground shadow-sticker-sm outline-none after:absolute after:-inset-1 after:content-[''] focus-visible:ring-4 focus-visible:ring-ring"
        >
          <XIcon aria-hidden className="size-4.5" strokeWidth={3} />
        </button>
      )}
    </figure>
  );
}

/**
 * Người trong phòng (máy tính, trên trái bàn): avatar, tên, đang cầm mảnh / đang xem, số mảnh đã
 * ghép (máy này đếm từ lúc vào phòng).
 */
export function PlayersOnTable({
  players,
  self,
  holding,
  placed,
  className,
}: {
  players: Readonly<Record<string, ArcadePlayerView>>;
  self: string | null;
  /** sessionId đang cầm nhóm. */
  holding: ReadonlySet<string>;
  /** Ghế → số mảnh đã ghép. */
  placed: ReadonlyMap<number, number>;
  className?: string;
}) {
  const { t } = useTranslation("arcade");
  return (
    <section
      aria-label={t("jigsaw.coop.players")}
      className={cn(
        "pointer-events-auto w-56 rounded-2xl border-[3px] border-sticker bg-card p-2.5 text-card-foreground shadow-sticker-sm",
        className,
      )}
    >
      <ul className="flex flex-col gap-2">
        {sortedPlayers(players).map(([id, p]) => (
          <li key={id} className={cn("flex items-center gap-2", !p.connected && "opacity-50")}>
            <SeatAvatar player={p} className="size-8" />
            <div className="flex min-w-0 flex-1 flex-col">
              <span className="-my-[0.4em] truncate py-[0.4em] text-sm font-bold">
                {p.name}
                {id === self && (
                  <span className="font-semibold text-muted-foreground"> {t("coop.you")}</span>
                )}
              </span>
              <span className="-my-[0.4em] truncate py-[0.4em] text-xs text-muted-foreground">
                {holding.has(id) ? t("jigsaw.coop.holding") : t("jigsaw.coop.idle")}
              </span>
            </div>
            <span className="shrink-0 font-display text-sm font-extrabold tabular-nums">
              {t("jigsaw.coop.placed", { count: placed.get(p.color) ?? 0 })}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
