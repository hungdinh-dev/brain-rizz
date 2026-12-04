import { ShuffleIcon } from "lucide-react";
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
import { type JigsawRule, JigsawRuleArt } from "../art";

/**
 * Hộp thoại "Cách chơi" Ghép Tranh: 4 luật (kéo, hít, gộp nhóm, xoay ở Chuyên gia), mỗi luật một hình
 * 72 px, kèm mẹo công cụ / phím. Điện thoại đang chơi: thêm nút Rải lại (thao tác hiếm, mất tiến độ,
 * nên không đặt ở hàng công cụ — ui-ux 6.15).
 */
export function HowToDialog({
  open,
  onOpenChange,
  onReset,
}: {
  open: boolean;
  onOpenChange(open: boolean): void;
  /** Có khi đang chơi trên điện thoại: nút Rải lại (trang hỏi xác nhận). */
  onReset?: () => void;
}) {
  const { t } = useTranslation("arcade");
  const rules: { rule: JigsawRule; text: string; expert?: boolean }[] = [
    { rule: "drag", text: t("jigsaw.howTo.drag") },
    { rule: "snap", text: t("jigsaw.howTo.snap") },
    { rule: "group", text: t("jigsaw.howTo.group") },
    { rule: "rotate", text: t("jigsaw.howTo.rotate"), expert: true },
  ];
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent closeLabel={t("jigsaw.howTo.close")} className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{t("jigsaw.howTo.title")}</DialogTitle>
          <DialogDescription>{t("jigsaw.howTo.intro")}</DialogDescription>
        </DialogHeader>
        <ol className="flex flex-col gap-2.5">
          {rules.map((r) => (
            <li key={r.rule} className="flex items-center gap-3">
              <JigsawRuleArt rule={r.rule} className="size-18 shrink-0" />
              <span className="flex flex-col gap-1 text-sm leading-snug">
                {r.expert && (
                  <span className="w-fit rounded-full border-2 border-sticker bg-pink px-2 text-[11px] leading-4 font-extrabold text-ink">
                    {t("jigsaw.howTo.expert")}
                  </span>
                )}
                {r.text}
              </span>
            </li>
          ))}
        </ol>
        <p className="rounded-2xl bg-muted p-3 text-sm leading-snug text-muted-foreground">
          {t("jigsaw.howTo.tips")}
        </p>
        {onReset && (
          <div className="flex items-center gap-3 rounded-2xl border-2 border-dashed border-border p-3">
            <span className="flex-1 text-sm leading-snug">{t("jigsaw.howTo.resetHint")}</span>
            <Button
              variant="outline"
              size="sm"
              className="h-11 shrink-0 px-3.5 text-base"
              onClick={() => {
                onOpenChange(false);
                onReset();
              }}
            >
              <ShuffleIcon aria-hidden />
              {t("jigsaw.tools.reset")}
            </Button>
          </div>
        )}
        <DialogFooter>
          <Button onClick={() => onOpenChange(false)}>{t("jigsaw.howTo.ok")}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
