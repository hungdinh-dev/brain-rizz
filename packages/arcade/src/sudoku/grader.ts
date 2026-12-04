import { Board } from "./board";
import {
  cageArithmetic,
  cageCombination,
  cageUnitInteraction,
  rule45Group,
  rule45Single,
} from "./killer-techniques";
import {
  claiming,
  fish,
  hiddenSingle,
  hiddenSubset,
  nakedSingle,
  nakedSubset,
  pointing,
  xyWing,
  xyzWing,
} from "./techniques";
import type { SudokuCage } from "./types";

/**
 * Bộ chấm độ khó Sudoku theo kỹ thuật (ADR 0021 mục 2): giải như người, mỗi bước dùng kỹ thuật
 * **đơn giản nhất** còn tiến được; bậc của đề = bậc cao nhất từng phải dùng.
 *
 * | Bậc | Cổ điển | Killer (thêm) |
 * | --- | --- | --- |
 * | 0 Dễ | đơn ẩn, đơn lộ | số học lồng (tổ hợp theo tổng, ô cuối của lồng) |
 * | 1 Vừa | chỉ hướng, khối–hàng, cặp lộ, cặp ẩn | tổ hợp lồng theo ứng viên, tương tác lồng–đơn vị, quy tắc 45 một ô |
 * | 2 Khó | bộ ba/bộ bốn lộ và ẩn, X-Wing | quy tắc 45 nhóm 2–3 ô, vùng gộp 2–3 hàng (cột) cùng dải (chồng) |
 * | 3 Chuyên gia | Swordfish, Jellyfish, XY-Wing, XYZ-Wing | — |
 *
 * Đề không giải hết bằng các kỹ thuật trên (cần đoán/chuỗi dài) bị loại khỏi kho.
 */

export interface Technique {
  /** Mã kỹ thuật (thống kê, không phải chữ giao diện). */
  id: string;
  level: 0 | 1 | 2 | 3;
  killerOnly: boolean;
  run: (b: Board) => boolean;
}

const t = (
  id: string,
  level: Technique["level"],
  run: Technique["run"],
  killerOnly = false,
): Technique => ({ id, level, run, killerOnly });

/** Thứ tự thử: từ dễ tới khó (trong cùng bậc: thứ tự người chơi hay nhìn ra). */
export const TECHNIQUES: readonly Technique[] = [
  t("hidden-single", 0, hiddenSingle),
  t("naked-single", 0, nakedSingle),
  t("cage-arithmetic", 0, cageArithmetic, true),
  t("pointing", 1, pointing),
  t("claiming", 1, claiming),
  t("cage-combination", 1, cageCombination, true),
  t("naked-pair", 1, nakedSubset(2)),
  t("hidden-pair", 1, hiddenSubset(2)),
  t("cage-unit", 1, cageUnitInteraction, true),
  t("rule-45", 1, rule45Single, true),
  t("naked-triple", 2, nakedSubset(3)),
  t("hidden-triple", 2, hiddenSubset(3)),
  t("x-wing", 2, fish(2)),
  t("rule-45-group", 2, rule45Group, true),
  t("naked-quad", 2, nakedSubset(4)),
  t("hidden-quad", 2, hiddenSubset(4)),
  t("swordfish", 3, fish(3)),
  t("xy-wing", 3, xyWing),
  t("xyz-wing", 3, xyzWing),
  t("jellyfish", 3, fish(4)),
];

export interface GradeResult {
  /** Giải hết bằng bộ kỹ thuật (không đoán). */
  solved: boolean;
  /** Bậc cao nhất đã dùng (0..3); chỉ có nghĩa khi `solved`. */
  level: number;
  /** Số bước có tiến triển. */
  steps: number;
  /** Mã kỹ thuật → số lần dùng. */
  uses: Record<string, number>;
  /** Lưới sau khi dừng (0 = chưa điền). */
  values: number[];
}

/**
 * Chấm đề (`givens` 81 ô, `cages` rỗng với Cổ điển). `maxLevel` < 3 để dừng sớm khi đề cần kỹ
 * thuật cao hơn (script dựng kho dùng khi đào ô có giới hạn bậc).
 */
export function gradeSudoku(
  givens: ArrayLike<number>,
  cages: readonly SudokuCage[] = [],
  maxLevel = 3,
): GradeResult {
  const b = new Board(givens, cages);
  const killer = cages.length > 0;
  const list = TECHNIQUES.filter((x) => x.level <= maxLevel && (killer || !x.killerOnly));
  const uses: Record<string, number> = {};
  let level = 0;
  let steps = 0;
  while (!b.solved && !b.broken) {
    let moved = false;
    for (const tech of list) {
      if (!tech.run(b)) continue;
      uses[tech.id] = (uses[tech.id] ?? 0) + 1;
      level = Math.max(level, tech.level);
      steps += 1;
      moved = true;
      break;
    }
    if (!moved) break;
  }
  return { solved: b.solved && !b.broken, level, steps, uses, values: Array.from(b.vals) };
}

/**
 * Độ khó của đề theo kết quả chấm (`null` nếu bộ kỹ thuật không giải hết → không nhận vào kho).
 * - Cổ điển: độ khó = bậc kỹ thuật cao nhất.
 * - Killer: bậc 0/1 → Dễ/Vừa; bậc 2 có ô cho sẵn → Khó; bậc 2 không ô cho sẵn, hoặc bậc 3 →
 *   Chuyên gia ("ít gợi ý nhất": không có ô nào cho sẵn).
 */
export function difficultyOf(
  mode: "classic" | "killer",
  grade: GradeResult,
  givenCount: number,
): 0 | 1 | 2 | 3 | null {
  if (!grade.solved) return null;
  const level = Math.min(3, Math.max(0, grade.level)) as 0 | 1 | 2 | 3;
  if (mode === "classic" || level < 2) return level;
  return level === 3 || givenCount === 0 ? 3 : 2;
}
