import { PuzzleIcon } from "lucide-react";
import { JigsawPoster } from "@/arcade/hub/posters/JigsawPoster";
import type { ArcadeGameManifest } from "../types";
import { LEVELS, loadSave, solvedCount } from "./storage";

/**
 * Thẻ Ghép Tranh trên hub (CR-031): 32 "màn" = 8 tranh × 4 số mảnh; đã ghép = số màn ghép xong ít
 * nhất một lần trên máy này. Chỉ đọc bản lưu (không kéo phần cắt mảnh / tranh / phòng vào gói hub).
 */
export const manifest: ArcadeGameManifest = {
  id: "jigsaw",
  href: "/arcade/jigsaw/",
  order: 3,
  icon: PuzzleIcon,
  tone: "pink",
  levels: LEVELS.length,
  progress: "assembled",
  // Poster ở hub/posters (chỉ hub nạp manifest nên trang chơi không chở poster)
  poster: JigsawPoster,
  solvedCount: () => solvedCount(loadSave()),
};
