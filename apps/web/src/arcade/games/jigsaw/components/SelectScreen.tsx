import {
  JIGSAW_DIFFICULTIES,
  JIGSAW_GRIDS,
  JIGSAW_PICTURES,
  type JigsawDifficulty,
  type JigsawPicture,
  jigsawHome,
  jigsawLayout,
  jigsawRotates,
} from "@brain-rizz/arcade";
import {
  CheckIcon,
  CircleHelpIcon,
  KeyboardIcon,
  LoaderCircleIcon,
  LogInIcon,
  PlayIcon,
  PuzzleIcon,
  RotateCwIcon,
  UsersIcon,
} from "lucide-react";
import { type KeyboardEvent, type ReactNode, useRef } from "react";
import { useTranslation } from "react-i18next";
import { JoinRoomForm, prepareArcadeRoom } from "@/arcade/coop";
import { formatClock } from "@/arcade/shell/time";
import { Button, buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { JigsawBanner } from "../art";
import { type JigsawProgress, type JigsawSave, levelIdOf, pieceCount } from "../storage";
import type { AccountState } from "../use-account-stats";
import { useLevelText } from "../use-level-text";
import { usePictureUrl } from "../use-picture-url";

export interface ResumeInfo {
  id: string;
  picture: JigsawPicture;
  difficulty: JigsawDifficulty;
  progress: JigsawProgress;
}

/** Đang ở phòng chơi chung mà xem màn chọn (chủ phòng chọn ván khác). */
export interface RoomBrowse {
  banner: ReactNode;
  isHost: boolean;
  onStart(): void;
}

interface SelectScreenProps {
  save: JigsawSave;
  picture: JigsawPicture;
  difficulty: JigsawDifficulty;
  onPicture(p: JigsawPicture): void;
  onDifficulty(d: JigsawDifficulty): void;
  resume: ResumeInfo | null;
  account: AccountState;
  onPlay(): void;
  onResume(id: string): void;
  onCreateRoom(): void;
  createBusy: boolean;
  joinBusy: boolean;
  joinError: string | null;
  onJoin(code: string): void;
  onHowTo(): void;
  room?: RoomBrowse;
}

/** Nhãn chọn được: phấn khi chưa chọn, nhãn dán sun khi đang chọn (như Sudoku 6.14). */
const PICK_IDLE = "border-[2.5px] border-chalk/70 bg-board-shade text-chalk hover:border-chalk";
const PICK_ON = "border-[3px] border-sticker bg-sun text-ink shadow-sticker-sm";

// Chữ có `truncate`: thêm `py-[0.4em] -my-[0.4em]` để dấu chồng tiếng Việt không bị cắt.

function PickBadge() {
  return (
    <span
      aria-hidden
      className="absolute -top-2 -right-2 z-10 grid size-6 place-items-center rounded-full border-2 border-sticker bg-ink text-paper"
    >
      <CheckIcon className="size-3.5" strokeWidth={3.5} />
    </span>
  );
}

/**
 * Ảnh tranh tải lười: chỉ tải chunk tranh khi thẻ sắp hiện trong khung cuộn. Đổi tranh (dòng tóm tắt,
 * thẻ ván dở) thì bỏ ảnh tranh cũ ngay. Chưa có ảnh / lỗi: khung xương + biểu tượng mảnh ghép mờ theo
 * màu chữ của thẻ chứa nó (phấn trên bảng, mực trên nhãn sun / thẻ giấy), vẫn chọn và chơi được.
 */
export function PictureThumb({
  id,
  className,
  children,
}: {
  id: JigsawPicture;
  className?: string;
  children?: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const url = usePictureUrl(id, true, ref);
  return (
    <div
      ref={ref}
      className={cn(
        "relative aspect-[4/3] overflow-hidden rounded-xl border-[2.5px] border-ink bg-current/14",
        className,
      )}
    >
      {url ? (
        <img
          key={url}
          src={url}
          alt=""
          draggable={false}
          className="fx-jigsaw-fade size-full object-cover"
        />
      ) : (
        <span aria-hidden className="grid size-full place-items-center">
          <PuzzleIcon className="size-1/3 text-current/65 motion-safe:animate-pulse" />
        </span>
      )}
      {children}
    </div>
  );
}

/** Lưới mini cột × hàng cho thẻ số mảnh. */
function MiniGrid({ cols, rows, className }: { cols: number; rows: number; className?: string }) {
  const w = 40;
  const h = 30;
  const lines: string[] = [];
  for (let c = 1; c < cols; c++) lines.push(`M${(c * w) / cols} 0V${h}`);
  for (let r = 1; r < rows; r++) lines.push(`M0 ${(r * h) / rows}H${w}`);
  return (
    <svg aria-hidden viewBox={`-1.5 -1.5 ${w + 3} ${h + 3}`} className={cn("shrink-0", className)}>
      <rect
        width={w}
        height={h}
        rx={3}
        className="fill-current/12 stroke-current"
        strokeWidth={2}
      />
      <path d={lines.join("")} className="stroke-current/60" strokeWidth={cols > 8 ? 0.8 : 1.2} />
    </svg>
  );
}

/**
 * Màn chọn `/arcade/jigsaw/` (ui-ux 6.15). Điện thoại: banner → ván dở → số mảnh (2 × 2) → lưới tranh
 * (2 cột) → mã phòng → mời đăng nhập; thanh dưới dính đáy (tóm tắt + Chơi + Chơi cùng bạn). Máy tính:
 * trái banner + lưới tranh 4 × 2; phải 372 px ván dở, số mảnh, tóm tắt, Chơi, Chơi cùng bạn, mã phòng.
 */
export function SelectScreen({
  save,
  picture,
  difficulty,
  onPicture,
  onDifficulty,
  resume,
  account,
  onPlay,
  onResume,
  onCreateRoom,
  createBusy,
  joinBusy,
  joinError,
  onJoin,
  onHowTo,
  room,
}: SelectScreenProps) {
  const { t } = useTranslation("arcade");
  const { pictureName, sizeName, pair, summary } = useLevelText();
  const loadingRecords = account.status === "loading";
  const record = save.solved[levelIdOf(picture, difficulty)];
  const doneHere = JIGSAW_PICTURES.filter(
    (p) => save.solved[levelIdOf(p, difficulty)] !== undefined,
  ).length;
  const pictureRefs = useRef<(HTMLButtonElement | null)[]>([]);

  const resumeCard = resume && !room && (
    <ResumeCard info={resume} line={pair(resume.picture, resume.difficulty)} onResume={onResume} />
  );

  const sizes = (
    <section aria-labelledby="jigsaw-size-title" className="flex flex-col gap-2.5">
      <h2 id="jigsaw-size-title" className="font-display text-xl font-extrabold text-chalk">
        {t("jigsaw.size.label")}
      </h2>
      <div className="grid grid-cols-2 gap-3">
        {JIGSAW_DIFFICULTIES.map((d) => {
          const on = d === difficulty;
          const { cols, rows } = JIGSAW_GRIDS[d];
          const rotates = jigsawRotates(d);
          const args = { count: pieceCount(d), name: sizeName(d), cols, rows };
          return (
            <button
              key={d}
              type="button"
              aria-pressed={on}
              data-sfx="toggle"
              aria-label={t(rotates ? "jigsaw.size.ariaRotates" : "jigsaw.size.aria", args)}
              onClick={() => onDifficulty(d)}
              className={cn(
                "relative flex h-14 cursor-pointer items-center gap-1.5 rounded-2xl px-2 text-left outline-none focus-visible:ring-4 focus-visible:ring-ring sm:gap-2.5 sm:px-3 lg:h-[58px]",
                on ? PICK_ON : PICK_IDLE,
              )}
            >
              {on && <PickBadge />}
              <MiniGrid cols={cols} rows={rows} className="h-[21px] w-7 sm:h-7 sm:w-9" />
              <span aria-hidden className="flex min-w-0 flex-1 flex-col">
                <span className="flex items-center gap-1 font-display text-lg leading-tight font-extrabold whitespace-nowrap">
                  {t("jigsaw.size.pieces", { count: args.count })}
                  {rotates && <RotateCwIcon className="size-4 shrink-0" strokeWidth={3} />}
                </span>
                <span className="-my-[0.4em] truncate py-[0.4em] text-xs leading-tight font-semibold opacity-85">
                  {t("jigsaw.size.grid", args)}
                </span>
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );

  /** Radiogroup: mũi tên chuyển tranh (roving tabindex). */
  const onPictureKey = (e: KeyboardEvent<HTMLButtonElement>, i: number) => {
    const step =
      e.key === "ArrowRight" || e.key === "ArrowDown"
        ? 1
        : e.key === "ArrowLeft" || e.key === "ArrowUp"
          ? -1
          : 0;
    if (step === 0) return;
    e.preventDefault();
    const n = JIGSAW_PICTURES.length;
    const next = (i + step + n) % n;
    onPicture(JIGSAW_PICTURES[next] as JigsawPicture);
    pictureRefs.current[next]?.focus();
  };

  const pictures = (
    <section aria-labelledby="jigsaw-pictures-title" className="flex flex-col gap-2.5">
      <div className="flex items-center gap-2">
        <h2
          id="jigsaw-pictures-title"
          className="flex-1 font-display text-xl font-extrabold text-chalk"
        >
          {t("jigsaw.pictures.label")}
        </h2>
        <span className="text-sm font-bold text-chalk-muted tabular-nums">
          {t("jigsaw.pictures.done", { count: doneHere })}
        </span>
        <Button variant="chalk" size="sm" className="h-11 px-3.5 text-base" onClick={onHowTo}>
          <CircleHelpIcon aria-hidden />
          <span className="max-sm:sr-only">{t("jigsaw.howToAria")}</span>
        </Button>
      </div>
      <div
        role="radiogroup"
        aria-labelledby="jigsaw-pictures-title"
        className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4"
      >
        {JIGSAW_PICTURES.map((p, i) => {
          const on = p === picture;
          const rec = save.solved[levelIdOf(p, difficulty)];
          const meta = loadingRecords
            ? t("jigsaw.loadingRecord")
            : rec
              ? t("jigsaw.record", { time: formatClock(rec.best) })
              : t("jigsaw.unsolved");
          return (
            // biome-ignore lint/a11y/useSemanticElements: thẻ tranh có ảnh xem trước; nhóm radio tự quản phím mũi tên (roving tabindex)
            <button
              key={p}
              ref={(el) => {
                pictureRefs.current[i] = el;
              }}
              type="button"
              role="radio"
              aria-checked={on}
              tabIndex={on ? 0 : -1}
              data-sfx="toggle"
              aria-label={t("jigsaw.pictures.aria", { name: pictureName(p), meta })}
              onClick={() => onPicture(p)}
              onKeyDown={(e) => onPictureKey(e, i)}
              className={cn(
                "relative flex min-h-[170px] cursor-pointer flex-col gap-1.5 rounded-3xl p-2 text-left outline-none focus-visible:ring-4 focus-visible:ring-ring",
                on ? PICK_ON : PICK_IDLE,
              )}
            >
              {on && <PickBadge />}
              <PictureThumb id={p}>
                {rec && (
                  <span className="absolute bottom-1.5 left-1.5 flex items-center gap-0.5 rounded-full border-2 border-sticker bg-mint px-1.5 text-[11px] leading-4 font-extrabold text-ink">
                    <CheckIcon aria-hidden className="size-3" strokeWidth={3.5} />
                    {t("jigsaw.solvedTag")}
                  </span>
                )}
              </PictureThumb>
              <span
                aria-hidden
                className="-my-[0.4em] truncate px-0.5 py-[0.4em] font-display text-base leading-tight font-extrabold"
              >
                {pictureName(p)}
              </span>
              {loadingRecords ? (
                <Skeleton tone={on ? "card" : "board"} className="mx-0.5 h-3 w-3/4 rounded-full" />
              ) : (
                <span
                  aria-hidden
                  className="-my-[0.4em] truncate px-0.5 py-[0.4em] text-xs leading-tight font-semibold opacity-85 tabular-nums"
                >
                  {meta}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </section>
  );

  const summaryLine = (
    <div className="flex min-w-0 items-center gap-2.5 text-chalk">
      <PictureThumb id={picture} className="h-[26px] w-[34px] shrink-0 rounded-md border-2" />
      <div className="flex min-w-0 flex-1 flex-col">
        <span className="-my-[0.4em] truncate py-[0.4em] text-sm leading-tight font-extrabold">
          {summary(picture, difficulty)}
        </span>
        <span className="-my-[0.4em] truncate py-[0.4em] text-xs leading-tight font-semibold text-chalk-muted tabular-nums">
          {loadingRecords
            ? t("jigsaw.loadingRecord")
            : record
              ? t("jigsaw.record", { time: formatClock(record.best) })
              : t("jigsaw.unsolved")}
        </span>
      </div>
    </div>
  );

  const playButton = room ? (
    <Button
      size="lg"
      className="h-14 min-w-0 flex-[1.4] text-lg"
      disabled={!room.isHost}
      onClick={room.onStart}
    >
      <PlayIcon aria-hidden className="fill-current" />
      <span className="-my-[0.4em] truncate py-[0.4em]">
        {room.isHost ? t("jigsaw.coop.browse.start") : t("jigsaw.coop.browse.guest")}
      </span>
    </Button>
  ) : (
    <Button
      size="lg"
      className="h-14 min-w-0 flex-1 px-4 text-xl lg:flex-[1.4] lg:px-6"
      aria-label={t("jigsaw.playAria", { summary: summary(picture, difficulty) })}
      onClick={onPlay}
    >
      <PlayIcon aria-hidden className="fill-current" />
      {t("jigsaw.play")}
    </Button>
  );

  const coopButton = !room && (
    <Button
      variant="outline"
      className="h-14 min-w-0 flex-1 gap-1.5 px-2.5 text-base lg:gap-2 lg:px-5 lg:text-lg"
      aria-label={t("jigsaw.coop.createAria", { summary: summary(picture, difficulty) })}
      aria-busy={createBusy}
      disabled={createBusy}
      onPointerEnter={prepareArcadeRoom}
      onFocus={prepareArcadeRoom}
      onClick={onCreateRoom}
    >
      {createBusy ? (
        <LoaderCircleIcon aria-hidden className="motion-safe:animate-spin" />
      ) : (
        <UsersIcon aria-hidden />
      )}
      <span className="-my-[0.4em] truncate py-[0.4em]">
        {createBusy ? t("jigsaw.coop.creating") : t("jigsaw.coop.create")}
      </span>
      {!createBusy && (
        <span className="rounded-full bg-muted px-2 py-0.5 font-sans text-xs font-bold text-muted-foreground max-lg:hidden">
          {t("jigsaw.coop.max")}
        </span>
      )}
    </Button>
  );

  const codeCard = !room && (
    <section
      aria-labelledby="jigsaw-code-title"
      className="flex flex-col gap-1.5 rounded-3xl border-[3px] border-sticker bg-card p-4 text-card-foreground shadow-sticker-sm"
    >
      <h2 id="jigsaw-code-title" className="font-display text-lg leading-none font-extrabold">
        {t("jigsaw.coop.haveCode")}
      </h2>
      <JoinRoomForm busy={joinBusy} onJoin={onJoin} error={joinError} />
    </section>
  );

  const shortcuts = (
    <p className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-2xl border-[2.5px] border-dashed border-chalk/50 px-4 py-2.5 text-sm font-semibold text-chalk-muted max-lg:hidden">
      <span className="flex items-center gap-1.5 font-bold text-chalk">
        <KeyboardIcon aria-hidden className="size-4.5" />
        {t("jigsaw.shortcuts.label")}
      </span>
      {(["keys", "rotate", "zoom", "tools", "pan"] as const).map((k) => (
        <span key={k}>{t(`jigsaw.shortcuts.${k}`)}</span>
      ))}
    </p>
  );

  return (
    <div className="mx-auto flex w-full max-w-[1180px] flex-col gap-4 lg:gap-6">
      {room?.banner}
      <div className="flex flex-col gap-4 lg:grid lg:grid-cols-[minmax(0,1fr)_372px] lg:items-start lg:gap-6">
        <div className="flex flex-col gap-4 lg:gap-6">
          <JigsawBanner>
            {/* Điện thoại: khay ghép dở chiếm hơn nửa banner 136 px → chữ nhỏ hơn cho vừa */}
            <h1 className="font-display text-2xl leading-none font-extrabold sm:text-4xl lg:text-5xl">
              {t("jigsaw.title")}
            </h1>
            <p className="max-w-[30ch] text-xs leading-snug font-semibold max-sm:line-clamp-5 sm:text-base">
              {t("jigsaw.subtitle")}
            </p>
          </JigsawBanner>
          <div className="lg:hidden">{resumeCard}</div>
          <div className="lg:hidden">{sizes}</div>
          {pictures}
          {shortcuts}
        </div>
        <div className="flex flex-col gap-3 lg:sticky lg:top-0 lg:gap-4">
          <div className="max-lg:hidden">{resumeCard}</div>
          <div className="max-lg:hidden">{sizes}</div>
          <div className="flex flex-col gap-3 max-lg:hidden">
            {summaryLine}
            <div className="flex flex-col gap-3">
              {playButton}
              {coopButton}
            </div>
          </div>
          {codeCard}
          <AccountStrip account={account} />
        </div>
      </div>
      {/* Điện thoại: thanh dưới dính đáy (tóm tắt + Chơi + Chơi cùng bạn); nội dung cuộn phía sau */}
      <div className="sticky bottom-0 z-10 -mx-1 mt-2 flex flex-col gap-2 bg-background px-1 pt-2 pb-1 before:pointer-events-none before:absolute before:inset-x-0 before:-top-[26px] before:h-[26px] before:bg-linear-to-t before:from-background before:to-transparent lg:hidden">
        {summaryLine}
        <div className="flex gap-2">
          {playButton}
          {coopButton}
        </div>
      </div>
    </div>
  );
}

/**
 * Thẻ "Ván đang dở" (80 px): ảnh thu nhỏ trong khung gỗ, chỗ chưa ghép phủ mực 88 %; tranh · số mảnh,
 * thời gian · đã ghép / tổng, Tiếp tục.
 */
function ResumeCard({
  info,
  line,
  onResume,
}: {
  info: ResumeInfo;
  line: string;
  onResume(id: string): void;
}) {
  const { t } = useTranslation("arcade");
  const { progress, difficulty } = info;
  const layout = jigsawLayout(difficulty);
  const cells: ReactNode[] = [];
  for (let i = 0; i < layout.count; i++) {
    const home = jigsawHome(layout, i);
    const pose = progress.pieces[i];
    if (pose && pose[0] === home.x && pose[1] === home.y && pose[2] === 0) continue;
    cells.push(
      <rect
        key={i}
        x={home.x}
        y={home.y}
        width={layout.pieceW + 0.5}
        height={layout.pieceH + 0.5}
        className="fill-ink/88"
      />,
    );
  }
  return (
    <section
      aria-label={t("jigsaw.resume.tag")}
      className="relative flex h-20 items-center gap-3 rounded-3xl border-[3px] border-sticker bg-card px-3 text-card-foreground shadow-sticker-sm"
    >
      <div className="shrink-0 rounded-lg border-2 border-ink bg-identify p-1">
        <PictureThumb id={info.picture} className="h-[42px] w-14 rounded-sm border-2">
          <svg
            aria-hidden
            viewBox={`0 0 ${layout.boardW} ${layout.boardH}`}
            preserveAspectRatio="none"
            className="absolute inset-0 size-full"
          >
            {cells}
          </svg>
        </PictureThumb>
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="w-fit rounded-full border-2 border-sticker bg-sun px-2 text-[11px] leading-4 font-extrabold text-ink">
          {t("jigsaw.resume.tag")}
        </span>
        <span className="-my-[0.4em] truncate py-[0.4em] font-display text-base leading-tight font-extrabold">
          {line}
        </span>
        <span className="-my-[0.4em] truncate py-[0.4em] text-xs text-muted-foreground tabular-nums">
          {t("jigsaw.resume.meta", {
            time: formatClock(progress.elapsed),
            placed: progress.placed,
            count: layout.count,
          })}
        </span>
      </div>
      <Button
        variant="secondary"
        size="sm"
        className="h-11 shrink-0 px-3.5 text-base"
        aria-label={t("jigsaw.resume.aria", { line })}
        onClick={() => onResume(info.id)}
      >
        {t("jigsaw.resume.continue")}
      </Button>
    </section>
  );
}

/** Thống kê tài khoản (như Sudoku 6.14): 3 ô số; đang tải: khung xương; khách: mời đăng nhập. */
function AccountStrip({ account }: { account: AccountState }) {
  const { t } = useTranslation("arcade");
  if (account.status === "hidden") return null;
  if (account.status === "guest") {
    return (
      <div className="flex items-center gap-3 rounded-2xl border-[2.5px] border-dashed border-chalk/60 px-4 py-2.5 text-chalk">
        <p className="flex-1 text-sm leading-snug font-semibold">{t("jigsaw.stats.signIn")}</p>
        <a
          href="/account"
          className={cn(
            buttonVariants({ variant: "chalk", size: "sm" }),
            "h-11 shrink-0 px-3.5 text-base",
          )}
        >
          <LogInIcon aria-hidden />
          {t("jigsaw.stats.signInAction")}
        </a>
      </div>
    );
  }
  const loading = account.status === "loading";
  const cells =
    account.status === "ready"
      ? [
          { key: "solved", n: account.stats.solves, label: t("jigsaw.stats.solved") },
          { key: "plays", n: account.stats.plays, label: t("jigsaw.stats.plays") },
          { key: "coop", n: account.stats.coopSolves, label: t("jigsaw.stats.coop") },
        ]
      : [];
  return (
    <section
      aria-label={t("jigsaw.stats.label")}
      aria-busy={loading}
      className="grid h-14 grid-cols-3 divide-x-2 divide-dashed divide-chalk/40 rounded-2xl border-[2.5px] border-chalk/70 bg-board-shade text-chalk"
    >
      {loading ? (
        <>
          <span className="sr-only">{t("jigsaw.stats.loading")}</span>
          {[0, 1, 2].map((k) => (
            <span key={k} className="flex flex-col items-center justify-center gap-1.5">
              <Skeleton tone="board" className="h-4 w-8 rounded-md bg-chalk/25" />
              <Skeleton tone="board" className="h-2.5 w-14 rounded-full bg-chalk/15" />
            </span>
          ))}
        </>
      ) : (
        cells.map((c) => (
          <span key={c.key} className="flex flex-col items-center justify-center">
            <span className="font-display text-xl leading-none font-extrabold tabular-nums">
              {c.n}
            </span>
            <span className="text-[11px] leading-tight font-bold text-chalk-muted">{c.label}</span>
          </span>
        ))
      )}
    </section>
  );
}
