import type { CaseDef } from "@brain-rizz/arcade";
import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { makeDetectiveText } from "./detective-text";

/** Chữ của một vụ theo ngôn ngữ đang chọn (xem `makeDetectiveText`). */
export function useDetectiveText(def: CaseDef) {
  const { t } = useTranslation("arcade");
  const { t: tc } = useTranslation();
  return useMemo(() => makeDetectiveText(def, t, tc), [def, t, tc]);
}
