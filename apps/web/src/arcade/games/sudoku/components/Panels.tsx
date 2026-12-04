import type { ArcadePlayerView, SudokuMode } from "@brain-rizz/arcade";
import { TrophyIcon, WifiOffIcon } from "lucide-react";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { SeatAvatar, sortedPlayers } from "@/arcade/coop";
import { formatClock } from "@/arcade/shell/time";
import { Button } from "@/components/ui/button";
import { avatarColor } from "@/lib/avatar";
import { cn } from "@/lib/utils";
import { SolvedArt } from "../art";
import { cellRC } from "../board-geometry";

interface WinPanelProps {
  mode: SudokuMode;
  side: boolean;
  /** Chơi chung: cả nhóm giải xong. */
  team: boolean;
  time: number;
  mistakes: number;
  hints: number;
  /** Chơi một mình: kỷ lục mới + kỷ lục cũ (nếu có). */
  newBest?: boolean;
  prevBest?: number;
  /** Chơi chung: số ô mỗi người điền (theo ghế) + màu con trỏ cho hình. */
  seats?: readonly { id: string; name: string; seat: number; cells: number }[];
  actions: ReactNode;
  motion: boolean;
}

/**
 * Thẻ thắng (ui-ux 6.14): nền mint thay chỗ công cụ + phím số, `SolvedArt`, "Kỷ lục mới", tiêu đề,
 * 3 ô thời gian · lỗi · gợi ý (một mình, kèm "kỷ lục cũ") hoặc thanh số ô mỗi người điền (chơi
 * chung), rồi nút. Trượt lên 240 ms khi hiện.
 */
