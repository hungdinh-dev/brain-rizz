import { ImageOffIcon, TrophyIcon, WifiOffIcon } from "lucide-react";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { formatClock } from "@/arcade/shell/time";
import { Button } from "@/components/ui/button";
import { avatarColor } from "@/lib/avatar";
import { cn } from "@/lib/utils";
import { JigsawWinFrame } from "../art";

interface WinViewProps {
  /** Blob URL của tranh hoàn chỉnh (`null` khi chưa tải xong). */
  url: string | null;
  /** "Rừng nấm · 70 mảnh". */
  meta: string;
  team: boolean;
  time: number;
  moves: number;
  newBest?: boolean;
  prevBest?: number;
  /** Chơi chung: số mảnh mỗi người ghép (theo ghế). */
  seats?: readonly { id: string; name: string; seat: number; pieces: number }[];
  actions: ReactNode;
  motion: boolean;
}

/**
 * Màn thắng (ui-ux 6.15): bàn thay bằng `JigsawWinFrame` (tranh hoàn chỉnh; 340 px điện thoại, tới
 * 680 px máy tính) + thẻ mint: "Kỷ lục mới", tiêu đề, tranh · số mảnh, thời gian + số lần thả (một
 * mình, kèm kỷ lục cũ) hoặc vạch số mảnh mỗi người theo màu ghế (chơi chung), rồi nút.
 */
export function WinView({
  url,
  meta,
  team,
  time,
  moves,
  newBest,
  prevBest,
  seats,
  actions,
  motion,
}: WinViewProps) {
  const { t } = useTranslation("arcade");
  const total = seats?.reduce((n, s) => n + s.pieces, 0) ?? 0;
  return (
    <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-4 overflow-y-auto py-2 lg:flex-row lg:gap-8">
      <JigsawWinFrame
        cursors={seats?.map((s) => avatarColor(s.seat))}
        className="w-full max-w-[340px] shrink-0 lg:max-w-[min(680px,calc((100dvh-200px)*1.2))]"
      >
        {url && <img src={url} alt="" className="size-full object-cover" draggable={false} />}
      </JigsawWinFrame>
      <section
        aria-labelledby="jigsaw-win-title"
        className={cn(
          "flex w-full max-w-[400px] shrink-0 flex-col gap-2 rounded-3xl border-[3px] border-sticker bg-mint p-4 text-ink shadow-sticker-sm lg:w-80",
          motion && "fx-jigsaw-rise",
        )}
      >
        {newBest && (
          <span className="flex w-fit items-center gap-1 rounded-full border-2 border-ink bg-sun px-2 py-0.5 text-xs font-extrabold">
            <TrophyIcon aria-hidden className="size-3.5" />
            {t("jigsaw.win.newRecord")}
          </span>
        )}
        <h2 id="jigsaw-win-title" className="font-display text-2xl leading-tight font-extrabold">
          {team ? t("jigsaw.win.team") : t("jigsaw.win.solo")}
        </h2>
        <p className="-mt-1 text-sm font-bold">{meta}</p>
        <dl className="grid grid-cols-2 gap-1.5">
          {[
            { key: "time", n: formatClock(time), label: t("jigsaw.win.time") },
            { key: "moves", n: moves, label: t("jigsaw.win.moves") },
          ].map((s) => (
            <div
              key={s.key}
              className="flex flex-col-reverse items-center rounded-xl border-2 border-ink bg-card px-1 py-1 text-card-foreground"
            >
              <dt className="text-[11px] font-bold text-muted-foreground">{s.label}</dt>
              <dd className="font-display text-lg leading-tight font-extrabold tabular-nums">
                {s.n}
              </dd>
            </div>
          ))}
        </dl>
        {seats && seats.length > 0 && (
          <div className="flex flex-col gap-1">
            <div
              aria-hidden
              className="flex h-3 overflow-hidden rounded-full border-2 border-ink bg-card"
            >
              {seats.map((s) =>
                s.pieces > 0 ? (
                  <span
                    key={s.id}
                    className="h-full not-first:border-l-2 not-first:border-ink"
                    style={{
                      width: `${(s.pieces / Math.max(1, total)) * 100}%`,
                      backgroundColor: avatarColor(s.seat),
                    }}
                  />
                ) : null,
              )}
            </div>
            <ul
              aria-label={t("jigsaw.coop.piecesLabel")}
              className="flex flex-wrap gap-x-3 gap-y-0.5 text-xs font-bold"
            >
              {seats.map((s) => (
                <li key={s.id} className="flex items-center gap-1">
                  <span
                    aria-hidden
                    className="size-2.5 rounded-full border-2 border-ink"
                    style={{ backgroundColor: avatarColor(s.seat) }}
                  />
                  {s.name} · {t("jigsaw.coop.placed", { count: s.pieces })}
                </li>
              ))}
            </ul>
          </div>
        )}
        {prevBest !== undefined && newBest && (
          <p className="text-xs font-semibold">
            {t("jigsaw.win.oldRecord", { time: formatClock(prevBest) })}
          </p>
        )}
        <div className="mt-1 flex flex-wrap gap-2">{actions}</div>
      </section>
    </div>
  );
}

