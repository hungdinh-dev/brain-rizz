import type { Board } from "./board";
import { CELL_COUNT, combosOf, comboUnion, digitBit, UNITS } from "./grid";

/**
 * Kỹ thuật riêng của Killer cho bộ chấm độ khó: số học lồng, tổ hợp lồng, tương tác lồng–đơn vị và
 * quy tắc 45 (tổng mỗi hàng/cột/khối là 45 → ô "trong" / "ngoài" của một vùng có tổng biết trước).
 */

interface CageView {
  /** Ô trống của lồng. */
  cells: number[];
  /** Tổng còn thiếu. */
  rem: number;
  /** Chữ số lồng đã dùng. */
  used: number;
}

function cageView(b: Board, k: number): CageView {
  const cage = b.cages[k];
  const cells: number[] = [];
  let rem = cage?.sum ?? 0;
  let used = 0;
  for (const c of cage?.cells ?? []) {
    const v = b.vals[c] ?? 0;
    if (v === 0) cells.push(c);
    else {
      rem -= v;
      used |= digitBit(v);
    }
  }
  return { cells, rem, used };
}

/**
 * Mặt nạ chữ số khả dĩ của từng ô trong `cells` khi các ô lấy đúng các chữ số của tập `digits`
 * (mỗi chữ số một ô), theo ứng viên hiện tại. Cả mảng 0 = không ghép được.
 */
function matchDigits(b: Board, cells: readonly number[], digits: number): Uint16Array {
  const n = cells.length;
  const possible = new Uint16Array(n);
  const choice = new Uint8Array(n);
  const walk = (i: number, left: number) => {
    if (i === n) {
      for (let j = 0; j < n; j++) possible[j] = (possible[j] ?? 0) | digitBit(choice[j] ?? 0);
      return;
    }
    let m = (b.cand[cells[i] ?? 0] ?? 0) & left;
    while (m) {
      const bit = m & -m;
      m ^= bit;
      choice[i] = 32 - Math.clz32(bit);
      walk(i + 1, left ^ bit);
    }
  };
  walk(0, digits);
  return possible;
}

interface CageAnalysis {
  view: CageView;
  /** Các tập chữ số còn điền được cả lồng (theo ứng viên). */
  combos: number[];
  /** Mặt nạ khả dĩ từng ô trống (cùng thứ tự `view.cells`). */
  possible: Uint16Array;
}

function analyseCage(b: Board, k: number, mustInclude = 0): CageAnalysis {
  const view = cageView(b, k);
  const n = view.cells.length;
  const possible = new Uint16Array(n);
  const combos: number[] = [];
  for (const set of combosOf(n, view.rem)) {
    if (set & view.used || (set & mustInclude) !== mustInclude) continue;
    const p = matchDigits(b, view.cells, set);
    if (p[0] === 0) continue;
    combos.push(set);
    for (let j = 0; j < n; j++) possible[j] = (possible[j] ?? 0) | (p[j] ?? 0);
  }
  return { view, combos, possible };
}

// ---------------------------------------------------------------- Bậc 0

/** Số học lồng: ô trống chỉ giữ chữ số có trong một tổ hợp còn lại của lồng (gồm "ô cuối của lồng"). */
export function cageArithmetic(b: Board): boolean {
  let progress = false;
  for (let k = 0; k < b.cages.length; k++) {
    const v = cageView(b, k);
    if (v.cells.length === 0) continue;
    const allowed = comboUnion(v.cells.length, v.rem, v.used);
    for (const c of v.cells) if (b.restrict(c, allowed)) progress = true;
  }
  return progress;
}

// ---------------------------------------------------------------- Bậc 1

/** Tổ hợp lồng: bỏ tổ hợp không điền được theo ứng viên hiện tại, ô chỉ giữ chữ số còn ghép được. */
export function cageCombination(b: Board): boolean {
  let progress = false;
  for (let k = 0; k < b.cages.length; k++) {
    const a = analyseCage(b, k);
    a.view.cells.forEach((c, j) => {
      if (b.restrict(c, a.possible[j] ?? 0)) progress = true;
    });
  }
  return progress;
}

