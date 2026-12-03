import {
  type CaseDef,
  type Cell,
  checkPlacement,
  type Hint,
  nextHint,
  type PieceId,
  type RoomKind,
} from "@brain-rizz/arcade";
import type { CharacterId } from "@brain-rizz/shared";
import { ChevronLeftIcon, CircleHelpIcon } from "lucide-react";
import {
  type ReactNode,
  type RefObject,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useTranslation } from "react-i18next";
import { formatClock } from "@/arcade/shell/time";
import type { Mood } from "@/components/characters";
import { Button } from "@/components/ui/button";
import { DESKTOP_QUERY, SHORT_LANDSCAPE_QUERY, useMediaQuery } from "@/hooks/use-media-query";
import { cn } from "@/lib/utils";
import { BoardView } from "./components/BoardView";
import { AccusePanel } from "./components/EndPanels";
import { StatusBar, Toolbar } from "./components/GameControls";
import { PieceToken } from "./components/PieceToken";
import { SuspectDeck } from "./components/SuspectDeck";
import { TierBadge } from "./components/TierBadge";
import { caseTitle } from "./detective-text";
import { type Board, cellKey, pieceAt } from "./play-state";
import { detectiveSfx } from "./sound";
import { useBoardZoom, ZOOM_MIN_SIZE } from "./use-board-zoom";
import { useDetectiveText } from "./use-detective-text";
import { usePieceDrag } from "./use-piece-drag";

/** Hoàn tác / Làm lại (chỉ khi chơi một mình: chơi chung không có lịch sử chung). */
export interface BoardHistory {
  canUndo: boolean;
  canRedo: boolean;
  undo(): void;
  redo(): void;
}

export interface CaseBoardProps {
  def: CaseDef;
  /** Số thứ tự vụ (từ 1). */
  number: number;
  /** Bàn đang hiện: một mình là bàn trên máy, chơi chung là state của server. */
  board: Board;
  /** Nghi phạm đã bị buộc tội sai. */
  wrong: ReadonlySet<PieceId>;
  /** Phá xong: khoá bàn, hiện `solved` thay dòng trạng thái / thẻ / thanh công cụ. */
  done: boolean;
  /** Kỷ lục cũ (nếu đã phá vụ này). */
  best?: number;
  /** Đồng hồ trên thanh tiêu đề. */
  clock: ReactNode;
  /** Nút phụ cạnh đồng hồ (Chơi cùng bạn / nút phòng). */
  headerExtra?: ReactNode;
  /** Dải báo phía trên vùng chơi (vd. đang nối lại phòng). */
  banner?: ReactNode;
  history?: BoardHistory;
  /** Khung phá án (lớp do bố cục chọn). */
  solved(className: string): ReactNode;
  onPlace(piece: PieceId, cell: Cell): void;
  onRemove(piece: PieceId): void;
  /** Gạch (`mark = true`) / bỏ gạch ô trống. */
  onMark(cell: Cell, mark: boolean): void;
  onReset(): void;
  onAccuse(piece: CharacterId): void;
  onExit(): void;
  /** Nhãn nút quay lại (mặc định "Các vụ án"). */
  exitLabel?: string;
  onHowTo(): void;
  /** Vùng chơi (lớp con trỏ chơi chung đo theo vùng này). */
  playAreaRef?: RefObject<HTMLDivElement | null>;
  /** Đang kéo quân bằng tay / chuột (gửi vị trí ngón tay cho người cùng phòng). */
  onDraggingChange?(dragging: boolean): void;
  /** Lệnh vừa gửi đang chờ server (chơi chung): hiện vòng quay nhỏ ở dòng trạng thái. */
  pending?: boolean;
}

/** Từ `sm`: hàng thẻ (màn dọc) dùng thẻ cỡ lớn. */
const ROOMY_QUERY = "(min-width: 640px)";

