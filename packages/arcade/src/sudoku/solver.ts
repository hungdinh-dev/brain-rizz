import type { Rng } from "@brain-rizz/shared";
import {
  ALL_DIGITS,
  boxOf,
  CELL_COUNT,
  colOf,
  combosOf,
  comboUnion,
  digitBit,
  lowestDigit,
  POPCOUNT,
  rowOf,
  UNITS,
} from "./grid";
import type { SudokuCage } from "./types";

/**
 * Bộ giải vét cạn bằng mặt nạ bit, ĐỘC LẬP với bộ chấm kỹ thuật (`grader.ts`): đếm nghiệm để kiểm
 * "đúng một lời giải" trong script dựng kho và trong test. KHÔNG dùng lúc chơi (ADR 0021: không tìm
 * kiếm lúc chạy).
 *
 * Mỗi nút lan truyền ràng buộc tới khi đứng yên rồi rẽ nhánh ở ô ít khả năng nhất:
 * - đơn lộ, đơn ẩn theo hàng/cột/khối, khoá ứng viên khối–hàng/cột;
 * - Killer: bảng tổ hợp lồng (`comboUnion`), lọc tổ hợp theo mặt nạ hiện tại, chữ số bắt buộc của
 *   lồng (một chỗ → đặt; nằm gọn trong một đơn vị → loại khỏi phần còn lại của đơn vị), và nhóm
 *   tổng ảo của quy tắc 45 cho từng hàng/cột/khối (ô "trong": khác nhau, lọc tổ hợp; ô "ngoài":
 *   chặn khoảng tổng).
 * Mọi suy luận đều là hệ quả chắc chắn của luật, nên đếm nghiệm vẫn chính xác.
 */

/**
 * Bố cục bộ nhớ một nút: [81 giá trị][27 mặt nạ đơn vị đã dùng][81 mặt nạ chữ số đã loại]
 * [lồng: đã dùng][lồng: tổng còn thiếu][lồng: số ô trống].
 */
const UNIT_OFFSET = CELL_COUNT;
const ELIM_OFFSET = CELL_COUNT + 27;
const CAGE_OFFSET = ELIM_OFFSET + CELL_COUNT;

const ROW_UNIT = Int8Array.from({ length: CELL_COUNT }, (_, c) => rowOf(c));
const COL_UNIT = Int8Array.from({ length: CELL_COUNT }, (_, c) => 9 + colOf(c));
const BOX_UNIT = Int8Array.from({ length: CELL_COUNT }, (_, c) => 18 + boxOf(c));

/** Mặt nạ các chữ số trong đoạn [lo, hi] (rỗng nếu lo > hi). */
function rangeMask(lo: number, hi: number): number {
  const a = Math.max(1, lo);
  const b = Math.min(9, hi);
  if (a > b) return 0;
  return ((1 << b) - 1) & ~((1 << (a - 1)) - 1);
}

const highestDigit = (mask: number): number => (mask === 0 ? 0 : 32 - Math.clz32(mask));

/** Nhóm ô có tổng biết trước (lồng thật, hoặc nhóm ảo của quy tắc 45). */
interface SumGroup {
  cells: readonly number[];
  target: number;
  /** Các ô bắt buộc khác số (lồng, ô "trong" của một đơn vị). */
  distinct: boolean;
  /** Chỉ số lồng thật, `-1` với nhóm ảo. */
  cage: number;
}

interface Search {
  cageOf: Int16Array;
  nc: number;
  groups: readonly SumGroup[];
  limit: number;
  found: number;
  rng: Rng | null;
  first: number[] | null;
  /** Ô rẽ nhánh do `propagate` chọn; `-1` = đã điền xong. */
  branch: number;
  allowed: Uint16Array;
  /** Chữ số bắt buộc của từng lồng thật (tính trong `propagate`). */
  required: Uint16Array;
  changed: boolean;
  scratch: Int8Array;
  scratchMasks: Uint16Array;
}

/** Mặt nạ cơ bản: chưa dùng ở hàng/cột/khối, chưa bị loại, còn trong tổ hợp lồng. */
function allowedOf(s: Search, buf: Uint16Array, cell: number): number {
  let m =
    ALL_DIGITS &
    ~(
      (buf[UNIT_OFFSET + (ROW_UNIT[cell] ?? 0)] ?? 0) |
      (buf[UNIT_OFFSET + (COL_UNIT[cell] ?? 0)] ?? 0) |
      (buf[UNIT_OFFSET + (BOX_UNIT[cell] ?? 0)] ?? 0) |
      (buf[ELIM_OFFSET + cell] ?? 0)
    );
  const k = s.cageOf[cell] ?? -1;
  if (k >= 0) {
    const base = CAGE_OFFSET + k;
    m &= comboUnion(buf[base + 2 * s.nc] ?? 0, buf[base + s.nc] ?? 0, buf[base] ?? 0);
  }
  return m;
}