interface ErrorPanelProps {
  /** Mã phòng (vào bằng link / mất phòng); `null` = tạo phòng không được. */
  code: string | null;
  reason: string;
  busy: boolean;
  onRetry(): void;
  onSolo(): void;
  className?: string;
}

/** Lỗi vào phòng (ui-ux 6.15): thẻ giấy `role="alert"` thay hàng công cụ; bàn vẫn hiện. */
export function ErrorPanel({ code, reason, busy, onRetry, onSolo, className }: ErrorPanelProps) {
  const { t } = useTranslation("arcade");
  return (
    <section
      role="alert"
      className={cn(
        "pointer-events-auto flex flex-col gap-2.5 rounded-3xl border-[3px] border-sticker bg-card p-4 text-card-foreground shadow-sticker-sm",
        className,
      )}
    >
      <div className="flex items-start gap-3">
        <span
          aria-hidden
          className="grid size-11 shrink-0 place-items-center rounded-full border-[2.5px] border-ink bg-pink text-ink"
        >
          <WifiOffIcon className="size-5.5" />
        </span>
        <div className="flex min-w-0 flex-col gap-1">
          <h2 className="font-display text-lg leading-tight font-extrabold">
            {code ? t("jigsaw.error.title", { code }) : t("jigsaw.error.titleNoCode")}
          </h2>
          <p className="text-sm leading-snug">{reason}</p>
          <p className="text-sm leading-snug text-muted-foreground">{t("jigsaw.error.kept")}</p>
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button className="flex-1 text-base" disabled={busy} aria-busy={busy} onClick={onRetry}>
          {t("jigsaw.error.retry")}
        </Button>
        <Button variant="outline" className="flex-1 text-base" data-sfx="back" onClick={onSolo}>
          {t("jigsaw.error.solo")}
        </Button>
      </div>
    </section>
  );
}

/** Tranh không tải được (quá 8 s / lỗi mạng): thẻ giữa bàn + Thử lại. */
export function LoadErrorCard({ onRetry, className }: { onRetry(): void; className?: string }) {
  const { t } = useTranslation("arcade");
  return (
    <section
      role="alert"
      className={cn(
        "pointer-events-auto flex max-w-[320px] flex-col items-center gap-2 rounded-3xl border-[3px] border-sticker bg-card p-4 text-center text-card-foreground shadow-sticker-sm",
        className,
      )}
    >
      <span
        aria-hidden
        className="grid size-11 place-items-center rounded-full border-[2.5px] border-ink bg-pink text-ink"
      >
        <ImageOffIcon className="size-5.5" />
      </span>
      <h2 className="font-display text-lg leading-tight font-extrabold">
        {t("jigsaw.error.loadPicture")}
      </h2>
      <p className="text-sm leading-snug text-muted-foreground">
        {t("jigsaw.error.loadPictureBody")}
      </p>
      <Button className="w-full text-base" onClick={onRetry}>
        {t("jigsaw.error.retry")}
      </Button>
    </section>
  );
}
