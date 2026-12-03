import { ChevronRightIcon, HouseIcon, JoystickIcon } from "lucide-react";
import { type ReactNode, useEffect } from "react";
import { useTranslation } from "react-i18next";
import { ChalkDefs } from "@/components/brand";
import { LanguageToggle } from "@/components/common/LanguageToggle";
import { ThemeToggle } from "@/components/common/ThemeToggle";
import { buttonVariants } from "@/components/ui/button";
import { Toaster } from "@/components/ui/sonner";
import { MotionToggle } from "@/features/motion";
import { cn } from "@/lib/utils";

interface ArcadeShellProps {
  /** Tên trang (đã dịch) cho thẻ trình duyệt, tự nối " · Brain Rizz". */
  docTitle: string;
  /** Đang ở hub: chữ "Arcade" là vị trí hiện tại, không phải link. */
  atHub?: boolean;
  /**
   * Trang chơi vừa đúng một màn hình: khung chiếm đúng chiều cao nhìn thấy (`dvh`), lề gọn hơn,
   * nội dung (`children`) nhận phần cao còn lại (flex cột, `min-h-0`) và tự chia chỗ bên trong.
   * Màn quá thấp không đủ chỗ thì mặt bảng vẫn cuộn được (phương án dự phòng).
   */
  fill?: boolean;
  /** Hiện thanh trên (về Brain Rizz / Arcade, cài đặt). Màn chơi ngang thấp tắt để dành chỗ. */
  bar?: boolean;
  children: ReactNode;
}

const CRUMB = cn(
  buttonVariants({ variant: "chalk", size: "sm" }),
  "h-11 rounded-full px-3.5 text-base",
);

/**
 * Khung chung các trang Arcade (CR-028): khung gỗ + mặt bảng phấn như Brain Rizz (App.tsx), thanh
 * trên có link về Brain Rizz `/` và hub `/arcade/` (link thường, tải trang thật), nút hiệu ứng,
 * ngôn ngữ, sáng/tối. Toaster đặt ở đây cho mọi trang.
 */
export function ArcadeShell({
  docTitle,
  atHub = false,
  fill = false,
  bar = true,
  children,
}: ArcadeShellProps) {
  const { t } = useTranslation("arcade");

  useEffect(() => {
    document.title = `${docTitle} · Brain Rizz`;
  }, [docTitle]);

  return (
    <div
      className={cn(
        "relative h-full",
        fill ? "max-h-dvh p-1.5 pb-2.5 md:p-3 md:pb-4" : "p-1.5 pb-4 md:p-3 md:pb-7",
      )}
    >
      <div className="chalkboard relative flex h-full flex-col overflow-x-hidden overflow-y-auto rounded-xl bg-background text-foreground">
        <ChalkDefs />
        <div
          className={cn(
            "mx-auto flex w-full max-w-6xl flex-1 flex-col",
            fill
              ? // Lề gọn trên điện thoại (vẫn tránh tai thỏ / thanh home), màn rộng theo safe-area
                "min-h-0 gap-2 pt-[max(10px,env(safe-area-inset-top))] pr-[max(12px,env(safe-area-inset-right))] pb-[max(10px,env(safe-area-inset-bottom))] pl-[max(12px,env(safe-area-inset-left))] md:safe-area md:gap-3"
              : "safe-area gap-4 md:gap-6",
          )}
        >
          {/* Trang chơi (fill): luôn một hàng, chữ "Arcade" ẩn trên điện thoại hẹp (link vẫn có nhãn) */}
          {bar && (
            <header
              className={cn(
                "flex items-center justify-between gap-2",
                fill ? "shrink-0" : "flex-wrap",
              )}
            >
              <nav aria-label={t("shell.arcade")} className="flex min-w-0 items-center gap-1.5">
                <a href="/" className={CRUMB} aria-label={t("shell.brainRizzAria")}>
                  <HouseIcon aria-hidden className="size-5" />
                  <span className="hidden min-[380px]:inline">{t("shell.brainRizz")}</span>
                </a>
                <ChevronRightIcon aria-hidden className="size-4 shrink-0 text-chalk-muted" />
                {atHub ? (
                  <span
                    aria-current="page"
                    className="flex items-center gap-1.5 px-1 font-display text-lg font-extrabold text-chalk"
                  >
                    <JoystickIcon aria-hidden className="size-5" />
                    {t("shell.arcade")}
                  </span>
                ) : (
                  <a href="/arcade/" className={CRUMB} aria-label={t("shell.arcadeAria")}>
                    <JoystickIcon aria-hidden className="size-5" />
                    <span className={cn(fill && "hidden min-[400px]:inline")}>
                      {t("shell.arcade")}
                    </span>
                  </a>
                )}
              </nav>
              <div className="flex shrink-0 gap-2">
                <MotionToggle />
                <LanguageToggle />
                <ThemeToggle />
              </div>
            </header>
          )}
          {children}
        </div>
      </div>
      <Toaster position="bottom-center" />
    </div>
  );
}
