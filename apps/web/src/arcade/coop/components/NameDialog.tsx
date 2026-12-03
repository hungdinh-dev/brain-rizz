import { MAX_NAME_LENGTH } from "@brain-rizz/shared";
import { type FormEvent, useState } from "react";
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
import { Input } from "@/components/ui/input";

interface NameDialogProps {
  open: boolean;
  /** Tên gợi ý sẵn (hồ sơ trên máy). */
  initial: string;
  onSubmit(name: string): void;
  onCancel(): void;
}

/**
 * Hỏi tên nhanh trước khi tạo / vào phòng, khi hồ sơ Brain Rizz trên máy chưa có tên. Tên lưu vào
 * hồ sơ (nơi gọi) để lần sau không hỏi lại.
 */
export function NameDialog({ open, initial, onSubmit, onCancel }: NameDialogProps) {
  const { t } = useTranslation("arcade");
  const [name, setName] = useState(initial);
  const trimmed = name.trim();

  function submit(e: FormEvent) {
    e.preventDefault();
    if (trimmed) onSubmit(trimmed);
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onCancel()}>
      <DialogContent closeLabel={t("coop.close")}>
        <form onSubmit={submit} className="flex flex-col gap-4">
          <DialogHeader>
            <DialogTitle>{t("coop.name.title")}</DialogTitle>
            <DialogDescription>{t("coop.name.desc")}</DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="arcade-player-name" className="text-sm font-bold">
              {t("coop.name.label")}
            </label>
            <Input
              id="arcade-player-name"
              value={name}
              maxLength={MAX_NAME_LENGTH}
              autoComplete="nickname"
              onChange={(e) => setName(e.target.value)}
            />
          </div>
          <DialogFooter>
            <Button type="submit" disabled={!trimmed}>
              {t("coop.name.submit")}
            </Button>
            <Button type="button" variant="outline" data-sfx="back" onClick={onCancel}>
              {t("coop.name.cancel")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
