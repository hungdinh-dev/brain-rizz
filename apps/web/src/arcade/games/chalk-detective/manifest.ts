import { CHALK_DETECTIVE_CASES } from "@brain-rizz/arcade";
import { SearchIcon } from "lucide-react";
import { ChalkDetectivePoster } from "@/arcade/hub/posters/ChalkDetectivePoster";
import type { ArcadeGameManifest } from "../types";
import { loadSave, solvedCount } from "./storage";

const sizes = CHALK_DETECTIVE_CASES.map((c) => c.size);
const caseIds = CHALK_DETECTIVE_CASES.map((c) => c.id);

/** Thẻ Phá Án (chalk-detective) trên hub: chỉ dữ liệu vụ án (không kéo component/bộ giải) + đọc tiến độ. */
export const manifest: ArcadeGameManifest = {
  id: "chalk-detective",
  href: "/arcade/chalk-detective/",
  order: 1,
  icon: SearchIcon,
  tone: "sky",
  levels: CHALK_DETECTIVE_CASES.length,
  unit: "cases",
  sizes: [Math.min(...sizes), Math.max(...sizes)],
  // Poster ở hub/posters (chỉ hub nạp manifest nên trang chơi không chở poster)
  poster: ChalkDetectivePoster,
  solvedCount: () => solvedCount(loadSave(), caseIds),
};
