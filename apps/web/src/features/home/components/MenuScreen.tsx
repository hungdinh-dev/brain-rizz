import {
  type CharacterId,
  GAME_IDS,
  isValidRoomCode,
  MAX_PLAYERS,
  normalizeRoomCode,
  PLANNED_GAME_COUNT,
  type RoomBotsOption,
} from "@brain-rizz/shared";
import {
  BotIcon,
  BrainIcon,
  CalendarDaysIcon,
  ChevronRightIcon,
  CircleHelpIcon,
  DoorOpenIcon,
  GhostIcon,
  GlobeIcon,
  HousePlusIcon,
  JoystickIcon,
  LayoutGridIcon,
  PencilIcon,
  TargetIcon,
  TrophyIcon,
  UserRoundIcon,
} from "lucide-react";
import { type FormEvent, useEffect, useState, useSyncExternalStore } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { BrainMascot, Logo } from "@/components/brand";
import { LanguageToggle } from "@/components/common/LanguageToggle";
import { PlayerAvatar } from "@/components/common/PlayerAvatar";
import { ThemeToggle } from "@/components/common/ThemeToggle";
import { Button } from "@/components/ui/button";
import { MotionToggle } from "@/features/motion";
import { MusicBar } from "@/features/music";
import { SfxToggle } from "@/features/sfx";
import { useData } from "@/hooks/use-data";
import { useNumberFormat } from "@/hooks/use-number-format";
import { enabledGames } from "@/lib/enabled-games";
import { hasStoredSession } from "@/lib/supabase";
import { cn } from "@/lib/utils";
import { fetchBrainHistory } from "@/net/data-api";
import { useAuth } from "@/stores/auth.store";
import { useWallet } from "@/stores/wallet.store";
import type { Profile } from "../profile";
import { BotDialog } from "./BotDialog";
import { GachaMenuCard, MenuChalkChip } from "./GachaMenuCard";
import { MenuCard } from "./MenuCard";

const SKILL_DOTS = ["bg-identify", "bg-memorize", "bg-analyze", "bg-compute", "bg-visualize"];

interface MenuScreenProps {
  profile: Profile;
  /**
   * Mã trên đường dẫn `/r/<mã>` (rỗng nếu không có). Đổi khi màn vẫn mở (Back/Forward về link mời)
   * thì điền lại ô mã; đường dẫn không có mã thì giữ nguyên chữ đang gõ.
   */
  inviteCode: string;
  busy: boolean;
  onEditProfile(): void;
  onCreate(): void;
  onJoin(code: string): void;
  onPractice(): void;
  onBrainTest(): void;
  onLeaderboard(): void;
  onAccount(): void;
  /** "Chơi với máy" (CR-016): tạo phòng kèm bot rồi vào phòng chờ; ném lỗi = chưa tạo được. */
  onPlayBots(bots: RoomBotsOption, signal: AbortSignal): Promise<void>;
}

