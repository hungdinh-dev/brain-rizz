import type { ArcadeErrorPayload, JigsawState } from "@brain-rizz/arcade";
import { useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { onArcadeSignal, useArcadeRoom } from "@/arcade/coop";
import { playSfx } from "@/features/sfx";
import { useLevelText } from "./use-level-text";

/** Sự kiện "mở ván" và state ván mới cách nhau quá lâu thì coi như không liên quan. */
const START_MATCH_MS = 3_000;
const EVENT_TOAST = { position: "top-center" } as const;
/** Lệnh bị từ chối mà bàn tự vẽ lại theo state (nhóm vừa gộp / khoá, đã xong): không toast. */
const QUIET_REASONS = new Set(["no-group", "placed", "solved"]);

const currentGame = () => useArcadeRoom.getState().game as JigsawState | null;
const isSelf = (id: string) => id === useArcadeRoom.getState().sessionId;

interface RoomSignalHandlers {
  /** Mất phòng ngoài ý muốn (đã về trạng thái không ở phòng). */
  onLost(): void;
  /** Có ván mới trong phòng (state ván mới đã về). */
  onStart(): void;
}

/**
 * Tin một lần của phòng ở cấp trang (CR-031): ai mở ván mới, ai rải lại bàn (toast nêu tên), lệnh bị
 * từ chối, mất phòng. Sự kiện `start` thường tới trước state ván mới nên ghép hai thứ lại rồi mới báo
 * (như Sudoku). Tiếng / câu đọc trên bàn ở `CoopGame`.
 */
export function useRoomSignals(handlers: RoomSignalHandlers) {
  const { t } = useTranslation("arcade");
  const { pair } = useLevelText();
  const handlersRef = useRef(handlers);
  useEffect(() => {
    handlersRef.current = handlers;
  }, [handlers]);

  useEffect(() => {
    const nameOf = (id: string) => useArcadeRoom.getState().players[id]?.name ?? t("coop.someone");

    let pendingStart: { actor: string; at: number } | null = null;
    let newGame: { game: JigsawState; at: number } | null = null;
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
      playSfx("reveal");
      toast(
        t("jigsaw.coop.events.start", {
          name: nameOf(actor),
          line: pair(game.picture, game.difficulty),
        }),
        EVENT_TOAST,
      );
    };

    const unsubscribeState = useArcadeRoom.subscribe((s) => {
      const game = s.game as JigsawState | null;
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
      const reasons = t("jigsaw.coop.reasons", { returnObjects: true }) as Record<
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
          // Ai trong phòng cũng rải lại được: báo tên người vừa rải để cả phòng biết.
          toast(t("jigsaw.coop.events.reset", { name: nameOf(event.actor) }), EVENT_TOAST);
        }
      } else if (signal.type === "error") onError(signal.error);
      else handlersRef.current.onLost();
    });

    return () => {
      unsubscribeState();
      unsubscribeSignals();
    };
  }, [t, pair]);
}
