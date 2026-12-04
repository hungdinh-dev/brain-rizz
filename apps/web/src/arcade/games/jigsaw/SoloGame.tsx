import {
  applyJigsaw,
  createJigsawState,
  type JigsawAction,
  type JigsawDifficulty,
  type JigsawPicture,
  type JigsawPiecePose,
  type JigsawState,
  jigsawCarryPieces,
  jigsawGroupMembers,
  jigsawPlacedCount,
  jigsawScatter,
} from "@brain-rizz/arcade";
import { LayoutGridIcon, LoaderCircleIcon, RotateCcwIcon, UsersIcon } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { prepareArcadeRoom } from "@/arcade/coop";
import { Button } from "@/components/ui/button";
import { useReducedMotion } from "@/features/motion";
import { Clock } from "./components/Hud";
import { WinView } from "./components/Panels";
import { PlayScreen } from "./components/PlayScreen";
import { isScattered } from "./play-state";
import { jigsawSfx } from "./sound";
import { Stopwatch } from "./stopwatch";
import { type JigsawProgress, pieceCount } from "./storage";
import { useLevelText } from "./use-level-text";
import { usePictureUrl } from "./use-picture-url";

/** Bàn đang chơi một mình, mang sang phòng khi bấm "Chơi cùng bạn" giữa ván. */
export interface SoloCarry {
  /** Tư thế mọi mảnh; `undefined` khi chưa đụng vào (phòng tự rải). */
  pieces?: JigsawPiecePose[];
  elapsed: number;
  moves: number;
}

interface SoloGameProps {
  picture: JigsawPicture;
  difficulty: JigsawDifficulty;
  seed: number;
  levelId: string;
  /** Ván dở của đúng ván này (cùng seed). */
  saved: JigsawProgress | undefined;
  ghost: boolean;
  onGhost(on: boolean): void;
  hint: boolean;
  onHintDone(): void;
  /** Tăng lên = rải lại (trang đã hỏi xác nhận). */
  resetSeq: number;
  onProgress(levelId: string, progress: JigsawProgress): void;
  /** Ghi nhận ghép xong, trả kỷ lục sau khi cập nhật. */
  onSolved(levelId: string, ms: number): { best: number; newBest: boolean; prev?: number };
  onAgain(): void;
  onExit(): void;
  onHowTo(): void;
  /** Bấm Rải lại (trang hỏi xác nhận rồi tăng `resetSeq`). */
  onReset(): void;
  onPlayTogether(carry: SoloCarry): void;
  coopBusy: boolean;
}

interface Done {
  time: number;
  newBest: boolean;
  prev?: number;
}

/**
 * Chơi một mình (CR-031): luật ở `applyJigsaw` (dùng chung với server). Đồng hồ trên máy (dừng khi ẩn
 * tab), lưu ván dở theo tranh × số mảnh (chỉ khi đã đụng vào bàn), màn thắng thay bàn.
 */