/** Menu chính: tạo/vào phòng, các chế độ chơi, thử thách hằng ngày. */
export function MenuScreen({
  profile,
  inviteCode,
  busy,
  onEditProfile,
  onCreate,
  onJoin,
  onPractice,
  onBrainTest,
  onLeaderboard,
  onAccount,
  onPlayBots,
}: MenuScreenProps) {
  const { t } = useTranslation();
  const fmt = useNumberFormat();
  const authStatus = useAuth((s) => s.status);
  // "Cao nhất 742" trên thẻ Kiểm tra não: chỉ hỏi khi máy đã có phiên (không tạo phiên mới).
  // Tải nền: không bật thanh tải trên đầu lúc mở app.
  const history = useData(() => fetchBrainHistory(50), [authStatus], hasStoredSession(), {
    background: true,
  });
  // Ví phấn (chip số dư, quà mỗi ngày): chưa có phiên thì không gọi mạng, không tải supabase-js.
  useEffect(() => {
    if (authStatus !== "unknown") void useWallet.getState().load();
  }, [authStatus]);
  // Số game Luyện tập: trừ game quản trị viên đang tắt (CR-019). Loader dùng `fetch` (không kéo
  // supabase-js); chưa tải xong / lỗi thì đủ danh mục.
  useEffect(() => {
    void enabledGames.refresh();
  }, []);
  const practiceCount = useSyncExternalStore(enabledGames.subscribe, enabledGames.get).length;
  const brainBest =
    history.status === "ok" && history.data.length > 0
      ? Math.max(...history.data.map((r) => r.brainScore))
      : null;
  const accountStatus =
    authStatus === "not-configured"
      ? t("home.menu.accountOffline")
      : authStatus === "google"
        ? t("home.menu.accountLinked")
        : t("home.menu.accountGuest");
  const [code, setCode] = useState(inviteCode);
  // Mã trên đường dẫn đổi lúc menu vẫn mở → điền lại ngay trong lần render này (không chờ effect).
  const [shownInvite, setShownInvite] = useState(inviteCode);
  if (inviteCode !== shownInvite) {
    setShownInvite(inviteCode);
    if (inviteCode) setCode(inviteCode);
  }
  const soon = () => toast(t("home.menu.soonToast"));
  const [botsOpen, setBotsOpen] = useState(false);

  function submitJoin(e: FormEvent) {
    e.preventDefault();
    if (isValidRoomCode(code)) onJoin(code);
  }

  return (
    <main className="flex flex-1 flex-col gap-4 md:gap-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <Logo size="sm" className="hidden md:flex" />
        {/* Trên điện thoại logo ẩn đi; vẫn giữ một h1 cho trình đọc màn hình */}
        <h1 className="sr-only md:hidden">Brain Rizz</h1>
        <div className="flex min-w-0 items-center gap-2">
          <button
            type="button"
            onClick={onEditProfile}
            className="flex min-w-0 items-center gap-2 rounded-full border-[3px] border-sticker bg-card py-1 pr-4 pl-1 text-left text-card-foreground shadow-sticker-sm transition-transform hover:-translate-y-0.5 active:translate-y-1 active:shadow-none"
          >
            {/* Avatar 44 px: đeo phụ kiện như trong phòng, ẩn món chỗ mặt cho khỏi rối (ui-ux 6.12) */}
            <PlayerAvatar
              avatar={profile.avatar}
              colorIndex={profile.colorIndex}
              accessories={profile.accessories}
              hideFaceAccessory
            />
            <span className="flex min-w-0 flex-col leading-tight">
              <span className="truncate font-display text-lg font-extrabold">
                {profile.name || t(`characters.${profile.avatar}.name`)}
              </span>
              <span className="flex items-center gap-1 text-xs font-semibold text-muted-foreground">
                <PencilIcon aria-hidden className="size-3" />
                {t("home.menu.editProfile")}
              </span>
            </span>
          </button>
          {/* Số dư phấn (CR-023) → Máy quay; chưa có ví / chưa kết nối thì ẩn */}
          <MenuChalkChip />
        </div>
        {/* Điện thoại: hàng nút lên dòng riêng phía trên (như các màn khác), nhường chỗ cho nút hồ sơ;
            màn hẹp (320 px) không đủ chỗ thì nút xuống dòng, căn phải — không thu nhỏ nút */}
        <div className="order-first flex w-full shrink-0 flex-wrap justify-end gap-2 md:order-none md:w-auto">
          <Button
            variant="chalk"
            size="icon-chalk"
            aria-label={t("home.menu.howTo")}
            title={t("home.menu.howTo")}
            onClick={() => toast(t("home.menu.howToToast"))}
          >
            <CircleHelpIcon />
          </Button>
          <MusicBar />
          <SfxToggle />
          <MotionToggle />
          <LanguageToggle />
          <ThemeToggle />
        </div>
      </header>

      {/* Lời chào + linh vật: chỉ trên điện thoại (desktop đặt linh vật ở cột phải) */}
      <div className="flex items-center justify-between md:hidden">
        <h2 className="font-display text-3xl leading-none font-extrabold text-chalk">
          {t("home.menu.hello")}
        </h2>
        <BrainMascot size={72} className="char-idle" />
      </div>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_380px] lg:gap-7">
        <div className="grid grid-cols-2 gap-3.5 md:gap-5">
          <MenuCard
            tone="mint"
            tilt="left"
            icon={HousePlusIcon}
            title={t("home.menu.createTitle")}
            description={t("home.menu.createDesc")}
            onClick={onCreate}
            sfx="confirm"
          >
            <span className="hidden flex-wrap gap-1.5 md:flex">
              <Chip>{t("home.menu.players", { max: MAX_PLAYERS })}</Chip>
              <Chip>{t("home.menu.sameWifi")}</Chip>
            </span>
          </MenuCard>

          <MenuCard
            tone="sky"
            tilt="right"
            icon={DoorOpenIcon}
            title={t("home.menu.joinTitle")}
            description={t("home.menu.joinDesc")}
          >
            <form onSubmit={submitJoin} className="flex w-full flex-col gap-2 sm:flex-row">
              <input
                value={code}
                onChange={(e) => setCode(normalizeRoomCode(e.target.value))}
                placeholder={t("home.menu.codePlaceholder")}
                aria-label={t("lobby.roomCode")}
                maxLength={4}
                autoComplete="off"
                autoCapitalize="characters"
                className="h-12 w-full min-w-0 rounded-2xl border-[3px] border-ink bg-paper pl-[0.4em] text-center font-display text-2xl font-extrabold tracking-[0.4em] text-ink uppercase outline-none placeholder:text-ink/35 focus-visible:ring-4 focus-visible:ring-ring md:h-14 md:text-3xl"
              />
              <button
                type="submit"
                data-sfx="confirm"
                disabled={busy || !isValidRoomCode(code)}
                className="h-12 shrink-0 cursor-pointer rounded-2xl border-[3px] border-ink bg-ink px-5 font-display text-xl font-extrabold text-sun shadow-[0_4px_0_var(--color-ink)] transition-transform active:translate-y-1 active:shadow-none disabled:cursor-not-allowed disabled:opacity-50 md:h-14 md:text-2xl"
              >
                {t("home.menu.join")}
              </button>
            </form>
          </MenuCard>

          <MenuCard
            tone="sun"
            tilt="right"
            icon={TargetIcon}
            title={t("home.menu.practiceTitle")}
            description={t("home.menu.practiceDesc")}
            onClick={onPractice}
          >
            <span className="hidden items-center gap-1.5 md:flex">
              {SKILL_DOTS.map((dot) => (
                <span
                  key={dot}
                  aria-hidden
                  className={`size-5 rounded-full border-[3px] border-ink ${dot}`}
                />
              ))}
              <span className="ml-1 text-[13px] font-bold">
                {t("home.menu.practiceMeta", { count: practiceCount })}
              </span>
            </span>
          </MenuCard>

          <MenuCard
            tone="pink"
            tilt="left"
            icon={BrainIcon}
            title={t("home.menu.brainTitle")}
            description={t("home.menu.brainDesc")}
            onClick={onBrainTest}
            sfx="confirm"
          >
            <Chip>
              {brainBest !== null
                ? t("home.menu.brainBest", { score: fmt(brainBest) })
                : t("home.menu.brainNone")}
            </Chip>
          </MenuCard>
        </div>

        {/* Thẻ "Chơi với máy" đứng đầu cột phải; điện thoại ngay dưới lưới 4 thẻ. */}
        <aside className="flex flex-col gap-3.5 lg:gap-3">
          <PlayBotsCard onClick={() => setBotsOpen(true)} />
          <BotDialog
            open={botsOpen}
            onOpenChange={setBotsOpen}
            me={{ avatar: profile.avatar, colorIndex: profile.colorIndex }}
            onStart={onPlayBots}
          />
          <GachaMenuCard profile={profile} />
          <button
            type="button"
            onClick={soon}
            className="relative flex cursor-pointer flex-col gap-2 rounded-3xl border-[3.5px] border-ink bg-grape p-4 text-left text-ink shadow-[0_6px_0_var(--color-ink)] transition-[translate,box-shadow] hover:-translate-y-1 active:translate-y-1 active:shadow-none"
          >
            <span className="flex items-center gap-2.5">
              <span className="grid size-11 shrink-0 place-items-center rounded-xl border-[3px] border-ink bg-paper">
                <CalendarDaysIcon aria-hidden className="size-6" strokeWidth={2.3} />
              </span>
              <span className="flex-1 font-display text-2xl leading-none font-extrabold">
                {t("home.menu.dailyTitle")}
              </span>
              <span className="rotate-6 rounded-lg border-[2.5px] border-ink bg-paper px-2 font-display text-xs font-extrabold">
                {t("home.menu.soon")}
              </span>
            </span>
            <span className="text-sm text-ink/80">{t("home.menu.dailyDesc")}</span>
            <span className="grid grid-cols-3 gap-2">
              {[0, 1, 2].map((i) => (
                <span
                  key={i}
                  aria-hidden
                  className="grid h-14 place-items-center rounded-xl border-[3px] border-dashed border-ink bg-paper/50 font-display text-2xl font-extrabold lg:h-9 lg:text-xl"
                >
                  ?
                </span>
              ))}
            </span>
          </button>

          <MenuRow
            icon={TrophyIcon}
            tone="bg-sun"
            title={t("home.menu.leaderboard")}
            description={t("home.menu.leaderboardDesc")}
            onClick={onLeaderboard}
          />
          <MenuRow
            icon={UserRoundIcon}
            tone="bg-mint"
            title={t("home.menu.account")}
            description={accountStatus}
            onClick={onAccount}
          />
          <MenuRow
            icon={LayoutGridIcon}
            tone="bg-sky"
            title={t("home.menu.collection")}
            description={t("home.menu.collectionDesc", {
              count: GAME_IDS.length,
              total: PLANNED_GAME_COUNT,
            })}
            onClick={soon}
          />
          {/* Khu Arcade (CR-028) là trang riêng: link thường, tải trang thật (không qua nav.store) */}
          <MenuRow
            icon={JoystickIcon}
            tone="bg-grape"
            title={t("home.menu.arcadeTitle")}
            description={t("home.menu.arcadeDesc")}
            href="/arcade/"
          />
          <div className="grid grid-cols-2 gap-2.5">
            <SoonTile icon={GlobeIcon} title={t("home.menu.matchTitle")} onClick={soon} />
            <SoonTile icon={GhostIcon} title={t("home.menu.ghostTitle")} onClick={soon} />
          </div>
        </aside>
      </div>
    </main>
  );
}

