import {
  createJigsawState,
  type JigsawDifficulty,
  type JigsawPicture,
  type JigsawState,
  jigsawCarryPieces,
  jigsawPlacedCount,
  jigsawScatter,
} from "@brain-rizz/arcade";
import { LoaderCircleIcon } from "lucide-react";
import { type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import {
  ArcadeJoinError,
  type ArcadeSeat,
  createArcadeRoom,
  enterArcadeRoom,
  inviteUrl,
  joinArcadeRoom,
  leaveArcadeRoom,
  NameDialog,
  RoomChip,
  RoomDialog,
  readInviteCode,
  selectIsHost,
  sendArcadeAction,
  sendArcadeStart,
  useArcadeRoom,
  withRoomParam,
} from "@/arcade/coop";
import { ArcadeShell } from "@/arcade/shell/ArcadeShell";
import { formatClock } from "@/arcade/shell/time";
import { claimArcadePlay, recordArcadePlay, recordArcadeSolve } from "@/arcade/stats";
import { QuitDialog } from "@/components/common/QuitDialog";
import { Button } from "@/components/ui/button";
import { playSfx } from "@/features/sfx";
import { DESKTOP_QUERY, SHORT_LANDSCAPE_QUERY, useMediaQuery } from "@/hooks/use-media-query";
import { saveProfile, useProfile } from "@/lib/profile";
import { STORAGE_KEYS } from "@/lib/storage";
import { CoopGame, type CoopPhase } from "./CoopGame";
import { HowToDialog } from "./components/HowToDialog";
import { RoomBanner } from "./components/RoomBanner";
import { SelectScreen } from "./components/SelectScreen";
import { type CoopBoard, coopParams, isScattered } from "./play-state";
import { type SoloCarry, SoloGame } from "./SoloGame";
import {
  type JigsawProgress,
  type JigsawSave,
  levelIdOf,
  levelOf,
  loadCoopMemo,
  loadSave,
  mergeAccountStats,
  mergeSave,
  needsOverwriteConfirm,
  parseSave,
  pieceCount,
  resumeFor,
  storeCoopMemo,
  storeSave,
  withoutProgress,
  withSolve,
} from "./storage";
import "./jigsaw.css";
import { useAccountStats } from "./use-account-stats";
import { useRoomSignals } from "./use-coop-signals";
import { useLevelText } from "./use-level-text";

/** Id game (khớp `COOP_GAMES` của server và RPC thống kê). */
const GAME_ID = "jigsaw";
/** Số người tối đa một phòng Ghép Tranh (`jigsawCoop.maxPlayers`). */
const MAX_PLAYERS = 4;

/** Seed ván mới (0..2³¹−1): ngẫu nhiên phía web được (cách cắt + chỗ rải theo seed, ADR 0022). */
function randomSeed(): number {
  const a = new Uint32Array(1);
  crypto.getRandomValues(a);
  return (a[0] ?? 0) >>> 1;
}

/**
 * Bàn xem trước khi chưa có state phòng: đang tạo / vào phòng, vào không được, mất phòng. Vẽ từ seed
 * (+ bàn mang theo) để không có màn trống (ui-ux 6.15 "Đang nối phòng").
 */
interface CoopDraft extends CoopBoard {
  kind: "create" | "enter";
  /** Mã phòng đã biết (link mời / F5 / mất phòng). */
  code: string | null;
  /** Câu lỗi (có = đang hiện thẻ lỗi). */
  error: string | null;
  /** Bàn mang từ ván đã tính lần chơi: phòng mở từ bàn này không tính thêm một lần chơi. */
  carried: boolean;
  /** Bàn dựng lại sau khi mất phòng: "Thử lại" vào lại mã cũ, phòng đã đóng thì mở phòng mới. */
  lost: boolean;
}

type DraftBoard = Omit<CoopDraft, "kind" | "code" | "error" | "lost">;

const isNotFound = (err: unknown) => err instanceof ArcadeJoinError && err.reason === "not-found";

/** Khoá so ván: phòng vừa mở có đúng bàn đã mang sang không. */
const boardKey = (b: Pick<CoopBoard, "picture" | "difficulty" | "seed">) =>
  `${b.picture}:${b.difficulty}:${b.seed}`;

/** Bàn chơi chung còn y như lúc rải (khỏi mang `pieces`). */
const untouched = (s: JigsawState) =>
  s.moves === 0 && isScattered(s, jigsawScatter(s.difficulty, s.seed));

/**
 * Bản lưu trên máy: ghi localStorage NGAY trong lúc cập nhật (kể cả lúc `pagehide`), state React chỉ
 * để render lại. Trước khi ghi luôn đọc lại đĩa và gộp (`mergeSave`) để tab khác không mất dữ liệu;
 * tab khác ghi thì nghe sự kiện `storage`. `own` = màn tab này đang chơi một mình.
 */
function useJigsawSave() {
  const [save, setSave] = useState<JigsawSave>(loadSave);
  const ref = useRef(save);
  const own = useRef<string | null>(levelOf(save.active)?.id ?? null);

  const update = useCallback(
    (fn: (s: JigsawSave) => JigsawSave, mine: string | null = own.current) => {
      const next = fn(ref.current);
      if (next === ref.current) return;
      const merged = mergeSave(loadSave(), next, mine);
      ref.current = merged;
      storeSave(merged);
      setSave(merged);
    },
    [],
  );

  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key !== STORAGE_KEYS.arcadeJigsaw) return;
      const merged = mergeSave(parseSave(e.newValue), ref.current, own.current);
      ref.current = merged;
      setSave(merged);
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  return { save, update, own, ref };
}