/** Thu hẹp mặt nạ ô trống về `mask`, ghi phần bị loại vào nút (giữ cho các nút con). */
function narrow(s: Search, buf: Uint16Array, cell: number, mask: number): void {
  const cur = s.allowed[cell] ?? 0;
  const next = cur & mask;
  if (next === cur) return;
  s.allowed[cell] = next;
  buf[ELIM_OFFSET + cell] = (buf[ELIM_OFFSET + cell] ?? 0) | (cur & ~next);
  s.changed = true;
}

/** Đặt chữ số; `false` nếu trùng hàng/cột/khối/lồng hoặc vượt tổng lồng. */
function place(s: Search, buf: Uint16Array, cell: number, d: number): boolean {
  const bit = digitBit(d);
  const r = UNIT_OFFSET + (ROW_UNIT[cell] ?? 0);
  const c = UNIT_OFFSET + (COL_UNIT[cell] ?? 0);
  const b = UNIT_OFFSET + (BOX_UNIT[cell] ?? 0);
  if (((buf[r] ?? 0) | (buf[c] ?? 0) | (buf[b] ?? 0)) & bit) return false;
  buf[cell] = d;
  buf[r] = (buf[r] ?? 0) | bit;
  buf[c] = (buf[c] ?? 0) | bit;
  buf[b] = (buf[b] ?? 0) | bit;
  const k = s.cageOf[cell] ?? -1;
  if (k >= 0) {
    const used = CAGE_OFFSET + k;
    const rem = used + s.nc;
    const left = rem + s.nc;
    if ((buf[used] ?? 0) & bit || (buf[rem] ?? 0) < d) return false;
    buf[used] = (buf[used] ?? 0) | bit;
    buf[rem] = (buf[rem] ?? 0) - d;
    buf[left] = (buf[left] ?? 0) - 1;
    if (buf[left] === 0 && buf[rem] !== 0) return false;
  }
  return true;
}

/**
 * Lọc một nhóm tổng theo mặt nạ hiện tại. Nhóm khác số: giữ tổ hợp mà mỗi ô trống nhận được ít
 * nhất một chữ số và các ô phủ đủ tổ hợp; trả chữ số bắt buộc. Nhóm không bắt buộc khác số: chặn
 * khoảng (tổng nhỏ/lớn nhất của các ô còn lại). `-1` = mâu thuẫn.
 */
function refineGroup(s: Search, buf: Uint16Array, g: SumGroup): number {
  const allowed = s.allowed;
  const cells = s.scratch;
  let n = 0;
  let rem = g.target;
  let used = 0;
  for (const cell of g.cells) {
    const v = buf[cell] ?? 0;
    if (v === 0) cells[n++] = cell;
    else {
      rem -= v;
      used |= digitBit(v);
    }
  }
  if (n === 0) return rem === 0 ? 0 : -1;
  if (rem < n) return -1;
  if (!g.distinct) {
    let minSum = 0;
    let maxSum = 0;
    for (let i = 0; i < n; i++) {
      const m = allowed[cells[i] ?? 0] ?? 0;
      minSum += lowestDigit(m);
      maxSum += highestDigit(m);
    }
    if (rem < minSum || rem > maxSum) return -1;
    for (let i = 0; i < n; i++) {
      const cell = cells[i] ?? 0;
      const m = allowed[cell] ?? 0;
      const lo = rem - (maxSum - highestDigit(m));
      const hi = rem - (minSum - lowestDigit(m));
      narrow(s, buf, cell, rangeMask(lo, hi));
    }
    return 0;
  }
  const next = s.scratchMasks;
  for (let i = 0; i < n; i++) next[i] = 0;
  let required = ALL_DIGITS;
  let any = false;
  for (const set of combosOf(n, rem)) {
    if (set & used) continue;
    let cover = 0;
    let ok = true;
    for (let i = 0; i < n; i++) {
      const m = (allowed[cells[i] ?? 0] ?? 0) & set;
      if (m === 0) {
        ok = false;
        break;
      }
      cover |= m;
    }
    if (!ok || cover !== set) continue;
    any = true;
    required &= set;
    for (let i = 0; i < n; i++) next[i] = (next[i] ?? 0) | ((allowed[cells[i] ?? 0] ?? 0) & set);
  }
  if (!any) return -1;
  for (let i = 0; i < n; i++) narrow(s, buf, cells[i] ?? 0, next[i] ?? 0);
  return required;
}

