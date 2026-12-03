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
import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { formatClock } from "@/arcade/shell/time";
import type { Mood } from "@/components/characters";
import { Button } from "@/components/ui/button";
import { DESKTOP_QUERY, SHORT_LANDSCAPE_QUERY, useMediaQuery } from "@/hooks/use-media-query";
import { cn } from "@/lib/utils";
import { BoardView } from "./components/BoardView";
import { CaseFileSheet } from "./components/CaseFileSheet";
import { CaseIntro } from "./components/CaseIntro";
import { ClueList } from "./components/ClueList";
import { AccusePanel, SolvedPanel } from "./components/EndPanels";
import { Clock, Toolbar } from "./components/GameControls";
import { PieceToken } from "./components/PieceToken";
import { PieceTray } from "./components/PieceTray";
import { TierBadge } from "./components/TierBadge";
import { caseTitle } from "./detective-text";
import {
  type Board,
  blockedKeys,
  initialPlay,
  pieceAt,
  playReducer,
  restoreBoard,
} from "./play-state";
import { Stopwatch } from "./stopwatch";
import { type CaseProgress, hasProgress } from "./storage";
import { useBoardZoom, ZOOM_MIN_SIZE } from "./use-board-zoom";
import { useDetectiveText } from "./use-detective-text";
import { usePieceDrag } from "./use-piece-drag";

interface CaseGameProps {
  def: CaseDef;
  /** Số thứ tự vụ (từ 1). */
  number: number;
  saved: CaseProgress | undefined;
  /** Kỷ lục cũ (nếu đã phá vụ này). */
  best: number | undefined;
  onProgress(caseId: string, progress: CaseProgress): void;
  /** Ghi nhận phá xong, trả kỷ lục sau khi cập nhật. */
  onSolved(caseId: string, ms: number): { best: number; newBest: boolean };
  /** Vụ chưa phá kế tiếp (không có = đã phá hết). */
  onNext?: () => void;
  onReplay(): void;
  onExit(): void;
  onHowTo(): void;
  /** Hộp thoại Cách chơi đang mở: hoãn tự mở hồ sơ vụ án để hai hộp không chồng nhau. */
  howToOpen: boolean;
  /** Được tự mở hồ sơ khi vụ chưa có tiến độ (tắt khi ván dựng lại do "Chơi lại vụ này"). */
  autoCaseFile: boolean;
}

/** Id thông báo "buộc tội sai": chọn sai liên tiếp thì thay thông báo cũ, phá xong thì gỡ. */
const WRONG_TOAST = "detective-accuse-wrong";

interface Done {
  time: number;
  best: number;
  newBest: boolean;
}

/**
 * Màn chơi một vụ: bản đồ + khay + manh mối, bước buộc tội, phá án xong. Cả màn vừa đúng một màn
 * hình (khung `ArcadeShell fill`), không cuộn trang:
 * - Dưới `lg`: tiêu đề một hàng → bản đồ (tự co theo phần còn lại) → khay quân → thanh công cụ.
 *   Lời dẫn + toàn bộ manh mối nằm trong hồ sơ vụ án (ngăn kéo, tự mở khi vụ chưa có tiến độ).
 * - Màn ngang thấp dưới `lg` (điện thoại xoay ngang, `SHORT_LANDSCAPE_QUERY`): hai cột, bản đồ bên
 *   trái; cột phải là khay (ô manh mối cao hết phần còn lại) + thanh công cụ. Hồ sơ như màn hẹp.
 * - Từ `lg`: bản đồ bên trái cao bằng màn chơi; cột phải là khay, thanh công cụ, rồi lời dẫn +
 *   manh mối cuộn bên trong.
 * Buộc tội thay chỗ khay quân; phá án xong thay cả khay lẫn thanh công cụ.
 */
