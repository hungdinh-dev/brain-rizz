import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ClassicRuleArt, KillerRuleArt } from "../art";

/** Hộp thoại "Cách chơi": 3 luật Cổ điển + 2 luật Killer, mỗi luật một hình 72 px, kèm cách thao tác. */
export function HowToDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange(open: boolean): void;
}) {
  const { t } = useTranslation("arcade");
  const art = "size-18 shrink-0";
  const rules: { key: string; art: ReactNode; text: string }[] = [
    { key: "row", art: <ClassicRuleArt rule="row" className={art} />, text: t("sudoku.howTo.row") },
    {
      key: "column",
      art: <ClassicRuleArt rule="column" className={art} />,
      text: t("sudoku.howTo.column"),
    },
    { key: "box", art: <ClassicRuleArt rule="box" className={art} />, text: t("sudoku.howTo.box") },
    {
      key: "sum",
      art: <KillerRuleArt rule="sum" className={art} />,
      text: t("sudoku.howTo.killerSum"),
    },
    {
      key: "unique",
      art: <KillerRuleArt rule="unique" className={art} />,
      text: t("sudoku.howTo.killerUnique"),
    },
  ];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent closeLabel={t("sudoku.howTo.close")} className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{t("sudoku.howTo.title")}</DialogTitle>
          <DialogDescription>{t("sudoku.howTo.intro")}</DialogDescription>
        </DialogHeader>
        <ol className="flex flex-col gap-2.5">
          {rules.map((rule) => (
            <li key={rule.key} className="flex items-center gap-3">
              {rule.art}
              <span className="text-sm leading-snug">{rule.text}</span>
            </li>
          ))}
        </ol>
        <p className="rounded-2xl bg-muted p-3 text-sm leading-snug text-muted-foreground">
          {t("sudoku.howTo.controls")}
        </p>
        <DialogFooter>
          <Button onClick={() => onOpenChange(false)}>{t("sudoku.howTo.ok")}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