export function SoloGame({
  picture,
  difficulty,
  seed,
  levelId,
  saved,
  ghost,
  onGhost,
  hint,
  onHintDone,
  resetSeq,
  onProgress,
  onSolved,
  onAgain,
  onExit,
  onHowTo,
  onReset,
  onPlayTogether,
  coopBusy,
}: SoloGameProps) {
  const { t } = useTranslation("arcade");
  const { pictureName } = useLevelText();
  const motion = !useReducedMotion();
  const [game, setGame] = useState<JigsawState>(() =>
    createJigsawState(
      saved
        ? { picture, difficulty, seed, pieces: saved.pieces, moves: saved.moves }
        : { picture, difficulty, seed },
      Date.now(),
    ),
  );
  const gameRef = useRef(game);
  const scatter = useMemo(() => jigsawScatter(difficulty, seed), [difficulty, seed]);
  const [watch] = useState(() => new Stopwatch(saved?.elapsed ?? 0));
  const [live, setLive] = useState("");
  const [done, setDone] = useState<Done | null>(null);
  const solved = game.solvedAt !== null;
  const count = pieceCount(difficulty);
  const winUrl = usePictureUrl(picture, solved);

  // Đồng hồ: chạy khi đang chơi và tab đang hiện; ẩn tab / ghép xong thì dừng.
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

  // Lưu ván dở: mỗi lần bàn đổi, lúc rời màn và lúc ẩn / đóng trang (giữ thời gian đã chơi). Chưa
  // đụng vào bàn thì không lưu; ghép xong thì thôi.
  const finished = useRef(false);
  const persist = useCallback(() => {
    if (finished.current) return;
    if (game.moves === 0 && isScattered(game, scatter)) return;
    onProgress(levelId, {
      seed,
      pieces: jigsawCarryPieces(game),
      placed: jigsawPlacedCount(game),
      moves: game.moves,
      elapsed: Math.round(watch.elapsed()),
      at: Date.now(),
    });
  }, [game, scatter, levelId, seed, onProgress, watch]);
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

  const apply = useCallback(
    (action: JigsawAction) => {
      const r = applyJigsaw(gameRef.current, action, 0, Date.now());
      if (!r.ok) return;
      if (r.state === gameRef.current) {
        if (action.type === "drop") jigsawSfx.drop();
        return;
      }
      gameRef.current = r.state;
      setGame(r.state);
      const kind = r.event?.kind;
      if (kind === "place") {
        jigsawSfx.place();
        setLive(t("jigsaw.live.placed", { placed: jigsawPlacedCount(r.state), count }));
      } else if (kind === "snap") {
        jigsawSfx.snap();
        const size = jigsawGroupMembers(r.state, r.event?.group ?? 0).length;
        setLive(t("jigsaw.live.joined", { count: size }));
      } else if (kind === "reset") {
        jigsawSfx.reset();
        setLive(t("jigsaw.live.reset"));
      } else if (kind !== "solved" && action.type === "drop") {
        jigsawSfx.drop();
      }
    },
    [t, count],
  );

  // Rải lại (trang đã hỏi xác nhận): mỗi lần `resetSeq` tăng.
  const lastReset = useRef(resetSeq);
  useEffect(() => {
    if (resetSeq === lastReset.current) return;
    lastReset.current = resetSeq;
    apply({ type: "reset" });
  }, [resetSeq, apply]);

  // Ghép xong: dừng đồng hồ, ghi kỷ lục, hiện màn thắng.
  // biome-ignore lint/correctness/useExhaustiveDependencies: chỉ chạy một lần khi vừa ghép xong
  useEffect(() => {
    if (!solved || finished.current) return;
    finished.current = true;
    watch.pause();
    const time = Math.round(watch.elapsed());
    jigsawSfx.solved();
    setLive(t("jigsaw.live.solved"));
    const r = onSolved(levelId, time);
    setDone({ time, newBest: r.newBest, prev: r.prev });
  }, [solved]);

  const events = useMemo(
    () => ({
      drop: (group: number, x: number, y: number, rot: number | undefined) =>
        apply(
          rot === undefined ? { type: "drop", group, x, y } : { type: "drop", group, x, y, rot },
        ),
      rotate: (group: number, turns: number) => apply({ type: "rotate", group, turns }),
    }),
    [apply],
  );

  const playTogether = (
    <Button
      variant="chalk"
      className="h-11 shrink-0 rounded-full px-3 text-base max-md:size-11 max-md:px-0"
      aria-label={t("jigsaw.coop.inviteAria")}
      title={t("jigsaw.coop.invite")}
      disabled={coopBusy || solved}
      onPointerEnter={prepareArcadeRoom}
      onFocus={prepareArcadeRoom}
      onClick={() =>
        onPlayTogether({
          pieces:
            game.moves === 0 && isScattered(game, scatter) ? undefined : jigsawCarryPieces(game),
          elapsed: Math.round(watch.elapsed()),
          moves: game.moves,
        })
      }
    >
      {coopBusy ? (
        <LoaderCircleIcon aria-hidden className="motion-safe:animate-spin" />
      ) : (
        <UsersIcon aria-hidden />
      )}
      <span className="max-md:hidden">
        {coopBusy ? t("jigsaw.coop.creating") : t("jigsaw.coop.invite")}
      </span>
    </Button>
  );

  return (
    <PlayScreen
      picture={picture}
      difficulty={difficulty}
      seed={seed}
      game={game}
      coop={false}
      interactive={!solved}
      ghost={ghost}
      onGhost={onGhost}
      hint={hint}
      onHintDone={onHintDone}
      clock={<Clock watch={watch} />}
      headerExtra={!done && playTogether}
      onBack={onExit}
      onHowTo={onHowTo}
      onReset={onReset}
      events={events}
      live={live}
      win={
        done ? (
          <WinView
            url={winUrl}
            meta={t("jigsaw.win.meta", { picture: pictureName(picture), count })}
            team={false}
            time={done.time}
            moves={game.moves}
            newBest={done.newBest}
            prevBest={done.prev}
            motion={motion}
            actions={
              <>
                <Button size="sm" className="h-11 flex-1 text-base" onClick={onAgain}>
                  <RotateCcwIcon aria-hidden />
                  {t("jigsaw.win.again")}
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  className="h-11 flex-1 text-base"
                  data-sfx="back"
                  onClick={onExit}
                >
                  <LayoutGridIcon aria-hidden />
                  {t("jigsaw.win.other")}
                </Button>
              </>
            }
          />
        ) : undefined
      }
    />
  );
}