export function CaseGame({
  def,
  number,
  saved,
  best,
  onProgress,
  onSolved,
  onNext,
  onReplay,
  onExit,
  onHowTo,
  howToOpen,
  autoCaseFile,
}: CaseGameProps) {
  const { t } = useTranslation("arcade");
  const text = useDetectiveText(def);
  /** Lưới lớn (phóng to được): bản đồ được cột rộng hơn trên máy tính. */
  const big = def.size >= ZOOM_MIN_SIZE;
  const zoom = useBoardZoom(def.size);
  // Màn rộng: lời dẫn + manh mối ở cột phải. Màn hẹp: trong hồ sơ vụ án (chỉ dựng một nơi).
  const desktop = useMediaQuery(DESKTOP_QUERY);
  const short = useMediaQuery(SHORT_LANDSCAPE_QUERY);
  // Hồ sơ vụ án tự mở khi vào vụ chưa có tiến độ (màn hẹp; màn rộng đã thấy lời dẫn ở cột phải).
  const [caseFile, setCaseFile] = useState(
    () =>
      autoCaseFile && !(saved && hasProgress(saved)) && !window.matchMedia(DESKTOP_QUERY).matches,
  );
  // Đóng hồ sơ: tiêu điểm về nút sổ tay (kể cả lúc hồ sơ tự mở, khi chưa có nút nào được bấm).
  const caseFileButton = useRef<HTMLButtonElement>(null);
  const onCaseFileClosed = useCallback((e: Event) => {
    e.preventDefault();
    caseFileButton.current?.focus();
  }, []);
  const [play, dispatch] = useReducer(playReducer, undefined, () =>
    initialPlay(restoreBoard(def, saved), blockedKeys(def)),
  );
  const { board } = play;
  const [watch] = useState(() => new Stopwatch(saved?.elapsed ?? 0));
  const [selected, setSelected] = useState<PieceId | null>(null);
  const [markMode, setMarkMode] = useState(false);
  // Gợi ý gắn với bàn lúc hỏi: bàn đổi là gợi ý tự hết hiệu lực (không cần effect xoá).
  const [hint, setHint] = useState<{ hint: Hint; board: Board } | null>(null);
  const [wrong, setWrong] = useState<ReadonlySet<PieceId>>(new Set());
  const [done, setDone] = useState<Done | null>(null);

  const check = useMemo(() => checkPlacement(def, board.placement), [def, board.placement]);
  const accusing = check.solved && !done;
  const activeHint = hint && hint.board === board ? hint.hint : null;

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

  // Đồng hồ: chạy khi đang chơi và tab đang hiện; ẩn tab / phá xong thì dừng.
  useEffect(() => {
    if (done) {
      watch.pause();
      return;
    }
    const sync = () => (document.hidden ? watch.pause() : watch.start());
    sync();
    document.addEventListener("visibilitychange", sync);
    return () => {
      document.removeEventListener("visibilitychange", sync);
      watch.pause();
    };
  }, [watch, done]);

  // Lưu ván dở: mỗi lần bàn đổi, lúc rời màn (về danh sách vụ) và lúc ẩn/đóng trang (giữ thời
  // gian đã chơi).
  // Đã phá xong thì thôi lưu (kể cả lần dọn effect cũ chạy sau khi bản lưu đã xoá ván dở).
  const finished = useRef(false);
  const persist = useCallback(() => {
    if (finished.current) return;
    onProgress(def.id, {
      placement: board.placement,
      marks: [...board.marks],
      elapsed: watch.elapsed(),
    });
  }, [board, def.id, onProgress, watch]);
  useEffect(() => {
    persist();
    const onHide = () => {
      if (document.visibilityState === "hidden") persist();
    };
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("pagehide", persist);
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("pagehide", persist);
      persist();
    };
  }, [persist]);

  const place = useCallback((piece: PieceId, cell: Cell) => {
    dispatch({ type: "place", piece, cell });
    setSelected(null);
  }, []);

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
        if (cell) dispatch({ type: "place", piece, cell });
        else if (board.placement[piece]) dispatch({ type: "remove", piece });
      },
      [board.placement],
    ),
  );

  const onCell = useCallback(
    (cell: Cell) => {
      if (consumeClick() || done) return;
      const occupant = pieceAt(board.placement, cell);
      if (markMode) {
        if (!occupant) dispatch({ type: "mark", cell });
        return;
      }
      if (selected) {
        if (occupant === selected) {
          dispatch({ type: "remove", piece: selected });
          setSelected(null);
        } else place(selected, cell);
        return;
      }
      if (occupant) setSelected(occupant);
    },
    [board.placement, consumeClick, done, markMode, place, selected],
  );

  const onSelect = useCallback(
    (piece: PieceId) => {
      if (consumeClick()) return;
      setMarkMode(false);
      setSelected((s) => (s === piece ? null : piece));
    },
    [consumeClick],
  );

  const putBack = useCallback((piece: PieceId) => {
    dispatch({ type: "remove", piece });
    setSelected(null);
  }, []);

  const askHint = () => {
    setSelected(null);
    setMarkMode(false);
    setHint({ hint: nextHint(def, board.placement), board });
  };

  const accuse = (piece: CharacterId) => {
    if (piece !== def.culprit) {
      setWrong((w) => new Set(w).add(piece));
      toast(
        t("detective.accuse.wrong", {
          name: text.pieceName(piece),
          target: text.pieceName("target"),
        }),
        // Hiện ở trên: dưới đáy là khay + thanh công cụ (màn ngang thấp thì che nút).
        { id: WRONG_TOAST, position: "top-center" },
      );
      return;
    }
    // Phá xong: bỏ thông báo "buộc tội sai" còn sót (nó che nút của khung phá án trên điện thoại).
    toast.dismiss(WRONG_TOAST);
    finished.current = true;
    watch.pause();
    const time = watch.elapsed();
    setDone({ time, ...onSolved(def.id, time) });
  };

  // Buộc tội đúng ngay sau một lần sai: toast sai có thể còn đang hiện dần nên dismiss lúc phá án
  // bị bỏ qua — gọi lại một nhịp sau cho chắc.
  useEffect(() => {
    if (!done) return;
    const id = window.setTimeout(() => toast.dismiss(WRONG_TOAST), 400);
    return () => window.clearTimeout(id);
  }, [done]);

  // Phím tắt: Esc bỏ quân đang cầm, Ctrl/⌘+Z hoàn tác, Ctrl/⌘+Shift+Z hoặc Ctrl+Y làm lại.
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
      if (!(e.ctrlKey || e.metaKey)) return;
      const key = e.key.toLowerCase();
      if (key === "z" && !e.shiftKey) dispatch({ type: "undo" });
      else if (key === "y" || (key === "z" && e.shiftKey)) dispatch({ type: "redo" });
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [done]);

  const status = (() => {
    if (activeHint) {
      if (activeHint.type === "wrong")
        return t("detective.hint.wrong", { name: text.pieceName(activeHint.piece) });
      if (activeHint.type === "place")
        return t("detective.hint.place", {
          name: text.pieceName(activeHint.piece),
          row: activeHint.cell[0] + 1,
          col: activeHint.cell[1] + 1,
        });
      return t("detective.hint.none");
    }
    if (markMode) return t("detective.tray.marking");
    if (selected) {
      const name = text.pieceName(selected);
      return board.placement[selected]
        ? t("detective.tray.holdingPlaced", { name })
        : t("detective.tray.holding", { name });
    }
    return t("detective.tray.hint");
  })();

  const hintPiece = activeHint && activeHint.type !== "none" ? activeHint.piece : null;
  const hintCell = activeHint?.type === "place" ? activeHint.cell : null;
  // Chỗ của khay / khung buộc tội: cột phải (lg, màn ngang thấp) hoặc dưới bản đồ (nhận phần cao dư).
  const side = short
    ? "col-start-2 row-start-1 min-h-0"
    : "shrink-0 max-lg:grow lg:col-start-2 lg:row-start-1";

  return (
    <main className="flex min-h-0 flex-1 flex-col gap-2 select-none md:gap-3">
      {/* Một hàng: quay lại · (độ khó, vụ số / tiêu đề vụ) · đồng hồ · cách chơi */}
      <header className="flex shrink-0 items-center gap-2 sm:gap-3">
        <Button
          variant="chalk"
          size="icon-chalk"
          aria-label={t("detective.actions.cases")}
          title={t("detective.actions.cases")}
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
        <Clock watch={watch} />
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

      {/* Phần chơi chiếm đúng phần cao còn lại; chỉ khung bản đồ (khi phóng) và cột manh mối cuộn */}
      <div
        className={
          short
            ? // Màn ngang thấp: bản đồ trái (cao hết màn chơi), cột phải khay + thanh công cụ
              "grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)_22rem] grid-rows-[minmax(0,1fr)_auto] gap-x-3 gap-y-2"
            : cn(
                // Dưới lg (@container): vùng bản đồ cao tối đa bằng bề ngang (100cqw, bản đồ vuông
                // theo bề ngang). Vùng bản đồ grow 1000, khay grow 1: màn thấp gần như mọi chỗ dư về
                // bản đồ; bản đồ chạm trần rồi thì phần dư dồn cho khay (ô manh mối cao thêm).
                "@container flex min-h-0 flex-1 flex-col gap-2 md:gap-3",
                "lg:grid lg:grid-rows-[auto_auto_minmax(0,1fr)] lg:gap-x-6 lg:gap-y-3",
                // Lưới lớn: bản đồ chiếm cột rộng hơn
                big
                  ? "lg:grid-cols-[minmax(0,1fr)_minmax(300px,360px)]"
                  : "lg:grid-cols-[minmax(0,1fr)_minmax(320px,400px)]",
              )
        }
      >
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
          locked={done !== null}
          zoom={zoom}
          className={
            short
              ? "col-start-1 row-span-2 row-start-1"
              : "max-lg:max-h-[100cqw] max-lg:grow-[1000] max-lg:basis-0 lg:col-start-1 lg:row-span-3 lg:row-start-1"
          }
          onCell={onCell}
          onPiecePointerDown={startDrag}
        />
        {done ? (
          <SolvedPanel
            def={def}
            number={number}
            time={done.time}
            best={done.best}
            newBest={done.newBest}
            onNext={onNext}
            onReplay={onReplay}
            onExit={onExit}
            className={short ? "col-start-2 row-span-2 row-start-1 min-h-0 overflow-y-auto" : side}
          />
        ) : (
          <>
            {accusing ? (
              <AccusePanel
                def={def}
                wrong={wrong}
                onAccuse={accuse}
                className={cn(side, short && "overflow-y-auto")}
              />
            ) : (
              <PieceTray
                def={def}
                board={board}
                selected={selected}
                dragging={ghost?.piece ?? null}
                hintPiece={hintPiece}
                status={status}
                className={side}
                onSelect={onSelect}
                onPutBack={putBack}
                onPiecePointerDown={startDrag}
              />
            )}
            <Toolbar
              markMode={markMode}
              canUndo={play.past.length > 0}
              canRedo={play.future.length > 0}
              canReset={Object.keys(board.placement).length > 0 || board.marks.length > 0}
              zoom={zoom}
              caseFileRef={caseFileButton}
              className={
                short ? "col-start-2 row-start-2" : "shrink-0 lg:col-start-2 lg:row-start-2"
              }
              onToggleMark={() => {
                setSelected(null);
                setMarkMode((m) => !m);
              }}
              onUndo={() => dispatch({ type: "undo" })}
              onRedo={() => dispatch({ type: "redo" })}
              onHint={askHint}
              onReset={() => {
                setSelected(null);
                dispatch({ type: "reset" });
              }}
              onCaseFile={() => setCaseFile(true)}
            />
          </>
        )}
        {/* Màn rộng: lời dẫn + dữ kiện + manh mối ở cột phải, cuộn bên trong (chừa chỗ bóng đổ) */}
        {desktop && (
          <div className="relative flex min-h-0 flex-col gap-3 overflow-y-auto pr-1 pb-1.5 lg:col-start-2 lg:row-start-3">
            <CaseIntro def={def} className="shrink-0" />
            <ClueList
              def={def}
              placement={board.placement}
              selected={selected}
              className="shrink-0"
            />
          </div>
        )}
      </div>

      {!desktop && (
        <CaseFileSheet
          def={def}
          number={number}
          placement={board.placement}
          selected={selected}
          open={caseFile && !howToOpen}
          onOpenChange={setCaseFile}
          onCloseAutoFocus={onCaseFileClosed}
        />
      )}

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