export function WinPanel({
  mode,
  side,
  team,
  time,
  mistakes,
  hints,
  newBest,
  prevBest,
  seats,
  actions,
  motion,
}: WinPanelProps) {
  const { t } = useTranslation("arcade");
  const total = seats?.reduce((n, s) => n + s.cells, 0) ?? 0;
  const stats = [
    { key: "time", n: formatClock(time), label: t("sudoku.win.time") },
    { key: "mistakes", n: mistakes, label: t("sudoku.win.mistakes") },
    { key: "hints", n: hints, label: t("sudoku.win.hints") },
  ];
  return (
    <section
      aria-labelledby="sudoku-win-title"
      className={cn(
        "flex gap-3 rounded-3xl border-[3px] border-sticker bg-mint p-3 text-ink shadow-sticker-sm",
        side ? "flex-col items-center p-4" : "items-center",
        motion && "fx-sudoku-rise",
      )}
    >
      <SolvedArt
        mode={mode}
        cursors={seats?.map((s) => avatarColor(s.seat))}
        className={side ? "w-[300px] max-w-full" : "w-[132px] shrink-0 min-[400px]:w-[148px]"}
      />
      <div className={cn("flex min-w-0 flex-1 flex-col gap-1.5", side && "w-full")}>
        {newBest && (
          <span className="flex w-fit items-center gap-1 rounded-full border-2 border-ink bg-sun px-2 py-0.5 text-xs font-extrabold">
            <TrophyIcon aria-hidden className="size-3.5" />
            {t("sudoku.win.newRecord")}
          </span>
        )}
        <h2
          id="sudoku-win-title"
          className="font-display text-xl leading-tight font-extrabold sm:text-2xl"
        >
          {team ? t("sudoku.win.team") : t("sudoku.win.solo")}
        </h2>
        {seats ? (
          <div className="flex flex-col gap-1">
            <p className="text-xs font-bold tabular-nums">
              {formatClock(time)} · {t("sudoku.mistakes", { count: mistakes })} · {hints}{" "}
              {t("sudoku.win.hints")}
            </p>
            <div
              aria-hidden
              className="flex h-3 overflow-hidden rounded-full border-2 border-ink bg-card"
            >
              {seats.map((s) =>
                s.cells > 0 ? (
                  <span
                    key={s.id}
                    className="h-full not-first:border-l-2 not-first:border-ink"
                    style={{
                      width: `${(s.cells / Math.max(1, total)) * 100}%`,
                      backgroundColor: avatarColor(s.seat),
                    }}
                  />
                ) : null,
              )}
            </div>
            <ul
              aria-label={t("sudoku.coop.cellsLabel")}
              className="flex flex-wrap gap-x-3 gap-y-0.5 text-xs font-bold"
            >
              {seats.map((s) => (
                <li key={s.id} className="flex items-center gap-1">
                  <span
                    aria-hidden
                    className="size-2.5 rounded-full border-2 border-ink"
                    style={{ backgroundColor: avatarColor(s.seat) }}
                  />
                  {s.name} · {t("sudoku.coop.filled", { count: s.cells })}
                </li>
              ))}
            </ul>
          </div>
        ) : (
          <>
            <dl className="grid grid-cols-3 gap-1.5">
              {stats.map((s) => (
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
            {prevBest !== undefined && newBest && (
              <p className="text-xs font-semibold">
                {t("sudoku.win.oldRecord", { time: formatClock(prevBest) })}
              </p>
            )}
          </>
        )}
        <div className="mt-0.5 flex flex-wrap gap-2">{actions}</div>
      </div>
    </section>
  );
}

interface ErrorPanelProps {
  /** Mã phòng (vào bằng link / mất phòng); `null` = tạo phòng không được. */
  code: string | null;
  reason: string;
  busy: boolean;
  onRetry(): void;
  onSolo(): void;
  retryLabel: string;
  soloLabel: string;
}

/**
 * Lỗi vào phòng (ui-ux 6.14): thẻ giấy `role="alert"` thay chỗ công cụ + phím số; bảng vẫn hiện.
 */
export function ErrorPanel({
  code,
  reason,
  busy,
  onRetry,
  onSolo,
  retryLabel,
  soloLabel,
}: ErrorPanelProps) {
  const { t } = useTranslation("arcade");
  return (
    <section
      role="alert"
      className="flex flex-col gap-2.5 rounded-3xl border-[3px] border-sticker bg-card p-4 text-card-foreground shadow-sticker-sm"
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
            {code ? t("sudoku.error.title", { code }) : t("sudoku.error.titleNoCode")}
          </h2>
          <p className="text-sm leading-snug">{reason}</p>
          <p className="text-sm leading-snug text-muted-foreground">{t("sudoku.error.kept")}</p>
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button className="flex-1 text-base" disabled={busy} aria-busy={busy} onClick={onRetry}>
          {retryLabel}
        </Button>
        <Button variant="outline" className="flex-1 text-base" data-sfx="back" onClick={onSolo}>
          {soloLabel}
        </Button>
      </div>
    </section>
  );
}

interface PlayersCardProps {
  players: Readonly<Record<string, ArcadePlayerView>>;
  self: string | null;
  /** Ô từng người đang chọn (của mình lấy từ máy này). */
  focus: Readonly<Record<string, number | null>>;
  /** Số ô mỗi ghế đã điền. */
  filled: ReadonlyMap<number, number>;
}

/**
 * Thẻ người chơi (máy tính, chơi chung): avatar, tên, đang ở ô nào, số ô đã điền. Chữ `truncate` có
 * `py-[0.4em] -my-[0.4em]`: nới khung cắt cho dấu chồng tiếng Việt (ễ, ữ, Ổ…), bố cục không đổi.
 */
export function PlayersCard({ players, self, focus, filled }: PlayersCardProps) {
  const { t } = useTranslation("arcade");
  return (
    <section
      aria-label={t("sudoku.coop.players")}
      className="rounded-2xl border-[3px] border-sticker bg-card p-3 text-card-foreground shadow-sticker-sm"
    >
      <ul className="flex flex-col gap-2">
        {sortedPlayers(players).map(([id, p]) => {
          const cell = focus[id] ?? null;
          const at =
            cell === null
              ? t("sudoku.coop.nowhere")
              : t("sudoku.coop.at", { row: cellRC(cell)[0] + 1, col: cellRC(cell)[1] + 1 });
          return (
            <li key={id} className={cn("flex items-center gap-2.5", !p.connected && "opacity-50")}>
              <SeatAvatar player={p} className="size-9" />
              <div className="flex min-w-0 flex-1 flex-col">
                <span className="-my-[0.4em] truncate py-[0.4em] text-sm font-bold">
                  {p.name}
                  {id === self && (
                    <span className="font-semibold text-muted-foreground"> {t("coop.you")}</span>
                  )}
                </span>
                <span className="-my-[0.4em] truncate py-[0.4em] text-xs text-muted-foreground">
                  {at}
                </span>
              </div>
              <span className="shrink-0 font-display text-base font-extrabold tabular-nums">
                {t("sudoku.coop.filled", { count: filled.get(p.color) ?? 0 })}
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
