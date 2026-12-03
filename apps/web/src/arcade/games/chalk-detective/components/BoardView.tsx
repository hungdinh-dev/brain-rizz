import type { CaseDef, Cell, Hint, PieceId, RoomKind, TargetKind } from "@brain-rizz/arcade";
import {
  type CSSProperties,
  type KeyboardEvent,
  memo,
  type PointerEvent,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useTranslation } from "react-i18next";
import type { Mood } from "@/components/characters";
import { cn } from "@/lib/utils";
import { ItemArt, MarkArt } from "../art";
import { buildLayout, type CellInfo } from "../board-layout";
import type { DetectiveText } from "../detective-text";
import { FloorPatternDefs, floorPatternId } from "../floor-art";
import { type Board, cellKey, pieceAt } from "../play-state";
import { BOARD_LABEL, type BoardZoom } from "../use-board-zoom";
import { useDetectiveText } from "../use-detective-text";
import { PieceToken } from "./PieceToken";

interface BoardViewProps {
  def: CaseDef;
  board: Board;
  /** Quân đang cầm (nhấc lên). */
  selected: PieceId | null;
  /** Quân đang bị kéo (làm mờ chỗ cũ). */
  dragging: PieceId | null;
  conflictPieces: ReadonlySet<PieceId>;
  conflictRows: ReadonlySet<number>;
  conflictCols: ReadonlySet<number>;
  /** Phòng có dữ kiện vụ án đang sai (tô đỏ cả phòng). */
  conflictRooms: ReadonlySet<RoomKind>;
  hintCell: Cell | null;
  hintPiece: PieceId | null;
  /** Gợi ý đang hiện (object mới mỗi lần bấm) — dùng để cuộn khung bản đồ tới ô liên quan. */
  hint: Hint | null;
  moods: Partial<Record<PieceId, Mood>>;
  /** Phá xong: không bấm được nữa. */
  locked: boolean;
  /** Cỡ + phóng (`useBoardZoom` ở component cha, vì nút −/+ nằm ở thanh công cụ). */
  zoom: BoardZoom;
  /** Lớp cho vùng bản đồ (vị trí trong bố cục cha); vùng tự chiếm phần chỗ được cấp. */
  className?: string;
  onCell(cell: Cell): void;
  onPiecePointerDown(piece: PieceId, e: PointerEvent): void;
}

/**
 * Bản đồ vụ án N×N vẽ bằng React + SVG (không canvas): mỗi phòng một màu phấn nhạt (phòng kề nhau
 * khác họ màu), tường phòng nét dày, đồ vật vẽ phấn, đồ chắn có gạch chéo. Mỗi ô là một nút (bàn
 * phím / trình đọc màn hình dùng được), ô là component memo để lưới 144 ô chỉ vẽ lại ô đổi;
 * kéo-thả do `usePieceDrag` ở component cha lo. Lưới ≥ 8 có phóng to + kéo bản đồ (`useBoardZoom`).
 * Bản đồ vuông, tự co theo vùng được cấp (cạnh = cạnh ngắn của vùng): trang không phải cuộn.
 */
