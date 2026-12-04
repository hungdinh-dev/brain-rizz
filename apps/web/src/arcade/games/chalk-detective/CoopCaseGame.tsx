import type {
  CaseDef,
  Cell,
  ChalkDetectiveCoopAction,
  ChalkDetectiveCoopState,
  PieceId,
} from "@brain-rizz/arcade";
import type { CharacterId } from "@brain-rizz/shared";
import { ArrowRightIcon, LayoutGridIcon, LogOutIcon, RotateCcwIcon } from "lucide-react";
import { type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  CursorLayer,
  type CursorPoint,
  type CursorSpot,
  sendArcadeAction,
  useArcadeRoom,
  useCursorSender,
} from "@/arcade/coop";
import { QuitDialog } from "@/components/common/QuitDialog";
import { Button } from "@/components/ui/button";
import { CaseBoard } from "./CaseBoard";
import { SolvedPanel } from "./components/EndPanels";
import { Clock } from "./components/GameControls";
import {
  type Box,
  cardIndex,
  clampInto,
  contains,
  fromBoard,
  fromCard,
  SURFACE_BOARD,
  SURFACE_TRAY,
  toBoard,
  toCards,
} from "./cursor-surfaces";

interface CoopCaseGameProps {
  def: CaseDef;
  /** Số thứ tự vụ (từ 1). */
  number: number;
  /** State ván chung (server gửi xuống). */
  game: ChalkDetectiveCoopState;
  /** Kỷ lục trên máy này (nếu đã phá vụ này). */
  best?: number;
  /** Nút phòng trên thanh tiêu đề. */
  roomChip: ReactNode;
  /** Dải báo (đang nối lại). */
  banner?: ReactNode;
  isHost: boolean;
  /** Chủ phòng: mở vụ chưa phá kế tiếp (không có = đã phá hết). */
  onNext?: () => void;
  /** Chủ phòng: chơi lại vụ này từ đầu. */
  onReplay(): void;
  /** Về danh sách vụ (chủ phòng đổi vụ; người khác chỉ xem). */
  onBrowse(): void;
  onLeave(): void;
  onHowTo(): void;
}

/** Đệm (px) giữ con trỏ trong khung khi điểm nằm ngoài phần đang thấy. */
const EDGE = 6;

/** Khung thẻ thứ `index` (thứ tự quân của vụ) trong khu thẻ. */
function cardBox(deck: Element, def: CaseDef, index: number): Box | null {
  const piece = def.pieces[index]?.id;
  return piece
    ? (deck.querySelector(`[data-card="${piece}"]`)?.getBoundingClientRect() ?? null)
    : null;
}

/**
 * Chơi chung một vụ (ADR 0020, CR-029): bàn + thẻ hiện state chung của phòng; mọi thao tác (đặt,
 * cất, gạch ✗, xoá hết, buộc tội) gửi lên server, KHÔNG sửa bàn trên máy — bàn đổi khi server gửi
 * state mới (đang chờ thì dòng trạng thái có vòng quay nhỏ). Không có Hoàn tác / Làm lại; quân đang
 * cầm, chế độ ✗, gợi ý là của riêng máy này. Đồng hồ tính từ giờ server mở ván. Con trỏ của người
 * cùng phòng vẽ bằng `CursorLayer`, con trỏ của mình gửi đi bằng `useCursorSender` (mặt `board`
 * theo đơn vị ô, mặt `tray` theo chỉ số thẻ — xem `cursor-surfaces.ts`).
 */
