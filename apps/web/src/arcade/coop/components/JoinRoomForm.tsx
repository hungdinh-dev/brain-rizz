import { isValidRoomCode, normalizeRoomCode, ROOM_CODE_LENGTH } from "@brain-rizz/shared";
import { LoaderCircleIcon, LogInIcon } from "lucide-react";
import { type FormEvent, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

interface JoinRoomFormProps {
  /** Đang vào phòng (khoá nút, vòng quay). */
  busy: boolean;
  onJoin(code: string): void;
  className?: string;
}

/** Ô "Nhập mã phòng" + nút Vào phòng (mã 4 ký tự, tự viết hoa, bỏ ký tự lạ). */
export function JoinRoomForm({ busy, onJoin, className }: JoinRoomFormProps) {
  const { t } = useTranslation("arcade");
  const [code, setCode] = useState("");
  const [touched, setTouched] = useState(false);
  const valid = isValidRoomCode(code);

  function submit(e: FormEvent) {
    e.preventDefault();
    setTouched(true);
    if (valid && !busy) onJoin(code);
  }

  const invalid = touched && !valid;
  return (
    <form onSubmit={submit} className={cn("flex flex-col gap-1.5", className)}>
      <label htmlFor="arcade-room-code" className="text-sm font-bold">
        {t("coop.join.label")}
      </label>
      <div className="flex gap-2">
        <Input
          id="arcade-room-code"
          value={code}
          inputMode="text"
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          maxLength={ROOM_CODE_LENGTH + 2}
          placeholder={t("coop.join.placeholder")}
          aria-invalid={invalid || undefined}
          aria-describedby={invalid ? "arcade-room-code-error" : undefined}
          onChange={(e) => setCode(normalizeRoomCode(e.target.value))}
          className="h-11 w-32 min-w-0 flex-1 font-display text-xl font-extrabold tracking-[0.2em] uppercase placeholder:font-sans placeholder:text-base placeholder:font-normal placeholder:tracking-normal placeholder:normal-case sm:flex-none"
        />
        <Button type="submit" className="min-h-11 px-4 text-base" disabled={busy}>
          {busy ? (
            <LoaderCircleIcon aria-hidden className="motion-safe:animate-spin" />
          ) : (
            <LogInIcon aria-hidden />
          )}
          {t("coop.join.submit")}
        </Button>
      </div>
      {invalid && (
        <p id="arcade-room-code-error" className="text-xs font-semibold text-destructive">
          {t("coop.join.invalid")}
        </p>
      )}
    </form>
  );
}
