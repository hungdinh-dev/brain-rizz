import {
  createSudokuState,
  generateSudoku,
  type SudokuDifficulty,
  type SudokuMode,
  type SudokuPuzzle,
  type SudokuState,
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
import { SHORT_LANDSCAPE_QUERY, useMediaQuery } from "@/hooks/use-media-query";
import { saveProfile, useProfile } from "@/lib/profile";
import { STORAGE_KEYS } from "@/lib/storage";
import { CoopGame, type CoopPhase } from "./CoopGame";
import { HowToDialog } from "./components/HowToDialog";
import { RoomBanner } from "./components/RoomBanner";
import { SelectScreen } from "./components/SelectScreen";
import { type CoopBoard, coopParams, valuesString } from "./play-state";
import { type SoloCarry, SoloGame } from "./SoloGame";
import {
  emptyCells,
  levelIdOf,
  levelOf,
  loadCoopMemo,
  loadSave,
  mergeAccountStats,
  mergeSave,
  needsOverwriteConfirm,
  parseSave,
  resumeFor,
  type SudokuProgress,
  type SudokuSave,
  storeCoopMemo,
  storeSave,
  withoutProgress,
  withSolve,
} from "./storage";
import "./sudoku.css";
import { useAccountStats } from "./use-account-stats";
import { useRoomSignals } from "./use-coop-signals";
import { useLevelText } from "./use-level-text";

/** Id game (khớp `COOP_GAMES` của server và RPC thống kê). */
const GAME_ID = "sudoku";
/** Số người tối đa một phòng Sudoku (`sudokuCoop.maxPlayers`). */
const MAX_PLAYERS = 4;

/** Seed ván mới (0..2³¹−1): ngẫu nhiên phía web được (đề lấy từ kho theo seed, ADR 0021). */
function randomSeed(): number {
  const a = new Uint32Array(1);
  crypto.getRandomValues(a);
  return (a[0] ?? 0) >>> 1;
}

/** Đề theo `(mode, difficulty, seed)`, nhớ vài đề gần nhất (sinh lại tốn vài ms). */
const puzzleCache = new Map<string, SudokuPuzzle>();
function puzzleFor(mode: SudokuMode, difficulty: SudokuDifficulty, seed: number): SudokuPuzzle {
  const key = `${mode}:${difficulty}:${seed}`;
  let p = puzzleCache.get(key);
  if (!p) {
    p = generateSudoku(mode, difficulty, seed);
    if (puzzleCache.size > 6) puzzleCache.clear();
    puzzleCache.set(key, p);
  }
  return p;
}

/**
 * Bảng xem trước khi chưa có state phòng: đang tạo / vào phòng, vào không được, mất phòng. Vẽ từ
 * seed (+ tiến độ mang theo) để không có màn trống (ui-ux 6.14 "Đang nối phòng").
 */
interface CoopDraft extends CoopBoard {
  kind: "create" | "enter";
  notes: number[];
  /** Mã phòng đã biết (link mời / F5 / mất phòng). */
  code: string | null;
  /** Câu lỗi (có = đang hiện thẻ lỗi). */
  error: string | null;
  /**
   * Bảng mang từ ván đã tính lần chơi (ván một mình, phòng vừa mất): phòng mở từ bảng này không
   * tính thêm một lần chơi.
   */
  carried: boolean;
  /** Bảng dựng lại sau khi mất phòng: "Thử lại" vào lại mã cũ, phòng đã đóng thì mở phòng mới. */
  lost: boolean;
}

/** Bảng mở phòng (tạo mới): như `CoopDraft` trừ phần trạng thái nối. */
type DraftBoard = Omit<CoopDraft, "kind" | "code" | "error" | "lost">;

/** Mã phòng không còn (phòng đã đóng). */
const isNotFound = (err: unknown) => err instanceof ArcadeJoinError && err.reason === "not-found";

/** Khoá so ván: phòng vừa mở có đúng bảng đã mang sang không. */
const boardKey = (b: Pick<CoopBoard, "mode" | "difficulty" | "seed">) =>
  `${b.mode}:${b.difficulty}:${b.seed}`;

/**
 * Bản lưu trên máy: ghi localStorage NGAY trong lúc cập nhật (kể cả lúc `pagehide`), state React chỉ
 * để render lại. Trước khi ghi luôn đọc lại đĩa và gộp (`mergeSave`) để tab khác không mất dữ liệu;
 * tab khác ghi thì nghe sự kiện `storage`. `own` = tổ hợp tab này đang chơi một mình.
 */
function useSudokuSave() {
  const [save, setSave] = useState<SudokuSave>(loadSave);
  const ref = useRef(save);
  const own = useRef<string | null>(levelOf(save.active)?.id ?? null);

  const update = useCallback(
    (fn: (s: SudokuSave) => SudokuSave, mine: string | null = own.current) => {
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
      if (e.key !== STORAGE_KEYS.arcadeSudoku) return;
      const merged = mergeSave(parseSave(e.newValue), ref.current, own.current);
      ref.current = merged;
      setSave(merged);
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  return { save, update, own, ref };
}

/** Ván một mình đang mở. `round` đổi = dựng ván mới (cùng tổ hợp). */
interface SoloOpen {
  id: string;
  seed: number;
  round: number;
}

/**
 * Trang `/arcade/sudoku/` (CR-030): màn chọn ⇄ màn chơi (không đổi đường dẫn), một mình hoặc trong
 * phòng chơi chung (ADR 0020/0021). Đang ở phòng thì đường dẫn có `?room=MÃ` (F5 nối lại ghế cũ,
 * gửi link này để mời). Mỗi tổ hợp chế độ × độ khó giữ một ván dở riêng.
 */
export function SudokuPage() {
  const { t } = useTranslation("arcade");
  const { line } = useLevelText();
  const { save, update, own, ref: saveRef } = useSudokuSave();
  const [solo, setSolo] = useState<SoloOpen | null>(() => {
    if (readInviteCode(location.search)) return null;
    const level = levelOf(save.active);
    const p = level ? save.progress[level.id] : undefined;
    return level && p ? { id: level.id, seed: p.seed, round: 0 } : null;
  });
  const [howTo, setHowTo] = useState(() => !save.howToSeen && !readInviteCode(location.search));
  const shortLandscape = useMediaQuery(SHORT_LANDSCAPE_QUERY);
  const [listVisit, setListVisit] = useState(0);
  const [overwrite, setOverwrite] = useState<{ id: string; run(): void } | null>(null);

  // ------------------------------------------------------------ phòng chơi chung
  const status = useArcadeRoom((s) => s.status);
  const roomCode = useArcadeRoom((s) => s.code);
  const players = useArcadeRoom((s) => s.players);
  const sessionId = useArcadeRoom((s) => s.sessionId);
  const hostId = useArcadeRoom((s) => s.hostId);
  const isHost = useArcadeRoom(selectIsHost);
  const coopGame = useArcadeRoom((s) => s.game) as SudokuState | null;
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
  /** Ghi chú của ván chung đang chơi (mất phòng thì mang sang bảng xem trước). */
  const coopNotes = useRef<readonly number[]>([]);
  /** `boardKey` của bảng mang sang phòng đang mở: ván chung đầu tiên của phòng không tính lần chơi. */
  const carriedBoard = useRef<string | null>(null);

  const setHowToOpen = useCallback(
    (open: boolean) => {
      setHowTo(open);
      if (!open) update((s) => (s.howToSeen ? s : { ...s, howToSeen: true }));
    },
    [update],
  );

  // ------------------------------------------------------------ một mình

  /** Mở ván một mình tổ hợp `id` với đề `seed`; `fresh` = ván mới (bỏ ván dở, tính một lần chơi). */
  const startSolo = useCallback(
    (id: string, seed: number, fresh: boolean) => {
      const level = levelOf(id);
      if (!level) return;
      own.current = id;
      update(
        (s) => ({
          ...(fresh ? withoutProgress(s, id) : s),
          active: id,
          mode: level.mode,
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
    // Về màn chọn: ván dở đọc theo đĩa (lần lưu cuối của màn chơi ghi rõ tổ hợp của nó).
    own.current = null;
    setSolo(null);
    update((s) => (s.active === null ? s : { ...s, active: null }));
    setListVisit((v) => v + 1);
  }, [own, update]);

  const onProgress = useCallback(
    (id: string, progress: SudokuProgress) => {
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

  /** Bấm "Chơi": tổ hợp đó còn ván dở thì hỏi lại trước khi đè. */
  const playSelected = () => {
    const id = levelIdOf(save.mode, save.difficulty);
    const run = () => startSolo(id, randomSeed(), true);
    if (needsOverwriteConfirm(saveRef.current, id)) setOverwrite({ id, run });
    else run();
  };

  // Thống kê tài khoản: gộp kỷ lục vào bản lưu trên máy (không có gì mới thì không ghi).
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

  /**
   * Mở phòng mới với bảng `b` (kèm tiến độ, thời gian, số lỗi, số gợi ý). Bảng mang từ ván đã tính
   * lần chơi thì đánh dấu để phòng mới không tính thêm (`carriedBoard`). Trả mã phòng.
   */
  const openRoom = useCallback(async (seat: ArcadeSeat, b: CoopBoard, carried: boolean) => {
    carriedBoard.current = carried ? boardKey(b) : null;
    try {
      return await createArcadeRoom(seat, coopParams(b));
    } catch (err) {
      carriedBoard.current = null;
      throw err;
    }
  }, []);

  /** Tạo phòng mở sẵn bảng `d` (bảng xem trước hiện ngay trong lúc nối). */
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
   * cũ đã đóng (`not-found`): mở phòng mới mang theo bảng đang có rồi báo mã mới.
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
            toast(t("sudoku.coop.newRoom", { old: code, code: next }), {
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
          // Lỗi hiện ngay dưới ô nhập (`role="alert"` trong JoinRoomForm): không toast thêm, kẻo
          // trình đọc màn hình đọc hai lần.
          setJoinError(reason);
        })
        .finally(() => setBusy(null));
    });
  };

  // Mở link mời `?room=MÃ` (hoặc F5 khi đang ở phòng): vào thẳng phòng. F5 cùng tab còn nhớ ván
  // (sessionStorage) thì vẽ bảng + ghi chú ngay trong lúc nối. Chỉ một lần (StrictMode).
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
            mode: memo.mode,
            difficulty: memo.difficulty,
            seed: memo.seed,
            notes: memo.notes,
            // Chưa biết giờ mở ván tới khi có state phòng: đồng hồ hiện "--:--", không về 0:00.
            elapsed: null,
            mistakes: 0,
            hints: 0,
            code,
            error: null,
            carried: false,
            lost: false,
          }
        : null;
    enterRoom(code, preview, () =>
      // Không nhập tên: bỏ mã khỏi đường dẫn, ở lại màn chọn.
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

  // Đã có state phòng: bỏ bảng xem trước (màn chơi chung giữ nguyên nhờ cùng `key`).
  useEffect(() => {
    if (inRoom && coopGame && draft) setDraft(null);
  }, [inRoom, coopGame, draft]);

  // Ván chung gần nhất (mất phòng thì dựng bảng xem trước từ đây).
  const lastCoop = useRef<{ code: string; game: SudokuState } | null>(null);
  useEffect(() => {
    if (inRoom && roomCode && coopGame) lastCoop.current = { code: roomCode, game: coopGame };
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
      const puzzle = puzzleFor(game.mode, game.difficulty, game.seed);
      const touched = game.values.some((v, i) => v !== puzzle.givens[i]);
      playSfx("error");
      setDraft({
        kind: "enter",
        mode: game.mode,
        difficulty: game.difficulty,
        seed: game.seed,
        entries: touched ? valuesString(game.values) : undefined,
        notes: [...coopNotes.current],
        elapsed: Math.max(0, Date.now() + useArcadeRoom.getState().clockOffset - game.startedAt),
        mistakes: game.mistakes,
        hints: game.hints,
        code,
        error: t("coop.errors.network"),
        carried: true,
        lost: true,
      });
    }, [t]),
    onStart: useCallback(() => setBrowse(false), []),
  });

  // Mỗi ván chung mới (mã phòng + giờ mở ván) tính một lần chơi; F5 nối lại không tính thêm. Phòng
  // mở từ bảng đã tính lần chơi (ván một mình mang sang, phòng mới sau khi mất phòng): chỉ đánh dấu.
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

  // Cả phòng vừa giải xong (lúc mình đang ở phòng): ghi kỷ lục + số lần giải trên máy, bỏ ván dở
  // một mình của đúng đề đó. Thống kê tài khoản do server ghi.
  const prevGame = useRef<SudokuState | null>(null);
  useEffect(() => {
    const prev = prevGame.current;
    prevGame.current = coopGame;
    if (!coopGame || coopGame.solvedAt === null) return;
    if (!prev || prev.startedAt !== coopGame.startedAt || prev.solvedAt !== null) return;
    const ms = coopGame.solvedAt - coopGame.startedAt;
    const id = levelIdOf(coopGame.mode, coopGame.difficulty);
    const seed = coopGame.seed;
    update((s) => {
      const kept = s.progress[id];
      const r = withSolve(s, id, ms);
      // withSolve bỏ ván dở của tổ hợp: chỉ bỏ khi đúng đề vừa giải, ván dở đề khác thì giữ lại.
      if (!kept || kept.seed === seed) return r.save;
      return { ...r.save, progress: { ...r.save.progress, [id]: kept }, active: s.active };
    }, id);
  }, [coopGame, update]);

  // Nhớ ván chung trong sessionStorage (F5 vẽ bảng + ghi chú ngay).
  const onCoopNotes = useCallback((notes: readonly number[]) => {
    coopNotes.current = notes;
    const game = useArcadeRoom.getState().game as SudokuState | null;
    const code = useArcadeRoom.getState().code;
    if (!code || !game) return;
    storeCoopMemo({
      code,
      mode: game.mode,
      difficulty: game.difficulty,
      seed: game.seed,
      notes: [...notes],
    });
  }, []);
  // Ván chung mới / vừa vào phòng (bảng xem trước đã có ghi chú): cất ngay, khỏi chờ ghi chú đổi.
  const coopSeed = inRoom ? coopGame?.seed : undefined;
  useEffect(() => {
    if (coopSeed !== undefined && roomCode) onCoopNotes(coopNotes.current);
  }, [coopSeed, roomCode, onCoopNotes]);

  /** Chủ phòng mở ván mới cho cả phòng. */
  const startRoomGame = useCallback(
    (mode: SudokuMode, difficulty: SudokuDifficulty) => {
      if (!selectIsHost(useArcadeRoom.getState())) {
        toast(t("sudoku.coop.hostOnly"), { position: "top-center" });
        return;
      }
      sendArcadeStart({ mode, difficulty, seed: randomSeed() });
      setBrowse(false);
    },
    [t],
  );

  /** Bảng xem trước → chơi một mình (thẻ lỗi "Chơi một mình"). */
  const draftToSolo = useCallback(
    (d: CoopDraft) => {
      const id = levelIdOf(d.mode, d.difficulty);
      const run = () => {
        leaveArcadeRoom();
        storeCoopMemo(null);
        update((s) => {
          if (!d.entries) return withoutProgress(s, id);
          const progress: SudokuProgress = {
            seed: d.seed,
            values: d.entries,
            // Ghi chú mới nhất của bảng xem trước (người chơi có thể đã ghi thêm lúc chờ).
            notes:
              coopNotes.current.length === 81
                ? [...coopNotes.current]
                : d.notes.length === 81
                  ? d.notes
                  : new Array<number>(81).fill(0),
            mistakes: d.mistakes,
            hints: d.hints,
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

  const coopPuzzle = useMemo(
    () => (coopGame ? puzzleFor(coopGame.mode, coopGame.difficulty, coopGame.seed) : null),
    [coopGame],
  );
  const draftPuzzle = useMemo(
    () => (draft ? puzzleFor(draft.mode, draft.difficulty, draft.seed) : null),
    [draft],
  );
  const draftState = useMemo(() => {
    if (!draft) return null;
    const s = createSudokuState(coopParams(draft), 0);
    return { ...s, mistakes: draft.mistakes, hints: draft.hints };
  }, [draft]);

  const link = roomCode ? inviteUrl(location.origin, location.pathname, roomCode) : "";
  const liveCoop = inRoom && coopGame !== null && coopPuzzle !== null && !browse;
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
      aria-label={t("sudoku.connecting")}
      className="flex size-11 shrink-0 items-center justify-center rounded-full border-[2.5px] border-chalk/70 bg-board-shade text-chalk"
    >
      <LoaderCircleIcon aria-hidden className="size-5 motion-safe:animate-spin" />
    </span>
  );

  const memoNotes = (code: string | null, seed: number) => {
    const memo = loadCoopMemo();
    return memo && memo.code === code && memo.seed === seed ? memo.notes : undefined;
  };

  const coopProps = {
    isHost,
    onNewGame: () => coopGame && startRoomGame(coopGame.mode, coopGame.difficulty),
    onBrowse: () => {
      setBrowse(true);
      setListVisit((v) => v + 1);
    },
    onLeave: leave,
    onHowTo: () => setHowToOpen(true),
    onNotesChange: onCoopNotes,
  };

  let body: ReactNode;
  if (liveCoop && coopGame && coopPuzzle) {
    const phase: CoopPhase = status === "online" ? "online" : "reconnecting";
    body = (
      <CoopGame
        key={`${coopGame.mode}:${coopGame.difficulty}:${coopGame.seed}`}
        puzzle={coopPuzzle}
        game={coopGame}
        phase={phase}
        initialNotes={memoNotes(roomCode, coopGame.seed)}
        roomChip={roomChip}
        {...coopProps}
      />
    );
  } else if (showDraft && draft && draftPuzzle && draftState) {
    const d = draft;
    body = (
      <CoopGame
        key={`${d.mode}:${d.difficulty}:${d.seed}`}
        puzzle={draftPuzzle}
        game={draftState}
        phase={d.error ? "error" : "connecting"}
        frozenElapsed={d.elapsed}
        initialNotes={d.notes}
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
      />
    );
  } else if (soloLevel && solo) {
    const puzzle = puzzleFor(soloLevel.mode, soloLevel.difficulty, solo.seed);
    const p = save.progress[solo.id];
    body = (
      <SoloGame
        key={`${solo.id}:${solo.seed}:${solo.round}`}
        puzzle={puzzle}
        levelId={solo.id}
        saved={p && p.seed === solo.seed ? p : undefined}
        onProgress={onProgress}
        onSolved={onSolved}
        onNewGame={() => startSolo(solo.id, randomSeed(), true)}
        onExit={exitSolo}
        onHowTo={() => setHowToOpen(true)}
        coopBusy={busy !== null}
        onPlayTogether={(carry: SoloCarry) => {
          const prog = saveRef.current.progress[solo.id];
          createRoom({
            mode: soloLevel.mode,
            difficulty: soloLevel.difficulty,
            seed: solo.seed,
            entries: carry.entries,
            notes: carry.notes,
            elapsed: carry.elapsed,
            mistakes: prog?.seed === solo.seed ? prog.mistakes : 0,
            hints: prog?.seed === solo.seed ? prog.hints : 0,
            // Ván một mình đã tính lần chơi lúc bắt đầu: phòng mở từ bảng này không tính thêm.
            carried: true,
          });
        }}
      />
    );
  } else {
    const resumeHit = inRoom ? null : resumeFor(save, save.mode, save.difficulty);
    const resumeLevel = resumeHit ? levelOf(resumeHit.id) : null;
    body = (
      <SelectScreen
        save={save}
        mode={save.mode}
        difficulty={save.difficulty}
        onMode={(mode) => update((s) => (s.mode === mode ? s : { ...s, mode }))}
        onDifficulty={(difficulty) =>
          update((s) => (s.difficulty === difficulty ? s : { ...s, difficulty }))
        }
        resume={
          resumeHit && resumeLevel
            ? { ...resumeLevel, id: resumeHit.id, progress: resumeHit.progress }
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
            mode: save.mode,
            difficulty: save.difficulty,
            seed: randomSeed(),
            notes: [],
            elapsed: 0,
            mistakes: 0,
            hints: 0,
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
                onStart: () => startRoomGame(save.mode, save.difficulty),
                banner: (
                  <RoomBanner
                    code={roomCode}
                    players={players}
                    isHost={isHost}
                    playing={
                      coopGame
                        ? t("sudoku.coop.browse.playing", {
                            line: line(coopGame.mode, coopGame.difficulty),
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
  const canReset =
    coopGame !== null &&
    coopPuzzle !== null &&
    coopGame.solvedAt === null &&
    coopGame.values.some((v, i) => v !== coopPuzzle.givens[i]);
  // Đang hỏi mà không còn gì để xoá (ai đó giải xong / đã xoá) hoặc mất quyền chủ phòng: bỏ câu hỏi,
  // để hộp không tự mở lại về sau.
  const confirmValid =
    confirm === "reset" ? canReset : confirm === "new" ? liveCoop && isHost : true;
  useEffect(() => {
    if (!confirmValid) setConfirm(null);
  }, [confirmValid]);

  return (
    <ArcadeShell docTitle={t("sudoku.docTitle")} fill={fill} bar={!(fill && shortLandscape)}>
      {body}
      <HowToDialog open={howTo} onOpenChange={setHowToOpen} />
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
                      {t("sudoku.coop.newGame")}
                    </Button>
                    <Button
                      variant="secondary"
                      className="text-base"
                      onClick={() => {
                        setRoomOpen(false);
                        coopProps.onBrowse();
                      }}
                    >
                      {t("sudoku.coop.pickOther")}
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
                  {t("sudoku.coop.resetBoard")}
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
        title={t("sudoku.coop.resetConfirm.title")}
        description={t("sudoku.coop.resetConfirm.body")}
        confirmLabel={t("sudoku.coop.resetConfirm.confirm")}
        cancelLabel={t("sudoku.coop.resetConfirm.cancel")}
        onConfirm={() => sendArcadeAction({ type: "reset" })}
      />
      <QuitDialog
        open={confirm === "new" && liveCoop && isHost}
        onOpenChange={(open) => !open && setConfirm(null)}
        title={t("sudoku.coop.newConfirm.title")}
        description={t("sudoku.coop.newConfirm.body", {
          line: coopGame ? line(coopGame.mode, coopGame.difficulty) : "",
        })}
        confirmLabel={t("sudoku.coop.newConfirm.confirm")}
        cancelLabel={t("sudoku.coop.newConfirm.cancel")}
        onConfirm={() => coopProps.onNewGame()}
      />
      <QuitDialog
        open={overwrite !== null}
        onOpenChange={(open) => !open && setOverwrite(null)}
        title={t("sudoku.overwrite.title")}
        description={t("sudoku.overwrite.body", {
          line: overwriteLevel ? line(overwriteLevel.mode, overwriteLevel.difficulty) : "",
          time: formatClock(overwriteInfo?.elapsed ?? 0),
          count: overwriteInfo ? emptyCells(overwriteInfo.values) : 0,
        })}
        confirmLabel={t("sudoku.overwrite.confirm")}
        cancelLabel={t("sudoku.overwrite.cancel")}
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