/**
 * Màn chơi một vụ (phần giao diện + thao tác, dùng cho cả chơi một mình `CaseGame` lẫn chơi chung
 * `CoopCaseGame`): bản đồ + khu thẻ nghi phạm (ảnh dán + bong bóng manh mối, CR-029), bước buộc
 * tội, phá án xong. Trạng thái trên máy: quân đang cầm, chế độ ✗, gợi ý (chạy `nextHint` trên bàn
 * đang hiện). Bàn đổi thế nào do nơi gọi quyết định qua `onPlace` / `onRemove` / `onMark`….
 *
 * Cả màn vừa đúng một màn hình (khung `ArcadeShell fill`), không cuộn trang; vùng chơi là container
 * cỡ cố định (`container-type: size`) để chia chỗ theo cả bề ngang lẫn cao:
 * - Dưới `lg` (điện thoại dọc, máy tính bảng dọc): tiêu đề → bản đồ (vuông, tự co theo phần còn
 *   lại, cao tối đa bằng bề ngang) → dòng trạng thái → hàng thẻ cuộn ngang (mảnh ghi chú lời dẫn
 *   là thẻ đầu hàng) → thanh công cụ. Bản đồ chạm trần thì phần cao dư dồn cho hàng thẻ.
 * - Màn ngang thấp dưới `lg` (`SHORT_LANDSCAPE_QUERY`): hai cột, bản đồ bên trái; cột phải là dòng
 *   trạng thái, hàng thẻ (cao hết phần còn lại), thanh công cụ.
 * - Từ `lg`: bản đồ bên trái rộng bằng chiều cao vùng chơi (tối đa 55% bề ngang); cột phải là
 *   thanh công cụ, dòng trạng thái rồi lưới thẻ 2–3 cột cuộn bên trong.
 * Buộc tội: khung chọn thủ phạm thay hàng thẻ (dưới `lg`) / nằm trên lưới thẻ (`lg`). Phá án xong:
 * khung phá án thay cả dòng trạng thái, thẻ (dưới `lg`) và thanh công cụ.
 */
