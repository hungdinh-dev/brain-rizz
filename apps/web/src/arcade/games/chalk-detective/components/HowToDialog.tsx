import { CheckIcon, XIcon } from "lucide-react";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Character } from "@/components/characters";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ItemArt, TargetArt } from "../art";

/** Lưới 3×3 mỗi hàng, mỗi cột đúng một chấm (minh hoạ luật 1). */
function LineArt() {
  const dots = [
    [0, 1],
    [1, 2],
    [2, 0],
  ];
  return (
    <svg viewBox="0 0 48 48" aria-hidden className="size-full">
      <rect
        x={3}
        y={3}
        width={42}
        height={42}
        rx={4}
        className="fill-paper stroke-ink"
        strokeWidth={2.5}
      />
      <path d="M17 3v42M31 3v42M3 17h42M3 31h42" className="stroke-ink/30" strokeWidth={1.5} />
      {dots.map(([r = 0, c = 0]) => (
        <circle
          key={`${r}${c}`}
          cx={10 + c * 14}
          cy={10 + r * 14}
          r={4.5}
          className="fill-memorize stroke-ink"
          strokeWidth={2}
        />
      ))}
    </svg>
  );
}

function Badge({ ok }: { ok: boolean }) {
  const Icon = ok ? CheckIcon : XIcon;
  return (
    <span
      aria-hidden
      className={
        ok
          ? "absolute -right-1 -bottom-1 grid size-5 place-items-center rounded-full border-2 border-ink bg-mint text-ink"
          : "absolute -right-1 -bottom-1 grid size-5 place-items-center rounded-full border-2 border-ink bg-destructive text-destructive-foreground"
      }
    >
      <Icon className="size-3.5" strokeWidth={3.2} />
    </span>
  );
}

function Tile({ children }: { children: ReactNode }) {
  return (
    <span className="relative grid size-12 shrink-0 place-items-center rounded-xl border-[2.5px] border-ink bg-paper p-1">
      {children}
    </span>
  );
}

/** Hộp thoại "Cách chơi": 4 luật bằng chữ + hình nhỏ, kèm cách thao tác. */
export function HowToDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange(open: boolean): void;
}) {
  const { t } = useTranslation("arcade");
  const rules: { key: string; art: ReactNode; text: string }[] = [
    {
      key: "line",
      art: (
        <Tile>
          <LineArt />
        </Tile>
      ),
      text: t("detective.howTo.rules.line"),
    },
    {
      key: "blocked",
      art: (
        <span className="flex gap-1.5">
          <Tile>
            <ItemArt kind="table" className="size-full" />
            <Badge ok={false} />
          </Tile>
          <Tile>
            <ItemArt kind="rug" className="size-full" />
            <Badge ok />
          </Tile>
        </span>
      ),
      text: t("detective.howTo.rules.blocked"),
    },
    {
      key: "clues",
      art: (
        <Tile>
          <Character id="mochi" size={38} animated={false} />
          <Badge ok />
        </Tile>
      ),
      text: t("detective.howTo.rules.clues"),
    },
    {
      key: "culprit",
      art: (
        <span className="flex h-12 items-center gap-0.5 rounded-xl border-[3.5px] border-ink bg-sun/45 px-1">
          <Character id="khoi" mood="surprised" size={36} animated={false} />
          <TargetArt kind="cake" className="size-8" />
        </span>
      ),
      text: t("detective.howTo.rules.culprit"),
    },
  ];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent closeLabel={t("detective.howTo.close")} className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{t("detective.howTo.title")}</DialogTitle>
          <DialogDescription>{t("detective.howTo.intro")}</DialogDescription>
        </DialogHeader>
        <ol className="flex flex-col gap-3">
          {rules.map((rule, i) => (
            <li key={rule.key} className="flex items-center gap-3">
              <span className="grid size-7 shrink-0 place-items-center rounded-full bg-secondary font-display text-base font-extrabold text-secondary-foreground">
                {i + 1}
              </span>
              <span className="flex min-w-24 justify-center">{rule.art}</span>
              <span className="text-sm leading-snug">{rule.text}</span>
            </li>
          ))}
        </ol>
        <p className="rounded-2xl bg-muted p-3 text-sm leading-snug text-muted-foreground">
          {t("detective.howTo.controls")}
        </p>
        <DialogFooter>
          <Button onClick={() => onOpenChange(false)}>{t("detective.howTo.gotIt")}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