/** Ba mặt bot chồng nhau trên thẻ "Chơi với máy" (trang trí). */
const BOT_FACES: { avatar: CharacterId; colorIndex: number }[] = [
  { avatar: "bo", colorIndex: 1 },
  { avatar: "mochi", colorIndex: 2 },
  { avatar: "bap", colorIndex: 4 },
];

/** Thẻ "Chơi với máy" (S17, CR-016): mở hộp thoại chọn số bot và mức. */
function PlayBotsCard({ onClick }: { onClick(): void }) {
  const { t } = useTranslation();
  return (
    <button
      type="button"
      aria-haspopup="dialog"
      onClick={onClick}
      className="flex h-18 shrink-0 cursor-pointer items-center gap-3 rounded-[22px] border-[3.5px] border-sticker bg-bot pr-3 pl-3 text-left text-bot-foreground shadow-sticker transition-[translate,box-shadow] hover:-translate-y-1 active:translate-y-1 active:shadow-none lg:h-20 lg:border-4 lg:pr-3.5"
    >
      <span className="grid size-11 shrink-0 -rotate-4 place-items-center rounded-2xl border-[3px] border-ink bg-paper text-ink lg:size-13.5">
        <BotIcon aria-hidden className="size-6 lg:size-7" strokeWidth={2.3} />
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.75 leading-[1.15]">
        <span className="font-display text-[22px] leading-none font-extrabold lg:text-2xl">
          {t("bots.menuTitle")}
        </span>
        <span className="text-[13px] font-semibold">{t("bots.menuDesc")}</span>
      </span>
      <span aria-hidden className="hidden shrink-0 min-[360px]:flex">
        {BOT_FACES.map((f, i) => (
          <PlayerAvatar
            key={f.avatar}
            avatar={f.avatar}
            colorIndex={f.colorIndex}
            size="sm"
            className={cn("size-7.5 border-[2.5px] border-ink", i > 0 && "-ml-2.5")}
          />
        ))}
      </span>
      <ChevronRightIcon aria-hidden className="size-5 shrink-0" strokeWidth={2.6} />
    </button>
  );
}

