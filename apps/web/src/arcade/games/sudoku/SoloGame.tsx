import type { SudokuPuzzle } from "@brain-rizz/arcade";
import { LayoutGridIcon, LoaderCircleIcon, RotateCcwIcon, UsersIcon } from "lucide-react";
import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { prepareArcadeRoom } from "@/arcade/coop";
import { Button } from "@/components/ui/button";
import { useReducedMotion } from "@/features/motion";
import { cellRC, digitsLeft, emptyCount, moveCell } from "./board-geometry";
import { Board, type CellAnim } from "./components/Board";
import { Clock, NumberPad, Tools } from "./components/Controls";
import { WinPanel } from "./components/Panels";
import { PlayFrame, StatsBox, StatusLine, useSideLayout } from "./components/PlayFrame";
import { hintCellFor, initialSolo, isTouched, soloReduce, valuesString } from "./play-state";
import { sudokuSfx } from "./sound";
import { Stopwatch } from "./stopwatch";
import type { SudokuProgress } from "./storage";
import { useLevelText } from "./use-level-text";
import { type KeyCommand, useSudokuKeys } from "./use-sudoku-keys";

/** Bảng đang chơi một mình, mang sang phòng khi bấm "Chơi cùng bạn" giữa ván. */
export interface SoloCarry {
  /** 81 ký tự; `undefined` khi chưa điền gì (phòng mở bảng gốc). */
  entries?: string;
  notes: number[];
  elapsed: number;
}

interface SoloGameProps {
  puzzle: SudokuPuzzle;
  levelId: string;
  /** Ván dở của đúng đề này (cùng seed). */
  saved: SudokuProgress | undefined;
  onProgress(levelId: string, progress: SudokuProgress): void;
  /** Ghi nhận giải xong, trả kỷ lục sau khi cập nhật. */
  onSolved(levelId: string, ms: number): { best: number; newBest: boolean; prev?: number };
  onNewGame(): void;
  onExit(): void;
  onHowTo(): void;
  /** "Chơi cùng bạn": mở phòng với bảng này. */
  onPlayTogether(carry: SoloCarry): void;
  coopBusy: boolean;
}

interface Done {
  time: number;
  newBest: boolean;
  prev?: number;
}

/**
 * Chơi một mình (CR-030): luật ở `soloReduce` (bọc `applySudoku` dùng chung với server), thêm ghi
 * chú bút chì, Hoàn tác, ghi chú tự động. Đồng hồ trên máy (dừng khi ẩn tab), lưu ván dở theo tổ hợp
 * chế độ × độ khó (chỉ khi đã đụng vào ván), màn thắng thay chỗ công cụ + phím số.
 */