/** Khoá ứng viên: chữ số trong khối nằm gọn một hàng/cột, hoặc trong hàng/cột nằm gọn một khối. */
function lockedCandidates(s: Search, buf: Uint16Array): void {
  const allowed = s.allowed;
  for (let u = 0; u < 27; u++) {
    const unit = UNITS[u] as readonly number[];
    const need = ALL_DIGITS & ~(buf[UNIT_OFFSET + u] ?? 0);
    for (let d = 1; d <= 9; d++) {
      const bit = digitBit(d);
      if (!(need & bit)) continue;
      let rows = 0;
      let cols = 0;
      let boxes = 0;
      for (const c of unit) {
        if (buf[c] === 0 && (allowed[c] ?? 0) & bit) {
          rows |= 1 << rowOf(c);
          cols |= 1 << colOf(c);
          boxes |= 1 << boxOf(c);
        }
      }
      if (u >= 18) {
        if (POPCOUNT[rows] === 1) {
          for (const c of UNITS[31 - Math.clz32(rows)] ?? []) {
            if (buf[c] === 0 && BOX_UNIT[c] !== u) narrow(s, buf, c, ~bit);
          }
        }
        if (POPCOUNT[cols] === 1) {
          for (const c of UNITS[9 + 31 - Math.clz32(cols)] ?? []) {
            if (buf[c] === 0 && BOX_UNIT[c] !== u) narrow(s, buf, c, ~bit);
          }
        }
      } else if (POPCOUNT[boxes] === 1) {
        for (const c of UNITS[18 + 31 - Math.clz32(boxes)] ?? []) {
          if (buf[c] !== 0) continue;
          if ((u < 9 ? ROW_UNIT[c] : COL_UNIT[c]) !== u) narrow(s, buf, c, ~bit);
        }
      }
    }
  }
}

/** Chữ số bắt buộc của lồng mà mọi chỗ nhận được nó nằm gọn trong một đơn vị → loại khỏi phần còn lại. */
function cageLocked(s: Search, buf: Uint16Array, g: SumGroup, required: number): void {
  let req = required;
  while (req) {
    const bit = req & -req;
    req ^= bit;
    let row = -1;
    let col = -1;
    let box = -1;
    for (const c of g.cells) {
      if (buf[c] !== 0 || !((s.allowed[c] ?? 0) & bit)) continue;
      row = row === -1 || row === ROW_UNIT[c] ? (ROW_UNIT[c] ?? -2) : -2;
      col = col === -1 || col === COL_UNIT[c] ? (COL_UNIT[c] ?? -2) : -2;
      box = box === -1 || box === BOX_UNIT[c] ? (BOX_UNIT[c] ?? -2) : -2;
    }
    for (const u of [row, col, box]) {
      if (u < 0) continue;
      for (const c of UNITS[u] ?? []) {
        if (buf[c] === 0 && s.cageOf[c] !== g.cage) narrow(s, buf, c, ~bit);
      }
    }
  }
}

/** Đặt các chữ số chỉ còn một chỗ trong `cells` (trong số `need`); `false` = mâu thuẫn. */
function hiddenSingles(
  s: Search,
  buf: Uint16Array,
  cells: readonly number[],
  need: number,
): boolean | "progress" {
  if (need === 0) return true;
  const allowed = s.allowed;
  let once = 0;
  let twice = 0;
  let empties = 0;
  for (const cell of cells) {
    if (buf[cell] !== 0) continue;
    const m = allowed[cell] ?? 0;
    twice |= once & m;
    once |= m;
    s.scratch[empties++] = cell;
  }
  if ((once & need) !== need) return false;
  let singles = once & ~twice & need;
  let progress = false;
  while (singles) {
    const bit = singles & -singles;
    singles ^= bit;
    const d = lowestDigit(bit);
    for (let i = 0; i < empties; i++) {
      const cell = s.scratch[i] ?? 0;
      if (!((allowed[cell] ?? 0) & bit)) continue;
      if (buf[cell] === d) break;
      // Chỗ duy nhất của `d` đã bị chiếm hoặc mất `d` → không còn chỗ cho `d`.
      if (buf[cell] !== 0 || !(allowedOf(s, buf, cell) & bit)) return false;
      if (!place(s, buf, cell, d)) return false;
      progress = true;
      break;
    }
  }
  return progress ? "progress" : true;
}

