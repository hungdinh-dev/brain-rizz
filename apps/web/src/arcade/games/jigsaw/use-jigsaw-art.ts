import {
  type JigsawDifficulty,
  type JigsawLayout,
  type JigsawPicture,
  jigsawCut,
  jigsawLayout,
} from "@brain-rizz/arcade";
import { useCallback, useEffect, useMemo, useState } from "react";
import { loadPictureSvg } from "./pictures";
import { artResolution, type PieceShape, pieceShapes, rasterPicture } from "./piece-art";

/** Quá ngần này (ms) chưa có tranh: hiện thẻ "Không tải được tranh" + Thử lại (ui-ux 6.15). */
export const PICTURE_TIMEOUT_MS = 8_000;

export type ArtStatus = "loading" | "ready" | "error";

export interface JigsawArt {
  layout: JigsawLayout;
  shapes: readonly PieceShape[];
  /** Độ phân giải bitmap mảnh (px / đơn vị bàn). */
  r: number;
  /** Tranh đã vẽ ra bitmap cỡ bảng; `null` khi đang tải / lỗi. */
  picture: HTMLCanvasElement | null;
  status: ArtStatus;
  retry(): void;
}

/** Nhớ bitmap tranh gần nhất (Chơi lại cùng tranh × cỡ khỏi vẽ lại, khỏi nháy khung xương). */
let lastRaster: { key: string; canvas: HTMLCanvasElement } | null = null;

/**
 * Hình mảnh (theo seed) + bitmap tranh của một ván. Hình mảnh có ngay (bàn vẽ khung xương phấn), tranh
 * tải lười theo chunk rồi vẽ ra bitmap đúng độ phân giải; quá 8 s thì báo lỗi (vẫn nhận tranh nếu tới
 * muộn), `retry` tải lại.
 */
export function useJigsawArt(
  picture: JigsawPicture,
  difficulty: JigsawDifficulty,
  seed: number,
): JigsawArt {
  const layout = useMemo(() => jigsawLayout(difficulty), [difficulty]);
  const shapes = useMemo(
    () => pieceShapes(layout, jigsawCut(difficulty, seed)),
    [layout, difficulty, seed],
  );
  const r = useMemo(
    () => artResolution(shapes, typeof window === "undefined" ? 1 : window.devicePixelRatio || 1),
    [shapes],
  );
  const key = `${picture}:${difficulty}:${r}`;
  const [state, setState] = useState<{
    key: string;
    canvas: HTMLCanvasElement | null;
    status: ArtStatus;
  }>(() =>
    lastRaster?.key === key
      ? { key, canvas: lastRaster.canvas, status: "ready" }
      : { key, canvas: null, status: "loading" },
  );
  const [attempt, setAttempt] = useState(0);

  // biome-ignore lint/correctness/useExhaustiveDependencies: `attempt` để tải lại khi bấm Thử lại
  useEffect(() => {
    if (lastRaster?.key === key) {
      const canvas = lastRaster.canvas;
      setState((s) =>
        s.key === key && s.canvas === canvas ? s : { key, canvas, status: "ready" },
      );
      return;
    }
    let alive = true;
    setState({ key, canvas: null, status: "loading" });
    const timer = window.setTimeout(() => {
      if (alive)
        setState((s) => (s.key === key && s.status === "loading" ? { ...s, status: "error" } : s));
    }, PICTURE_TIMEOUT_MS);
    loadPictureSvg(picture)
      .then((svg) => rasterPicture(svg, layout, r))
      .then(
        (canvas) => {
          lastRaster = { key, canvas };
          if (alive) setState({ key, canvas, status: "ready" });
        },
        () => {
          if (alive) setState((s) => (s.key === key ? { ...s, status: "error" } : s));
        },
      )
      .finally(() => window.clearTimeout(timer));
    return () => {
      alive = false;
      window.clearTimeout(timer);
    };
  }, [key, attempt]);

  const retry = useCallback(() => setAttempt((a) => a + 1), []);
  const current = state.key === key ? state : { canvas: null, status: "loading" as const };
  return { layout, shapes, r, picture: current.canvas, status: current.status, retry };
}