export const BoardView = memo(function BoardView({
  def,
  board,
  selected,
  dragging,
  conflictPieces,
  conflictRows,
  conflictCols,
  conflictRooms,
  hintCell,
  hintPiece,
  hint,
  moods,
  locked,
  zoom,
  className,
  onCell,
  onPiecePointerDown,
}: BoardViewProps) {
  const { t } = useTranslation("arcade");
  const text = useDetectiveText(def);
  const layout = useMemo(() => buildLayout(def), [def]);
  const n = def.size;
  const lines = Array.from({ length: n }, (_, i) => i + 1);
  const marks = useMemo(() => new Set(board.marks), [board.marks]);
  // Nền nhà: mỗi loại phòng một path (hợp các ô của phòng) tô bằng hoa văn sàn của loại đó.
  const floorId = useId();
  const floors = useMemo(() => {
    const byRoom = new Map<RoomKind, string>();
    for (const { cell, room } of layout.cells) {
      byRoom.set(room, `${byRoom.get(room) ?? ""}M${cell[1]} ${cell[0]}h1v1h-1z`);
    }
    return [...byRoom];
  }, [layout]);
  const boardPx = zoom.fit * zoom.zoom;
  const cellPx = zoom.fit > 0 ? boardPx / n : 0;
  // Ô nhỏ (lưới lớn chưa phóng): viền/vòng mảnh hơn để khỏi lấp quân.
  const compact = cellPx > 0 && cellPx < 36;

  // Hàm ổn định cho ô memo: hàm của cha đổi theo bàn cờ, ô đọc bản mới nhất qua ref.
  const onCellRef = useRef(onCell);
  useLayoutEffect(() => {
    onCellRef.current = onCell;
  }, [onCell]);
  const handleCell = useCallback((cell: Cell) => onCellRef.current(cell), []);

  // Đang phóng mà gợi ý chỉ vào ô khuất (ô nên đặt, hoặc chỗ quân đang đứng sai): cuộn khung bản đồ
  // để ô nằm giữa khung (không bị số hàng/cột dính mép che). `hint` là object mới mỗi lần bấm Gợi ý
  // nên bấm lại cho cùng ô vẫn cuộn về.
  const zoomed = zoom.zoomed;
  const viewportRef = zoom.viewportRef;
  const placementRef = useRef(board.placement);
  placementRef.current = board.placement;
  useEffect(() => {
    if (!hint || !zoomed) return;
    const target =
      hint.type === "place"
        ? hint.cell
        : hint.type === "wrong"
          ? placementRef.current[hint.piece]
          : undefined;
    if (!target) return;
    viewportRef.current
      ?.querySelector<HTMLElement>(`[data-cell="${cellKey(target)}"]`)
      ?.scrollIntoView({ block: "center", inline: "center", behavior: "smooth" });
  }, [hint, zoomed, viewportRef]);

  // Roving tabindex: cả lưới là MỘT điểm dừng Tab (ô đang trỏ), phím mũi tên / Home / End đi giữa
  // các ô, Enter / Space bấm ô (hành vi sẵn có của <button>).
  const [cursor, setCursor] = useState<Cell>([0, 0]);
  const cursorKey = cellKey([Math.min(cursor[0], n - 1), Math.min(cursor[1], n - 1)]);

  function onGridKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    // Lấy ô từ phần tử đang nhận phím (không chờ state render lại khi bấm phím liên tục).
    const at = (e.target as HTMLElement).closest<HTMLElement>("[data-cell]")?.dataset.cell;
    const [r = cursor[0], c = cursor[1]] = at?.split(",").map(Number) ?? [];
    const moves: Record<string, Cell> = {
      ArrowUp: [Math.max(0, r - 1), c],
      ArrowDown: [Math.min(n - 1, r + 1), c],
      ArrowLeft: [r, Math.max(0, c - 1)],
      ArrowRight: [r, Math.min(n - 1, c + 1)],
      Home: [r, 0],
      End: [r, n - 1],
    };
    const next = moves[e.key];
    if (!next) return;
    e.preventDefault();
    setCursor(next);
    e.currentTarget.querySelector<HTMLElement>(`[data-cell="${cellKey(next)}"]`)?.focus();
  }

  // Phóng: số hàng/cột dính mép khung khi cuộn (nền bảng phấn để không lẫn với bản đồ).
  const sticky = zoom.zoomed ? "sticky z-30 bg-background" : "";
  // Cỡ chữ nhãn phòng theo cỡ ô (giá trị tính lúc chạy); chưa đo được thì theo lớp mặc định.
  const labelStyle: CSSProperties | undefined =
    cellPx > 0 ? { fontSize: Math.min(11, Math.max(7, cellPx * 0.2)) } : undefined;
  // Số hàng/cột co theo cỡ ô (ô nhỏ trên màn thấp thì chữ nhỏ theo), để mỗi số luôn thẳng hàng/cột.
  const lineStyle: CSSProperties | undefined =
    cellPx > 0 ? { fontSize: Math.min(14, Math.max(8, cellPx * 0.55)) } : undefined;

  return (
    // Vùng bản đồ: cỡ do bố cục cha cấp (nội dung đặt tuyệt đối nên không đẩy vùng to ra).
    <div ref={zoom.regionRef} className={cn("relative min-h-40 min-w-0", className)}>
      {/* Khung bản đồ phủ đúng vùng: lúc phóng nội dung to ra và cuộn bên trong khung */}
      <div
        ref={zoom.viewportRef}
        data-board-viewport
        data-zoomed={zoom.zoomed}
        {...zoom.viewportHandlers}
        className={cn(
          // flex + m-auto: bản đồ nằm giữa vùng, tràn thì vẫn cuộn tới được mép trái/trên
          "absolute inset-0 flex select-none",
          zoom.zoomed
            ? "cursor-grab touch-pan-x touch-pan-y overflow-auto overscroll-contain rounded-2xl active:cursor-grabbing"
            : "overflow-hidden",
        )}
      >
        <div
          className="m-auto grid shrink-0 gap-1"
          style={{
            gridTemplateColumns: `${BOARD_LABEL}px ${boardPx}px`,
            gridTemplateRows: `${BOARD_LABEL}px ${boardPx}px`,
          }}
        >
          <span aria-hidden className={cn(sticky, "top-0 left-0 z-40")} />
          {/* Số cột (từ 1) phía trên, số hàng bên trái: manh mối "hàng 2", "cột 3" đọc theo đây */}
          <div
            ref={zoom.colLabelsRef}
            aria-hidden
            className={cn("grid px-1 text-sm", sticky, "top-0")}
            style={{ gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))`, ...lineStyle }}
          >
            {lines.map((i) => (
              <span
                key={i}
                className="flex items-center justify-center font-display leading-none font-bold text-chalk-muted tabular-nums"
              >
                {i}
              </span>
            ))}
          </div>
          <div
            ref={zoom.rowLabelsRef}
            aria-hidden
            className={cn("grid py-1 text-sm", sticky, "left-0")}
            style={{ gridTemplateRows: `repeat(${n}, minmax(0, 1fr))`, ...lineStyle }}
          >
            {lines.map((i) => (
              <span
                key={i}
                className="flex min-h-0 items-center justify-end pr-0.5 font-display leading-none font-bold text-chalk-muted tabular-nums"
              >
                {i}
              </span>
            ))}
          </div>
          <section
            aria-label={t("detective.board.label")}
            className="relative overflow-hidden rounded-2xl border-4 border-sticker bg-paper text-ink shadow-sticker-sm"
            style={{ width: boardPx, height: boardPx }}
          >
            {/* biome-ignore lint/a11y/noStaticElementInteractions: chỉ chuyển phím mũi tên cho các ô (nút) bên trong */}
            <div
              // Lưới ô: lớp con trỏ chơi chung quy đổi toạ độ ô ↔ màn hình theo khung này
              data-board-grid
              className="grid size-full"
              onKeyDown={onGridKeyDown}
              style={{
                gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))`,
                gridTemplateRows: `repeat(${n}, minmax(0, 1fr))`,
              }}
            >
              {layout.cells.map((info) => {
                const [r, c] = info.cell;
                const key = cellKey(info.cell);
                const piece = pieceAt(board.placement, info.cell);
                return (
                  <BoardCell
                    key={key}
                    info={info}
                    text={text}
                    target={def.target}
                    piece={piece}
                    marked={marks.has(key)}
                    lineConflict={conflictRows.has(r) || conflictCols.has(c)}
                    roomConflict={conflictRooms.has(info.room)}
                    pieceBad={piece !== null && conflictPieces.has(piece)}
                    hinted={hintCell !== null && hintCell[0] === r && hintCell[1] === c}
                    isSelected={piece !== null && piece === selected}
                    isDragging={piece !== null && piece === dragging}
                    isHintPiece={piece !== null && piece === hintPiece}
                    mood={piece ? moods[piece] : undefined}
                    locked={locked}
                    tabbable={key === cursorKey}
                    compact={compact}
                    onCell={handleCell}
                    onFocusCell={setCursor}
                    onPiecePointerDown={onPiecePointerDown}
                  />
                );
              })}
            </div>
            {/* Nền nhà: phủ lên màu phòng (nền ô) nhưng dưới hình trong ô (các lớp z-[2] trở lên) */}
            <svg
              aria-hidden
              viewBox={`0 0 ${n} ${n}`}
              preserveAspectRatio="none"
              className="pointer-events-none absolute inset-0 z-[1] size-full"
            >
              <FloorPatternDefs idPrefix={floorId} />
              {floors.map(([room, d]) => (
                <path key={room} d={d} fill={`url(#${floorPatternId(floorId, room)})`} />
              ))}
            </svg>
            <svg
              aria-hidden
              viewBox={`0 0 ${n} ${n}`}
              preserveAspectRatio="none"
              className="pointer-events-none absolute inset-0 z-10 size-full"
            >
              <path
                d={layout.grid}
                fill="none"
                className="stroke-ink/20"
                strokeWidth={1.5}
                strokeDasharray="4 4"
                vectorEffect="non-scaling-stroke"
              />
              <path
                d={layout.walls}
                fill="none"
                className="stroke-ink"
                strokeWidth={compact ? 3.5 : 4.5}
                strokeLinecap="round"
                vectorEffect="non-scaling-stroke"
              />
              {/* Phòng có dữ kiện vụ án đang sai: viền đỏ đứt nét đè lên tường */}
              {[...conflictRooms].map((room) => (
                <path
                  key={room}
                  d={layout.outlines.get(room)}
                  fill="none"
                  className="stroke-destructive"
                  strokeWidth={3.5}
                  strokeDasharray="7 4"
                  strokeLinecap="round"
                  vectorEffect="non-scaling-stroke"
                />
              ))}
            </svg>
            {layout.labels.map(({ key, room, cell }) => (
              <span
                key={key}
                aria-hidden
                className="pointer-events-none absolute z-[5] mt-[3px] ml-[3px] rounded-md bg-paper/85 px-1 py-px text-[9px] leading-tight font-bold whitespace-nowrap text-ink first-letter:uppercase sm:text-[11px]"
                style={{
                  top: `${(cell[0] / n) * 100}%`,
                  left: `${(cell[1] / n) * 100}%`,
                  ...labelStyle,
                }}
              >
                {text.roomName(room)}
              </span>
            ))}
          </section>
        </div>
      </div>
    </div>
  );
});

