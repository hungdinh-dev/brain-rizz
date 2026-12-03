import type { CaseDef, Cell, PieceId } from "@brain-rizz/arcade";
import type { CharacterId } from "@brain-rizz/shared";
import {
  type ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
} from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { CaseBoard } from "./CaseBoard";
import { SolvedPanel } from "./components/EndPanels";
import { Clock } from "./components/GameControls";
import { blockedKeys, initialPlay, playReducer, restoreBoard } from "./play-state";
import { detectiveSfx } from "./sound";
import { Stopwatch } from "./stopwatch";
import type { CaseProgress } from "./storage";
import { useDetectiveText } from "./use-detective-text";

interface CaseGameProps {
  def: CaseDef;
  /** Số thứ tự vụ (từ 1). */
  number: number;
  saved: CaseProgress | undefined;
  /** Kỷ lục cũ (nếu đã phá vụ này). */
  best: number | undefined;
  /** Nút phụ trên thanh tiêu đề (Chơi cùng bạn). */
  headerExtra?: ReactNode;
  onProgress(caseId: string, progress: CaseProgress): void;
  /** Ghi nhận phá xong, trả kỷ lục sau khi cập nhật. */
  onSolved(caseId: string, ms: number): { best: number; newBest: boolean };
  /** Vụ chưa phá kế tiếp (không có = đã phá hết). */
  onNext?: () => void;
  onReplay(): void;
  onExit(): void;
  onHowTo(): void;
}

/** Id thông báo "buộc tội sai": chọn sai liên tiếp thì thay thông báo cũ, phá xong thì gỡ. */
export const WRONG_TOAST = "detective-accuse-wrong";

interface Done {
  time: number;
  best: number;
  newBest: boolean;
}

/**
 * Chơi một mình một vụ: bàn trên máy (Hoàn tác / Làm lại), đồng hồ trên máy (dừng khi ẩn tab), lưu
 * ván dở, buộc tội và phá án. Giao diện + thao tác ở `CaseBoard` (dùng chung với chơi chung).
 */
export function CaseGame({
  def,
  number,
  saved,
  best,
  headerExtra,
  onProgress,
  onSolved,
  onNext,
  onReplay,
  onExit,
  onHowTo,
}: CaseGameProps) {
  const { t } = useTranslation("arcade");
  const text = useDetectiveText(def);
  const [play, dispatch] = useReducer(playReducer, undefined, () =>
    initialPlay(restoreBoard(def, saved), blockedKeys(def)),
  );
  const { board } = play;
  const [watch] = useState(() => new Stopwatch(saved?.elapsed ?? 0));
  const [wrong, setWrong] = useState<ReadonlySet<PieceId>>(new Set());
  const [done, setDone] = useState<Done | null>(null);

  // Đồng hồ: chạy khi đang chơi và tab đang hiện; ẩn tab / phá xong thì dừng.
  useEffect(() => {
    if (done) {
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
  }, [watch, done]);

  // Lưu ván dở: mỗi lần bàn đổi, lúc rời màn (về danh sách vụ) và lúc ẩn/đóng trang (giữ thời
  // gian đã chơi).
  // Đã phá xong thì thôi lưu (kể cả lần dọn effect cũ chạy sau khi bản lưu đã xoá ván dở).
  const finished = useRef(false);
  const persist = useCallback(() => {
    if (finished.current) return;
    onProgress(def.id, {
      placement: board.placement,
      marks: [...board.marks],
      elapsed: watch.elapsed(),
    });
  }, [board, def.id, onProgress, watch]);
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

  const accuse = (piece: CharacterId) => {
    if (piece !== def.culprit) {
      setWrong((w) => new Set(w).add(piece));
      detectiveSfx.wrong();
      toast(
        t("detective.accuse.wrong", {
          name: text.pieceName(piece),
          target: text.pieceName("target"),
        }),
        // Hiện ở trên: dưới đáy là thẻ + thanh công cụ (màn ngang thấp thì che nút).
        { id: WRONG_TOAST, position: "top-center" },
      );
      return;
    }
    // Phá xong: bỏ thông báo "buộc tội sai" còn sót (nó che nút của khung phá án trên điện thoại).
    toast.dismiss(WRONG_TOAST);
    finished.current = true;
    watch.pause();
    const time = watch.elapsed();
    detectiveSfx.solved();
    setDone({ time, ...onSolved(def.id, time) });
  };

  // Buộc tội đúng ngay sau một lần sai: toast sai có thể còn đang hiện dần nên dismiss lúc phá án
  // bị bỏ qua — gọi lại một nhịp sau cho chắc.
  useEffect(() => {
    if (!done) return;
    const id = window.setTimeout(() => toast.dismiss(WRONG_TOAST), 400);
    return () => window.clearTimeout(id);
  }, [done]);

  const history = useMemo(
    () => ({
      canUndo: play.past.length > 0,
      canRedo: play.future.length > 0,
      undo: () => dispatch({ type: "undo" }),
      redo: () => dispatch({ type: "redo" }),
    }),
    [play.past.length, play.future.length],
  );

  const onPlace = useCallback(
    (piece: PieceId, cell: Cell) => dispatch({ type: "place", piece, cell }),
    [],
  );
  const onRemove = useCallback((piece: PieceId) => dispatch({ type: "remove", piece }), []);
  // Bản một người bật/tắt gạch trong reducer (ô chắn thì bỏ qua).
  const onMark = useCallback((cell: Cell) => dispatch({ type: "mark", cell }), []);
  const onReset = useCallback(() => dispatch({ type: "reset" }), []);

  return (
    <CaseBoard
      def={def}
      number={number}
      board={board}
      wrong={wrong}
      done={done !== null}
      best={best}
      clock={<Clock watch={watch} />}
      headerExtra={headerExtra}
      history={history}
      solved={(className) =>
        done && (
          <SolvedPanel
            def={def}
            number={number}
            time={done.time}
            best={done.best}
            newBest={done.newBest}
            onNext={onNext}
            onReplay={onReplay}
            onExit={onExit}
            className={className}
          />
        )
      }
      onPlace={onPlace}
      onRemove={onRemove}
      onMark={onMark}
      onReset={onReset}
      onAccuse={accuse}
      onExit={onExit}
      onHowTo={onHowTo}
    />
  );
}
