import type { CaseDef, PieceId } from "@brain-rizz/arcade";
import type { CharacterId } from "@brain-rizz/shared";
import { ArrowRightIcon, LayoutGridIcon, RotateCcwIcon, TrophyIcon } from "lucide-react";
import { type ReactNode, useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import { formatClock } from "@/arcade/shell/time";
import { Character } from "@/components/characters";
import { Button } from "@/components/ui/button";
import { useReducedMotion } from "@/features/motion";
import { cn } from "@/lib/utils";
import { caseTitle } from "../detective-text";
import { useDetectiveText } from "../use-detective-text";

/**
 * Đưa tiêu điểm vào khung vừa hiện (thay chỗ khay quân, luôn trong màn hình). Màn quá thấp phải
 * cuộn khung chơi thì cuộn khung vào tầm mắt.
 */
function useRevealOnMount<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const reduced = useReducedMotion();
  // biome-ignore lint/correctness/useExhaustiveDependencies: chỉ chạy lúc khung xuất hiện
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "nearest" });
    el.focus({ preventScroll: true });
  }, []);
  return ref;
}

interface AccusePanelProps {
  def: CaseDef;
  /** Nghi phạm đã chọn sai (làm mờ). */
  wrong: ReadonlySet<PieceId>;
  onAccuse(piece: CharacterId): void;
  className?: string;
}

/**
 * Bước "Ai là thủ phạm?" khi đã xếp đúng hết: chọn một nghi phạm. Thay chỗ khay quân; nghi phạm xếp
 * một hàng (cuộn ngang khi nhiều, màn rộng thì xuống dòng) để bản đồ không bị co thêm.
 */