export function CoopCaseGame({
  def,
  number,
  game,
  best,
  roomChip,
  banner,
  isHost,
  onNext,
  onReplay,
  onBrowse,
  onLeave,
  onHowTo,
}: CoopCaseGameProps) {
  const { t } = useTranslation("arcade");
  const players = useArcadeRoom((s) => s.players);
  const self = useArcadeRoom((s) => s.sessionId);
  const online = useArcadeRoom((s) => s.status === "online");
  const pending = useArcadeRoom((s) => s.pending);
  const clockOffset = useArcadeRoom((s) => s.clockOffset);
  const playRef = useRef<HTMLDivElement>(null);
  const [dragging, setDragging] = useState(false);

  // `game` là object mới mỗi lần server đổi state (parse một lần mỗi version) nên memo theo nó.
  const board = useMemo(() => ({ placement: game.placement, marks: game.marks }), [game]);
  const wrong = useMemo<ReadonlySet<PieceId>>(() => new Set(game.wrong), [game.wrong]);
  const done = game.solvedAt !== null;
  const watch = useMemo(
    () => ({
      // Giờ server lúc mở / phá xong. Lúc đang chơi: giờ máy này + độ lệch đo bằng ping (ước lượng
      // còn sai vài chục ms thì kẹp ≥ 0).
      elapsed: () => Math.max(0, (game.solvedAt ?? Date.now() + clockOffset) - game.startedAt),
    }),
    [game.startedAt, game.solvedAt, clockOffset],
  );

  const send = useCallback((action: ChalkDetectiveCoopAction) => sendArcadeAction(action), []);
  const onPlace = useCallback(
    (piece: PieceId, cell: Cell) => send({ type: "place", piece, cell }),
    [send],
  );
  const onRemove = useCallback((piece: PieceId) => send({ type: "remove", piece }), [send]);
  const onMark = useCallback(
    (cell: Cell, mark: boolean) => send({ type: mark ? "mark" : "unmark", cell }),
    [send],
  );
  // Xoá hết ảnh hưởng cả phòng và không có Hoàn tác → hỏi lại trước. Đang hỏi mà người khác phá
  // xong vụ hoặc đã xoá hết (không còn gì để xoá) thì đóng hộp, không gửi lệnh vô ích.
  const [confirmReset, setConfirmReset] = useState(false);
  const onReset = useCallback(() => setConfirmReset(true), []);
  const canReset = Object.keys(game.placement).length > 0 || game.marks.length > 0;
  const resetOpen = confirmReset && !done && canReset;
  useEffect(() => {
    if (!resetOpen) setConfirmReset(false);
  }, [resetOpen]);
  const onAccuse = useCallback((piece: CharacterId) => send({ type: "accuse", piece }), [send]);

  // ------------------------------------------------------------ con trỏ

  const locate = useCallback(
    (cx: number, cy: number): CursorSpot | null => {
      const root = playRef.current;
      if (!root) return null;
      const deck = root.querySelector("[data-deck-scroller]");
      if (deck && contains(deck.getBoundingClientRect(), cx, cy)) {
        const cards = def.pieces.map((_, i) => cardBox(deck, def, i));
        const spot = toCards(cards, cx, cy);
        if (spot) return { surface: SURFACE_TRAY, ...spot };
      }
      const grid = root.querySelector("[data-board-grid]");
      if (!grid) return null;
      return { surface: SURFACE_BOARD, ...toBoard(grid.getBoundingClientRect(), def.size, cx, cy) };
    },
    [def],
  );

  const resolve = useCallback(
    (surface: string, x: number, y: number): CursorPoint | null => {
      const root = playRef.current;
      if (!root) return null;
      if (surface === SURFACE_TRAY) {
        // Khu thẻ đang bị khung buộc tội / phá án che (màn hẹp) → không vẽ.
        const deck = root.querySelector("[data-deck-scroller]");
        const card = deck ? cardBox(deck, def, cardIndex(x)) : null;
        if (!deck || !card) return null;
        // Thẻ đang cuộn khuất trên máy này: con trỏ đứng ở mép khu thẻ, chỉ về phía thẻ.
        return clampInto(fromCard(card, x, y), deck.getBoundingClientRect(), EDGE);
      }
      if (surface === SURFACE_BOARD) {
        const grid = root.querySelector("[data-board-grid]");
        if (!grid) return null;
        const p = fromBoard(grid.getBoundingClientRect(), def.size, x, y);
        // Bản đồ đang phóng mà ô đó khuất: giữ con trỏ ở mép khung bản đồ.
        const zoomed = root.querySelector('[data-board-viewport][data-zoomed="true"]');
        const onMap = x >= 0 && y >= 0 && x <= def.size && y <= def.size;
        if (zoomed && onMap) return clampInto(p, zoomed.getBoundingClientRect(), EDGE);
        return clampInto(p, root.getBoundingClientRect(), EDGE);
      }
      return null;
    },
    [def],
  );

  useCursorSender({ enabled: online, areaRef: playRef, locate, touchDragging: dragging });

  // ------------------------------------------------------------ phá án xong

  const solvedBy = game.solvedBy ? (players[game.solvedBy]?.name ?? t("coop.someone")) : null;

  const solvedActions = isHost ? (
    <div className="relative flex flex-wrap gap-2">
      {onNext && (
        <Button size="sm" onClick={onNext}>
          {t("detective.coop.next")}
          <ArrowRightIcon />
        </Button>
      )}
      <Button variant="outline" size="sm" onClick={onReplay}>
        <RotateCcwIcon />
        {t("detective.coop.replay")}
      </Button>
      <Button variant="outline" size="sm" onClick={onBrowse}>
        <LayoutGridIcon />
        {t("detective.coop.pick")}
      </Button>
    </div>
  ) : (
    <div className="relative flex flex-wrap items-center gap-2">
      <p className="text-sm font-semibold">{t("detective.coop.waitHost")}</p>
      <Button variant="outline" size="sm" data-sfx="back" onClick={onLeave}>
        <LogOutIcon />
        {t("coop.leave")}
      </Button>
    </div>
  );

  return (
    <>
      <CaseBoard
        def={def}
        number={number}
        board={board}
        wrong={wrong}
        done={done}
        best={best}
        clock={<Clock watch={watch} />}
        headerExtra={roomChip}
        banner={banner}
        solved={(className) =>
          done && (
            <SolvedPanel
              def={def}
              number={number}
              time={(game.solvedAt ?? game.startedAt) - game.startedAt}
              timeLabel={t("detective.coop.sharedTime")}
              byline={solvedBy ? t("detective.coop.solvedBy", { name: solvedBy }) : undefined}
              actions={solvedActions}
              className={className}
            />
          )
        }
        onPlace={onPlace}
        onRemove={onRemove}
        onMark={onMark}
        onReset={onReset}
        onAccuse={onAccuse}
        onExit={onBrowse}
        exitLabel={isHost ? t("detective.coop.changeCase") : t("detective.actions.cases")}
        onHowTo={onHowTo}
        playAreaRef={playRef}
        onDraggingChange={setDragging}
        pending={pending}
      />
      <CursorLayer players={players} self={self} resolve={resolve} />
      <QuitDialog
        open={resetOpen}
        onOpenChange={setConfirmReset}
        title={t("detective.coop.resetConfirm.title")}
        description={t("detective.coop.resetConfirm.body")}
        confirmLabel={t("detective.coop.resetConfirm.confirm")}
        cancelLabel={t("detective.coop.resetConfirm.cancel")}
        onConfirm={() => send({ type: "reset" })}
      />
    </>
  );
}
