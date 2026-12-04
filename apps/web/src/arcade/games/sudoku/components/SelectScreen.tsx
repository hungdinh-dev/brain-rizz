import {
  SUDOKU_DIFFICULTIES,
  SUDOKU_MODES,
  type SudokuDifficulty,
  type SudokuMode,
} from "@brain-rizz/arcade";
import {
  CheckIcon,
  CircleHelpIcon,
  KeyboardIcon,
  LoaderCircleIcon,
  LogInIcon,
  PlayIcon,
  UsersIcon,
} from "lucide-react";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { JoinRoomForm, prepareArcadeRoom } from "@/arcade/coop";
import { formatClock } from "@/arcade/shell/time";
import { Button, buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { ClassicRuleArt, KillerRuleArt, SudokuBanner } from "../art";
import { emptyCells, levelIdOf, type SudokuProgress, type SudokuSave } from "../storage";
import type { AccountState } from "../use-account-stats";
import { useLevelText } from "../use-level-text";

export interface ResumeInfo {
  id: string;
  mode: SudokuMode;
  difficulty: SudokuDifficulty;
  progress: SudokuProgress;
}

/** Đang ở phòng chơi chung mà xem màn chọn (chủ phòng chọn ván khác). */
export interface RoomBrowse {
  banner: ReactNode;
  isHost: boolean;
  onStart(): void;
}

interface SelectScreenProps {
  save: SudokuSave;
  mode: SudokuMode;
  difficulty: SudokuDifficulty;
  onMode(mode: SudokuMode): void;
  onDifficulty(d: SudokuDifficulty): void;
  resume: ResumeInfo | null;
  account: AccountState;
  onPlay(): void;
  onResume(id: string): void;
  onCreateRoom(): void;
  createBusy: boolean;
  joinBusy: boolean;
  /** Lỗi vào phòng bằng mã (dòng `role="alert"` dưới ô nhập). */
  joinError: string | null;
  onJoin(code: string): void;
  onHowTo(): void;
  room?: RoomBrowse;
}

/** Nhãn chọn được (thẻ chế độ / độ khó): phấn khi chưa chọn, nhãn dán màu khi đang chọn. */
const PICK_IDLE = "border-[2.5px] border-chalk/70 bg-board-shade text-chalk hover:border-chalk";
const PICK_ON = "border-[3px] border-sticker text-ink shadow-sticker-sm";

// Chữ có `truncate` (cắt theo khung chữ): thêm `py-[0.4em] -my-[0.4em]` để nới khung cắt cho dấu chồng
// tiếng Việt (ễ, ữ, Ổ…) không bị mất phần trên, bố cục không đổi.

function PickBadge() {
  return (
    <span
      aria-hidden
      className="absolute -top-2 -right-2 grid size-6 place-items-center rounded-full border-2 border-sticker bg-ink text-paper"
    >
      <CheckIcon className="size-3.5" strokeWidth={3.5} />
    </span>
  );
}

/**
 * Màn chọn `/arcade/sudoku/` (ui-ux 6.14): banner → ván đang dở → chế độ → độ khó → Chơi → Chơi
 * cùng bạn → mã phòng → thống kê. Máy tính: banner trên, dưới chia hai cột (trái chế độ + độ khó +
 * phím tắt; phải 384 px các nút và thống kê). Đang ở phòng: dải phòng ở đầu, nút Chơi thành "Mở ván
 * cho cả phòng" (chỉ chủ phòng).
 */
export function SelectScreen({
  save,
  mode,
  difficulty,
  onMode,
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
  const { modeName, difficultyName, line } = useLevelText();
  const current = line(mode, difficulty);
  const loadingRecords = account.status === "loading";

  const resumeCard = resume && !room && (
    <ResumeCard info={resume} line={line(resume.mode, resume.difficulty)} onResume={onResume} />
  );

  const modes = (
    <section aria-labelledby="sudoku-mode-title" className="flex flex-col gap-2.5">
      <div className="flex items-center gap-2">
        <h2
          id="sudoku-mode-title"
          className="flex-1 font-display text-xl font-extrabold text-chalk"
        >
          {t("sudoku.mode.label")}
        </h2>
        <Button variant="chalk" size="sm" className="h-11 px-3.5 text-base" onClick={onHowTo}>
          <CircleHelpIcon aria-hidden />
          {t("sudoku.howToAria")}
        </Button>
      </div>
      <div className="grid grid-cols-2 gap-3">
        {SUDOKU_MODES.map((m) => {
          const on = m === mode;
          const Art = m === "classic" ? ClassicRuleArt : KillerRuleArt;
          return (
            <button
              key={m}
              type="button"
              aria-pressed={on}
              data-sfx="toggle"
              onClick={() => onMode(m)}
              className={cn(
                "relative grid h-30 cursor-pointer grid-cols-[auto_minmax(0,1fr)] content-center items-center gap-x-2.5 gap-y-1.5 rounded-3xl p-3 text-left outline-none focus-visible:ring-4 focus-visible:ring-ring lg:h-31 lg:gap-x-3 lg:gap-y-1",
                on ? cn(PICK_ON, m === "classic" ? "bg-sky" : "bg-pink") : PICK_IDLE,
              )}
            >
              {on && <PickBadge />}
              <Art rule="all" className="size-12 shrink-0 lg:row-span-2 lg:size-23" />
              <span className="font-display text-lg leading-tight font-extrabold lg:self-end lg:text-xl">
                {modeName(m)}
              </span>
              <span className="col-span-2 text-xs leading-snug font-semibold lg:hidden">
                {t(m === "classic" ? "sudoku.mode.classicShort" : "sudoku.mode.killerShort")}
              </span>
              <span className="self-start text-sm leading-snug font-semibold max-lg:hidden">
                {t(m === "classic" ? "sudoku.mode.classicDesc" : "sudoku.mode.killerDesc")}
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );

  const difficulties = (
    <section aria-labelledby="sudoku-diff-title" className="flex flex-col gap-2.5">
      <h2 id="sudoku-diff-title" className="font-display text-xl font-extrabold text-chalk">
        {t("sudoku.difficulty.label")}
      </h2>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {SUDOKU_DIFFICULTIES.map((d) => {
          const on = d === difficulty;
          const rec = save.solved[levelIdOf(mode, d)];
          const meta = rec
            ? t("sudoku.record", { time: formatClock(rec.best), count: rec.count })
            : t("sudoku.unsolved");
          return (
            <button
              key={d}
              type="button"
              aria-pressed={on}
              data-sfx="toggle"
              aria-label={t("sudoku.difficulty.aria", {
                name: difficultyName(d),
                level: d + 1,
                meta: loadingRecords ? t("sudoku.loadingRecord") : meta,
              })}
              onClick={() => onDifficulty(d)}
              className={cn(
                "relative flex h-13 cursor-pointer flex-col justify-center gap-0.5 rounded-2xl px-3 text-left outline-none focus-visible:ring-4 focus-visible:ring-ring lg:h-15",
                on ? cn(PICK_ON, "bg-primary") : PICK_IDLE,
              )}
            >
              {on && <PickBadge />}
              <span aria-hidden className="flex items-center gap-2">
                <span className="-my-[0.4em] flex-1 truncate py-[0.4em] font-display text-lg leading-none font-extrabold lg:text-xl">
                  {difficultyName(d)}
                </span>
                <span className="flex items-end gap-0.5">
                  {[0, 1, 2, 3].map((k) => (
                    <span
                      key={k}
                      className={cn(
                        "w-1 rounded-full bg-current",
                        k <= d ? "opacity-100" : "opacity-28",
                      )}
                      style={{ height: 6 + k * 3 }}
                    />
                  ))}
                </span>
              </span>
              {loadingRecords ? (
                <Skeleton tone={on ? "card" : "board"} className="h-3 w-3/4 rounded-full" />
              ) : (
                <span
                  aria-hidden
                  className="-my-[0.4em] truncate py-[0.4em] text-xs leading-tight font-semibold opacity-85"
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

  const shortcuts = (
    <p className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-2xl border-[2.5px] border-dashed border-chalk/50 px-4 py-2.5 text-sm font-semibold text-chalk-muted max-lg:hidden">
      <span className="flex items-center gap-1.5 font-bold text-chalk">
        <KeyboardIcon aria-hidden className="size-4.5" />
        {t("sudoku.shortcuts.label")}
      </span>
      {(["fill", "note", "notes", "move", "erase", "hint", "undo"] as const).map((k) => (
        <span key={k}>{t(`sudoku.shortcuts.${k}`)}</span>
      ))}
    </p>
  );

  const playButton = room ? (
    <Button
      size="lg"
      className="h-14 w-full text-lg"
      disabled={!room.isHost}
      onClick={room.onStart}
    >
      <PlayIcon aria-hidden className="fill-current" />
      <span className="-my-[0.4em] truncate py-[0.4em]">
        {room.isHost
          ? t("sudoku.coop.browse.start", { line: current })
          : t("sudoku.coop.browse.guest")}
      </span>
    </Button>
  ) : (
    <Button size="lg" className="h-14 w-full text-xl" onClick={onPlay}>
      <PlayIcon aria-hidden className="fill-current" />
      <span className="-my-[0.4em] truncate py-[0.4em]">
        {t("sudoku.play", { mode: modeName(mode), difficulty: difficultyName(difficulty) })}
      </span>
    </Button>
  );

  const coopButton = !room && (
    <Button
      variant="outline"
      className="h-13 w-full text-lg"
      aria-label={t("sudoku.coop.createAria", { line: current })}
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
      {createBusy ? t("sudoku.coop.creating") : t("sudoku.coop.create")}
      {!createBusy && (
        <span className="rounded-full bg-muted px-2 py-0.5 font-sans text-xs font-bold text-muted-foreground">
          {t("sudoku.coop.max")}
        </span>
      )}
    </Button>
  );

  const codeCard = !room && (
    <section
      aria-labelledby="sudoku-code-title"
      className="flex flex-col gap-1.5 rounded-3xl border-[3px] border-sticker bg-card p-4 text-card-foreground shadow-sticker-sm"
    >
      <h2 id="sudoku-code-title" className="font-display text-lg leading-none font-extrabold">
        {t("sudoku.coop.haveCode")}
      </h2>
      <JoinRoomForm busy={joinBusy} onJoin={onJoin} error={joinError} />
    </section>
  );

  const stats = <AccountStrip account={account} />;

  return (
    <div className="mx-auto flex w-full max-w-[1120px] flex-col gap-4 pb-6 lg:gap-6">
      {room?.banner}
      <SudokuBanner>
        <h1 className="font-display text-3xl leading-none font-extrabold sm:text-4xl lg:text-5xl">
          {t("sudoku.title")}
        </h1>
        <p className="max-w-[28ch] text-sm leading-snug font-semibold sm:text-base">
          {t("sudoku.subtitle")}
        </p>
      </SudokuBanner>
      <div className="flex flex-col gap-4 lg:grid lg:grid-cols-[minmax(0,1fr)_384px] lg:items-start lg:gap-6">
        <div className="flex flex-col gap-4 lg:gap-6">
          <div className="lg:hidden">{resumeCard}</div>
          {modes}
          {difficulties}
          {shortcuts}
        </div>
        <div className="flex flex-col gap-3 lg:gap-4">
          <div className="max-lg:hidden">{resumeCard}</div>
          {playButton}
          {coopButton}
          {codeCard}
          {stats}
        </div>
      </div>
    </div>
  );
}

/** Thẻ "Ván đang dở": ảnh thu nhỏ bảng, chế độ · độ khó, thời gian · số ô còn trống, Tiếp tục. */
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
  const { progress } = info;
  // Điện thoại: thẻ gọn cao 52 (nhãn "Ván đang dở" dán đè lên mép trên) để nút Chơi cùng bạn vẫn
  // nằm trong màn hình đầu 390 × 844. Máy tính: nhãn nằm trong thẻ, cao 88.
  return (
    <section
      aria-label={t("sudoku.resume.tag")}
      className="relative flex h-13 items-center gap-2.5 rounded-3xl border-[3px] border-sticker bg-card px-2.5 text-card-foreground shadow-sticker-sm lg:h-22 lg:gap-3 lg:px-3"
    >
      <MiniBoard values={progress.values} />
      <div className="flex min-w-0 flex-1 flex-col lg:gap-0.5">
        <span className="w-fit rounded-full border-2 border-sticker bg-sun px-2 text-[11px] leading-4 font-extrabold text-ink max-lg:absolute max-lg:-top-2.5 max-lg:left-13">
          {t("sudoku.resume.tag")}
        </span>
        <span className="-my-[0.4em] truncate py-[0.4em] font-display text-base leading-tight font-extrabold">
          {line}
        </span>
        <span className="-my-[0.4em] truncate py-[0.4em] text-xs text-muted-foreground tabular-nums">
          {t("sudoku.resume.meta", {
            time: formatClock(progress.elapsed),
            count: emptyCells(progress.values),
          })}
        </span>
      </div>
      <Button
        variant="secondary"
        size="sm"
        className="h-11 shrink-0 px-3.5 text-base"
        aria-label={t("sudoku.resume.aria", { line })}
        onClick={() => onResume(info.id)}
      >
        {t("sudoku.resume.continue")}
      </Button>
    </section>
  );
}

/** Ảnh thu nhỏ bảng 36 px (máy tính 52): ô đã có số tô đậm. */
function MiniBoard({ values }: { values: string }) {
  const cells: ReactNode[] = [];
  for (let i = 0; i < 81; i++) {
    if (values[i] === "0") continue;
    cells.push(
      <rect
        key={i}
        x={(i % 9) * 6 + 1.5}
        y={Math.floor(i / 9) * 6 + 1.5}
        width={3}
        height={3}
        rx={0.8}
        className="fill-card-foreground/70"
      />,
    );
  }
  return (
    <svg
      aria-hidden
      viewBox="0 0 54 54"
      className="size-9 shrink-0 rounded-lg border-2 border-sticker bg-muted lg:size-13"
    >
      <path
        d="M18 0V54M36 0V54M0 18H54M0 36H54"
        className="stroke-card-foreground/40"
        strokeWidth={1}
      />
      {cells}
    </svg>
  );
}

/**
 * Thống kê tài khoản (ui-ux 6.14): khung phấn 56 px chia 3 ô số (ván đã giải · lần chơi · ván chơi
 * chung), vạch chia nét đứt. Đang tải: khung xương. Khách: khung nét đứt mời đăng nhập.
 */
function AccountStrip({ account }: { account: AccountState }) {
  const { t } = useTranslation("arcade");
  if (account.status === "hidden") return null;
  if (account.status === "guest") {
    return (
      <div className="flex items-center gap-3 rounded-2xl border-[2.5px] border-dashed border-chalk/60 px-4 py-2.5 text-chalk">
        <p className="flex-1 text-sm leading-snug font-semibold">{t("sudoku.stats.signIn")}</p>
        <a
          href="/account"
          className={cn(
            buttonVariants({ variant: "chalk", size: "sm" }),
            "h-11 shrink-0 px-3.5 text-base",
          )}
        >
          <LogInIcon aria-hidden />
          {t("sudoku.stats.signInAction")}
        </a>
      </div>
    );
  }
  const loading = account.status === "loading";
  const cells =
    account.status === "ready"
      ? [
          { key: "solved", n: account.stats.solves, label: t("sudoku.stats.solved") },
          { key: "plays", n: account.stats.plays, label: t("sudoku.stats.plays") },
          { key: "coop", n: account.stats.coopSolves, label: t("sudoku.stats.coop") },
        ]
      : [];
  return (
    <section
      aria-label={t("sudoku.stats.label")}
      aria-busy={loading}
      className="grid h-14 grid-cols-3 divide-x-2 divide-dashed divide-chalk/40 rounded-2xl border-[2.5px] border-chalk/70 bg-board-shade text-chalk"
    >
      {loading ? (
        <>
          <span className="sr-only">{t("sudoku.stats.loading")}</span>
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