export function SoloGame({
  puzzle,
  levelId,
  saved,
  onProgress,
  onSolved,
  onNewGame,
  onExit,
  onHowTo,
  onPlayTogether,
  coopBusy,
}: SoloGameProps) {
  const { t } = useTranslation("arcade");
  const { line } = useLevelText();
  const side = useSideLayout();
  const reduced = useReducedMotion();
  const [play, dispatch] = useReducer(soloReduce, undefined, () =>
    initialSolo(
      puzzle,
      saved
        ? {
            values: saved.values,
            notes: saved.notes,
            mistakes: saved.mistakes,
            hints: saved.hints,
          }
        : null,
      Date.now(),
    ),
  );
  const { game, notes } = play;
  const [watch] = useState(() => new Stopwatch(saved?.elapsed ?? 0));
  const [selected, setSelected] = useState<number | null>(null);
  const [notesMode, setNotesMode] = useState(false);
  const [anim, setAnim] = useState<CellAnim | null>(null);
  const [live, setLive] = useState("");
  const [done, setDone] = useState<Done | null>(null);
  const solved = game.solvedAt !== null;

  // Đồng hồ: chạy khi đang chơi và tab đang hiện; ẩn tab / giải xong thì dừng.
  useEffect(() => {
    if (solved) {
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
  }, [watch, solved]);

  // Lưu ván dở: mỗi lần bảng / ghi chú đổi, lúc rời màn và lúc ẩn / đóng trang (giữ thời gian đã
  // chơi). Chưa đụng vào ván thì không lưu (không tạo ván dở rỗng); giải xong thì thôi.
  const finished = useRef(false);
  const persist = useCallback(() => {
    if (finished.current || !isTouched(play)) return;
    onProgress(levelId, {
      seed: puzzle.seed,
      values: valuesString(play.game.values),
      notes: play.notes,
      mistakes: play.game.mistakes,
      hints: play.game.hints,
      elapsed: Math.round(watch.elapsed()),
      at: Date.now(),
    });
  }, [play, levelId, puzzle.seed, onProgress, watch]);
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

  // Thay đổi gần nhất → tiếng, hiệu ứng ô, câu đọc màn hình.
  const last = play.last;
  // biome-ignore lint/correctness/useExhaustiveDependencies: chỉ chạy theo `seq` của thay đổi mới
  useEffect(() => {
    if (!last) return;
    const { kind, cell, value } = last;
    const at = cell === null ? null : cellRC(cell);
    switch (kind) {
      case "fill":
        if (last.digitDone) sudokuSfx.digitDone();
        else sudokuSfx.fill();
        if (cell !== null) setAnim({ cell, kind: "pop", seq: last.seq });
        return;
      case "mistake":
        sudokuSfx.wrong();
        if (cell !== null) setAnim({ cell, kind: "shake", seq: last.seq });
        if (at) setLive(t("sudoku.live.mistake", { n: value, row: at[0] + 1, col: at[1] + 1 }));
        return;
      case "hint":
        sudokuSfx.hint();
        if (cell !== null) {
          setAnim({ cell, kind: "flash", seq: last.seq });
          setSelected(cell);
        }
        if (at) setLive(t("sudoku.live.hint", { n: value, row: at[0] + 1, col: at[1] + 1 }));
        return;
      case "erase":
      case "undo":
        sudokuSfx.erase();
        return;
      case "note":
      case "auto":
        sudokuSfx.note();
        return;
      case "blocked":
        sudokuSfx.blocked();
        return;
      case "solved":
        if (cell !== null) setAnim({ cell, kind: "pop", seq: last.seq });
        return;
    }
  }, [last?.seq]);

  // Giải xong: dừng đồng hồ, ghi kỷ lục, hiện thẻ thắng.
  // biome-ignore lint/correctness/useExhaustiveDependencies: chỉ chạy một lần khi vừa giải xong
  useEffect(() => {
    if (!solved || finished.current) return;
    finished.current = true;
    watch.pause();
    const time = Math.round(watch.elapsed());
    sudokuSfx.solved();
    setLive(t("sudoku.live.solved"));
    const r = onSolved(levelId, time);
    setDone({ time, newBest: r.newBest, prev: r.prev });
  }, [solved]);

  // ------------------------------------------------------------ thao tác

  const input = useCallback(
    (digit: number, note: boolean) => {
      if (selected === null) {
        sudokuSfx.blocked();
        return;
      }
      dispatch({ type: "input", cell: selected, digit, note, now: Date.now() });
    },
    [selected],
  );
  const erase = useCallback(() => {
    if (selected !== null) dispatch({ type: "erase", cell: selected });
  }, [selected]);
  const hint = useCallback(() => {
    const cell = hintCellFor(puzzle, play.game.values, selected);
    dispatch(
      cell === undefined
        ? { type: "hint", now: Date.now() }
        : { type: "hint", cell, now: Date.now() },
    );
  }, [puzzle, play.game.values, selected]);
  const undo = useCallback(() => dispatch({ type: "undo" }), []);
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
          undo();
          return;
      }
    },
    [input, erase, hint, undo, notesMode],
  );
  useSudokuKeys(!solved, onKey);

  const left = useMemo(() => digitsLeft(game.values, puzzle.solution), [game.values, puzzle]);
  const empty = emptyCount(game.values);
  const motion = !reduced;

  const playTogether = (
    <Button
      variant="chalk"
      className="h-11 shrink-0 rounded-full px-3 text-base max-md:size-11 max-md:px-0"
      aria-label={t("sudoku.coop.inviteAria")}
      title={t("sudoku.coop.invite")}
      disabled={coopBusy || solved}
      onPointerEnter={prepareArcadeRoom}
      onFocus={prepareArcadeRoom}
      onClick={() =>
        onPlayTogether({
          entries: isTouched(play) ? valuesString(game.values) : undefined,
          notes: play.notes,
          elapsed: Math.round(watch.elapsed()),
        })
      }
    >
      {coopBusy ? (
        <LoaderCircleIcon aria-hidden className="motion-safe:animate-spin" />
      ) : (
        <UsersIcon aria-hidden />
      )}
      <span className="max-md:hidden">
        {coopBusy ? t("sudoku.coop.creating") : t("sudoku.coop.invite")}
      </span>
    </Button>
  );

  const autoNotes = notesMode && !solved ? () => dispatch({ type: "autoNotes" }) : undefined;

  return (
    <PlayFrame
      line={line(puzzle.mode, puzzle.difficulty)}
      killer={puzzle.mode === "killer"}
      side={side}
      backLabel={t("sudoku.back")}
      onBack={onExit}
      onHowTo={onHowTo}
      headerExtra={playTogether}
      clock={<Clock watch={watch} />}
      board={(metrics) => (
        <Board
          puzzle={puzzle}
          values={game.values}
          notes={notes}
          selected={selected}
          metrics={metrics}
          anim={anim}
          motion={motion}
          done={solved}
          onSelect={select}
        />
      )}
      status={<StatusLine mistakes={game.mistakes} empty={empty} onAutoNotes={autoNotes} />}
      statsBox={
        <StatsBox
          mistakes={game.mistakes}
          hints={game.hints}
          empty={empty}
          onAutoNotes={autoNotes}
        />
      }
      controls={
        done ? (
          <WinPanel
            mode={puzzle.mode}
            side={side}
            team={false}
            time={done.time}
            mistakes={game.mistakes}
            hints={game.hints}
            newBest={done.newBest}
            prevBest={done.prev}
            motion={motion}
            actions={
              <>
                <Button size="sm" className="h-11 flex-1 text-base" onClick={onNewGame}>
                  <RotateCcwIcon aria-hidden />
                  {t("sudoku.win.again")}
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  className="h-11 flex-1 text-base"
                  data-sfx="back"
                  onClick={onExit}
                >
                  <LayoutGridIcon aria-hidden />
                  {t("sudoku.win.select")}
                </Button>
              </>
            }
          />
        ) : (
          <>
            <Tools
              undo={{ enabled: play.past.length > 0, run: undo }}
              notesMode={notesMode}
              side={side}
              onErase={erase}
              onToggleNotes={() => setNotesMode((n) => !n)}
              onHint={hint}
            />
            <NumberPad
              left={left}
              notesMode={notesMode}
              side={side}
              onDigit={(d) => input(d, notesMode)}
            />
          </>
        )
      }
      live={live}
    />
  );
}