/** Tập ô (bool) của mỗi đơn vị, để kiểm "nằm gọn trong đơn vị". */
const IN_UNIT: readonly Uint8Array[] = UNITS.map((unit) => {
  const flags = new Uint8Array(CELL_COUNT);
  for (const c of unit) flags[c] = 1;
  return flags;
});

/**
 * Tương tác lồng–đơn vị:
 * - chữ số bắt buộc của lồng (có trong mọi tổ hợp còn lại) mà các ô nhận được nó nằm gọn trong một
 *   hàng/cột/khối → loại chữ số đó khỏi phần còn lại của đơn vị;
 * - ngược lại, trong một đơn vị, mọi chỗ của chữ số nằm trong một lồng → lồng bắt buộc chứa chữ số
 *   đó (bỏ các tổ hợp thiếu nó).
 */
export function cageUnitInteraction(b: Board): boolean {
  let progress = false;
  const forced = new Uint16Array(b.cages.length);
  for (let u = 0; u < 27; u++) {
    const unit = UNITS[u] as readonly number[];
    for (let d = 1; d <= 9; d++) {
      const bit = digitBit(d);
      let cage = -2;
      for (const c of unit) {
        if (b.vals[c] === d) {
          cage = -1;
          break;
        }
        if (b.vals[c] !== 0 || !((b.cand[c] ?? 0) & bit)) continue;
        const k = b.cageOf[c] ?? -1;
        if (cage === -2) cage = k;
        else if (cage !== k) {
          cage = -1;
          break;
        }
      }
      if (cage >= 0) forced[cage] = (forced[cage] ?? 0) | bit;
    }
  }
  for (let k = 0; k < b.cages.length; k++) {
    const a = analyseCage(b, k, forced[k] ?? 0);
    const n = a.view.cells.length;
    if (n === 0) continue;
    a.view.cells.forEach((c, j) => {
      if (b.restrict(c, a.possible[j] ?? 0)) progress = true;
    });
    let required = a.combos.length > 0 ? 0x1ff : 0;
    for (const set of a.combos) required &= set;
    while (required) {
      const bit = required & -required;
      required ^= bit;
      const holders = a.view.cells.filter((c) => (b.cand[c] ?? 0) & bit);
      if (holders.length === 0) continue;
      for (let u = 0; u < 27; u++) {
        const inUnit = IN_UNIT[u] as Uint8Array;
        if (!holders.every((c) => inUnit[c])) continue;
        for (const c of UNITS[u] ?? []) {
          if (b.cageOf[c] !== k && b.eliminate(c, bit)) progress = true;
        }
      }
    }
  }
  return progress;
}

// ---------------------------------------------------------------- Quy tắc 45

interface Region {
  /** Số đơn vị gộp (tổng vùng = 45 × số này). */
  units: number;
  /** Vùng gộp nhiều hàng/cột (khó nhìn hơn một đơn vị). */
  multi: boolean;
  /** Ô trong vùng thuộc lồng thò ra ngoài; tổng = 45·units − tổng lồng nằm gọn trong vùng. */
  innies: number[];
  innieSum: number;
  /** Ô ngoài vùng của các lồng thò ra; tổng = tổng các lồng đó − tổng ô trong. */
  outies: number[];
  outieSum: number;
}

const regionCache = new WeakMap<Board, Region[]>();

