import {
  candidatesOf,
  type SudokuAction,
  type SudokuPuzzle,
  type SudokuState,
  sudokuFocusCell,
  sudokuFocusTarget,
} from "@brain-rizz/arcade";
import { LayoutGridIcon, LogOutIcon, RotateCcwIcon } from "lucide-react";
import { type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  CursorLayer,
  type CursorPoint,
  type CursorSpot,
  sendArcadeAction,
  sendArcadeFocus,
  sortedPlayers,
  useArcadeFocus,
  useArcadeRoom,
  useCursorSender,
} from "@/arcade/coop";
import { Button } from "@/components/ui/button";
import { useReducedMotion } from "@/features/motion";
import { avatarColor } from "@/lib/avatar";
import { cellRC, digitsLeft, emptyCount, isWrongAt, moveCell } from "./board-geometry";
import { Board, type CellAnim, type PeerMark } from "./components/Board";
import { Clock, ConnectBanner, NumberPad, Tools } from "./components/Controls";
import { ErrorPanel, PlayersCard, WinPanel } from "./components/Panels";
import { PlayFrame, StatsBox, StatusLine, useSideLayout } from "./components/PlayFrame";
import {
  type Box,
  contains,
  fromBoard,
  fromPad,
  SURFACE_BOARD,
  SURFACE_PAD,
  toBoard,
  toPad,
} from "./cursor-surfaces";
import { hintCellFor, maskOf, noteBit, notesAfterBoard } from "./play-state";
import { sudokuSfx } from "./sound";
import { useCoopBoardEvents } from "./use-coop-signals";
import { useLevelText } from "./use-level-text";
import { type KeyCommand, useSudokuKeys } from "./use-sudoku-keys";

/** Giai đoạn kết nối của màn chơi chung. */
export type CoopPhase = "connecting" | "online" | "reconnecting" | "error";

export interface CoopError {
  /** Mã phòng (vào bằng link / mất phòng); `null` = tạo phòng không được. */
  code: string | null;
  reason: string;
  busy: boolean;
  onRetry(): void;
  onSolo(): void;
}

interface CoopGameProps {
  puzzle: SudokuPuzzle;
  /** State ván chung (server gửi) hoặc bảng xem trước lúc đang nối / lỗi. */
  game: SudokuState;
  phase: CoopPhase;
  /** Đồng hồ đứng yên (đang nối / lỗi): thời gian đã chơi của bảng xem trước; `null` = chưa biết. */
  frozenElapsed?: number | null;
  error?: CoopError;
  initialNotes?: readonly number[];
  /** Ghi chú đổi (trang cất vào sessionStorage để F5 còn). */
  onNotesChange?(notes: readonly number[]): void;
  /** Chip phòng / chip đang nối trên hàng đầu. */
  roomChip: ReactNode;
  isHost: boolean;
  /** Chủ phòng: ván mới cùng chế độ / độ khó (sau khi thắng). */
  onNewGame(): void;
  /** Về màn chọn (chủ phòng chọn ván khác; người khác xem). */
  onBrowse(): void;
  onLeave(): void;
  onHowTo(): void;
}

const NO_NOTES: readonly number[] = new Array<number>(81).fill(0);
/** Đệm (px) giữ con trỏ trong khung. */
const EDGE = 6;

const padKeys = (root: Element): (Box | null)[] => {
  const pad = root.querySelector("[data-sudoku-pad]");
  return [1, 2, 3, 4, 5, 6, 7, 8, 9].map(
    (d) => pad?.querySelector(`[data-pad-key="${d}"]`)?.getBoundingClientRect() ?? null,
  );
};

/**
 * Chơi chung (ADR 0020/0021, CR-030): bảng là state chung của phòng; điền / xoá / gợi ý / xoá hết
 * gửi lên server, bảng đổi khi server gửi state mới. Ghi chú, ô đang chọn, chế độ ghi chú là của
 * riêng máy này; ô đang chọn gửi cho cả phòng bằng tin `focus` (bạn thấy viền + chấm màu ghế).
 * Không có Hoàn tác. Đang nối phòng: bảng vẽ ngay từ seed, chọn ô + ghi chú dùng được, điền / gợi ý
 * khoá. Con trỏ: mặt `board` (đơn vị ô) và `pad` (chỉ số phím).
 */