export function AccusePanel({ def, wrong, onAccuse, className }: AccusePanelProps) {
  const { t } = useTranslation("arcade");
  const text = useDetectiveText(def);
  const ref = useRevealOnMount<HTMLElement>();
  const suspects = def.pieces.flatMap((p) => (p.id === "target" ? [] : [p.id]));

  return (
    <section
      ref={ref}
      tabIndex={-1}
      aria-labelledby="accuse-title"
      className={cn(
        "fx-card-in flex min-w-0 flex-col gap-1.5 rounded-3xl border-[3px] border-sticker bg-sun p-3 text-ink shadow-sticker outline-none",
        className,
      )}
    >
      <h2 id="accuse-title" className="font-display text-2xl leading-none font-extrabold">
        {t("detective.accuse.title")}
      </h2>
      <p className="text-sm leading-snug">
        {t("detective.accuse.desc", { target: text.pieceName("target") })}
      </p>
      {/* Đệm trên/dưới cho bóng đổ + nhún khi rê chuột (khung cuộn cắt mép) */}
      <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pt-1 pb-2 lg:flex-wrap">
        {suspects.map((id) => {
          const name = text.pieceName(id);
          const crossed = wrong.has(id);
          return (
            <button
              key={id}
              type="button"
              // Tiếng đúng / sai do màn chơi tự phát
              data-sfx="none"
              disabled={crossed}
              aria-label={t("detective.accuse.pick", { name })}
              onClick={() => onAccuse(id)}
              className={cn(
                "flex w-[4.5rem] shrink-0 cursor-pointer flex-col items-center gap-1 rounded-2xl border-[3px] border-ink bg-paper px-1 py-1.5 shadow-[0_4px_0_var(--color-ink)] transition-[translate,box-shadow] hover:-translate-y-0.5 focus-visible:ring-4 focus-visible:ring-ring focus-visible:outline-none active:translate-y-1 active:shadow-none disabled:cursor-not-allowed disabled:opacity-40 disabled:shadow-none",
              )}
            >
              <Character id={id} mood={crossed ? "sad" : "thinking"} size={44} animated={false} />
              <span className="max-w-full truncate font-display text-sm leading-none font-extrabold">
                {name}
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}

interface SolvedPanelProps {
  def: CaseDef;
  /** Số thứ tự vụ (từ 1), nhắc lại cùng tiêu đề vụ. */
  number: number;
  time: number;
  /** Kỷ lục sau ván này; không có thì ẩn ô kỷ lục. */
  best?: number;
  newBest?: boolean;
  /** Nhãn ô thời gian (mặc định "Thời gian"; chơi chung: "Thời gian cả nhóm"). */
  timeLabel?: string;
  /** Chơi chung: dòng "Người buộc tội đúng: …". */
  byline?: string;
  onNext?: () => void;
  /**
   * Thay hàng nút mặc định (Vụ tiếp theo / Về danh sách / Chơi lại), vd. chơi chung: chủ phòng mở
   * vụ mới, người khác chờ. Có `actions` thì `onReplay` / `onExit` không dùng.
   */
  actions?: ReactNode;
  onReplay?: () => void;
  onExit?: () => void;
  className?: string;
}

const DUST = ["bg-sun", "bg-pink", "bg-sky", "bg-paper", "bg-grape"] as const;

/** Phá án xong: thủ phạm, thời gian, kỷ lục, nút Vụ tiếp theo. Bản gọn để vừa màn cùng bản đồ. */
export function SolvedPanel({
  def,
  number,
  time,
  best,
  newBest = false,
  timeLabel,
  byline,
  onNext,
  actions,
  onReplay,
  onExit,
  className,
}: SolvedPanelProps) {
  const { t } = useTranslation("arcade");
  const text = useDetectiveText(def);
  const ref = useRevealOnMount<HTMLElement>();

  return (
    <section
      ref={ref}
      tabIndex={-1}
      aria-labelledby="solved-title"
      className={cn(
        "fx-card-in relative flex min-w-0 flex-col gap-2 overflow-hidden rounded-3xl border-[3px] border-sticker bg-mint p-3 text-ink shadow-sticker outline-none",
        className,
      )}
    >
      {/* Bụi phấn rơi (trang trí; tự tắt khi giảm chuyển động) */}
      <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
        {Array.from({ length: 14 }, (_, i) => (
          <span
            // biome-ignore lint/suspicious/noArrayIndexKey: số hạt cố định
            key={i}
            className={cn(
              "fx-drop absolute -top-3 block size-2.5 rounded-full motion-reduce:hidden",
              DUST[i % DUST.length],
            )}
            style={{
              left: `${(i * 41 + 7) % 100}%`,
              animationDelay: `${((i * 0.47) % 2.4).toFixed(2)}s`,
            }}
          />
        ))}
      </div>
      <div className="relative flex items-center gap-3">
        <Character id={def.culprit} mood="surprised" size={64} sticker />
        <div className="flex min-w-0 flex-col gap-0.5">
          <p className="text-[13px] leading-tight font-bold text-ink/75">
            {t("detective.caseLine", { n: number, title: caseTitle(t, def.id) })}
          </p>
          <h2 id="solved-title" className="font-display text-2xl leading-none font-extrabold">
            {t("detective.solved.title")}
          </h2>
          <p className="text-sm font-semibold">
            {t("detective.solved.culprit", { name: text.pieceName(def.culprit) })}
          </p>
          {byline && <p className="truncate text-[13px] font-bold text-ink/75">{byline}</p>}
        </div>
      </div>
      <dl className="relative grid grid-cols-2 gap-2">
        <div className="rounded-2xl border-[3px] border-ink bg-paper px-3 py-1.5">
          <dt className="text-xs font-bold">{timeLabel ?? t("detective.solved.time")}</dt>
          <dd className="font-display text-xl leading-none font-extrabold tabular-nums">
            {formatClock(time)}
          </dd>
        </div>
        {best !== undefined && (
          <div className="rounded-2xl border-[3px] border-ink bg-paper px-3 py-1.5">
            <dt className="flex items-center gap-1 text-xs font-bold">
              <TrophyIcon aria-hidden className="size-3.5" />
              {t("detective.solved.best")}
            </dt>
            <dd className="flex flex-wrap items-center gap-1.5 font-display text-xl leading-none font-extrabold tabular-nums">
              {formatClock(best)}
              {newBest && (
                <span className="fx-tag-pop rotate-3 rounded-lg border-2 border-ink bg-sun px-1.5 py-0.5 font-sans text-[11px] font-bold">
                  {t("detective.solved.newBest")}
                </span>
              )}
            </dd>
          </div>
        )}
      </dl>
      {actions ?? (
        <>
          {!onNext && (
            <p className="relative text-sm font-semibold">{t("detective.solved.allDone")}</p>
          )}
          <div className="relative flex flex-wrap gap-2">
            {onNext && (
              <Button size="sm" onClick={onNext}>
                {t("detective.solved.next")}
                <ArrowRightIcon />
              </Button>
            )}
            <Button variant="outline" size="sm" onClick={onExit}>
              <LayoutGridIcon />
              {t("detective.solved.back")}
            </Button>
            <Button variant="outline" size="sm" onClick={onReplay}>
              <RotateCcwIcon />
              {t("detective.solved.replay")}
            </Button>
          </div>
        </>
      )}
    </section>
  );
}