export function CaseBoard({
  def,
  number,
  board,
  wrong,
  done,
  best,
  clock,
  headerExtra,
  banner,
  history,
  solved,
  onPlace,
  onRemove,
  onMark,
  onReset,
  onAccuse,
  onExit,
  exitLabel,
  onHowTo,
  playAreaRef,
  onDraggingChange,
  pending = false,
}: CaseBoardProps) {
  const { t } = useTranslation("arcade");
  const text = useDetectiveText(def);
  /** Lưới lớn (phóng to được): bản đồ được cột rộng hơn trên máy tính. */
  const big = def.size >= ZOOM_MIN_SIZE;
  const zoom = useBoardZoom(def.size);
  const desktop = useMediaQuery(DESKTOP_QUERY);
  const short = useMediaQuery(SHORT_LANDSCAPE_QUERY);
  const layout = desktop ? "wide" : short ? "short" : "narrow";
  // Máy tính bảng dọc (từ sm, không phải màn ngang thấp): hàng thẻ dùng thẻ to hơn.
  const roomy = useMediaQuery(ROOMY_QUERY);
  const [selected, setSelected] = useState<PieceId | null>(null);
  const [markMode, setMarkMode] = useState(false);
  // Gợi ý gắn với bàn lúc hỏi: bàn đổi là gợi ý tự hết hiệu lực (không cần effect xoá).
  const [hint, setHint] = useState<{ hint: Hint; board: Board } | null>(null);

  const check = useMemo(() => checkPlacement(def, board.placement), [def, board.placement]);
  const accusing = check.solved && !done;
  const activeHint = hint && hint.board === board ? hint.hint : null;
  const marks = useMemo(() => new Set(board.marks), [board.marks]);

  // Xung đột cần tô đỏ trên bản đồ: trùng hàng/cột, đứng trên đồ chắn, phòng sai dữ kiện vụ án.
  const conflicts = useMemo(() => {
    const pieces = new Set<PieceId>();
    const rows = new Set<number>();
    const cols = new Set<number>();
    const rooms = new Set<RoomKind>();
    for (const c of check.conflicts) {
      if (c.kind === "row") {
        rows.add(c.row);
        for (const p of c.pieces) pieces.add(p);
      } else if (c.kind === "col") {
        cols.add(c.col);
        for (const p of c.pieces) pieces.add(p);
      } else if (c.kind === "blocked") pieces.add(c.piece);
      else if (c.kind === "fact") {
        const fact = def.facts?.[c.factIndex];
        if (fact) rooms.add(fact.room);
      }
    }
    return { pieces, rows, cols, rooms };
  }, [check, def.facts]);

  const moods = useMemo(() => {
    if (!done) return {};
    const m: Partial<Record<PieceId, Mood>> = {};
    for (const p of def.pieces) m[p.id] = p.id === def.culprit ? "surprised" : "happy";
    return m;
  }, [done, def]);

  // Xếp đúng hết (sang bước buộc tội): một tiếng mừng nhỏ. So với lần vẽ trước để không kêu lúc mở
  // lại một ván đã xếp xong từ trước.
  const wasAccusing = useRef(accusing);
  useEffect(() => {
    if (accusing && !wasAccusing.current) detectiveSfx.allPlaced();
    wasAccusing.current = accusing;
  }, [accusing]);

  // Quân đang cầm không còn ý nghĩa khi ván đã xong (vd. người cùng phòng vừa buộc tội đúng).
  useEffect(() => {
    if (done) {
      setSelected(null);
      setMarkMode(false);
    }
  }, [done]);

  const place = useCallback(
    (piece: PieceId, cell: Cell) => {
      onPlace(piece, cell);
      setSelected(null);
      detectiveSfx.place();
    },
    [onPlace],
  );

  const remove = useCallback(
    (piece: PieceId) => {
      onRemove(piece);
      setSelected(null);
      detectiveSfx.remove();
    },
    [onRemove],
  );

  const {
    ghost,
    ghostRef,
    start: startDrag,
    consumeClick,
  } = usePieceDrag(
    useCallback(
      (piece: PieceId, cell: Cell | null) => {
        setMarkMode(false);
        setSelected(null);
        if (cell) place(piece, cell);
        else if (board.placement[piece]) remove(piece);
      },
      [board.placement, place, remove],
    ),
    detectiveSfx.pick,
  );

  const dragging = ghost !== null;
  useEffect(() => {
    onDraggingChange?.(dragging);
  }, [dragging, onDraggingChange]);

  const onCell = useCallback(
    (cell: Cell) => {
      if (consumeClick() || done) return;
      const occupant = pieceAt(board.placement, cell);
      if (markMode) {
        if (!occupant) {
          onMark(cell, !marks.has(cellKey(cell)));
          detectiveSfx.mark();
        }
        return;
      }
      if (selected) {
        if (occupant === selected) remove(selected);
        else place(selected, cell);
        return;
      }
      if (occupant) {
        setSelected(occupant);
        detectiveSfx.pick();
      }
    },
    [board.placement, consumeClick, done, markMode, marks, onMark, place, remove, selected],
  );

  // Chạm thẻ: cầm quân; chạm lại thẻ đang cầm thì bỏ cầm, hoặc cất về nếu quân đã đặt trên bản đồ.
  const onSelect = useCallback(
    (piece: PieceId) => {
      if (consumeClick() || done) return;
      setMarkMode(false);
      if (piece !== selected) {
        setSelected(piece);
        detectiveSfx.pick();
      } else if (board.placement[piece]) remove(piece);
      else {
        setSelected(null);
        detectiveSfx.drop();
      }
    },
    [board.placement, consumeClick, done, remove, selected],
  );

  const askHint = () => {
    setSelected(null);
    setMarkMode(false);
    setHint({ hint: nextHint(def, board.placement), board });
    detectiveSfx.hint();
  };

  // Phím tắt: Esc bỏ quân đang cầm; có lịch sử thì Ctrl/⌘+Z hoàn tác, Ctrl/⌘+Shift+Z / Ctrl+Y làm lại.
  const historyRef = useRef(history);
  historyRef.current = history;
  useEffect(() => {
    if (done) return;
    const onKey = (e: KeyboardEvent) => {
      // Hộp thoại (Cách chơi…) đang mở: phím thuộc về hộp thoại, không đụng tới bàn cờ.
      if (document.querySelector('[role="dialog"], [role="alertdialog"]')) return;
      if (e.key === "Escape") {
        setSelected(null);
        setMarkMode(false);
        return;
      }
      const h = historyRef.current;
      if (!h || !(e.ctrlKey || e.metaKey)) return;
      const key = e.key.toLowerCase();
      if (key === "z" && !e.shiftKey) {
        h.undo();
        detectiveSfx.undo();
      } else if (key === "y" || (key === "z" && e.shiftKey)) {
        h.redo();
        detectiveSfx.redo();
      } else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [done]);

  const status = (() => {
    if (activeHint) {
      if (activeHint.type === "wrong")
        return t("detective.hint.wrong", { name: text.pieceLabel(activeHint.piece) });
      if (activeHint.type === "place")
        return t("detective.hint.place", {
          name: text.pieceName(activeHint.piece),
          row: activeHint.cell[0] + 1,
          col: activeHint.cell[1] + 1,
        });
      return t("detective.hint.none");
    }
    if (markMode) return t("detective.deck.marking");
    if (selected) {
      const name = text.pieceName(selected);
      return board.placement[selected]
        ? t("detective.deck.holdingPlaced", { name })
        : t("detective.deck.holding", { name });
    }
    return t("detective.deck.hint");
  })();

  const hintPiece = activeHint && activeHint.type !== "none" ? activeHint.piece : null;
  const hintCell = activeHint?.type === "place" ? activeHint.cell : null;
  const placedCount = def.pieces.filter((p) => board.placement[p.id]).length;
  const holdingPlaced = selected !== null && board.placement[selected] !== undefined;

  const boardView = (className: string) => (
    <BoardView
      def={def}
      board={board}
      selected={selected}
      dragging={ghost?.piece ?? null}
      conflictPieces={conflicts.pieces}
      conflictRows={conflicts.rows}
      conflictCols={conflicts.cols}
      conflictRooms={conflicts.rooms}
      hintCell={hintCell}
      hintPiece={hintPiece}
      hint={activeHint}
      moods={moods}
      locked={done}
      zoom={zoom}
      className={className}
      onCell={onCell}
      onPiecePointerDown={startDrag}
    />
  );

  const deck = (className: string) => (
    <SuspectDeck
      def={def}
      placement={board.placement}
      variant={layout === "wide" ? "grid" : layout === "narrow" && roomy ? "strip-lg" : "strip"}
      selected={selected}
      dragging={ghost?.piece ?? null}
      hintPiece={hintPiece}
      hint={activeHint}
      locked={done}
      moods={moods}
      className={className}
      onSelect={onSelect}
      onPiecePointerDown={startDrag}
    />
  );

  const statusBar = (
    <StatusBar
      status={status}
      placed={placedCount}
      total={def.pieces.length}
      busy={pending}
      onPutBack={holdingPlaced && selected ? () => remove(selected) : undefined}
      className="shrink-0"
    />
  );

  const toolbar = (
    <Toolbar
      markMode={markMode}
      history={history}
      canReset={Object.keys(board.placement).length > 0 || board.marks.length > 0}
      zoom={zoom}
      className="shrink-0"
      onToggleMark={() => {
        setSelected(null);
        setMarkMode((m) => !m);
      }}
      onHint={askHint}
      onReset={() => {
        setSelected(null);
        onReset();
      }}
    />
  );

  const accusePanel = (className: string) => (
    <AccusePanel def={def} wrong={wrong} onAccuse={onAccuse} className={className} />
  );

  const exit = exitLabel ?? t("detective.actions.cases");

  return (
    <main className="flex min-h-0 flex-1 flex-col gap-2 select-none md:gap-3">
      {/* Một hàng: quay lại · (độ khó, vụ số / tiêu đề vụ) · (phòng) · đồng hồ · cách chơi */}
      <header className="flex shrink-0 items-center gap-2 sm:gap-3">
        <Button
          variant="chalk"
          size="icon-chalk"
          aria-label={exit}
          title={exit}
          data-sfx="back"
          onClick={onExit}
        >
          <ChevronLeftIcon className="size-6" strokeWidth={2.6} />
        </Button>
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <p className="flex min-w-0 items-center gap-1.5 text-xs leading-tight font-bold text-chalk-muted">
            {/* Màn hẹp: huy hiệu chỉ còn chấm độ khó; "Vụ N" không bao giờ bị cắt, kỷ lục cắt trước */}
            <TierBadge tier={def.tier} compact className="shrink-0 px-1.5 py-px text-[11px]" />
            <span className="shrink-0">
              <span className="max-sm:hidden">{t("detective.title")} · </span>
              {t("detective.caseNo", { n: number })}
            </span>
            {best !== undefined && (
              <span className="min-w-0 truncate">
                · {t("detective.best", { time: formatClock(best) })}
              </span>
            )}
          </p>
          <h1
            title={caseTitle(t, def.id)}
            className="truncate font-display text-lg leading-tight font-extrabold text-chalk sm:text-2xl lg:text-3xl"
          >
            {caseTitle(t, def.id)}
          </h1>
        </div>
        {headerExtra}
        {clock}
        <Button
          variant="chalk"
          size="icon-chalk"
          aria-label={t("detective.actions.howTo")}
          title={t("detective.actions.howTo")}
          onClick={onHowTo}
        >
          <CircleHelpIcon />
        </Button>
      </header>

      {banner}

      {/* Vùng chơi: cỡ cố định theo phần còn lại của màn (container cả hai chiều, đơn vị cqw/cqh);
          chỉ khung bản đồ (khi phóng) và khu thẻ cuộn bên trong */}
      <div ref={playAreaRef} className="relative min-h-0 flex-1 [container-type:size]">
        {layout === "wide" ? (
          <div
            className={cn(
              "grid h-full grid-rows-[minmax(0,1fr)] gap-x-6",
              // Cột bản đồ vuông theo chiều cao, tối đa 55% bề ngang; lưới nhỏ thêm trần 42rem
              // (bản đồ không to quá 640 px) để cột thẻ được rộng hơn
              big
                ? "grid-cols-[min(100cqh,55cqw)_minmax(0,1fr)]"
                : "grid-cols-[min(100cqh,55cqw,42rem)_minmax(0,1fr)]",
            )}
          >
            {boardView("min-h-0")}
            <div className="flex min-h-0 min-w-0 flex-col gap-3">
              {done ? (
                solved("shrink-0")
              ) : (
                <>
                  {accusing && accusePanel("shrink-0")}
                  {toolbar}
                  {statusBar}
                </>
              )}
              {deck("-mx-2 min-h-0 flex-1")}
            </div>
          </div>
        ) : layout === "short" ? (
          // Ngang thấp: cột bản đồ vuông theo chiều cao (tối đa nửa bề ngang), phần ngang dư cho thẻ
          <div className="grid h-full grid-cols-[min(100cqh,50cqw)_minmax(20rem,1fr)] grid-rows-[minmax(0,1fr)] gap-x-3">
            {boardView("min-h-0")}
            <div className="flex min-h-0 min-w-0 flex-col gap-2">
              {done ? (
                solved("min-h-0 flex-1 overflow-y-auto")
              ) : (
                <>
                  {statusBar}
                  {accusing
                    ? accusePanel("min-h-0 flex-1 overflow-y-auto")
                    : deck("-mx-2 min-h-0 flex-1")}
                  {toolbar}
                </>
              )}
            </div>
          </div>
        ) : (
          // Dọc: bản đồ grow 1000, phần dưới grow 1 → màn thấp gần như mọi chỗ dư về bản đồ; bản đồ
          // chạm trần (100cqw, vuông theo bề ngang) thì phần dư dồn cho hàng thẻ (thẻ cao thêm).
          // Hàng thẻ cao tối thiểu = phần còn lại sau bản đồ vuông đủ bề ngang (trừ dòng trạng thái,
          // thanh công cụ, khoảng cách ~6rem), kẹp 10.5–15rem (từ sm, thẻ to hơn: 13.5–17rem):
          // điện thoại thấp nhường chỗ cho bản đồ.
          <div className="flex h-full flex-col gap-2 md:gap-3">
            {boardView("min-h-40 max-h-[100cqw] grow-[1000] basis-0")}
            {done ? (
              solved("shrink-0 grow")
            ) : (
              <>
                {statusBar}
                {accusing
                  ? accusePanel("shrink-0 grow")
                  : deck(
                      "-mx-2 shrink-0 grow basis-[clamp(10.5rem,calc(100cqh_-_100cqw_-_6rem),15rem)] sm:basis-[clamp(13.5rem,calc(100cqh_-_100cqw_-_6rem),17rem)]",
                    )}
                {toolbar}
              </>
            )}
          </div>
        )}
      </div>

      {/* Bóng quân đi theo ngón tay khi kéo (vị trí đặt lúc chạy, dời tiếp qua ghostRef) */}
      {ghost && (
        <div
          ref={ghostRef}
          aria-hidden
          className="pointer-events-none fixed top-0 left-0 z-50 -mt-8 -ml-8 size-16 drop-shadow-lg"
          style={{ translate: `${ghost.x}px ${ghost.y}px` }}
        >
          <PieceToken piece={ghost.piece} target={def.target} fill />
        </div>
      )}
    </main>
  );
}