function Chip({ children }: { children: string }) {
  return (
    <span className="rounded-full bg-ink/12 px-2.5 py-1 text-[13px] font-bold">{children}</span>
  );
}

function MenuRow({
  icon: Icon,
  tone,
  title,
  description,
  onClick,
  href,
}: {
  icon: typeof TrophyIcon;
  tone: string;
  title: string;
  description: string;
  /** Có `href` → link sang trang khác (vd. /arcade/), không thì là nút. */
  onClick?(): void;
  href?: string;
}) {
  const Tag = href ? "a" : "button";
  return (
    <Tag
      {...(href ? { href } : { type: "button" as const, onClick })}
      className="flex min-h-16 cursor-pointer items-center gap-3 rounded-2xl border-[3px] border-sticker bg-card px-3.5 text-left text-card-foreground shadow-sticker-sm transition-[translate,box-shadow] hover:-translate-y-0.5 active:translate-y-1 active:shadow-none lg:min-h-15"
    >
      <span
        className={`grid size-10 shrink-0 place-items-center rounded-xl border-[3px] border-ink text-ink ${tone}`}
      >
        <Icon aria-hidden className="size-5" strokeWidth={2.3} />
      </span>
      <span className="flex min-w-0 flex-1 flex-col leading-tight">
        <span className="font-display text-lg font-extrabold">{title}</span>
        <span className="truncate text-[13px] text-muted-foreground">{description}</span>
      </span>
      <ChevronRightIcon aria-hidden className="size-5 shrink-0" strokeWidth={2.6} />
    </Tag>
  );
}

/** Ô nhỏ viền nét đứt cho tính năng chưa có (Tìm trận, Đấu bóng ma) — bấm hiện toast "Sắp có". */
function SoonTile({
  icon: Icon,
  title,
  onClick,
}: {
  icon: typeof TrophyIcon;
  title: string;
  onClick(): void;
}) {
  const { t } = useTranslation();
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex min-h-14 cursor-pointer items-center gap-2 rounded-2xl border-[2.5px] border-dashed border-chalk/70 px-3 text-left text-chalk transition-colors hover:border-chalk"
    >
      <Icon aria-hidden className="size-5 shrink-0" strokeWidth={2.3} />
      <span className="flex min-w-0 flex-col leading-tight">
        <span className="truncate font-display text-base font-extrabold">{title}</span>
        <span className="text-xs text-chalk-muted">{t("home.menu.soon")}</span>
      </span>
    </button>
  );
}