/** Lan truyền tới khi đứng yên; `false` = mâu thuẫn. Đặt `s.branch`. */
function propagate(s: Search, buf: Uint16Array): boolean {
  const allowed = s.allowed;
  for (;;) {
    let empty = false;
    for (let cell = 0; cell < CELL_COUNT; cell++) {
      if (buf[cell] !== 0) continue;
      const m = allowedOf(s, buf, cell);
      if (m === 0) return false;
      allowed[cell] = m;
      empty = true;
    }
    if (!empty) {
      s.branch = -1;
      return true;
    }
    // Loại ứng viên tới khi đứng yên (tối đa vài vòng).
    for (let round = 0; round < 4; round++) {
      s.changed = false;
      for (const g of s.groups) {
        const req = refineGroup(s, buf, g);
        if (req < 0) return false;
        if (g.cage >= 0) {
          s.required[g.cage] = req;
          if (req) cageLocked(s, buf, g, req);
        }
      }
      lockedCandidates(s, buf);
      if (!s.changed) break;
    }
    // Đơn lộ. Mặt nạ tính trước các lần đặt trong vòng này chứa mặt nạ mới nên suy luận vẫn đúng;
    // trước khi đặt kiểm lại mặt nạ mới nhất.
    let progress = false;
    let best = -1;
    let bestScore = 1 << 30;
    for (let cell = 0; cell < CELL_COUNT; cell++) {
      if (buf[cell] !== 0) continue;
      const m = allowed[cell] ?? 0;
      const n = POPCOUNT[m] ?? 0;
      if (n === 0) return false;
      if (n === 1) {
        if (!(allowedOf(s, buf, cell) & m) || !place(s, buf, cell, lowestDigit(m))) return false;
        progress = true;
      } else {
        // Ít khả năng nhất; hoà thì ô thuộc lồng còn ít ô trống nhất (ràng buộc chặt hơn).
        const k = s.cageOf[cell] ?? -1;
        const left = k >= 0 ? (buf[CAGE_OFFSET + 2 * s.nc + k] ?? 0) : 0;
        const score = n * 16 + left;
        if (score < bestScore) {
          best = cell;
          bestScore = score;
        }
      }
    }
    if (progress) continue;
    for (let u = 0; u < 27; u++) {
      const r = hiddenSingles(s, buf, UNITS[u] ?? [], ALL_DIGITS & ~(buf[UNIT_OFFSET + u] ?? 0));
      if (r === false) return false;
      if (r === "progress") progress = true;
    }
    for (const g of s.groups) {
      if (g.cage < 0) continue;
      // Bỏ chữ số vừa được đặt vào lồng ở bước đơn ẩn phía trên.
      const req = (s.required[g.cage] ?? 0) & ~(buf[CAGE_OFFSET + g.cage] ?? 0);
      const r = hiddenSingles(s, buf, g.cells, req);
      if (r === false) return false;
      if (r === "progress") progress = true;
    }
    if (!progress) {
      s.branch = best;
      return true;
    }
  }
}

/** Duyệt cây; dừng khi đã thấy `s.limit` nghiệm (đếm trong `s.found`). */
function search(s: Search, buf: Uint16Array): void {
  if (!propagate(s, buf)) return;
  const cell = s.branch;
  if (cell < 0) {
    if (!s.first) s.first = Array.from(buf.subarray(0, CELL_COUNT));
    s.found += 1;
    return;
  }
  // Mặt nạ đã thu hẹp của ô rẽ nhánh (`s.allowed` sẽ bị nút con ghi đè).
  let m = s.allowed[cell] ?? 0;
  let order: number[] = [];
  while (m) {
    const bit = m & -m;
    m ^= bit;
    order.push(lowestDigit(bit));
  }
  if (s.rng) order = s.rng.shuffle(order);
  for (const d of order) {
    const child = buf.slice();
    if (place(s, child, cell, d)) search(s, child);
    if (s.found >= s.limit) return;
  }
}

