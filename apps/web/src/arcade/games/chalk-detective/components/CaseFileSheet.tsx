import type { CaseDef, PieceId, Placement } from "@brain-rizz/arcade";
import { MapIcon } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { caseTitle } from "../detective-text";
import { CaseIntro } from "./CaseIntro";
import { ClueList } from "./ClueList";

interface CaseFileSheetProps {
  def: CaseDef;
  /** Số thứ tự vụ (từ 1). */
  number: number;
  placement: Placement;
  selected: PieceId | null;
  open: boolean;
  onOpenChange(open: boolean): void;
  /** Trả tiêu điểm khi đóng (mặc định Radix trả về phần tử trước đó, hồ sơ tự mở thì là `body`). */
  onCloseAutoFocus?: (e: Event) => void;
}

/**
 * Hồ sơ vụ án trên màn hẹp (dưới `lg`): ngăn kéo từ dưới lên gồm lời dẫn + dữ kiện + toàn bộ manh
 * mối, cuộn bên trong. Tự mở khi vào vụ chưa có tiến độ; mở lại bằng nút Hồ sơ ở thanh công cụ.
 */
export function CaseFileSheet({
  def,
  number,
  placement,
  selected,
  open,
  onOpenChange,
  onCloseAutoFocus,
}: CaseFileSheetProps) {
  const { t } = useTranslation("arcade");
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="bottom"
        closeLabel={t("detective.caseFile.close")}
        onCloseAutoFocus={onCloseAutoFocus}
        className="max-h-[88dvh] gap-2 sm:mx-auto sm:max-w-xl"
      >
        <SheetHeader className="pr-16">
          <SheetTitle>{caseTitle(t, def.id)}</SheetTitle>
          <SheetDescription>{t("detective.caseFile.desc", { n: number })}</SheetDescription>
        </SheetHeader>
        <div className="relative flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-4 pt-1 pb-2">
          <CaseIntro def={def} />
          <ClueList def={def} placement={placement} selected={selected} />
        </div>
        <SheetFooter>
          <SheetClose asChild>
            <Button>
              <MapIcon />
              {t("detective.caseFile.back")}
            </Button>
          </SheetClose>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
