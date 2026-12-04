import { Grid3x3Icon } from "lucide-react";
import { SudokuPoster } from "@/arcade/hub/posters/SudokuPoster";
import type { ArcadeGameManifest } from "../types";
import { LEVELS, loadSave, solvedCount } from "./storage";

/**
 * Thẻ Sudoku trên hub (CR-030): 8 "màn" = 2 chế độ × 4 độ khó; đã giải = số tổ hợp giải xong ít
 * nhất một lần trên máy này. Chỉ đọc bản lưu (không kéo bộ sinh đề / kho đề vào gói hub).
 */
export const manifest: ArcadeGameManifest = {
  id: "sudoku",
  href: "/arcade/sudoku/",
  order: 2,
  icon: Grid3x3Icon,
  tone: "grape",
  levels: LEVELS.length,
  sizes: [9, 9],
  // Poster ở hub/posters (chỉ hub nạp manifest nên trang chơi không chở poster)
  poster: SudokuPoster,
  solvedCount: () => solvedCount(loadSave()),
};