/** Ván một mình đang mở. `round` đổi = dựng ván mới (cùng màn). */
interface SoloOpen {
  id: string;
  seed: number;
  round: number;
}

/**
 * Trang `/arcade/jigsaw/` (CR-031): màn chọn ⇄ màn chơi (không đổi đường dẫn), một mình hoặc trong
 * phòng chơi chung (ADR 0020/0022). Đang ở phòng thì đường dẫn có `?room=MÃ` (F5 nối lại ghế cũ, gửi
 * link này để mời). Mỗi tranh × số mảnh giữ một ván dở riêng.
 */
export function JigsawPage() {
  const { t } = useTranslation("arcade");
  const { pair } = useLevelText();
  const { save, update, own, ref: saveRef } = useJigsawSave();
  const [solo, setSolo] = useState<SoloOpen | null>(() => {
    if (readInviteCode(location.search)) return null;
    const level = levelOf(save.active);
    const p = level ? save.progress[level.id] : undefined;
    return level && p ? { id: level.id, seed: p.seed, round: 0 } : null;
  });
  const [howTo, setHowTo] = useState(() => !save.howToSeen && !readInviteCode(location.search));
  const shortLandscape = useMediaQuery(SHORT_LANDSCAPE_QUERY);
  const desktop = useMediaQuery(DESKTOP_QUERY);
  const [listVisit, setListVisit] = useState(0);
  const [overwrite, setOverwrite] = useState<{ id: string; run(): void } | null>(null);
  const [resetSeq, setResetSeq] = useState(0);

  // ------------------------------------------------------------ phòng chơi chung
  const status = useArcadeRoom((s) => s.status);
  const roomCode = useArcadeRoom((s) => s.code);
  const players = useArcadeRoom((s) => s.players);
  const sessionId = useArcadeRoom((s) => s.sessionId);
  const hostId = useArcadeRoom((s) => s.hostId);
  const isHost = useArcadeRoom(selectIsHost);
  const coopGame = useArcadeRoom((s) => s.game) as JigsawState | null;
  const inRoom = status === "online" || status === "reconnecting";
  const [browse, setBrowse] = useState(false);
  const [roomOpen, setRoomOpen] = useState(false);
  const [busy, setBusy] = useState<"create" | "join" | null>(null);
  const [joinError, setJoinError] = useState<string | null>(null);
  const [draft, setDraft] = useState<CoopDraft | null>(null);
  const [confirm, setConfirm] = useState<"reset" | "new" | null>(null);
  const [askName, setAskName] = useState<{ run: (seat: ArcadeSeat) => void } | null>(null);
  const cancelAsk = useRef<(() => void) | null>(null);
  const profileName = useProfile((s) => s.profile.name);
  /** `boardKey` của bàn mang sang phòng đang mở: ván chung đầu tiên của phòng không tính lần chơi. */
  const carriedBoard = useRef<string | null>(null);

  const setHowToOpen = useCallback(
    (open: boolean) => {
      setHowTo(open);
      if (!open) update((s) => (s.howToSeen ? s : { ...s, howToSeen: true }));
    },
    [update],
  );
  const onGhost = useCallback(
    (difficulty: JigsawDifficulty, on: boolean) =>
      update((s) => {
        if (s.ghost[difficulty] === on) return s;
        const ghost = [...s.ghost] as JigsawSave["ghost"];
        ghost[difficulty] = on;
        return { ...s, ghost };
      }),
    [update],
  );
  const onHintDone = useCallback(
    () => update((s) => (s.hintSeen ? s : { ...s, hintSeen: true })),
    [update],
  );

  // ------------------------------------------------------------ một mình

  /** Mở ván một mình màn `id` với seed `seed`; `fresh` = ván mới (bỏ ván dở, tính một lần chơi). */
  const startSolo = useCallback(
    (id: string, seed: number, fresh: boolean) => {
      const level = levelOf(id);
      if (!level) return;
      own.current = id;
      update(
        (s) => ({
          ...(fresh ? withoutProgress(s, id) : s),
          active: id,
          picture: level.picture,
          difficulty: level.difficulty,
        }),
        id,
      );
      setSolo((o) => ({ id, seed, round: (o?.round ?? 0) + 1 }));
      if (fresh) void recordArcadePlay(GAME_ID);
      window.scrollTo({ top: 0 });
    },
    [own, update],
  );

  const exitSolo = useCallback(() => {
    own.current = null;
    setSolo(null);
    update((s) => (s.active === null ? s : { ...s, active: null }));
    setListVisit((v) => v + 1);
  }, [own, update]);

  const onProgress = useCallback(
    (id: string, progress: JigsawProgress) => {
      update((s) => ({ ...s, progress: { ...s.progress, [id]: progress } }), id);
    },
    [update],
  );

  const onSolved = useCallback(
    (id: string, ms: number) => {
      let result: { best: number; newBest: boolean; prev?: number } = { best: ms, newBest: true };
      update((s) => {
        const r = withSolve(s, id, ms);
        result = { best: r.best, newBest: r.newBest, prev: r.prev };
        return r.save;
      }, id);
      void recordArcadeSolve(GAME_ID, id, ms);
      return result;
    },
    [update],
  );

  /** Bấm "Chơi": màn đó còn ván dở thì hỏi lại trước khi đè. */
  const playSelected = () => {
    const id = levelIdOf(save.picture, save.difficulty);
    const run = () => startSolo(id, randomSeed(), true);
    if (needsOverwriteConfirm(saveRef.current, id)) setOverwrite({ id, run });
    else run();
  };

  const account = useAccountStats(
    GAME_ID,
    listVisit,
    useCallback((remote) => update((s) => mergeAccountStats(s, remote)), [update]),
  );

  // ------------------------------------------------------------ vào / rời phòng

  /** Chạy `run` khi đã có tên (hồ sơ Brain Rizz trên máy), chưa có thì hỏi tên nhanh trước. */
  const withSeat = useCallback((run: (seat: ArcadeSeat) => void, onCancel?: () => void) => {
    const { profile } = useProfile.getState();
    const name = profile.name.trim();
    if (name) {
      run({ gameId: GAME_ID, name, character: profile.avatar });
      return;
    }
    setAskName({ run });
    cancelAsk.current = onCancel ?? null;
  }, []);

  const reasonOf = useCallback(
    (err: unknown, code: string | null) => {
      const reason = err instanceof ArcadeJoinError ? err.reason : "network";
      return reason === "cancelled" ? null : t(`coop.errors.${reason}`, { code: code ?? "" });
    },
    [t],
  );

  /** Mở phòng mới với bàn `b` (kèm vị trí mảnh, thời gian, số lần thả). Trả mã phòng. */
  const openRoom = useCallback(async (seat: ArcadeSeat, b: CoopBoard, carried: boolean) => {
    carriedBoard.current = carried ? boardKey(b) : null;
    try {
      return await createArcadeRoom(seat, coopParams(b));
    } catch (err) {
      carriedBoard.current = null;
      throw err;
    }
  }, []);

  /** Tạo phòng mở sẵn bàn `d` (bàn xem trước hiện ngay trong lúc nối). */
  const createRoom = useCallback(
    (d: DraftBoard) => {
      if (busy) return;
      withSeat((seat) => {
        setDraft({ ...d, kind: "create", code: null, error: null, lost: false });
        setBusy("create");
        openRoom(seat, d, d.carried)
          .then(() => setBrowse(false))
          .catch((err: unknown) => {
            const reason = reasonOf(err, null);
            if (reason === null) {
              setDraft(null);
              return;
            }
            playSfx("error");
            setDraft((cur) => (cur ? { ...cur, error: reason } : cur));
          })
          .finally(() => setBusy(null));
      });
    },
    [busy, withSeat, reasonOf, openRoom],
  );

  /**
   * Vào phòng `code` (link mời / F5 / thử lại sau khi mất phòng). Thử lại sau khi mất phòng mà phòng
   * cũ đã đóng (`not-found`): mở phòng mới mang theo bàn đang có rồi báo mã mới.
   */
  const enterRoom = useCallback(
    (code: string, preview: CoopDraft | null, onCancel?: () => void) => {
      withSeat(async (seat) => {
        if (preview) setDraft({ ...preview, error: null });
        setBusy("join");
        let failure: { err: unknown; code: string | null } | null = null;
        try {
          await enterArcadeRoom(code, seat);
          setBrowse(false);
        } catch (err) {
          failure = { err, code };
        }
        if (failure && preview?.lost && isNotFound(failure.err)) {
          try {
            const next = await openRoom(seat, preview, true);
            failure = null;
            setBrowse(false);
            toast(t("jigsaw.coop.newRoom", { old: code, code: next }), {
              duration: 10_000,
              position: "top-center",
            });
          } catch (err) {
            failure = { err, code: null };
          }
        }
        setBusy(null);
        if (!failure) return;
        const reason = reasonOf(failure.err, failure.code);
        if (reason === null) {
          setDraft(null);
          return;
        }
        playSfx("error");
        if (preview) {
          setDraft((cur) => (cur ? { ...cur, error: reason } : cur));
        } else {
          toast.error(reason, { position: "top-center" });
          history.replaceState(history.state, "", withRoomParam(location.href, null));
        }
      }, onCancel);
    },
    [withSeat, reasonOf, openRoom, t],
  );

  const joinByCode = (code: string) => {
    if (busy) return;
    setJoinError(null);
    withSeat((seat) => {
      setBusy("join");
      joinArcadeRoom(code, seat)
        .then(() => setBrowse(false))
        .catch((err: unknown) => {
          const reason = reasonOf(err, code);
          if (reason === null) return;
          playSfx("error");
          setJoinError(reason);
        })
        .finally(() => setBusy(null));
    });
  };

  // Mở link mời `?room=MÃ` (hoặc F5 khi đang ở phòng): vào thẳng phòng. F5 cùng tab còn nhớ ván
  // (sessionStorage) thì vẽ bàn ngay trong lúc nối. Chỉ một lần (StrictMode).
  const inviteHandled = useRef(false);
  // biome-ignore lint/correctness/useExhaustiveDependencies: chỉ chạy lúc mở trang
  useEffect(() => {
    if (inviteHandled.current) return;
    inviteHandled.current = true;
    const code = readInviteCode(location.search);
    if (!code) return;
    const memo = loadCoopMemo();
    const preview: CoopDraft | null =
      memo && memo.code === code
        ? {
            kind: "enter",
            picture: memo.picture,
            difficulty: memo.difficulty,
            seed: memo.seed,
            pieces: memo.pieces,
            // Chưa biết giờ mở ván tới khi có state phòng: đồng hồ hiện "--:--", không về 0:00.
            elapsed: null,
            moves: 0,
            code,
            error: null,
            carried: false,
            lost: false,
          }
        : null;
    enterRoom(code, preview, () =>
      history.replaceState(history.state, "", withRoomParam(location.href, null)),
    );
  }, []);

  // Đường dẫn theo phòng: ở phòng thì `?room=MÃ`, rời / mất phòng thì bỏ.
  const prevStatus = useRef(status);
  useEffect(() => {
    const prev = prevStatus.current;
    prevStatus.current = status;
    if (status === "online" && roomCode) {
      history.replaceState(history.state, "", withRoomParam(location.href, roomCode));
    } else if (status === "idle" && prev !== "idle") {
      history.replaceState(history.state, "", withRoomParam(location.href, null));
    }
  }, [status, roomCode]);

  // Đã có state phòng: bỏ bàn xem trước.
  useEffect(() => {
    if (inRoom && coopGame && draft) setDraft(null);
  }, [inRoom, coopGame, draft]);

  // Ván chung gần nhất (mất phòng thì dựng bàn xem trước từ đây) + nhớ trong sessionStorage (F5).
  const lastCoop = useRef<{ code: string; game: JigsawState } | null>(null);
  useEffect(() => {
    if (!inRoom || !roomCode || !coopGame) return;
    lastCoop.current = { code: roomCode, game: coopGame };
    storeCoopMemo({
      code: roomCode,
      picture: coopGame.picture,
      difficulty: coopGame.difficulty,
      seed: coopGame.seed,
      pieces: untouched(coopGame) ? undefined : jigsawCarryPieces(coopGame),
    });
  }, [inRoom, roomCode, coopGame]);

  const leave = useCallback(() => {
    leaveArcadeRoom();
    own.current = null;
    lastCoop.current = null;
    carriedBoard.current = null;
    storeCoopMemo(null);
    setDraft(null);
    setBrowse(false);
    setRoomOpen(false);
    setSolo(null);
    setListVisit((v) => v + 1);
  }, [own]);

  useRoomSignals({
    onLost: useCallback(() => {
      const last = lastCoop.current;
      lastCoop.current = null;
      setBrowse(false);
      setRoomOpen(false);
      if (!last || last.game.solvedAt !== null) {
        toast(t("coop.errors.lost"), { duration: 8_000, position: "top-center" });
        setDraft(null);
        return;
      }
      const { game, code } = last;
      playSfx("error");
      setDraft({
        kind: "enter",
        picture: game.picture,
        difficulty: game.difficulty,
        seed: game.seed,
        pieces: untouched(game) ? undefined : jigsawCarryPieces(game),
        elapsed: Math.max(0, Date.now() + useArcadeRoom.getState().clockOffset - game.startedAt),
        moves: game.moves,
        code,
        error: t("coop.errors.network"),
        carried: true,
        lost: true,
      });
    }, [t]),
    onStart: useCallback(() => setBrowse(false), []),
  });

  // Mỗi ván chung mới (mã phòng + giờ mở ván) tính một lần chơi; F5 nối lại không tính thêm. Phòng
  // mở từ bàn đã tính lần chơi (ván một mình mang sang, phòng mới sau khi mất phòng): chỉ đánh dấu.
  useEffect(() => {
    if (!inRoom || !roomCode || !coopGame) return;
    const key = `${GAME_ID}:${roomCode}:${coopGame.startedAt}`;
    if (carriedBoard.current !== null && carriedBoard.current === boardKey(coopGame)) {
      carriedBoard.current = null;
      claimArcadePlay(key);
      return;
    }
    if (claimArcadePlay(key)) void recordArcadePlay(GAME_ID);
  }, [inRoom, roomCode, coopGame]);

  // Cả phòng vừa ghép xong (lúc mình đang ở phòng): ghi kỷ lục + số lần ghép trên máy, bỏ ván dở
  // một mình của đúng ván đó. Thống kê tài khoản do server ghi.
  const prevGame = useRef<JigsawState | null>(null);
  useEffect(() => {
    const prev = prevGame.current;
    prevGame.current = coopGame;
    if (!coopGame || coopGame.solvedAt === null) return;
    if (!prev || prev.startedAt !== coopGame.startedAt || prev.solvedAt !== null) return;
    const ms = coopGame.solvedAt - coopGame.startedAt;
    const id = levelIdOf(coopGame.picture, coopGame.difficulty);
    const seed = coopGame.seed;
    update((s) => {
      const kept = s.progress[id];
      const r = withSolve(s, id, ms);
      if (!kept || kept.seed === seed) return r.save;
      return { ...r.save, progress: { ...r.save.progress, [id]: kept }, active: s.active };
    }, id);
  }, [coopGame, update]);

  /** Chủ phòng mở ván mới cho cả phòng. */
  const startRoomGame = useCallback(
    (picture: JigsawPicture, difficulty: JigsawDifficulty) => {
      if (!selectIsHost(useArcadeRoom.getState())) {
        toast(t("jigsaw.coop.hostOnly"), { position: "top-center" });
        return;
      }
      sendArcadeStart({ picture, difficulty, seed: randomSeed() });
      setBrowse(false);
    },
    [t],
  );

  /** Bàn xem trước → chơi một mình (thẻ lỗi "Chơi một mình"). */
  const draftToSolo = useCallback(
    (d: CoopDraft) => {
      const id = levelIdOf(d.picture, d.difficulty);
      const run = () => {
        leaveArcadeRoom();
        storeCoopMemo(null);
        update((s) => {
          if (!d.pieces) return withoutProgress(s, id);
          const state = createJigsawState(coopParams(d), Date.now());
          const progress: JigsawProgress = {
            seed: d.seed,
            pieces: d.pieces,
            placed: jigsawPlacedCount(state),
            moves: d.moves,
            elapsed: Math.round(d.elapsed ?? 0),
            at: Date.now(),
          };
          return { ...s, progress: { ...s.progress, [id]: progress } };
        }, id);
        setDraft(null);
        startSolo(id, d.seed, false);
      };
      const existing = saveRef.current.progress[id];
      if (existing && existing.seed !== d.seed) setOverwrite({ id, run });
      else run();
    },
    [update, startSolo, saveRef],
  );

  // ------------------------------------------------------------ hiển thị

  const draftState = useMemo(() => {
    if (!draft) return null;
    // `coopParams` đã mang `elapsedMs`: reducer tự lùi giờ mở ván.
    return createJigsawState(coopParams(draft), Date.now());
  }, [draft]);

  const link = roomCode ? inviteUrl(location.origin, location.pathname, roomCode) : "";
  const liveCoop = inRoom && coopGame !== null && !browse;
  const soloLevel = solo && !inRoom && !draft ? levelOf(solo.id) : null;
  const showDraft = draft !== null && !(inRoom && coopGame !== null);
  const fill = liveCoop || showDraft || soloLevel !== null;

  const roomChip = roomCode && inRoom && (
    <RoomChip
      code={roomCode}
      players={players}
      reconnecting={status === "reconnecting"}
      onClick={() => setRoomOpen(true)}
    />
  );
  const connectingChip = (
    <span
      role="status"
      aria-label={t("jigsaw.connecting")}
      className="flex size-11 shrink-0 items-center justify-center rounded-full border-[2.5px] border-chalk/70 bg-board-shade text-chalk"
    >
      <LoaderCircleIcon aria-hidden className="size-5 motion-safe:animate-spin" />
    </span>
  );

  const playProps = (difficulty: JigsawDifficulty) => ({
    ghost: save.ghost[difficulty],
    onGhost: (on: boolean) => onGhost(difficulty, on),
    hint: !save.hintSeen,
    onHintDone,
    onHowTo: () => setHowToOpen(true),
    onReset: () => setConfirm("reset"),
  });

  const coopProps = {
    isHost,
    onNewGame: () => coopGame && startRoomGame(coopGame.picture, coopGame.difficulty),
    onBrowse: () => {
      setBrowse(true);
      setListVisit((v) => v + 1);
    },
    onLeave: leave,
  };

  let body: ReactNode;
  let playing: "solo" | "coop" | null = null;
  if (liveCoop && coopGame) {
    const phase: CoopPhase = status === "online" ? "online" : "reconnecting";
    playing = "coop";
    body = (
      <CoopGame
        key={boardKey(coopGame)}
        game={coopGame}
        phase={phase}
        roomChip={roomChip}
        {...coopProps}
        {...playProps(coopGame.difficulty)}
      />
    );
  } else if (showDraft && draft && draftState) {
    const d = draft;
    playing = "coop";
    body = (
      <CoopGame
        key={boardKey(d)}
        game={draftState}
        phase={d.error ? "error" : "connecting"}
        frozenElapsed={d.elapsed}
        error={
          d.error
            ? {
                code: d.code,
                reason: d.error,
                busy: busy !== null,
                onRetry: () => (d.code ? enterRoom(d.code, d) : createRoom(d)),
                onSolo: () => draftToSolo(d),
              }
            : undefined
        }
        roomChip={d.error ? null : connectingChip}
        {...coopProps}
        {...playProps(d.difficulty)}
      />
    );
  } else if (soloLevel && solo) {
    const p = save.progress[solo.id];
    playing = "solo";
    body = (
      <SoloGame
        key={`${solo.id}:${solo.seed}:${solo.round}`}
        picture={soloLevel.picture}
        difficulty={soloLevel.difficulty}
        seed={solo.seed}
        levelId={solo.id}
        saved={p && p.seed === solo.seed ? p : undefined}
        resetSeq={resetSeq}
        onProgress={onProgress}
        onSolved={onSolved}
        onAgain={() => startSolo(solo.id, randomSeed(), true)}
        onExit={exitSolo}
        coopBusy={busy !== null}
        onPlayTogether={(carry: SoloCarry) =>
          createRoom({
            picture: soloLevel.picture,
            difficulty: soloLevel.difficulty,
            seed: solo.seed,
            pieces: carry.pieces,
            elapsed: carry.elapsed,
            moves: carry.moves,
            // Ván một mình đã tính lần chơi lúc bắt đầu: phòng mở từ bàn này không tính thêm.
            carried: true,
          })
        }
        {...playProps(soloLevel.difficulty)}
      />
    );
  } else {
    const resumeHit = inRoom ? null : resumeFor(save, save.picture, save.difficulty);
    body = (
      <SelectScreen
        save={save}
        picture={save.picture}
        difficulty={save.difficulty}
        onPicture={(picture) => update((s) => (s.picture === picture ? s : { ...s, picture }))}
        onDifficulty={(difficulty) =>
          update((s) => (s.difficulty === difficulty ? s : { ...s, difficulty }))
        }
        resume={
          resumeHit
            ? {
                id: resumeHit.level.id,
                picture: resumeHit.level.picture,
                difficulty: resumeHit.level.difficulty,
                progress: resumeHit.progress,
              }
            : null
        }
        account={account}
        onPlay={playSelected}
        onResume={(id) => {
          const p = saveRef.current.progress[id];
          if (p) startSolo(id, p.seed, false);
        }}
        onCreateRoom={() =>
          createRoom({
            picture: save.picture,
            difficulty: save.difficulty,
            seed: randomSeed(),
            elapsed: 0,
            moves: 0,
            carried: false,
          })
        }
        createBusy={busy === "create"}
        joinBusy={busy === "join" || status === "connecting"}
        joinError={joinError}
        onJoin={joinByCode}
        onHowTo={() => setHowToOpen(true)}
        room={
          inRoom && roomCode
            ? {
                isHost,
                onStart: () => startRoomGame(save.picture, save.difficulty),
                banner: (
                  <RoomBanner
                    code={roomCode}
                    players={players}
                    isHost={isHost}
                    playing={
                      coopGame
                        ? t("jigsaw.coop.browse.playing", {
                            line: pair(coopGame.picture, coopGame.difficulty),
                          })
                        : null
                    }
                    onBack={coopGame ? () => setBrowse(false) : undefined}
                    onOpenRoom={() => setRoomOpen(true)}
                    onLeave={leave}
                  />
                ),
              }
            : undefined
        }
      />
    );
  }

  const overwriteInfo = overwrite ? save.progress[overwrite.id] : undefined;
  const overwriteLevel = overwrite ? levelOf(overwrite.id) : null;
  // Rải lại: một mình thì luôn được (đang chơi); chơi chung thì khi ván chưa xong và bàn đã khác lúc
  // rải. Ai trong phòng cũng rải lại được (luôn hỏi trước).
  const canReset =
    playing === "solo"
      ? true
      : liveCoop && coopGame !== null && coopGame.solvedAt === null && !untouched(coopGame);
  const confirmValid =
    confirm === "reset" ? canReset : confirm === "new" ? liveCoop && isHost : true;
  useEffect(() => {
    if (!confirmValid) setConfirm(null);
  }, [confirmValid]);

  return (
    <ArcadeShell docTitle={t("jigsaw.docTitle")} fill={fill} bar={!(fill && shortLandscape)}>
      {body}
      <HowToDialog
        open={howTo}
        onOpenChange={setHowToOpen}
        onReset={playing && !desktop && canReset ? () => setConfirm("reset") : undefined}
      />
      {roomCode && inRoom && (
        <RoomDialog
          open={roomOpen}
          onOpenChange={setRoomOpen}
          code={roomCode}
          link={link}
          players={players}
          selfId={sessionId}
          hostId={hostId}
          maxPlayers={MAX_PLAYERS}
          actions={
            liveCoop && (
              <>
                {isHost && (
                  <>
                    <Button
                      variant="secondary"
                      className="text-base"
                      onClick={() => {
                        setRoomOpen(false);
                        if (coopGame?.solvedAt !== null) coopProps.onNewGame();
                        else setConfirm("new");
                      }}
                    >
                      {t("jigsaw.coop.newGame")}
                    </Button>
                    <Button
                      variant="secondary"
                      className="text-base"
                      onClick={() => {
                        setRoomOpen(false);
                        coopProps.onBrowse();
                      }}
                    >
                      {t("jigsaw.coop.pickOther")}
                    </Button>
                  </>
                )}
                <Button
                  variant="outline"
                  className="text-base"
                  disabled={!canReset}
                  onClick={() => {
                    setRoomOpen(false);
                    setConfirm("reset");
                  }}
                >
                  {t("jigsaw.coop.resetBoard")}
                </Button>
              </>
            )
          }
          onLeave={leave}
        />
      )}
      <QuitDialog
        open={confirm === "reset" && canReset}
        onOpenChange={(open) => !open && setConfirm(null)}
        title={t("jigsaw.reset.title")}
        description={t(playing === "coop" ? "jigsaw.reset.bodyCoop" : "jigsaw.reset.body")}
        confirmLabel={t("jigsaw.reset.confirm")}
        cancelLabel={t("jigsaw.reset.cancel")}
        onConfirm={() => {
          if (playing === "coop") sendArcadeAction({ type: "reset" });
          else setResetSeq((n) => n + 1);
        }}
      />
      <QuitDialog
        open={confirm === "new" && liveCoop && isHost}
        onOpenChange={(open) => !open && setConfirm(null)}
        title={t("jigsaw.coop.newConfirm.title")}
        description={t("jigsaw.coop.newConfirm.body", {
          line: coopGame ? pair(coopGame.picture, coopGame.difficulty) : "",
        })}
        confirmLabel={t("jigsaw.coop.newConfirm.confirm")}
        cancelLabel={t("jigsaw.coop.newConfirm.cancel")}
        onConfirm={() => coopProps.onNewGame()}
      />
      <QuitDialog
        open={overwrite !== null}
        onOpenChange={(open) => !open && setOverwrite(null)}
        title={t("jigsaw.overwrite.title")}
        description={t("jigsaw.overwrite.body", {
          line: overwriteLevel ? pair(overwriteLevel.picture, overwriteLevel.difficulty) : "",
          time: formatClock(overwriteInfo?.elapsed ?? 0),
          placed: overwriteInfo?.placed ?? 0,
          count: overwriteLevel ? pieceCount(overwriteLevel.difficulty) : 0,
        })}
        confirmLabel={t("jigsaw.overwrite.confirm")}
        cancelLabel={t("jigsaw.overwrite.cancel")}
        onConfirm={() => {
          const pending = overwrite;
          setOverwrite(null);
          pending?.run();
        }}
      />
      <NameDialog
        key={askName ? "ask" : "idle"}
        open={askName !== null}
        initial={profileName}
        onSubmit={(name) => {
          const pending = askName;
          setAskName(null);
          cancelAsk.current = null;
          const { profile } = useProfile.getState();
          saveProfile({ ...profile, name });
          pending?.run({ gameId: GAME_ID, name, character: profile.avatar });
        }}
        onCancel={() => {
          setAskName(null);
          cancelAsk.current?.();
          cancelAsk.current = null;
        }}
      />
    </ArcadeShell>
  );
}
