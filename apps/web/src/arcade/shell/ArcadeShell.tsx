import { ChevronRightIcon, HouseIcon, JoystickIcon } from "lucide-react";
import { type ReactNode, useEffect } from "react";
import { useTranslation } from "react-i18next";
import { ChalkDefs } from "@/components/brand";
import { LanguageToggle } from "@/components/common/LanguageToggle";
import { ThemeToggle } from "@/components/common/ThemeToggle";
import { buttonVariants } from "@/components/ui/button";
import { Toaster } from "@/components/ui/sonner";
import { MotionToggle } from "@/features/motion";
import { MusicBar, useMusicAutoplay } from "@/features/music";
import { SfxToggle, useSfxEffects } from "@/features/sfx";
import { useMediaQuery } from "@/hooks/use-media-query";
import { cn } from "@/lib/utils";

interface ArcadeShellProps {
  /** Tên trang (đã dịch) cho thẻ trình duyệt, tự nối " · Brain Rizz". */
  docTitle: string;
  /** Đang ở hub: chữ "Arcade" là vị trí hiện tại, không phải link. */
  atHub?: boolean;
  /**
   * Trang chơi vừa đúng một màn hình: khung chiếm đúng chiều cao nhìn thấy (`dvh`), lề gọn hơn và
   * rộng gần hết màn (trần 1680 px), nội dung (`children`) nhận phần cao còn lại (flex cột,
   * `min-h-0`) và tự chia chỗ bên trong. Nhạc nền nhỏ lại khi đang chơi. Màn quá thấp không đủ chỗ
   * thì mặt bảng vẫn cuộn được (phương án dự phòng).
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

/** Từ `sm`: thanh nhạc đủ chỗ cho cả nút bài kế; hẹp hơn chỉ còn nút bật/tắt nhạc. */
const WIDE_BAR_QUERY = "(min-width: 640px)";

/**
 * Khung chung các trang Arcade (CR-028): khung gỗ + mặt bảng phấn như Brain Rizz (App.tsx), thanh
 * trên có link về Brain Rizz `/` và hub `/arcade/` (link thường, tải trang thật), nhạc nền, âm
 * thanh hiệu ứng, nút hiệu ứng, ngôn ngữ, sáng/tối. Toaster đặt ở đây cho mọi trang.
 * Nhạc + âm thanh dùng chung hệ của Brain Rizz (CR-029): cùng khoá lưu lựa chọn, nhạc phát ở thao
 * tác đầu tiên, mọi nút bấm có tiếng (`data-sfx` để đổi tiếng / tắt tiếng một nút).
 */
export function ArcadeShell({
  docTitle,
  atHub = false,
  fill = false,
  bar = true,
  children,
}: ArcadeShellProps) {
  const { t } = useTranslation("arcade");
  const wideBar = useMediaQuery(WIDE_BAR_QUERY);

  // Nhạc nền: phát ở thao tác đầu tiên (nếu chưa tắt), dừng khi ẩn tab, nhỏ lại lúc đang phá án.
  useMusicAutoplay(fill);
  // Âm thanh hiệu ứng: tiếng bấm nút (uỷ quyền trên document) + mở khoá âm thanh ở thao tác đầu.
  useSfxEffects();

  useEffect(() => {
    document.title = `${docTitle} · Brain Rizz`;
  }, [docTitle]);

  return (
    <div
      className={cn(
        "relative h-full",
        fill ? "max-h-dvh p-1.5 pb-2.5 md:p-2 md:pb-3" : "p-1.5 pb-4 md:p-3 md:pb-7",
      )}
    >
      <div className="chalkboard relative flex h-full flex-col overflow-x-hidden overflow-y-auto rounded-xl bg-background text-foreground">
        <ChalkDefs />
        <div
          className={cn(
            "mx-auto flex w-full flex-1 flex-col",
            fill
              ? // Màn chơi: rộng gần hết màn (lề ngoài ~20 px), trần 1680 px cho màn rất rộng; lề
                // trong theo safe-area (tai thỏ / thanh home)
                cn(
                  "max-w-[105rem] min-h-0 gap-2 md:gap-3",
                  "pt-[max(10px,env(safe-area-inset-top))] pr-[max(12px,env(safe-area-inset-right))] pb-[max(10px,env(safe-area-inset-bottom))] pl-[max(12px,env(safe-area-inset-left))]",
                  "md:pt-[max(12px,env(safe-area-inset-top))] md:pr-[max(14px,env(safe-area-inset-right))] md:pb-[max(12px,env(safe-area-inset-bottom))] md:pl-[max(14px,env(safe-area-inset-left))]",
                )
              : "safe-area max-w-6xl gap-4 md:gap-6",
          )}
        >
          {/* Trang chơi (fill): luôn một hàng. Điện thoại hẹp chỉ còn nút về Arcade (hub có link về
              Brain Rizz), chữ trên nút chỉ hiện từ md (link vẫn có nhãn) */}
          {bar && (
            <header
              className={cn(
                "flex items-center justify-between gap-2",
                fill ? "shrink-0" : "flex-wrap",
              )}
            >
              <nav aria-label={t("shell.arcade")} className="flex min-w-0 items-center gap-1.5">
                <a
                  href="/"
                  className={cn(CRUMB, fill && "max-[439px]:hidden")}
                  aria-label={t("shell.brainRizzAria")}
                >
                  <HouseIcon aria-hidden className="size-5" />
                  <span className={cn("hidden", fill ? "md:inline" : "min-[380px]:inline")}>
                    {t("shell.brainRizz")}
                  </span>
                </a>
                <ChevronRightIcon
                  aria-hidden
                  className={cn("size-4 shrink-0 text-chalk-muted", fill && "max-[439px]:hidden")}
                />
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
                    <span className={cn(fill && "hidden md:inline")}>{t("shell.arcade")}</span>
                  </a>
                )}
              </nav>
              <div className="flex shrink-0 gap-2">
                <MusicBar compact={!wideBar} />
                <SfxToggle />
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
