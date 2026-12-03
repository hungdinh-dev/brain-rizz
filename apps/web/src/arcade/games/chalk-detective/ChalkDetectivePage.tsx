import { CHALK_DETECTIVE_CASES } from "@brain-rizz/arcade";
import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { ArcadeShell } from "@/arcade/shell/ArcadeShell";
import { SHORT_LANDSCAPE_QUERY, useMediaQuery } from "@/hooks/use-media-query";
import { STORAGE_KEYS } from "@/lib/storage";
import { CaseGame } from "./CaseGame";
import { CaseSelect } from "./components/CaseSelect";
import { HowToDialog } from "./components/HowToDialog";
import {
  type CaseProgress,
  type DetectiveSave,
  loadSave,
  mergeSave,
  parseSave,
  storeSave,
  withSolve,
} from "./storage";

const CASES = CHALK_DETECTIVE_CASES;

const knownCase = (id: string | null) => (id && CASES.some((c) => c.id === id) ? id : null);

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

/** Trang `/arcade/chalk-detective/`: chọn vụ ↔ chơi một vụ (không đổi đường dẫn). */
export function ChalkDetectivePage() {
  const { t } = useTranslation("arcade");
  const { save, update, ownCase } = useDetectiveSave();
  // Vụ đang hiện trên màn. Tách khỏi `save.active` (vụ mở lại khi tải trang): phá án xong thì bản
  // lưu bỏ `active` (F5 về danh sách vụ) nhưng màn phá án vẫn hiện tới khi người chơi rời đi.
  const [current, setCurrent] = useState(() => knownCase(save.active));
  // Đổi khoá để "Chơi lại vụ này" dựng ván mới từ đầu.
  const [round, setRound] = useState(0);
  // Lần đầu vào trang: tự mở "Cách chơi".
  const [howTo, setHowTo] = useState(() => !save.howToSeen);
  // Ván dựng lại do "Chơi lại vụ này": không tự mở lại hồ sơ vụ án (người chơi vừa đọc xong vụ).
  const [replayed, setReplayed] = useState(false);
  // Màn ngang thấp: màn chơi cần cả chiều cao nên ẩn thanh trên của khu Arcade.
  const shortLandscape = useMediaQuery(SHORT_LANDSCAPE_QUERY);

  const setHowToOpen = useCallback(
    (open: boolean) => {
      setHowTo(open);
      if (!open) update((s) => (s.howToSeen ? s : { ...s, howToSeen: true }));
    },
    [update],
  );

  const open = useCallback(
    (id: string | null) => {
      ownCase.current = id;
      setCurrent(id);
      setReplayed(false);
      update((s) => ({ ...s, active: id }));
      setRound((r) => r + 1);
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
      return result;
    },
    [update],
  );

  const index = CASES.findIndex((c) => c.id === current);
  const def = CASES[index];
  // Vụ chưa phá kế tiếp (vòng lại từ đầu); hết vụ chưa phá thì không có nút.
  const nextId = def
    ? [...CASES.slice(index + 1), ...CASES.slice(0, index)].find((c) => !save.solved[c.id])?.id
    : undefined;

  return (
    // Màn chơi một vụ vừa đúng một màn hình (không cuộn trang); danh sách vụ cuộn bình thường.
    <ArcadeShell
      docTitle={t("detective.title")}
      fill={def !== undefined}
      bar={!(def && shortLandscape)}
    >
      {def ? (
        <CaseGame
          key={`${def.id}:${round}`}
          def={def}
          number={index + 1}
          saved={save.progress[def.id]}
          best={save.solved[def.id]?.best}
          onProgress={onProgress}
          onSolved={onSolved}
          onNext={nextId ? () => open(nextId) : undefined}
          onReplay={() => {
            update((s) => {
              const { [def.id]: _old, ...progress } = s.progress;
              return { ...s, progress, active: def.id };
            });
            setReplayed(true);
            setRound((r) => r + 1);
          }}
          onExit={() => open(null)}
          onHowTo={() => setHowToOpen(true)}
          howToOpen={howTo}
          autoCaseFile={!replayed}
        />
      ) : (
        <CaseSelect
          cases={CASES}
          save={save}
          onOpen={(id) => open(id)}
          onHowTo={() => setHowToOpen(true)}
        />
      )}
      <HowToDialog open={howTo} onOpenChange={setHowToOpen} />
    </ArcadeShell>
  );
}
