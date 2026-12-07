import { CHALK_DETECTIVE_CASES, type ChalkDetectiveCoopState } from "@brain-rizz/arcade";
import { LoaderCircleIcon, UsersIcon } from "lucide-react";
import { type ReactNode, useCallback, useEffect, useRef, useState } from "react";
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
  prepareArcadeRoom,
  RoomChip,
  RoomDialog,
  readInviteCode,
  selectIsHost,
  sendArcadeStart,
  useArcadeRoom,
  withRoomParam,
} from "@/arcade/coop";
import { ArcadeShell } from "@/arcade/shell/ArcadeShell";
import {
  claimArcadePlay,
  mergeStatsIntoSave,
  recordArcadePlay,
  recordArcadeSolve,
} from "@/arcade/stats";
import { Button } from "@/components/ui/button";
import { playSfx } from "@/features/sfx";
import { SHORT_LANDSCAPE_QUERY, useMediaQuery } from "@/hooks/use-media-query";
import { saveProfile, useProfile } from "@/lib/profile";
import { STORAGE_KEYS } from "@/lib/storage";
import { CaseGame } from "./CaseGame";
import { CoopCaseGame } from "./CoopCaseGame";
import { AccountStats } from "./components/AccountStats";
import { CaseSelect } from "./components/CaseSelect";
import { HowToDialog } from "./components/HowToDialog";
import { CoopBanner, JoinPanel } from "./components/RoomPanels";
import { caseTitle } from "./detective-text";
import {
  type CaseProgress,
  type DetectiveSave,
  loadSave,
  mergeSave,
  parseSave,
  solvedCount,
  storeSave,
  withSolve,
} from "./storage";
import { useAccountStats } from "./use-account-stats";
import { useCoopSignals } from "./use-coop-signals";

/** Id game (khớp `COOP_GAMES` của server và RPC thống kê). */
const GAME_ID = "chalk-detective";
const CASES = CHALK_DETECTIVE_CASES;
const CASE_IDS = CASES.map((c) => c.id);
/** Số người tối đa một phòng Phá Án (mô-đun co-op: `maxPlayers`). */
const MAX_PLAYERS = 4;

const knownCase = (id: string | null) => (id && CASES.some((c) => c.id === id) ? id : null);

/** Vụ chưa phá kế tiếp sau vụ `index` (vòng lại từ đầu); hết vụ chưa phá → `undefined`. */
function nextUnsolved(save: DetectiveSave, index: number): string | undefined {
  return [...CASES.slice(index + 1), ...CASES.slice(0, index)].find((c) => !save.solved[c.id])?.id;
}

/**
 * Bản lưu trên máy: ghi localStorage NGAY trong lúc cập nhật (kể cả lúc `pagehide`), state React
 * chỉ để render lại. Trước khi ghi luôn đọc lại đĩa và gộp (`mergeSave`) để tab khác đang mở không
 * bị xoá dữ liệu; tab khác ghi thì nghe sự kiện `storage` để cập nhật vụ đã phá. `ownCase` = vụ
 * tab này đang chơi (ván dở của vụ đó lấy theo tab này).
 */
function useDetectiveSave() {
  const [save, setSave] = useState<DetectiveSave>(loadSave);
  const ref = useRef(save);
  const ownCase = useRef<string | null>(knownCase(save.active));

  const update = useCallback(
    (fn: (s: DetectiveSave) => DetectiveSave, own: string | null = ownCase.current) => {
      const next = fn(ref.current);
      if (next === ref.current) return;
      const merged = mergeSave(loadSave(), next, own);
      ref.current = merged;
      storeSave(merged);
      setSave(merged);
    },
    [],
  );

  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key !== STORAGE_KEYS.arcadeChalkDetective) return;
      // Chỉ cập nhật trong bộ nhớ; lần ghi kế tiếp của tab này sẽ gộp tiếp.
      const merged = mergeSave(parseSave(e.newValue), ref.current, ownCase.current);
      ref.current = merged;
      setSave(merged);
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  return { save, update, ownCase };
}

