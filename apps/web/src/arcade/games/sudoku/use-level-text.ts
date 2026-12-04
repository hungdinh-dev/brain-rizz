import {
  SUDOKU_DIFFICULTY_SLUGS,
  type SudokuDifficulty,
  type SudokuMode,
} from "@brain-rizz/arcade";
import { useCallback } from "react";
import { useTranslation } from "react-i18next";

/** Tên chế độ, tên độ khó và dòng "Killer · Khó" theo ngôn ngữ đang chọn. */
export function useLevelText() {
  const { t } = useTranslation("arcade");
  const modeName = useCallback((mode: SudokuMode) => t(`sudoku.mode.${mode}`), [t]);
  const difficultyName = useCallback(
    (d: SudokuDifficulty) => t(`sudoku.difficulty.${SUDOKU_DIFFICULTY_SLUGS[d]}`),
    [t],
  );
  const line = useCallback(
    (mode: SudokuMode, d: SudokuDifficulty) =>
      t("sudoku.line", { mode: modeName(mode), difficulty: difficultyName(d) }),
    [t, modeName, difficultyName],
  );
  return { modeName, difficultyName, line };
}
