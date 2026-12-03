import type { ArcadePlayerView } from "@brain-rizz/arcade";
import { CheckIcon, CopyIcon, LogOutIcon, Share2Icon } from "lucide-react";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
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
import { RoomPlayers } from "./RoomPlayers";

/** Thời gian nút hiện "Đã chép" (ms). */
const COPIED_MS = 1600;

interface RoomDialogProps {
  open: boolean;
  onOpenChange(open: boolean): void;
  code: string;
  /** Link mời đầy đủ (`/arcade/<game>/?room=MÃ`). */
  link: string;
  players: Readonly<Record<string, ArcadePlayerView>>;
  selfId: string | null;
  hostId: string;
  maxPlayers: number;
  /** Nút riêng của game, đặt trên nút Rời phòng (vd. "Đổi vụ" cho chủ phòng). */
  actions?: ReactNode;
  onLeave(): void;
}

/**
 * Khung phòng chơi chung (dùng chung mọi game Arcade): mã phòng chữ to, link mời (chép / gửi; trình
 * duyệt chặn clipboard thì chọn sẵn chữ để tự chép), người trong phòng, nút riêng của game, Rời phòng.
 */
export function RoomDialog({
  open,
  onOpenChange,
  code,
  link,
  players,
  selfId,
  hostId,
  maxPlayers,
  actions,
  onLeave,
}: RoomDialogProps) {
  const { t } = useTranslation("arcade");
  const linkRef = useRef<HTMLInputElement>(null);
  const [copied, setCopied] = useState(false);
  const canShare = typeof navigator !== "undefined" && typeof navigator.share === "function";

  useEffect(() => {
    if (!copied) return;
    const id = window.setTimeout(() => setCopied(false), COPIED_MS);
    return () => window.clearTimeout(id);
  }, [copied]);

  function selectLink() {
    const input = linkRef.current;
    if (!input) return;
    input.focus();
    input.select();
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      toast.success(t("coop.copied"));
    } catch {
      // http, iframe, quyền bị chặn… → chọn sẵn link để người chơi tự chép.
      selectLink();
      toast(t("coop.copyFailed"));
    }
  }

  async function share() {
    try {
      await navigator.share({
        title: "Brain Rizz",
        text: t("coop.shareText", { code }),
        url: link,
      });
    } catch {
      /* người chơi huỷ chia sẻ */
    }
  }

  const count = Object.keys(players).length;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent closeLabel={t("coop.close")} className="gap-3.5">
        <DialogHeader>
          <DialogTitle>{t("coop.room")}</DialogTitle>
          <DialogDescription>{t("coop.cursorsHint")}</DialogDescription>
        </DialogHeader>

        {/* Mã phòng chữ to (đọc qua điện thoại cho bạn ngồi cạnh) */}
        <div className="flex flex-col items-center gap-1 rounded-2xl border-[3px] border-dashed border-sticker/60 bg-muted/50 px-3 py-2.5">
          <span className="text-xs font-bold tracking-[2px] text-muted-foreground uppercase">
            {t("coop.code")}
          </span>
          <span className="font-display text-5xl leading-none font-extrabold tracking-[0.25em] tabular-nums select-all">
            {code}
          </span>
        </div>

        <div className="flex flex-col gap-1.5">
          <label htmlFor="arcade-invite-link" className="text-sm font-bold">
            {t("coop.inviteLink")}
          </label>
          <div className="flex gap-2">
            <Input
              id="arcade-invite-link"
              ref={linkRef}
              readOnly
              value={link}
              onFocus={(e) => e.currentTarget.select()}
              className="h-11 min-w-0 flex-1 px-3 text-sm"
            />
            <Button
              variant="outline"
              className="min-h-11 px-3 text-base"
              onClick={() => void copy()}
            >
              {copied ? <CheckIcon aria-hidden /> : <CopyIcon aria-hidden />}
              {t("coop.copyLink")}
            </Button>
          </div>
          {canShare && (
            <Button variant="secondary" className="min-h-11 text-base" onClick={() => void share()}>
              <Share2Icon aria-hidden />
              {t("coop.share")}
            </Button>
          )}
        </div>

        <section aria-labelledby="arcade-room-players" className="flex flex-col gap-2">
          <h3 id="arcade-room-players" className="text-sm font-bold">
            {t("coop.players", { count, max: maxPlayers })}
          </h3>
          <RoomPlayers players={players} selfId={selfId} hostId={hostId} />
        </section>

        <DialogFooter>
          {actions}
          <Button variant="outline" className="text-base" data-sfx="back" onClick={onLeave}>
            <LogOutIcon aria-hidden />
            {t("coop.leave")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