/**
 * Trang `/arcade/chalk-detective/`: chọn vụ ⇄ chơi một vụ (không đổi đường dẫn), một mình hoặc
 * trong phòng chơi chung (CR-029, ADR 0020). Đang ở phòng thì đường dẫn có `?room=MÃ` (tải lại
 * trang nối lại ghế cũ; gửi link này cho bạn để mời). Đã đăng nhập thì đọc thống kê tài khoản, gộp
 * vào bản lưu trên máy và hiện ở danh sách vụ.
 */
export function ChalkDetectivePage() {
  const { t } = useTranslation("arcade");
  const { save, update, ownCase } = useDetectiveSave();
  // Vụ đang hiện trên màn. Tách khỏi `save.active` (vụ mở lại khi tải trang): phá án xong thì bản
  // lưu bỏ `active` (F5 về danh sách vụ) nhưng màn phá án vẫn hiện tới khi người chơi rời đi.
  const [current, setCurrent] = useState(() => knownCase(save.active));
  // Đổi khoá để "Chơi lại vụ này" dựng ván mới từ đầu.
  const [round, setRound] = useState(0);
  // Lần đầu vào trang: tự mở "Cách chơi" (trừ khi mở link mời: vào phòng trước đã).
  const [howTo, setHowTo] = useState(() => !save.howToSeen && !readInviteCode(location.search));
  // Màn ngang thấp: màn chơi cần cả chiều cao nên ẩn thanh trên của khu Arcade.
  const shortLandscape = useMediaQuery(SHORT_LANDSCAPE_QUERY);
  // Mỗi lần về danh sách vụ thì đọc lại thống kê tài khoản.
  const [listVisit, setListVisit] = useState(0);

  // ------------------------------------------------------------ phòng chơi chung
  const status = useArcadeRoom((s) => s.status);
  const roomCode = useArcadeRoom((s) => s.code);
  const players = useArcadeRoom((s) => s.players);
  const sessionId = useArcadeRoom((s) => s.sessionId);
  const hostId = useArcadeRoom((s) => s.hostId);
  const isHost = useArcadeRoom(selectIsHost);
  const coopGame = useArcadeRoom((s) => s.game) as ChalkDetectiveCoopState | null;
  const inRoom = status === "online" || status === "reconnecting";
  // Đang ở phòng mà xem danh sách vụ (chủ phòng đổi vụ, người khác xem).
  const [browse, setBrowse] = useState(false);
  const [roomOpen, setRoomOpen] = useState(false);
  const [busy, setBusy] = useState<"create" | "join" | null>(null);
  // Hỏi tên trước khi vào phòng (hồ sơ trên máy chưa có tên): việc chờ chạy sau khi có tên.
  const [askName, setAskName] = useState<{ run: (seat: ArcadeSeat) => void } | null>(null);
  const profileName = useProfile((s) => s.profile.name);

  const setHowToOpen = useCallback(
    (open: boolean) => {
      setHowTo(open);
      if (!open) update((s) => (s.howToSeen ? s : { ...s, howToSeen: true }));
    },
    [update],
  );

  /** Mở vụ `id` chơi một mình (`null` = về danh sách vụ). `record` = tính một lần chơi mới. */
  const open = useCallback(
    (id: string | null, record = true) => {
      ownCase.current = id;
      setCurrent(id);
      update((s) => ({ ...s, active: id }));
      setRound((r) => r + 1);
      if (id === null) setListVisit((v) => v + 1);
      else if (record) void recordArcadePlay(GAME_ID);
      window.scrollTo({ top: 0 });
    },
    [ownCase, update],
  );

  const onProgress = useCallback(
    (id: string, progress: CaseProgress) => {
      // Ghi rõ vụ `id`: lần lưu cuối lúc rời màn chạy sau khi đã về danh sách vụ.
      update((s) => ({ ...s, progress: { ...s.progress, [id]: progress } }), id);
    },
    [update],
  );

  const onSolved = useCallback(
    (id: string, ms: number) => {
      let result = { best: ms, newBest: true };
      // withSolve xoá ván dở của vụ và bỏ `active`: tải lại trang về danh sách vụ, không tạo ván dở.
      update((s) => {
        const r = withSolve(s, id, ms);
        result = { best: r.best, newBest: r.newBest };
        return r.save;
      });
      // Chơi một mình: tự ghi lên tài khoản (chơi chung do server ghi).
      void recordArcadeSolve(GAME_ID, id, ms);
      return result;
    },
    [update],
  );

  // Thống kê tài khoản: gộp kỷ lục / vụ đã phá vào bản lưu trên máy (không có gì mới thì không ghi).
  const stats = useAccountStats(
    GAME_ID,
    listVisit,
    useCallback((remote) => update((s) => mergeStatsIntoSave(s, remote)), [update]),
  );

  // ---- vào / rời phòng

  /** Huỷ hỏi tên (đóng hộp thoại không nhập): việc của lần hỏi đó. */
  const cancelAsk = useRef<(() => void) | null>(null);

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

  const failJoin = useCallback(
    (err: unknown, code: string | null) => {
      const reason = err instanceof ArcadeJoinError ? err.reason : "network";
      if (reason === "cancelled") return;
      playSfx("error");
      toast.error(t(`coop.errors.${reason}`, { code: code ?? "" }), { position: "top-center" });
    },
    [t],
  );

  const runRoom = useCallback(
    async (kind: "create" | "join", code: string | null, task: () => Promise<unknown>) => {
      setBusy(kind);
      try {
        await task();
        setBrowse(false);
      } catch (err) {
        failJoin(err, code);
      } finally {
        setBusy(null);
      }
    },
    [failJoin],
  );

  /** "Chơi cùng bạn" ở màn chơi một vụ: tạo phòng mở sẵn vụ này. */
  const createRoom = (caseId: string) => {
    if (busy) return;
    withSeat((seat) => void runRoom("create", null, () => createArcadeRoom(seat, { caseId })));
  };

  const joinByCode = (code: string) => {
    if (busy) return;
    withSeat((seat) => void runRoom("join", code, () => joinArcadeRoom(code, seat)));
  };

  // Mở link mời `?room=MÃ` (hoặc tải lại trang khi đang ở phòng): vào thẳng phòng, nối lại ghế cũ
  // nếu tab này vừa ở đó. Chỉ một lần (StrictMode chạy effect hai lần).
  const inviteHandled = useRef(false);
  // biome-ignore lint/correctness/useExhaustiveDependencies: chỉ chạy lúc mở trang
  useEffect(() => {
    if (inviteHandled.current) return;
    inviteHandled.current = true;
    const code = readInviteCode(location.search);
    if (!code) return;
    withSeat(
      (seat) => void runRoom("join", code, () => enterArcadeRoom(code, seat)),
      // Không nhập tên: bỏ mã khỏi đường dẫn, chơi một mình.
      () => history.replaceState(history.state, "", withRoomParam(location.href, null)),
    );
  }, []);

  // Đường dẫn theo phòng: ở phòng thì `?room=MÃ` (F5 nối lại, chép link mời), rời / mất phòng thì bỏ.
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

  // Vụ phòng đang chơi gần nhất: rời / mất phòng thì về chơi một mình đúng vụ đó.
  const lastCoopCase = useRef<string | null>(null);
  useEffect(() => {
    if (coopGame?.caseId) lastCoopCase.current = knownCase(coopGame.caseId);
  }, [coopGame?.caseId]);

  const backToSolo = useCallback(() => {
    const caseId = lastCoopCase.current;
    lastCoopCase.current = null;
    setBrowse(false);
    setRoomOpen(false);
    open(caseId ?? current, false);
  }, [current, open]);

  const leave = useCallback(() => {
    leaveArcadeRoom();
    backToSolo();
  }, [backToSolo]);

  // Tin một lần của phòng: âm thanh + toast theo sự kiện, lỗi lệnh, mất phòng.
  useCoopSignals({
    onLost: useCallback(() => {
      toast(t("coop.errors.lost"), { duration: 8_000, position: "top-center" });
      backToSolo();
    }, [t, backToSolo]),
    // Chủ phòng mở vụ mới: ai đang xem danh sách vụ thì theo vào vụ đó.
    onStart: useCallback(() => setBrowse(false), []),
  });

  // Mỗi ván chung mới (mã phòng + giờ mở ván) tính một lần chơi trên tài khoản — nhớ trong
  // sessionStorage nên F5 rồi tự nối lại cùng ván không tính thêm.
  useEffect(() => {
    if (!inRoom || !roomCode || !coopGame) return;
    if (claimArcadePlay(`${GAME_ID}:${roomCode}:${coopGame.startedAt}`)) {
      void recordArcadePlay(GAME_ID);
    }
  }, [inRoom, roomCode, coopGame]);

  // Cả phòng vừa phá xong (lúc mình đang ở phòng): ghi vụ đã phá + kỷ lục vào bản lưu trên máy.
  // Thống kê tài khoản do server ghi.
  const lastGame = useRef<ChalkDetectiveCoopState | null>(null);
  useEffect(() => {
    const prev = lastGame.current;
    lastGame.current = coopGame;
    if (!coopGame || coopGame.solvedAt === null || !knownCase(coopGame.caseId)) return;
    if (!prev || prev.startedAt !== coopGame.startedAt || prev.solvedAt !== null) return;
    const ms = coopGame.solvedAt - coopGame.startedAt;
    const id = coopGame.caseId;
    update((s) => {
      const best = s.solved[id]?.best;
      if (best !== undefined && best <= ms) return s;
      return { ...s, solved: { ...s.solved, [id]: { best: ms } } };
    }, ownCase.current);
  }, [coopGame, update, ownCase]);

  // ------------------------------------------------------------ hiển thị

  const coopIndex = coopGame ? CASES.findIndex((c) => c.id === coopGame.caseId) : -1;
  const coopDef = inRoom ? CASES[coopIndex] : undefined;
  const index = CASES.findIndex((c) => c.id === current);
  const soloDef = inRoom ? undefined : CASES[index];
  const playingCoop = coopDef !== undefined && coopGame !== null && !browse;
  const fill = playingCoop || soloDef !== undefined;
  const nextId = soloDef ? nextUnsolved(save, index) : undefined;
  const coopNextId = coopDef ? nextUnsolved(save, coopIndex) : undefined;
  const link = roomCode ? inviteUrl(location.origin, location.pathname, roomCode) : "";

  const roomChip = roomCode && (
    <RoomChip
      code={roomCode}
      players={players}
      reconnecting={status === "reconnecting"}
      onClick={() => setRoomOpen(true)}
    />
  );

  const reconnectBanner = status === "reconnecting" && (
    <div
      role="status"
      className="flex min-h-9 shrink-0 items-center justify-center gap-2 rounded-2xl bg-primary px-4 py-1.5 text-center text-sm font-bold text-primary-foreground"
    >
      <LoaderCircleIcon aria-hidden className="size-4.5 shrink-0 motion-safe:animate-spin" />
      {t("coop.reconnecting")}
    </div>
  );

  const startCase = (caseId: string) => {
    if (!isHost) {
      toast(t("detective.coop.hostOnly"), { position: "top-center" });
      return;
    }
    sendArcadeStart({ caseId });
    setBrowse(false);
  };

  const playTogether = (caseId: string) => (
    <Button
      variant="chalk"
      className="h-11 shrink-0 rounded-full px-3 text-base max-md:size-11 max-md:px-0"
      aria-label={t("coop.playAria")}
      title={t("coop.play")}
      disabled={busy !== null}
      onPointerEnter={prepareArcadeRoom}
      onFocus={prepareArcadeRoom}
      onClick={() => createRoom(caseId)}
    >
      {busy === "create" ? (
        <LoaderCircleIcon aria-hidden className="motion-safe:animate-spin" />
      ) : (
        <UsersIcon aria-hidden />
      )}
      <span className="max-md:hidden">
        {busy === "create" ? t("coop.creating") : t("coop.play")}
      </span>
    </Button>
  );

  const solvedHere = solvedCount(save, CASE_IDS);
  const statsStrip = stats && <AccountStats stats={stats} solved={solvedHere} />;

  let body: ReactNode;
  if (playingCoop && coopDef && coopGame) {
    body = (
      <CoopCaseGame
        key={`${coopGame.caseId}:${coopGame.startedAt}`}
        def={coopDef}
        number={coopIndex + 1}
        game={coopGame}
        best={save.solved[coopDef.id]?.best}
        roomChip={roomChip}
        banner={reconnectBanner}
        isHost={isHost}
        onNext={coopNextId ? () => startCase(coopNextId) : undefined}
        onReplay={() => startCase(coopDef.id)}
        onBrowse={() => {
          setBrowse(true);
          setListVisit((v) => v + 1);
        }}
        onLeave={leave}
        onHowTo={() => setHowToOpen(true)}
      />
    );
  } else if (inRoom && roomCode) {
    body = (
      <CaseSelect
        cases={CASES}
        save={save}
        onOpen={startCase}
        onHowTo={() => setHowToOpen(true)}
        aside={
          <>
            {reconnectBanner}
            <CoopBanner
              code={roomCode}
              players={players}
              isHost={isHost}
              playing={
                coopDef
                  ? t("detective.coop.browse.playing", {
                      case: t("detective.caseLine", {
                        n: coopIndex + 1,
                        title: caseTitle(t, coopDef.id),
                      }),
                    })
                  : null
              }
              onBack={coopDef ? () => setBrowse(false) : undefined}
              onOpenRoom={() => setRoomOpen(true)}
              onLeave={leave}
            />
            {statsStrip}
          </>
        }
      />
    );
  } else if (soloDef) {
    body = (
      <CaseGame
        key={`${soloDef.id}:${round}`}
        def={soloDef}
        number={index + 1}
        saved={save.progress[soloDef.id]}
        best={save.solved[soloDef.id]?.best}
        headerExtra={playTogether(soloDef.id)}
        onProgress={onProgress}
        onSolved={onSolved}
        onNext={nextId ? () => open(nextId) : undefined}
        onReplay={() => {
          update((s) => {
            const { [soloDef.id]: _old, ...progress } = s.progress;
            return { ...s, progress, active: soloDef.id };
          });
          setRound((r) => r + 1);
          void recordArcadePlay(GAME_ID);
        }}
        onExit={() => open(null)}
        onHowTo={() => setHowToOpen(true)}
      />
    );
  } else {
    body = (
      <CaseSelect
        cases={CASES}
        save={save}
        onOpen={(id) => open(id)}
        onHowTo={() => setHowToOpen(true)}
        aside={
          <>
            {statsStrip}
            <JoinPanel busy={busy === "join" || status === "connecting"} onJoin={joinByCode} />
          </>
        }
      />
    );
  }

  return (
    // Màn chơi một vụ vừa đúng một màn hình (không cuộn trang); danh sách vụ cuộn bình thường.
    <ArcadeShell docTitle={t("detective.docTitle")} fill={fill} bar={!(fill && shortLandscape)}>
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
            isHost && (
              <Button
                variant="secondary"
                className="text-base"
                onClick={() => {
                  setRoomOpen(false);
                  setBrowse(true);
                  setListVisit((v) => v + 1);
                }}
              >
                {t("detective.coop.changeCase")}
              </Button>
            )
          }
          onLeave={leave}
        />
      )}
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
