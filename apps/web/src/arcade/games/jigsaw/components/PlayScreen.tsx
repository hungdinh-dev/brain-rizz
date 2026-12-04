import {
  type JigsawDifficulty,
  type JigsawPicture,
  type JigsawState,
  jigsawPlacedCount,
} from "@brain-rizz/arcade";
import { ArrowLeftIcon, CircleHelpIcon } from "lucide-react";
import {
  type ReactNode,
  type Ref,
  useCallback,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useReducedMotion } from "@/features/motion";
import { DESKTOP_QUERY, TOUCH_QUERY, useMediaQuery } from "@/hooks/use-media-query";
import { cn } from "@/lib/utils";
import type { HoldTrack } from "../peer-holds";
import { jigsawSfx } from "../sound";
import { pieceCount } from "../storage";
import type {
  TableAnnounce,
  TableEvents,
  TableOptions,
  TablePeer,
  TableView,
  TableViewInfo,
} from "../table-view";
import { useJigsawArt } from "../use-jigsaw-art";
import { useLevelText } from "../use-level-text";
import { usePictureUrl } from "../use-picture-url";
import { DESKTOP_TOOLBAR_BAND, NO_OFFSCREEN } from "../viewport";
import { EdgeChips, HintBand, ProgressPill, ReferenceCard, ZoomColumn } from "./Hud";
import { LoadErrorCard } from "./Panels";
import { Table } from "./Table";
import { DesktopToolbar, PhoneToolbar, type ToolActions, type ToolState } from "./Toolbar";

/** Thao tác trên bàn mà màn chơi (một mình / chơi chung) xử lý. */
export interface PlayTableEvents {
  drop(group: number, x: number, y: number, rot: number | undefined): void;
  rotate(group: number, turns: number): void;
  /** Nhấc nhóm / đổi điểm nắm (chơi chung gửi `focus`). */
  lift?(
    group: number,
    grip: { x: number; y: number },
    rot: number | undefined,
    touch: boolean,
  ): void;
  release?(): void;
}

interface PlayScreenProps {
  picture: JigsawPicture;
  difficulty: JigsawDifficulty;
  seed: number;
  /** State để vẽ (chơi chung: state phòng + lần thả mình vừa gửi). */
  game: JigsawState;
  coop: boolean;
  /** Được nhấc / xoay mảnh (tắt khi đang nối phòng, lỗi, đã xong). */
  interactive: boolean;
  ghost: boolean;
  onGhost(on: boolean): void;
  /** Hiện dải gợi ý lần đầu. */
  hint: boolean;
  onHintDone(): void;
  clock: ReactNode;
  /** Nút phụ trên hàng đầu (Chơi cùng bạn / chip phòng / đang nối). */
  headerExtra?: ReactNode;
  onBack(): void;
  onHowTo(): void;
  /** Bấm Rải lại (trang hỏi xác nhận). `undefined` = không có nút. */
  onReset?: () => void;
  events: PlayTableEvents;
  holds?: readonly HoldTrack[];
  peers?: ReadonlyMap<string, TablePeer>;
  /** Tên người cầm (sessionId → tên) cho câu "Lan đang cầm nhóm này". */
  peerName?: (id: string) => string;
  /** Dải đang nối / nối lại ở đầu bàn. */
  banner?: ReactNode;
  /** Thẻ lỗi vào phòng (thay hàng công cụ). */
  error?: ReactNode;
  /** Màn thắng (thay bàn). */
  win?: ReactNode;
  /** Máy tính, chơi chung: danh sách người trong phòng trên trái bàn. */
  players?: ReactNode;
  /** Câu đọc màn hình từ màn chơi (đã ghép, dính, thắng…). */
  live: string;
  playRef?: Ref<HTMLDivElement>;
  onView?(view: TableView | null): void;
}

/**
 * Khung màn chơi Ghép Tranh (ui-ux 6.15), dùng chung cho chơi một mình và chơi chung: hàng đầu 44 px
 * (←, cỡ cắt + tên tranh, viên đếm + đồng hồ trên máy tính, nút phụ, Cách chơi) → bàn chiếm hết phần
 * còn lại (lớp nổi: viên đếm, đồng hồ, cột phóng, chip mép, tranh mẫu, gợi ý) → hàng công cụ điện
 * thoại / thanh nổi máy tính. Thắng: bàn thay bằng `win`.
 */
