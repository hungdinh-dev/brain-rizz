import {
  type ArcadeErrorPayload,
  type ArcadeEventPayload,
  CHALK_DETECTIVE_CASES,
  type ChalkDetectiveCoopState,
} from "@brain-rizz/arcade";
import type { CharacterId } from "@brain-rizz/shared";
import { useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { onArcadeSignal, useArcadeRoom } from "@/arcade/coop";
import { playSfx } from "@/features/sfx";
import { WRONG_TOAST } from "./CaseGame";
import { caseTitle, makeDetectiveText } from "./detective-text";
import { detectiveSfx } from "./sound";

/** Sự kiện "mở ván" và state ván mới cách nhau quá lâu thì coi như không liên quan. */
const START_MATCH_MS = 3_000;
const EVENT_TOAST = { position: "top-center" } as const;

interface CoopSignalHandlers {
  /** Mất phòng ngoài ý muốn (đã về trạng thái không ở phòng). */
  onLost(): void;
  /** Chủ phòng vừa mở ván mới (state ván mới đã về). */
  onStart(): void;
}

const currentGame = () => useArcadeRoom.getState().game as ChalkDetectiveCoopState | null;

/**
 * Tin một lần của phòng Phá Án → âm thanh + toast ngắn (CR-029): ai mở vụ, ai xoá hết bản đồ, ai
 * buộc tội sai ai, cả nhóm phá án; lệnh bị từ chối; mất phòng. Sự kiện `start` thường tới trước
 * state ván mới (tin nhắn gửi ngay, state theo nhịp patch) nên ghép hai thứ lại rồi mới báo.
 */
export function useCoopSignals(handlers: CoopSignalHandlers) {
  const { t } = useTranslation("arcade");
  const { t: tc } = useTranslation();
  const handlersRef = useRef(handlers);
  useEffect(() => {
    handlersRef.current = handlers;
  }, [handlers]);

  useEffect(() => {
    const nameOf = (id: string) => useArcadeRoom.getState().players[id]?.name ?? t("coop.someone");
    const isSelf = (id: string) => id === useArcadeRoom.getState().sessionId;
    const caseOf = (game: ChalkDetectiveCoopState | null) => {
      const index = game ? CHALK_DETECTIVE_CASES.findIndex((c) => c.id === game.caseId) : -1;
      const def = CHALK_DETECTIVE_CASES[index];
      return def ? { def, number: index + 1 } : null;
    };

    // ---- ghép sự kiện "start" với state ván mới (thứ tự tới có thể đảo).
    let pendingStart: { actor: string; at: number } | null = null;
    let newGame: { game: ChalkDetectiveCoopState; at: number } | null = null;
    let seenStartedAt = currentGame()?.startedAt ?? null;

    const flushStart = () => {
      if (!pendingStart || !newGame) return;
      if (Math.abs(pendingStart.at - newGame.at) > START_MATCH_MS) return;
      const { actor } = pendingStart;
      const opened = caseOf(newGame.game);
      pendingStart = null;
      newGame = null;
      detectiveSfx.hint();
      handlersRef.current.onStart();
      if (isSelf(actor) || !opened) return;
      toast(
        t("detective.coop.events.start", {
          name: nameOf(actor),
          case: t("detective.caseLine", { n: opened.number, title: caseTitle(t, opened.def.id) }),
        }),
        EVENT_TOAST,
      );
    };

    const unsubscribeState = useArcadeRoom.subscribe((s) => {
      const game = s.game as ChalkDetectiveCoopState | null;
      const startedAt = game?.startedAt ?? null;
      if (startedAt === seenStartedAt) return;
      seenStartedAt = startedAt;
      if (!game) return;
      newGame = { game, at: Date.now() };
      flushStart();
    });

    const onEvent = (event: ArcadeEventPayload) => {
      const game = currentGame();
      switch (event.kind) {
        case "start": {
          pendingStart = { actor: event.actor, at: Date.now() };
          flushStart();
          return;
        }
        case "reset": {
          detectiveSfx.remove();
          if (!isSelf(event.actor)) {
            toast(t("detective.coop.events.reset", { name: nameOf(event.actor) }), EVENT_TOAST);
          }
          return;
        }
        case "accuse-wrong": {
          const piece = (event.data as { piece?: unknown } | undefined)?.piece;
          const opened = caseOf(game);
          if (typeof piece !== "string" || !opened) return;
          const suspect = piece as CharacterId;
          const text = makeDetectiveText(opened.def, t, tc);
          detectiveSfx.wrong();
          // Cùng id với toast của chơi một mình: lần sai mới thay lần cũ, phá án thì gỡ.
          const message = isSelf(event.actor)
            ? t("detective.accuse.wrong", {
                name: text.pieceName(suspect),
                target: text.pieceName("target"),
              })
            : t("detective.coop.events.wrong", {
                name: nameOf(event.actor),
                piece: text.pieceLabel(suspect),
              });
          toast(message, { ...EVENT_TOAST, id: WRONG_TOAST });
          return;
        }
        case "solved": {
          toast.dismiss(WRONG_TOAST);
          window.setTimeout(() => toast.dismiss(WRONG_TOAST), 400);
          detectiveSfx.solved();
          toast.success(t("detective.coop.events.solved"), {
            ...EVENT_TOAST,
            description: t("detective.coop.events.solvedBy", { name: nameOf(event.actor) }),
          });
          return;
        }
        default:
          return;
      }
    };

    const onError = (error: ArcadeErrorPayload) => {
      playSfx("error");
      // Mã lỗi của mô-đun (vd. `not-ready`) có câu riêng; mã lạ thì dùng câu chung theo `code`.
      const reasons = t("detective.coop.reasons", { returnObjects: true });
      const reason =
        error.code === "rejected" && error.reason
          ? (reasons as Record<string, string | undefined>)[error.reason]
          : undefined;
      const message = reason ?? t(`coop.commandErrors.${error.code}`);
      toast.error(message, EVENT_TOAST);
    };

    const unsubscribeSignals = onArcadeSignal((signal) => {
      if (signal.type === "event") onEvent(signal.event);
      else if (signal.type === "error") onError(signal.error);
      else handlersRef.current.onLost();
    });

    return () => {
      unsubscribeState();
      unsubscribeSignals();
    };
  }, [t, tc]);
}