export function CoopGame({
  puzzle,
  game,
  phase,
  frozenElapsed = null,
  error,
  initialNotes,
  onNotesChange,
  roomChip,
  isHost,
  onNewGame,
  onBrowse,
  onLeave,
  onHowTo,
}: CoopGameProps) {
  const { t } = useTranslation("arcade");
  const { line, modeName, difficultyName } = useLevelText();
  const side = useSideLayout();
  const reduced = useReducedMotion();
  const players = useArcadeRoom((s) => s.players);
  const self = useArcadeRoom((s) => s.sessionId);
  const clockOffset = useArcadeRoom((s) => s.clockOffset);
  const focus = useArcadeFocus();
  const playRef = useRef<HTMLDivElement>(null);
  const live = phase === "online" || phase === "reconnecting";
  const solved = game.solvedAt !== null;
  const selfSeat = self ? (players[self]?.color ?? null) : null;

  const [selected, setSelected] = useState<number | null>(null);
  const [notesMode, setNotesMode] = useState(false);
  const [notes, setNotes] = useState<readonly number[]>(() =>
    initialNotes?.length === 81 ? initialNotes : NO_NOTES,
  );
  const [anim, setAnim] = useState<CellAnim | null>(null);
  const [liveText, setLiveText] = useState("");
  const seq = useRef(0);
  const bump = useCallback((cell: number, kind: CellAnim["kind"]) => {
    seq.current += 1;
    setAnim({ cell, kind, seq: seq.current });
  }, []);

  // Ghi chú đổi → trang cất lại (F5 trong phòng còn ghi chú).
  const notesCb = useRef(onNotesChange);
  useEffect(() => {
    notesCb.current = onNotesChange;
  }, [onNotesChange]);
  useEffect(() => {
    notesCb.current?.(notes);
  }, [notes]);

  // Bảng đổi (mình hoặc bạn điền): ô mới có số thì nảy, dọn ghi chú liên quan.
  const prevValues = useRef(game.values);
  useEffect(() => {
    const prev = prevValues.current;
    prevValues.current = game.values;
    if (prev === game.values) return;
    setNotes((n) => notesAfterBoard(puzzle, n, prev, game.values));
    let changed = -1;
    for (let i = 0; i < 81; i++) {
      if ((game.values[i] ?? 0) !== 0 && game.values[i] !== prev[i]) changed = i;
    }
    if (changed >= 0 && !isWrongAt(game.values, puzzle.solution, changed)) bump(changed, "pop");
  }, [game.values, puzzle, bump]);

  // Ô đang chọn → cả phòng (tin `focus`); rời màn / lỗi thì bỏ.
  useEffect(() => {
    if (phase === "error") {
      sendArcadeFocus(null);
      return;
    }
    sendArcadeFocus(selected === null || solved ? null : sudokuFocusTarget(selected));
  }, [selected, phase, solved]);
  useEffect(() => () => sendArcadeFocus(null), []);

  useCoopBoardEvents({
    onMistake: useCallback(
      (cell: number, value: number, me: boolean) => {
        if (me) sudokuSfx.wrong();
        else sudokuSfx.peerWrong();
        bump(cell, "shake");
        const [r, c] = cellRC(cell);
        setLiveText(t("sudoku.live.mistake", { n: value, row: r + 1, col: c + 1 }));
      },
      [t, bump],
    ),
    onHint: useCallback(
      (cell: number, value: number, me: boolean) => {
        sudokuSfx.hint();
        bump(cell, "flash");
        if (me) setSelected(cell);
        const [r, c] = cellRC(cell);
        setLiveText(t("sudoku.live.hint", { n: value, row: r + 1, col: c + 1 }));
      },
      [t, bump],
    ),
    onSolved: useCallback(() => {
      sudokuSfx.solved();
      setLiveText(t("sudoku.live.solved"));
    }, [t]),
    onReset: useCallback(() => {
      sudokuSfx.erase();
      setNotes(NO_NOTES);
    }, []),
  });

  // ------------------------------------------------------------ thao tác

  const send = useCallback((action: SudokuAction) => sendArcadeAction(action), []);
  const fillLocked = phase !== "online";
  /** Ô không đổi được (cho sẵn / đã đúng). */
  const fixed = useCallback(
    (cell: number) =>
      puzzle.givens[cell] !== 0 || (game.values[cell] ?? 0) === puzzle.solution[cell],
    [puzzle, game.values],
  );

  const input = useCallback(
    (digit: number, note: boolean) => {
      if (selected === null || solved) {
        sudokuSfx.blocked();
        return;
      }
      if (note) {
        if ((game.values[selected] ?? 0) !== 0) {
          sudokuSfx.blocked();
          return;
        }
        setNotes((n) => n.map((m, i) => (i === selected ? m ^ noteBit(digit) : m)));
        sudokuSfx.note();
        return;
      }
      if (fillLocked) return;
      if (fixed(selected)) {
        sudokuSfx.blocked();
        return;
      }
      if (game.values[selected] === digit) return;
      sudokuSfx.fill();
      send({ type: "set", cell: selected, value: digit });
    },
    [selected, solved, game.values, fillLocked, fixed, send],
  );

  const erase = useCallback(() => {
    if (selected === null || solved) return;
    const v = game.values[selected] ?? 0;
    if (v === 0) {
      if (!notes[selected]) return;
      setNotes((n) => n.map((m, i) => (i === selected ? 0 : m)));
      sudokuSfx.erase();
      return;
    }
    if (fixed(selected)) {
      sudokuSfx.blocked();
      return;
    }
    if (fillLocked) return;
    sudokuSfx.erase();
    send({ type: "erase", cell: selected });
  }, [selected, solved, game.values, notes, fixed, fillLocked, send]);

  const hint = useCallback(() => {
    if (fillLocked || solved) return;
    const cell = hintCellFor(puzzle, game.values, selected);
    send(cell === undefined ? { type: "hint" } : { type: "hint", cell });
  }, [fillLocked, solved, puzzle, game.values, selected, send]);

  const autoNotes = useCallback(() => {
    setNotes(
      game.values.map((v, i) => (v === 0 ? maskOf(candidatesOf(game.values, i, puzzle.cages)) : 0)),
    );
    sudokuSfx.note();
  }, [game.values, puzzle.cages]);

  const select = useCallback((cell: number) => {
    setSelected(cell);
    sudokuSfx.select();
  }, []);

  const onKey = useCallback(
    (cmd: KeyCommand) => {
      switch (cmd.type) {
        case "digit":
          input(cmd.digit, cmd.note || notesMode);
          return;
        case "move":
          setSelected((s) => moveCell(s, cmd.key));
          return;
        case "erase":
          erase();
          return;
        case "notes":
          setNotesMode((n) => !n);
          return;
        case "hint":
          hint();
          return;
        case "undo":
          return;
      }
    },
    [input, erase, hint, notesMode],
  );
  useSudokuKeys(!solved, onKey);

  // ------------------------------------------------------------ bạn cùng phòng

  const others = useMemo(
    () =>
      sortedPlayers(players)
        .filter(([id, p]) => id !== self && p.connected)
        .map(([id, p]) => ({ id, name: p.name, color: avatarColor(p.color) })),
    [players, self],
  );
  const peers = useMemo(() => {
    const map = new Map<number, PeerMark[]>();
    if (!live || solved) return map;
    for (const o of others) {
      const cell = sudokuFocusCell(focus[o.id] ?? null);
      if (cell === null) continue;
      const list = map.get(cell) ?? [];
      list.push(o);
      map.set(cell, list);
    }
    return map;
  }, [others, focus, live, solved]);

  const filled = useMemo(() => {
    const out = new Map<number, number>();
    game.by.forEach((seat, i) => {
      if (seat === null || puzzle.givens[i] !== 0 || game.values[i] !== puzzle.solution[i]) return;
      out.set(seat, (out.get(seat) ?? 0) + 1);
    });
    return out;
  }, [game.by, game.values, puzzle]);

  const focusCells = useMemo(() => {
    const out: Record<string, number | null> = {};
    for (const id of Object.keys(players)) {
      out[id] = id === self ? selected : sudokuFocusCell(focus[id] ?? null);
    }
    return out;
  }, [players, self, selected, focus]);

  // ------------------------------------------------------------ con trỏ

  const locate = useCallback((cx: number, cy: number): CursorSpot | null => {
    const root = playRef.current;
    if (!root) return null;
    const pad = root.querySelector("[data-sudoku-pad]");
    if (pad && contains(pad.getBoundingClientRect(), cx, cy)) {
      const spot = toPad(padKeys(root), cx, cy);
      if (spot) return { surface: SURFACE_PAD, ...spot };
    }
    const grid = root.querySelector("[data-board-grid]");
    if (!grid) return null;
    return { surface: SURFACE_BOARD, ...toBoard(grid.getBoundingClientRect(), cx, cy) };
  }, []);

  const resolve = useCallback((surface: string, x: number, y: number): CursorPoint | null => {
    const root = playRef.current;
    if (!root) return null;
    if (surface === SURFACE_PAD) return fromPad(padKeys(root), x, y);
    if (surface !== SURFACE_BOARD) return null;
    const grid = root.querySelector("[data-board-grid]");
    if (!grid) return null;
    const p = fromBoard(grid.getBoundingClientRect(), x, y);
    const box = root.getBoundingClientRect();
    return {
      x: Math.min(Math.max(p.x, box.left + EDGE), box.right - EDGE),
      y: Math.min(Math.max(p.y, box.top + EDGE), box.bottom - EDGE),
    };
  }, []);

  useCursorSender({
    enabled: phase === "online",
    areaRef: playRef,
    locate,
    touchDragging: false,
  });

  // ------------------------------------------------------------ hiển thị

  const watch = useMemo(
    () =>
      live
        ? {
            elapsed: () =>
              Math.max(0, (game.solvedAt ?? Date.now() + clockOffset) - game.startedAt),
          }
        : { elapsed: () => frozenElapsed },
    [live, game.solvedAt, game.startedAt, clockOffset, frozenElapsed],
  );
  const left = useMemo(() => digitsLeft(game.values, puzzle.solution), [game.values, puzzle]);
  const empty = emptyCount(game.values);
  const motion = !reduced;
  const showAuto = notesMode && !solved && phase !== "error";

  const banner =
    phase === "connecting" ? (
      <ConnectBanner text={t("sudoku.connecting")} />
    ) : phase === "reconnecting" ? (
      <ConnectBanner text={t("coop.reconnecting")} />
    ) : null;

  const seats = sortedPlayers(players).map(([id, p]) => ({
    id,
    name: p.name,
    seat: p.color,
    cells: filled.get(p.color) ?? 0,
  }));

  let controls: ReactNode;
  if (phase === "error" && error) {
    controls = (
      <ErrorPanel
        code={error.code}
        reason={error.reason}
        busy={error.busy}
        onRetry={error.onRetry}
        onSolo={error.onSolo}
        retryLabel={t("sudoku.error.retry")}
        soloLabel={t("sudoku.error.solo")}
      />
    );
  } else if (solved) {
    controls = (
      <WinPanel
        mode={puzzle.mode}
        side={side}
        team
        time={Math.max(0, (game.solvedAt ?? game.startedAt) - game.startedAt)}
        mistakes={game.mistakes}
        hints={game.hints}
        seats={seats}
        motion={motion}
        actions={
          isHost ? (
            <>
              <Button size="sm" className="h-11 flex-1 text-base" onClick={onNewGame}>
                <RotateCcwIcon aria-hidden />
                {t("sudoku.win.again")}
              </Button>
              <Button
                variant="outline"
                size="sm"
                className="h-11 flex-1 text-base"
                onClick={onBrowse}
              >
                <LayoutGridIcon aria-hidden />
                {t("sudoku.win.select")}
              </Button>
            </>
          ) : (
            <>
              <p className="w-full text-sm font-semibold">{t("sudoku.coop.waitHost")}</p>
              <Button
                variant="outline"
                size="sm"
                className="h-11 text-base"
                data-sfx="back"
                onClick={onLeave}
              >
                <LogOutIcon aria-hidden />
                {t("coop.leave")}
              </Button>
            </>
          )
        }
      />
    );
  } else {
    controls = (
      <>
        <Tools
          notesMode={notesMode}
          hintLocked={fillLocked}
          side={side}
          onErase={erase}
          onToggleNotes={() => setNotesMode((n) => !n)}
          onHint={hint}
        />
        <NumberPad
          left={left}
          notesMode={notesMode}
          fillLocked={fillLocked}
          side={side}
          onDigit={(d) => input(d, notesMode)}
        />
      </>
    );
  }

  return (
    <>
      <PlayFrame
        line={line(puzzle.mode, puzzle.difficulty)}
        lineWide={t("sudoku.lineCoop", {
          mode: modeName(puzzle.mode),
          difficulty: difficultyName(puzzle.difficulty),
        })}
        killer={puzzle.mode === "killer"}
        side={side}
        backLabel={t("sudoku.back")}
        onBack={phase === "error" || phase === "connecting" ? onLeave : onBrowse}
        onHowTo={onHowTo}
        headerExtra={roomChip}
        clock={<Clock watch={watch} />}
        board={(metrics) => (
          <Board
            puzzle={puzzle}
            values={game.values}
            by={game.by}
            selfSeat={selfSeat}
            seatColor={avatarColor}
            notes={notes}
            selected={selected}
            peers={peers}
            metrics={metrics}
            anim={anim}
            motion={motion}
            done={solved}
            onSelect={select}
          />
        )}
        status={
          banner ?? (
            <StatusLine
              mistakes={game.mistakes}
              empty={empty}
              peers={others}
              onAutoNotes={showAuto ? autoNotes : undefined}
            />
          )
        }
        statsBox={
          banner ?? (
            <StatsBox
              mistakes={game.mistakes}
              hints={game.hints}
              empty={empty}
              onAutoNotes={showAuto ? autoNotes : undefined}
            />
          )
        }
        controls={controls}
        players={
          live && <PlayersCard players={players} self={self} focus={focusCells} filled={filled} />
        }
        live={liveText}
        playRef={playRef}
      />
      {live && <CursorLayer players={players} self={self} resolve={resolve} />}
    </>
  );
}
