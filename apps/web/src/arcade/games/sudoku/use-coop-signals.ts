import type { ArcadeErrorPayload, SudokuState } from "@brain-rizz/arcade";
import { useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { onArcadeSignal, useArcadeRoom } from "@/arcade/coop";
import { playSfx } from "@/features/sfx";
import { sudokuSfx } from "./sound";
import { useLevelText } from "./use-level-text";

/** Sự kiện "mở ván" và state ván mới cách nhau quá lâu thì coi như không liên quan. */
const START_MATCH_MS = 3_000;
const EVENT_TOAST = { position: "top-center" } as const;
/** Lý do bị từ chối mà màn chơi đã tự báo bằng tiếng (ô cho sẵn / đã đúng / đã giải): không toast. */
const QUIET_REASONS = new Set(["given", "locked", "solved"]);

const currentGame = () => useArcadeRoom.getState().game as SudokuState | null;
const isSelf = (id: string) => id === useArcadeRoom.getState().sessionId;

interface RoomSignalHandlers {
  /** Mất phòng ngoài ý muốn (đã về trạng thái không ở phòng). */
  onLost(): void;
  /** Có ván mới trong phòng (state ván mới đã về). */
  onStart(): void;
}

/**
 * Tin một lần của phòng ở cấp trang (CR-030): ai mở ván mới, ai xoá hết bảng (toast), lệnh bị từ
 * chối, mất phòng. Sự kiện `start` thường tới trước state ván mới nên ghép hai thứ lại rồi mới báo
 * (giống Phá Án). Hiệu ứng trên bảng (sai, gợi ý, giải xong) ở `useCoopBoardEvents`.
 */
export function useRoomSignals(handlers: RoomSignalHandlers) {
  const { t } = useTranslation("arcade");
  const { line } = useLevelText();
  const handlersRef = useRef(handlers);
  useEffect(() => {
    handlersRef.current = handlers;
  }, [handlers]);

  useEffect(() => {
    const nameOf = (id: string) => useArcadeRoom.getState().players[id]?.name ?? t("coop.someone");

    let pendingStart: { actor: string; at: number } | null = null;
    let newGame: { game: SudokuState; at: number } | null = null;
    let seenStartedAt = currentGame()?.startedAt ?? null;

    const flushStart = () => {
      if (!pendingStart || !newGame) return;
      if (Math.abs(pendingStart.at - newGame.at) > START_MATCH_MS) return;
      const { actor } = pendingStart;
      const { game } = newGame;
      pendingStart = null;
      newGame = null;
      handlersRef.current.onStart();
      if (isSelf(actor)) return;
      sudokuSfx.hint();
      toast(
        t("sudoku.coop.events.start", {
          name: nameOf(actor),
          line: line(game.mode, game.difficulty),
        }),
        EVENT_TOAST,
      );
    };

    const unsubscribeState = useArcadeRoom.subscribe((s) => {
      const game = s.game as SudokuState | null;
      const startedAt = game?.startedAt ?? null;
      if (startedAt === seenStartedAt) return;
      seenStartedAt = startedAt;
      if (!game) return;
      newGame = { game, at: Date.now() };
      flushStart();
    });

    const onError = (error: ArcadeErrorPayload) => {
      if (error.code === "rejected" && error.reason && QUIET_REASONS.has(error.reason)) return;
      playSfx("error");
      const reasons = t("sudoku.coop.reasons", { returnObjects: true }) as Record<
        string,
        string | undefined
      >;
      const reason = error.code === "rejected" && error.reason ? reasons[error.reason] : undefined;
      toast.error(reason ?? t(`coop.commandErrors.${error.code}`), EVENT_TOAST);
    };

    const unsubscribeSignals = onArcadeSignal((signal) => {
      if (signal.type === "event") {
        const event = signal.event;
        if (event.kind === "start") {
          pendingStart = { actor: event.actor, at: Date.now() };
          flushStart();
        } else if (event.kind === "reset" && !isSelf(event.actor)) {
          toast(t("sudoku.coop.events.reset", { name: nameOf(event.actor) }), EVENT_TOAST);
        }
      } else if (signal.type === "error") onError(signal.error);
      else handlersRef.current.onLost();
    });

    return () => {
      unsubscribeState();
      unsubscribeSignals();
    };
  }, [t, line]);
}

interface BoardEventHandlers {
  /** Có người điền sai (`self` = mình). */
  onMistake(cell: number, value: number, self: boolean): void;
  /** Có người dùng gợi ý. */
  onHint(cell: number, value: number, self: boolean): void;
  onSolved(): void;
  /** Có người xoá hết bảng. */
  onReset(): void;
}

/** Sự kiện trên bảng của ván chung (sai / gợi ý / giải xong / xoá hết) → hiệu ứng ô + tiếng. */
export function useCoopBoardEvents(handlers: BoardEventHandlers) {
  const handlersRef = useRef(handlers);
  useEffect(() => {
    handlersRef.current = handlers;
  }, [handlers]);

  useEffect(
    () =>
      onArcadeSignal((signal) => {
        if (signal.type !== "event") return;
        const { kind, actor, data } = signal.event;
        const d = data as { cell?: unknown; value?: unknown } | undefined;
        const cell = typeof d?.cell === "number" ? d.cell : null;
        const value = typeof d?.value === "number" ? d.value : 0;
        const h = handlersRef.current;
        if (kind === "mistake" && cell !== null) h.onMistake(cell, value, isSelf(actor));
        else if (kind === "hint" && cell !== null) h.onHint(cell, value, isSelf(actor));
        else if (kind === "solved") h.onSolved();
        else if (kind === "reset") h.onReset();
      }),
    [],
  );
}