interface BoardCellProps {
  info: CellInfo;
  text: DetectiveText;
  target: TargetKind;
  piece: PieceId | null;
  marked: boolean;
  lineConflict: boolean;
  roomConflict: boolean;
  pieceBad: boolean;
  hinted: boolean;
  isSelected: boolean;
  isDragging: boolean;
  isHintPiece: boolean;
  mood: Mood | undefined;
  locked: boolean;
  tabbable: boolean;
  compact: boolean;
  onCell(cell: Cell): void;
  onFocusCell(cell: Cell): void;
  onPiecePointerDown(piece: PieceId, e: PointerEvent): void;
}

/** Một ô bản đồ. Props toàn giá trị đơn / hàm ổn định nên chạm một ô chỉ vẽ lại vài ô. */
const BoardCell = memo(function BoardCell({
  info: { cell, room, tint, item, blocked },
  text,
  target,
  piece,
  marked,
  lineConflict,
  roomConflict,
  pieceBad,
  hinted,
  isSelected,
  isDragging,
  isHintPiece,
  mood,
  locked,
  tabbable,
  compact,
  onCell,
  onFocusCell,
  onPiecePointerDown,
}: BoardCellProps) {
  const { t } = useTranslation("arcade");
  const [r, c] = cell;
  const label = [
    t("detective.board.cell", { row: r + 1, col: c + 1, room: text.roomName(room) }),
    item && t(`detective.items.${item}`),
    blocked && t("detective.board.blocked"),
    piece && text.pieceName(piece),
    pieceBad && t("detective.board.conflict"),
    marked && t("detective.board.marked"),
  ]
    .filter(Boolean)
    .join(", ");
  const ring = compact ? "ring-2" : "ring-4";
  return (
    <button
      type="button"
      data-cell={cellKey(cell)}
      // Tiếng nhấc / đặt / gạch ô do màn chơi tự phát theo kết quả (`sound.ts`)
      data-sfx="none"
      aria-label={label}
      aria-pressed={isSelected ? true : undefined}
      tabIndex={tabbable ? 0 : -1}
      disabled={locked}
      onFocus={() => onFocusCell(cell)}
      onClick={() => onCell(cell)}
      className={cn(
        "relative cursor-pointer outline-none focus-visible:z-20 focus-visible:ring-4 focus-visible:ring-ring focus-visible:ring-inset disabled:cursor-default",
        tint,
      )}
    >
      {blocked && (
        <span
          aria-hidden
          className="absolute inset-0 z-[2] bg-[repeating-linear-gradient(135deg,var(--color-ink)_0_1.5px,transparent_1.5px_7px)] opacity-20"
        />
      )}
      {(lineConflict || roomConflict) && (
        <span
          aria-hidden
          className={cn(
            "absolute inset-0 z-[2]",
            lineConflict ? "bg-destructive/25" : "bg-destructive/15",
          )}
        />
      )}
      {item && (
        <ItemArt
          kind={item}
          className={cn(
            "absolute z-[2]",
            piece ? "right-[4%] bottom-[4%] size-[40%] opacity-90" : "inset-[14%]",
          )}
        />
      )}
      {marked && <MarkArt className="absolute inset-[16%] z-[2] opacity-60" />}
      {hinted && (
        <span
          aria-hidden
          className={cn(
            "absolute inset-[6%] z-[2] rounded-xl border-dashed border-analyze motion-safe:animate-pulse",
            compact ? "border-2" : "border-4",
          )}
        />
      )}
      {piece && (
        <span
          data-piece
          onPointerDown={locked ? undefined : (e) => onPiecePointerDown(piece, e)}
          className={cn(
            "absolute inset-[7%] z-10 rounded-full transition-[translate,opacity]",
            !locked && "cursor-grab touch-none active:cursor-grabbing",
            isSelected && cn("-translate-y-1 bg-sun/60 ring-sun", ring),
            pieceBad && cn("bg-destructive/25 ring-destructive", ring),
            isHintPiece && cn("ring-analyze motion-safe:animate-pulse", ring),
            isDragging && "opacity-30",
          )}
        >
          <PieceToken
            piece={piece}
            target={target}
            mood={mood ?? (pieceBad ? "sad" : "idle")}
            fill
          />
        </span>
      )}
    </button>
  );
});