/** Nhóm tổng ảo của quy tắc 45: với mỗi hàng/cột/khối, ô "trong" và ô "ngoài" của các lồng thò ra. */
function rule45Groups(cages: readonly SudokuCage[]): SumGroup[] {
  const groups: SumGroup[] = [];
  const regions: { cells: readonly number[]; units: number }[] = UNITS.map((cells) => ({
    cells,
    units: 1,
  }));
  // Hai hàng cùng dải, cả dải (3 hàng); tương tự với cột trong chồng.
  for (const base of [0, 9]) {
    for (let band = 0; band < 3; band++) {
      for (const group of [
        [0, 1],
        [0, 2],
        [1, 2],
        [0, 1, 2],
      ]) {
        const cells = group.flatMap((i) => UNITS[base + 3 * band + i] ?? []);
        regions.push({ cells, units: group.length });
      }
    }
  }
  for (const { cells, units } of regions) {
    const inside = new Set(cells);
    let insideSum = 0;
    let partialSum = 0;
    const innies: number[] = [];
    const outies: number[] = [];
    for (const cage of cages) {
      const count = cage.cells.filter((c) => inside.has(c)).length;
      if (count === 0) continue;
      if (count === cage.cells.length) {
        insideSum += cage.sum;
        continue;
      }
      partialSum += cage.sum;
      for (const c of cage.cells) (inside.has(c) ? innies : outies).push(c);
    }
    if (innies.length === 0) continue;
    const innieSum = 45 * units - insideSum;
    // Ô "trong" của một đơn vị khác nhau từng đôi; của dải/chồng thì không chắc.
    if (innies.length <= 9) {
      groups.push({ cells: innies, target: innieSum, distinct: units === 1, cage: -1 });
    }
    if (outies.length <= 9) {
      groups.push({ cells: outies, target: partialSum - innieSum, distinct: false, cage: -1 });
    }
  }
  return groups;
}

function prepare(
  givens: ArrayLike<number>,
  cages: readonly SudokuCage[],
  limit: number,
  rng: Rng | null,
): { s: Search; root: Uint16Array } | null {
  const nc = cages.length;
  const cageOf = new Int16Array(CELL_COUNT).fill(-1);
  const root = new Uint16Array(CAGE_OFFSET + 3 * nc);
  for (let k = 0; k < nc; k++) {
    const cage = cages[k] as SudokuCage;
    if (cage.cells.length === 0 || cage.cells.length > 9) return null;
    for (const cell of cage.cells) {
      if (!Number.isInteger(cell) || cell < 0 || cell >= CELL_COUNT || cageOf[cell] !== -1) {
        return null;
      }
      cageOf[cell] = k;
    }
    if (!Number.isInteger(cage.sum) || cage.sum < 1 || cage.sum > 45) return null;
    root[CAGE_OFFSET + nc + k] = cage.sum;
    root[CAGE_OFFSET + 2 * nc + k] = cage.cells.length;
  }
  // Quy tắc 45 chỉ đúng khi lồng phủ đủ 81 ô.
  const covered = nc > 0 && cageOf.every((k) => k >= 0);
  const groups: SumGroup[] = cages.map((cage, k) => ({
    cells: cage.cells,
    target: cage.sum,
    distinct: true,
    cage: k,
  }));
  if (covered) groups.push(...rule45Groups(cages));
  const s: Search = {
    cageOf,
    nc,
    groups,
    limit,
    found: 0,
    rng,
    first: null,
    branch: -1,
    allowed: new Uint16Array(CELL_COUNT),
    required: new Uint16Array(nc),
    changed: false,
    scratch: new Int8Array(9),
    scratchMasks: new Uint16Array(9),
  };
  for (let cell = 0; cell < CELL_COUNT; cell++) {
    const d = givens[cell] ?? 0;
    if (d === 0) continue;
    if (!Number.isInteger(d) || d < 1 || d > 9 || !place(s, root, cell, d)) return null;
  }
  return { s, root };
}

/**
 * Đếm nghiệm của đề (`givens` 81 ô, 0 = trống; `cages` rỗng với Cổ điển, nếu có thì phải phủ đủ
 * 81 ô không chồng nhau), dừng khi đạt `limit` (mặc định 2: đủ để biết "đúng một lời giải").
 * Đề tự mâu thuẫn hoặc lồng sai → 0.
 */
export function countSolutions(
  givens: ArrayLike<number>,
  cages: readonly SudokuCage[] = [],
  limit = 2,
): number {
  const ready = prepare(givens, cages, Math.max(1, limit), null);
  if (!ready) return 0;
  search(ready.s, ready.root);
  return ready.s.found;
}

/**
 * Một lời giải của đề (nghiệm đầu tiên tìm được), hoặc `null` nếu vô nghiệm. Truyền `rng` để thử
 * chữ số theo thứ tự ngẫu nhiên (script dựng kho dùng để sinh lưới đầy ngẫu nhiên).
 */
export function solveSudoku(
  givens: ArrayLike<number>,
  cages: readonly SudokuCage[] = [],
  rng: Rng | null = null,
): number[] | null {
  const ready = prepare(givens, cages, 1, rng);
  if (!ready) return null;
  search(ready.s, ready.root);
  return ready.s.first;
}
