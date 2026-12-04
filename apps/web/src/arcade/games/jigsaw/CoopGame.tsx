import { type JigsawAction, type JigsawState, jigsawFocusTarget } from "@brain-rizz/arcade";
import { LayoutGridIcon, LogOutIcon, RotateCcwIcon } from "lucide-react";
import {
  type ReactNode,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useTranslation } from "react-i18next";
import {
  CursorLayer,
  type CursorPoint,
  type CursorSpot,
  onArcadeSignal,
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
import { Clock, ConnectBanner, PlayersOnTable } from "./components/Hud";
import { ErrorPanel, WinView } from "./components/Panels";
import { PlayScreen } from "./components/PlayScreen";
import { SURFACE_TABLE } from "./cursor-surfaces";
import { type HoldTrack, heldGroups, updateHolds } from "./peer-holds";
import {
  absoluteRotate,
  diffFeedback,
  PENDING_TTL_MS,
  type PendingAction,
  predictState,
  settlePending,
  tallyPlaced,
} from "./play-state";
import { jigsawSfx } from "./sound";
import { pieceCount } from "./storage";
import type { TablePeer, TableView } from "./table-view";
import { useLevelText } from "./use-level-text";
import { usePictureUrl } from "./use-picture-url";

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
  /** State ván chung (server gửi) hoặc bàn xem trước lúc đang nối / lỗi. */
  game: JigsawState;
  phase: CoopPhase;
  /** Đồng hồ đứng yên (đang nối / lỗi): thời gian đã chơi của bàn xem trước; `null` = chưa biết. */
  frozenElapsed?: number | null;
  error?: CoopError;
  /** Chip phòng / chip đang nối trên hàng đầu. */
  roomChip: ReactNode;
  isHost: boolean;
  ghost: boolean;
  onGhost(on: boolean): void;
  hint: boolean;
  onHintDone(): void;
  /** Chủ phòng: ván mới cùng tranh / số mảnh (sau khi thắng). */
  onNewGame(): void;
  /** Về màn chọn (chủ phòng chọn ván khác; người khác xem). */
  onBrowse(): void;
  onLeave(): void;
  onHowTo(): void;
  /** Bấm Rải lại (ai trong phòng cũng được; trang hỏi xác nhận rồi gửi `reset`). */
  onReset(): void;
}

/** Lệnh bị từ chối mà bàn tự vẽ lại theo state (nhóm vừa bị gộp / khoá, ván đã xong): im lặng. */
const QUIET_REASONS = new Set(["no-group", "placed", "solved"]);

/**
 * Chơi chung (ADR 0022, CR-031): bàn là state chung của phòng; thả / xoay / rải lại gửi lên server,
 * bàn đổi khi server gửi state mới (vẽ trước lần thả của mình để không giật). Đang kéo đi bằng tin
 * tạm: `focus` = nhóm + điểm nắm, con trỏ mặt `"table"` = vị trí tay; máy khác vẽ nhóm bám theo con
 * trỏ, viền màu ghế, không nhấc được. Đang nối phòng: bàn vẽ ngay từ seed, chỉ xem.
 */
