import { isValidRoomCode, normalizeRoomCode, ROOM_CODE_LENGTH } from "@brain-rizz/shared";
import { LoaderCircleIcon, LogInIcon } from "lucide-react";
import { type FormEvent, useState } from "react";
import { useTranslation } from "react-i18next";
import { prepareArcadeRoom } from "@/arcade/coop/room-api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

interface JoinRoomFormProps {
  /** Đang vào phòng (khoá nút, vòng quay). */
  busy: boolean;
  onJoin(code: string): void;
  /**
   * Lỗi server khi vào bằng mã (vd. `coop.errors.not-found`). Có thì ô nhập `aria-invalid` + viền đỏ
   * và dòng lỗi dưới ô (`role="alert"`, nối bằng `aria-describedby`). Gõ lại mã thì ẩn tới lần lỗi sau.
   */
  error?: string | null;
  className?: string;
}

const INPUT_ID = "arcade-room-code";
const ERROR_ID = "arcade-room-code-error";

/**
 * Ô "Nhập mã phòng" + nút Vào phòng (mã 4 ký tự, tự viết hoa, bỏ ký tự lạ). Bấm vào ô / rê nút thì
 * chuẩn bị vào phòng sẵn (`prepareArcadeRoom`) trong lúc người chơi gõ mã.
 */
export function JoinRoomForm({ busy, onJoin, error = null, className }: JoinRoomFormProps) {
  const { t } = useTranslation("arcade");
  const [code, setCode] = useState("");
  const [touched, setTouched] = useState(false);
  // Lỗi server đang hiện; gõ lại mã thì ẩn. Lỗi mới (prop đổi) thì hiện lại.
  const [shownError, setShownError] = useState(error);
  const [lastError, setLastError] = useState(error);
  if (error !== lastError) {
    setLastError(error);
    setShownError(error);
  }
  const valid = isValidRoomCode(code);

  function submit(e: FormEvent) {
    e.preventDefault();
    setTouched(true);
    if (valid && !busy) onJoin(code);
  }

  const formatError = touched && !valid ? t("coop.join.invalid") : null;
  const message = formatError ?? shownError;
  return (
    <form onSubmit={submit} className={cn("flex flex-col gap-1.5", className)}>
      <label htmlFor={INPUT_ID} className="text-sm font-bold">
        {t("coop.join.label")}
      </label>
      <div className="flex gap-2">
        <Input
          id={INPUT_ID}
          value={code}
          inputMode="text"
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          maxLength={ROOM_CODE_LENGTH + 2}
          placeholder={t("coop.join.placeholder")}
          aria-invalid={message ? true : undefined}
          aria-describedby={message ? ERROR_ID : undefined}
          onFocus={prepareArcadeRoom}
          onChange={(e) => {
            setCode(normalizeRoomCode(e.target.value));
            setShownError(null);
          }}
          className={cn(
            "h-11 w-32 min-w-0 flex-1 font-display text-xl font-extrabold tracking-[0.2em] uppercase placeholder:font-sans placeholder:text-base placeholder:font-normal placeholder:tracking-normal placeholder:normal-case sm:flex-none",
            // Mã sai: viền đỏ giữ nguyên cả lúc đang gõ (vòng focus không che).
            "aria-invalid:focus-visible:border-destructive aria-invalid:focus-visible:ring-destructive/40",
          )}
        />
        <Button
          type="submit"
          className="min-h-11 px-4 text-base"
          disabled={busy}
          onPointerEnter={prepareArcadeRoom}
        >
          {busy ? (
            <LoaderCircleIcon aria-hidden className="motion-safe:animate-spin" />
          ) : (
            <LogInIcon aria-hidden />
          )}
          {t("coop.join.submit")}
        </Button>
      </div>
      {message && (
        <p
          id={ERROR_ID}
          role={formatError ? undefined : "alert"}
          className="text-xs leading-snug font-semibold text-destructive"
        >
          {message}
        </p>
      )}
    </form>
  );
}
