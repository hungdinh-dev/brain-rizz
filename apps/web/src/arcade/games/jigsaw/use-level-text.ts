import {
  JIGSAW_DIFFICULTY_SLUGS,
  type JigsawDifficulty,
  type JigsawPicture,
} from "@brain-rizz/arcade";
import { useCallback } from "react";
import { useTranslation } from "react-i18next";
import { pieceCount } from "./storage";

/** Tên tranh, tên cỡ cắt và các dòng ghép sẵn ("Rừng nấm · Khó", "Rừng nấm · Khó · 70 mảnh"). */
export function useLevelText() {
  const { t } = useTranslation("arcade");
  const pictureName = useCallback((p: JigsawPicture) => t(`jigsaw.pictures.${p}`), [t]);
  const sizeName = useCallback(
    (d: JigsawDifficulty) => t(`jigsaw.size.${JIGSAW_DIFFICULTY_SLUGS[d]}`),
    [t],
  );
  const pair = useCallback(
    (p: JigsawPicture, d: JigsawDifficulty) =>
      t("jigsaw.pair", { picture: pictureName(p), size: sizeName(d) }),
    [t, pictureName, sizeName],
  );
  const summary = useCallback(
    (p: JigsawPicture, d: JigsawDifficulty) =>
      t("jigsaw.summary", { picture: pictureName(p), size: sizeName(d), count: pieceCount(d) }),
    [t, pictureName, sizeName],
  );
  return { pictureName, sizeName, pair, summary };
}