export function PlayScreen({
  picture,
  difficulty,
  seed,
  game,
  coop,
  interactive,
  ghost,
  onGhost,
  hint,
  onHintDone,
  clock,
  headerExtra,
  onBack,
  onHowTo,
  onReset,
  events,
  holds,
  peers,
  peerName,
  banner,
  error,
  win,
  players,
  live,
  playRef,
  onView,
}: PlayScreenProps) {
  const { t } = useTranslation("arcade");
  const { pictureName, sizeName } = useLevelText();
  const desktop = useMediaQuery(DESKTOP_QUERY);
  const touch = useMediaQuery(TOUCH_QUERY);
  const motion = !useReducedMotion();
  const art = useJigsawArt(picture, difficulty, seed);
  const [reference, setReference] = useState(false);
  const [peek, setPeek] = useState(false);
  const [edges, setEdges] = useState(false);
  const [info, setInfo] = useState<TableViewInfo>({ z: 1, offscreen: NO_OFFSCREEN });
  const [selected, setSelected] = useState<number | null>(null);
  const [said, setSaid] = useState("");
  const viewRef = useRef<TableView | null>(null);
  const showReference = reference || peek;
  const pictureUrl = usePictureUrl(picture, showReference);
  const count = pieceCount(difficulty);
  const placed = jigsawPlacedCount(game);
  const loading = art.status !== "ready";
  const rotates = difficulty === 3;

  const handleView = useCallback(
    (view: TableView | null) => {
      viewRef.current = view;
      onView?.(view);
    },
    [onView],
  );

  // Sự kiện bàn → màn chơi (giữ tham chiếu mới nhất; bàn đọc qua ref nên không dựng lại).
  const latest = useRef({ events, peerName, onGhost, ghost, onHintDone });
  useLayoutEffect(() => {
    latest.current = { events, peerName, onGhost, ghost, onHintDone };
  });
  const tableEvents = useMemo<TableEvents>(() => {
    const nameOf = (id: string) => latest.current.peerName?.(id) ?? id;
    const describe = (m: TableAnnounce): string => {
      switch (m.type) {
        case "picked":
          return m.count > 1
            ? t("jigsaw.live.pickedGroup", { count: m.count })
            : t("jigsaw.live.picked");
        case "rotated":
          return t("jigsaw.live.rotated", { deg: m.deg });
        case "focus": {
          const k = m.kind;
          if (k.kind === "edge") return t("jigsaw.piece.edge");
          if (k.kind === "inner") return t("jigsaw.piece.inner");
          return t(k.border ? "jigsaw.piece.groupEdge" : "jigsaw.piece.group", { count: k.count });
        }
      }
    };
    return {
      drop: (g, x, y, rot) => latest.current.events.drop(g, x, y, rot),
      rotate: (g, turns) => {
        jigsawSfx.rotate();
        latest.current.events.rotate(g, turns);
      },
      lift: (g, grip, rot, isTouch) => latest.current.events.lift?.(g, grip, rot, isTouch),
      release: () => latest.current.events.release?.(),
      select: (p) => setSelected(p),
      // Một kênh: toast (vùng thông báo của sonner tự được trình đọc màn hình đọc), bàn không đọc thêm.
      blocked: (peer) => {
        jigsawSfx.blocked();
        toast(t("jigsaw.piece.peer", { name: nameOf(peer) }), {
          position: "top-center",
          id: "jigsaw-blocked",
        });
      },
      view: (i) => setInfo(i),
      announce: (m) => {
        if (m.type === "picked") jigsawSfx.lift();
        setSaid(describe(m));
      },
      firstDrag: () => latest.current.onHintDone(),
      shortcut: (tool) => {
        if (tool === "ghost") latest.current.onGhost(!latest.current.ghost);
        else if (tool === "reference") setReference((r) => !r);
        else setEdges((e) => !e);
      },
    };
  }, [t]);

  const options = useMemo<TableOptions>(
    () => ({
      interactive: interactive && art.picture !== null,
      edgesOnly: edges,
      motion,
      compact: !desktop,
      shortcuts: !win,
    }),
    [interactive, art.picture, edges, motion, desktop, win],
  );

  const toolState: ToolState = {
    ghost,
    reference,
    edges,
    rotates,
    canRotate: selected !== null && game.placed[selected] !== true,
    enabled: interactive,
  };
  const toolActions: ToolActions = {
    onGhost: () => onGhost(!ghost),
    onReference: () => setReference((r) => !r),
    onPeek: setPeek,
    onEdges: () => setEdges((e) => !e),
    onRotate: () => viewRef.current?.rotateSelected(1),
    onReset: () => onReset?.(),
  };
  const zoom = {
    onIn: () => viewRef.current?.zoomIn(),
    onOut: () => viewRef.current?.zoomOut(),
    onFit: () => viewRef.current?.fit(),
  };

  const name = pictureName(picture);
  const line = t(coop ? "jigsaw.lineCoop" : "jigsaw.line", { size: sizeName(difficulty), count });
  const label = t(rotates ? "jigsaw.table" : "jigsaw.tableNoRotate", { count });
  const progress = <ProgressPill placed={placed} count={count} loading={loading} />;
  const hintText = t(touch ? "jigsaw.hint.touch" : "jigsaw.hint.mouse");

  return (
    <div
      ref={playRef}
      className="mx-auto flex min-h-0 w-full max-w-[1500px] flex-1 flex-col gap-2 lg:gap-3"
    >
      <header className="flex h-11 shrink-0 items-center gap-1.5 sm:gap-2">
        <Button
          variant="chalk"
          size="icon-chalk"
          data-sfx="back"
          aria-label={t("jigsaw.back")}
          title={t("jigsaw.back")}
          onClick={onBack}
        >
          <ArrowLeftIcon aria-hidden />
        </Button>
        <div className="flex min-w-0 flex-1 flex-col gap-0.5 pl-0.5">
          <p className="-my-[0.5em] truncate py-[0.5em] text-xs leading-none font-bold text-chalk-muted">
            {line}
          </p>
          <h1 className="-my-[0.4em] truncate py-[0.4em] font-display text-xl leading-none font-extrabold text-chalk sm:text-2xl">
            {name}
          </h1>
        </div>
        {desktop && !win && progress}
        {headerExtra}
        {desktop && clock}
        <Button
          variant="chalk"
          size="icon-chalk"
          aria-label={t("jigsaw.howToAria")}
          title={t("jigsaw.howToAria")}
          onClick={onHowTo}
        >
          <CircleHelpIcon aria-hidden />
        </Button>
      </header>

      {win ?? (
        <>
          <Table
            art={art}
            game={game}
            options={options}
            ghost={ghost}
            label={label}
            events={tableEvents}
            holds={holds}
            peers={peers}
            onView={handleView}
            className="rounded-2xl border-[2.5px] border-chalk/40"
          >
            <div className="pointer-events-none absolute inset-0">
              {!desktop && (
                <>
                  <div className="absolute top-2 left-2">{progress}</div>
                  <div className="absolute top-2 right-2">{clock}</div>
                </>
              )}
              {desktop && players && <div className="absolute top-3 left-3">{players}</div>}
              {showReference && (
                <ReferenceCard
                  url={pictureUrl}
                  name={name}
                  onClose={peek ? undefined : () => setReference(false)}
                  className={cn(
                    "absolute right-3",
                    desktop ? "top-3 w-[300px]" : "top-16 w-[180px]",
                  )}
                />
              )}
              {banner && (
                <div
                  className={cn(
                    "absolute inset-x-0 flex justify-center px-3",
                    desktop ? "top-3" : "top-14",
                  )}
                >
                  <div className="max-w-md">{banner}</div>
                </div>
              )}
              {!loading && (
                <EdgeChips
                  offscreen={info.offscreen}
                  onGlide={(dir) => viewRef.current?.glideBy(dir)}
                  bottomOffset={desktop ? DESKTOP_TOOLBAR_BAND : 0}
                />
              )}
              {hint && !loading && interactive && (
                <div
                  className={cn(
                    "absolute flex justify-center",
                    desktop ? "inset-x-0 bottom-[84px]" : "right-16 bottom-14 left-2",
                  )}
                >
                  <HintBand text={hintText} className="max-w-md" />
                </div>
              )}
              {!desktop && (
                <div className="pointer-events-auto absolute right-2 bottom-2">
                  <ZoomColumn {...zoom} />
                </div>
              )}
              {art.status === "error" && (
                <div className="absolute inset-0 grid place-items-center p-4">
                  <LoadErrorCard onRetry={art.retry} />
                </div>
              )}
              {desktop && (
                <div className="absolute inset-x-0 bottom-3 flex justify-center px-3">
                  {error ?? (
                    <DesktopToolbar
                      state={toolState}
                      actions={toolActions}
                      zoom={info.z}
                      onZoomIn={zoom.onIn}
                      onZoomOut={zoom.onOut}
                      onFit={zoom.onFit}
                    />
                  )}
                </div>
              )}
            </div>
          </Table>
          {!desktop && (error ?? <PhoneToolbar state={toolState} actions={toolActions} />)}
        </>
      )}
      <p aria-live="polite" className="sr-only">
        {said}
      </p>
      <p aria-live="polite" className="sr-only">
        {live}
      </p>
    </div>
  );
}