function regionsOf(b: Board): Region[] {
  const cached = regionCache.get(b);
  if (cached) return cached;
  const sets: { cells: readonly number[]; units: number; multi: boolean }[] = [];
  for (let u = 0; u < 27; u++) sets.push({ cells: UNITS[u] ?? [], units: 1, multi: false });
  // Vùng gộp: hai hàng cùng dải, cả dải (3 hàng); tương tự với cột trong chồng. Chỉ dùng vùng giữ
  // nguyên dạng qua phép biến đổi của `generate.ts` (hoán vị dải/hàng trong dải, chuyển vị) để độ
  // khó không đổi theo seed.
  const lineGroups = [
    [0, 1],
    [0, 2],
    [1, 2],
    [0, 1, 2],
  ];
  for (const base of [0, 9]) {
    for (let band = 0; band < 3; band++) {
      for (const group of lineGroups) {
        const cells = group.flatMap((i) => UNITS[base + 3 * band + i] ?? []);
        sets.push({ cells, units: group.length, multi: true });
      }
    }
  }
  const regions = sets.map(({ cells, units, multi }) => {
    const inside = new Uint8Array(CELL_COUNT);
    for (const c of cells) inside[c] = 1;
    let insideSum = 0;
    let partialSum = 0;
    const innies: number[] = [];
    const outies: number[] = [];
    for (const cage of b.cages) {
      const count = cage.cells.filter((c) => inside[c]).length;
      if (count === 0) continue;
      if (count === cage.cells.length) {
        insideSum += cage.sum;
        continue;
      }
      partialSum += cage.sum;
      for (const c of cage.cells) (inside[c] ? innies : outies).push(c);
    }
    const innieSum = 45 * units - insideSum;
    return { units, multi, innies, innieSum, outies, outieSum: partialSum - innieSum };
  });
  regionCache.set(b, regions);
  return regions;
}

/**
 * Nhóm ô có tổng `target` (các ô không nhất thiết khác nhau, trừ khi `mustDiffer`): ô chỉ giữ chữ
 * số có trong một cách điền cả nhóm theo ứng viên hiện tại.
 */
function restrictSumGroup(b: Board, cells: readonly number[], target: number): boolean {
  const n = cells.length;
  const possible = new Uint16Array(n);
  const choice = new Uint8Array(n);
  const walk = (i: number, left: number) => {
    if (i === n) {
      if (left !== 0) return;
      for (let j = 0; j < n; j++) possible[j] = (possible[j] ?? 0) | digitBit(choice[j] ?? 0);
      return;
    }
    const cell = cells[i] ?? 0;
    let m = b.cand[cell] ?? 0;
    for (let j = 0; j < i; j++) {
      if (b.mustDiffer(cell, cells[j] ?? 0)) m &= ~digitBit(choice[j] ?? 0);
    }
    const rest = n - i - 1;
    for (let d = 1; d <= 9; d++) {
      if (!(m & digitBit(d))) continue;
      const after = left - d;
      if (after < rest || after > 9 * rest) continue;
      choice[i] = d;
      walk(i + 1, after);
    }
  };
  walk(0, target);
  let progress = false;
  cells.forEach((c, j) => {
    if (b.restrict(c, possible[j] ?? 0)) progress = true;
  });
  return progress;
}

function applyRule45(b: Board, pick: (r: Region, size: number) => boolean): boolean {
  let progress = false;
  for (const r of regionsOf(b)) {
    for (const [cells, sum] of [
      [r.innies, r.innieSum],
      [r.outies, r.outieSum],
    ] as const) {
      if (cells.length === 0) continue;
      let target = sum;
      const empty: number[] = [];
      for (const c of cells) {
        const v = b.vals[c] ?? 0;
        if (v === 0) empty.push(c);
        else target -= v;
      }
      if (empty.length === 0 || !pick(r, empty.length)) continue;
      if (restrictSumGroup(b, empty, target)) progress = true;
    }
  }
  return progress;
}

/** Quy tắc 45 cơ bản (bậc 1): một hàng/cột/khối chỉ còn một ô trong hoặc một ô ngoài chưa biết. */
export function rule45Single(b: Board): boolean {
  return applyRule45(b, (r, size) => !r.multi && size === 1);
}

/** Quy tắc 45 nâng cao (bậc 2): nhóm 2–3 ô trong/ngoài, hoặc vùng gộp 2–3 hàng/cột liền nhau. */
export function rule45Group(b: Board): boolean {
  return applyRule45(b, (r, size) => size <= 3 && (r.multi || size >= 2));
}