export function CoopGame({
  game,
  phase,
  frozenElapsed = null,
  error,
  roomChip,
  isHost,
  ghost,
  onGhost,
  hint,
  onHintDone,
  onNewGame,
  onBrowse,
  onLeave,
  onHowTo,
  onReset,
}: CoopGameProps) {
  const { t } = useTranslation("arcade");
  const { pictureName } = useLevelText();
  const motion = !useReducedMotion();
  const players = useArcadeRoom((s) => s.players);
  const self = useArcadeRoom((s) => s.sessionId);
  const clockOffset = useArcadeRoom((s) => s.clockOffset);
  const focus = useArcadeFocus();
  const playRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef<TableView | null>(null);
  const live = phase === "online" || phase === "reconnecting";
  const solved = game.solvedAt !== null;
  const selfSeat = self ? (players[self]?.color ?? null) : null;
  const count = pieceCount(game.difficulty);
  const winUrl = usePictureUrl(game.picture, solved);

  const [pending, setPending] = useState<readonly PendingAction[]>([]);
  const [tally, setTally] = useState<ReadonlyMap<number, number>>(() => new Map());
  const [liveText, setLiveText] = useState("");
  /** Nhóm mình đang cầm (không nhận vết của bạn trên nhóm này). */
  const [own, setOwn] = useState<number | null>(null);
  const [touchDrag, setTouchDrag] = useState(false);

  // State server mới: bỏ hành động chờ đã áp, đếm mảnh mỗi người ghép, tiếng + câu đọc.
  const prevGame = useRef<JigsawState | null>(null);
  useLayoutEffect(() => {
    const prev = prevGame.current;
    prevGame.current = game;
    if (prev === game) return;
    setPending((p) => settlePending(p, prev, game, selfSeat, Date.now()));
    if (!live) return;
    setTally((m) => tallyPlaced(m, prev, game));
    const fb = diffFeedback(prev, game);
    const mine = selfSeat !== null && game.lastBy === selfSeat;
    if (fb?.kind === "solved") {
      jigsawSfx.solved();
      setLiveText(t("jigsaw.live.solved"));
    } else if (fb?.kind === "place") {
      if (mine) jigsawSfx.place();
      else jigsawSfx.peerPlace();
      setLiveText(t("jigsaw.live.placed", { placed: fb.placed, count }));
    } else if (fb?.kind === "snap") {
      jigsawSfx.snap();
      setLiveText(t("jigsaw.live.joined", { count: fb.size }));
    }
  }, [game, selfSeat, live, t, count]);

  // Hành động chờ quá hạn (server không áp, lệnh bị từ chối lặng): thôi vẽ trước.
  useEffect(() => {
    if (pending.length === 0) return;
    const id = window.setTimeout(
      () => setPending((p) => p.filter((a) => Date.now() - a.at <= PENDING_TTL_MS)),
      PENDING_TTL_MS + 50,
    );
    return () => window.clearTimeout(id);
  }, [pending]);

  // Lệnh bị từ chối lặng (nhóm vừa đổi / khoá): bỏ vẽ trước, vẽ lại theo state server.
  useEffect(
    () =>
      onArcadeSignal((signal) => {
        if (signal.type === "error") {
          if (signal.error.code === "rejected" && QUIET_REASONS.has(signal.error.reason ?? "")) {
            setPending([]);
          }
          return;
        }
        if (signal.type === "event" && signal.event.kind === "reset") {
          jigsawSfx.reset();
          setPending([]);
          // Rải lại: số mảnh mỗi người ghép đếm lại từ 0.
          setTally(new Map());
          setLiveText(t("jigsaw.live.reset"));
        }
      }),
    [t],
  );

  const shown = useMemo(
    () => (pending.length > 0 ? predictState(game, pending, selfSeat ?? 0, Date.now()) : game),
    [game, pending, selfSeat],
  );
  const shownRef = useRef(shown);
  useLayoutEffect(() => {
    shownRef.current = shown;
  }, [shown]);

  // ------------------------------------------------------------ bạn cùng phòng

  const others = useMemo(
    () => sortedPlayers(players).filter(([id, p]) => id !== self && p.connected),
    [players, self],
  );
  const peerIds = useMemo(() => new Set(others.map(([id]) => id)), [others]);
  const peers = useMemo(() => {
    const map = new Map<string, TablePeer>();
    for (const [id, p] of others) map.set(id, { name: p.name, color: avatarColor(p.color) });
    return map;
  }, [others]);

  const [holds, setHolds] = useState<readonly HoldTrack[]>([]);
  useLayoutEffect(() => {
    setHolds((prev) =>
      live && !solved ? updateHolds(prev, focus, peerIds, shown, Date.now(), own) : [],
    );
  }, [focus, peerIds, shown, own, live, solved]);

  const holding = useMemo(() => {
    const ids = new Set(heldGroups(holds).values());
    if (own !== null && self) ids.add(self);
    return ids;
  }, [holds, own, self]);

  // ------------------------------------------------------------ thao tác

  const interactive = phase === "online" && !solved;
  const send = useCallback((action: JigsawAction, predicted: JigsawAction = action) => {
    sendArcadeAction(action);
    setPending((p) => [...p, { action: predicted, at: Date.now() }]);
  }, []);

  const events = useMemo(
    () => ({
      drop: (group: number, x: number, y: number, rot: number | undefined) => {
        const action: JigsawAction =
          rot === undefined ? { type: "drop", group, x, y } : { type: "drop", group, x, y, rot };
        send(action);
        jigsawSfx.drop();
      },
      rotate: (group: number, turns: number) => {
        // Xoay tương đối theo bàn mình đang thấy (đã gồm lần thả chưa về), lưu dạng `drop` tuyệt đối.
        const abs = absoluteRotate(shownRef.current, group, turns, selfSeat ?? 0, Date.now());
        if (!abs) return;
        send({ type: "rotate", group, turns }, abs);
      },
      lift: (
        group: number,
        grip: { x: number; y: number },
        rot: number | undefined,
        touch: boolean,
      ) => {
        setOwn(group);
        setTouchDrag(touch);
        sendArcadeFocus(jigsawFocusTarget(group, grip.x, grip.y, rot));
      },
      release: () => {
        setOwn(null);
        setTouchDrag(false);
        sendArcadeFocus(null);
      },
    }),
    [send, selfSeat],
  );

  // Rời màn / lỗi: bỏ focus.
  useEffect(() => {
    if (phase === "error") sendArcadeFocus(null);
  }, [phase]);
  useEffect(() => () => sendArcadeFocus(null), []);

  // ------------------------------------------------------------ con trỏ

  const locate = useCallback((cx: number, cy: number): CursorSpot | null => {
    const p = viewRef.current?.cursorSpot(cx, cy);
    return p ? { surface: SURFACE_TABLE, x: p.x, y: p.y } : null;
  }, []);
  const resolve = useCallback((surface: string, x: number, y: number): CursorPoint | null => {
    if (surface !== SURFACE_TABLE) return null;
    return viewRef.current?.cursorPoint(x, y) ?? null;
  }, []);
  useCursorSender({
    enabled: phase === "online",
    areaRef: playRef,
    locate,
    touchDragging: touchDrag,
  });
  const onView = useCallback((view: TableView | null) => {
    viewRef.current = view;
  }, []);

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

  const banner =
    phase === "connecting" ? (
      <ConnectBanner text={t("jigsaw.connecting")} />
    ) : phase === "reconnecting" ? (
      <ConnectBanner text={t("coop.reconnecting")} />
    ) : null;

  const peerName = useCallback(
    (id: string) => players[id]?.name ?? t("coop.someone"),
    [players, t],
  );

  const seats = sortedPlayers(players).map(([id, p]) => ({
    id,
    name: p.name,
    seat: p.color,
    pieces: tally.get(p.color) ?? 0,
  }));

  const win = solved ? (
    <WinView
      url={winUrl}
      meta={t("jigsaw.win.meta", { picture: pictureName(game.picture), count })}
      team
      time={Math.max(0, (game.solvedAt ?? game.startedAt) - game.startedAt)}
      moves={game.moves}
      seats={seats}
      motion={motion}
      actions={
        isHost ? (
          <>
            <Button size="sm" className="h-11 flex-1 text-base" onClick={onNewGame}>
              <RotateCcwIcon aria-hidden />
              {t("jigsaw.win.again")}
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="h-11 flex-1 text-base"
              onClick={onBrowse}
            >
              <LayoutGridIcon aria-hidden />
              {t("jigsaw.win.other")}
            </Button>
          </>
        ) : (
          <>
            <p className="w-full text-sm font-semibold">{t("jigsaw.coop.waitHost")}</p>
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
  ) : undefined;

  return (
    <>
      <PlayScreen
        picture={game.picture}
        difficulty={game.difficulty}
        seed={game.seed}
        game={shown}
        coop
        interactive={interactive}
        ghost={ghost}
        onGhost={onGhost}
        hint={hint}
        onHintDone={onHintDone}
        clock={<Clock watch={watch} />}
        headerExtra={roomChip}
        onBack={phase === "error" || phase === "connecting" ? onLeave : onBrowse}
        onHowTo={onHowTo}
        onReset={onReset}
        events={events}
        holds={holds}
        peers={peers}
        peerName={peerName}
        banner={banner}
        error={
          phase === "error" && error ? (
            <ErrorPanel
              code={error.code}
              reason={error.reason}
              busy={error.busy}
              onRetry={error.onRetry}
              onSolo={error.onSolo}
              className="w-full max-w-md"
            />
          ) : undefined
        }
        win={win}
        players={
          live && <PlayersOnTable players={players} self={self} holding={holding} placed={tally} />
        }
        live={liveText}
        playRef={playRef}
        onView={onView}
      />
      {live && !solved && <CursorLayer players={players} self={self} resolve={resolve} />}
    </>
  );
}
