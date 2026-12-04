import type { Board } from "./board";
import { boxOf, colOf, digitBit, lowestDigit, PEERS, POPCOUNT, rowOf, sees, UNITS } from "./grid";

/**
 * Kỹ thuật suy luận Sudoku cổ điển cho bộ chấm độ khó. Mỗi hàm áp dụng kỹ thuật lên `Board` (đặt
 * số hoặc loại ứng viên) và trả `true` nếu có tiến triển. Mọi kỹ thuật đều "chắc chắn đúng": test
 * kiểm bộ chấm luôn ra đúng lời giải duy nhất.
 */

/** Các tổ hợp `n` phần tử của `items` (giữ thứ tự). */
function combinations<T>(items: readonly T[], n: number): T[][] {
  const out: T[][] = [];
  const pick: T[] = [];
  const walk = (from: number) => {
    if (pick.length === n) {
      out.push(pick.slice());
      return;
    }
    for (let i = from; i <= items.length - (n - pick.length); i++) {
      pick.push(items[i] as T);
      walk(i + 1);
      pick.pop();
    }
  };
  walk(0);
  return out;
}

function emptiesOf(b: Board, unit: readonly number[]): number[] {
  return unit.filter((c) => b.vals[c] === 0);
}

function placedMask(b: Board, unit: readonly number[]): number {
  let m = 0;
  for (const c of unit) if (b.vals[c]) m |= digitBit(b.vals[c] ?? 0);
  return m;
}

// ---------------------------------------------------------------- Bậc 0: đơn

/** Đơn ẩn: chữ số chỉ còn một chỗ trong hàng/cột/khối (đặt một số mỗi bước). */
export function hiddenSingle(b: Board): boolean {
  for (const unit of UNITS) {
    const placed = placedMask(b, unit);
    for (let d = 1; d <= 9; d++) {
      const bit = digitBit(d);
      if (placed & bit) continue;
      let only = -1;
      let count = 0;
      for (const c of unit) {
        if (b.vals[c] === d) {
          count = -1;
          break;
        }
        if (b.vals[c] === 0 && (b.cand[c] ?? 0) & bit) {
          count += 1;
          only = c;
        }
      }
      if (count === 0) b.broken = true;
      if (count === 1) {
        b.place(only, d);
        return true;
      }
    }
  }
  return false;
}

/** Đơn lộ: ô chỉ còn một ứng viên (đặt một số mỗi bước). */
export function nakedSingle(b: Board): boolean {
  for (let c = 0; c < 81; c++) {
    if (b.vals[c] !== 0) continue;
    const m = b.cand[c] ?? 0;
    if (POPCOUNT[m] === 1) {
      b.place(c, lowestDigit(m));
      return true;
    }
  }
  return false;
}

// ---------------------------------------------------------------- Bậc 1: khoá ứng viên, cặp

/** Chỉ hướng (pointing): trong khối, chữ số chỉ nằm trên một hàng/cột → loại khỏi phần còn lại của hàng/cột đó. */
export function pointing(b: Board): boolean {
  let progress = false;
  for (let box = 0; box < 9; box++) {
    const unit = UNITS[18 + box] as readonly number[];
    for (let d = 1; d <= 9; d++) {
      const bit = digitBit(d);
      let rows = 0;
      let cols = 0;
      for (const c of unit) {
        if (b.vals[c] === 0 && (b.cand[c] ?? 0) & bit) {
          rows |= 1 << rowOf(c);
          cols |= 1 << colOf(c);
        }
      }
      if (rows === 0) continue;
      if (POPCOUNT[rows] === 1) {
        for (const c of UNITS[31 - Math.clz32(rows)] ?? []) {
          if (boxOf(c) !== box && b.eliminate(c, bit)) progress = true;
        }
      }
      if (POPCOUNT[cols] === 1) {
        for (const c of UNITS[9 + 31 - Math.clz32(cols)] ?? []) {
          if (boxOf(c) !== box && b.eliminate(c, bit)) progress = true;
        }
      }
    }
  }
  return progress;
}

/** Khối–hàng (claiming): trong hàng/cột, chữ số chỉ nằm trong một khối → loại khỏi phần còn lại của khối. */
export function claiming(b: Board): boolean {
  let progress = false;
  for (let u = 0; u < 18; u++) {
    const unit = UNITS[u] as readonly number[];
    for (let d = 1; d <= 9; d++) {
      const bit = digitBit(d);
      let boxes = 0;
      for (const c of unit) {
        if (b.vals[c] === 0 && (b.cand[c] ?? 0) & bit) boxes |= 1 << boxOf(c);
      }
      if (POPCOUNT[boxes] !== 1) continue;
      for (const c of UNITS[18 + 31 - Math.clz32(boxes)] ?? []) {
        if (!unit.includes(c) && b.eliminate(c, bit)) progress = true;
      }
    }
  }
  return progress;
}

/** Bộ lộ cỡ `n`: `n` ô trong đơn vị chỉ chứa đúng `n` chữ số → loại các chữ số đó khỏi ô khác. */
export function nakedSubset(n: number): (b: Board) => boolean {
  return (b) => {
    let progress = false;
    for (const unit of UNITS) {
      const empties = emptiesOf(b, unit);
      if (empties.length <= n) continue;
      const small = empties.filter((c) => (POPCOUNT[b.cand[c] ?? 0] ?? 0) <= n);
      if (small.length < n) continue;
      for (const group of combinations(small, n)) {
        let union = 0;
        for (const c of group) union |= b.cand[c] ?? 0;
        if (POPCOUNT[union] !== n) continue;
        for (const c of empties) {
          if (!group.includes(c) && b.eliminate(c, union)) progress = true;
        }
      }
    }
    return progress;
  };
}

/** Bộ ẩn cỡ `n`: `n` chữ số chỉ nằm trong đúng `n` ô của đơn vị → các ô đó chỉ giữ `n` chữ số này. */
export function hiddenSubset(n: number): (b: Board) => boolean {
  return (b) => {
    let progress = false;
    for (const unit of UNITS) {
      const empties = emptiesOf(b, unit);
      if (empties.length <= n) continue;
      const placed = placedMask(b, unit);
      const digits: number[] = [];
      const where: number[] = [];
      for (let d = 1; d <= 9; d++) {
        const bit = digitBit(d);
        if (placed & bit) continue;
        let pos = 0;
        empties.forEach((c, i) => {
          if ((b.cand[c] ?? 0) & bit) pos |= 1 << i;
        });
        if (pos !== 0 && (POPCOUNT[pos] ?? 0) <= n) {
          digits.push(d);
          where.push(pos);
        }
      }
      if (digits.length < n) continue;
      for (const group of combinations(
        digits.map((_, i) => i),
        n,
      )) {
        let pos = 0;
        let mask = 0;
        for (const i of group) {
          pos |= where[i] ?? 0;
          mask |= digitBit(digits[i] ?? 0);
        }
        if (POPCOUNT[pos] !== n) continue;
        empties.forEach((c, i) => {
          if (pos & (1 << i) && b.restrict(c, mask)) progress = true;
        });
      }
    }
    return progress;
  };
}

// ---------------------------------------------------------------- Bậc 2–3: cá, cánh

/** Cá cỡ `n` (2 = X-Wing, 3 = Swordfish, 4 = Jellyfish), theo hàng làm gốc rồi theo cột làm gốc. */
export function fish(n: number): (b: Board) => boolean {
  return (b) => {
    let progress = false;
    for (let d = 1; d <= 9; d++) {
      const bit = digitBit(d);
      for (const byRow of [true, false]) {
        const lines: number[] = [];
        const masks: number[] = [];
        for (let line = 0; line < 9; line++) {
          let pos = 0;
          for (let cross = 0; cross < 9; cross++) {
            const c = byRow ? line * 9 + cross : cross * 9 + line;
            if (b.vals[c] === 0 && (b.cand[c] ?? 0) & bit) pos |= 1 << cross;
          }
          const k = POPCOUNT[pos] ?? 0;
          if (k >= 2 && k <= n) {
            lines.push(line);
            masks.push(pos);
          }
        }
        if (lines.length < n) continue;
        for (const group of combinations(
          lines.map((_, i) => i),
          n,
        )) {
          let union = 0;
          for (const i of group) union |= masks[i] ?? 0;
          if (POPCOUNT[union] !== n) continue;
          const base = group.map((i) => lines[i]);
          for (let cross = 0; cross < 9; cross++) {
            if (!(union & (1 << cross))) continue;
            for (let line = 0; line < 9; line++) {
              if (base.includes(line)) continue;
              const c = byRow ? line * 9 + cross : cross * 9 + line;
              if (b.eliminate(c, bit)) progress = true;
            }
          }
        }
      }
    }
    return progress;
  };
}

/** XY-Wing: chốt {x,y}, hai càng {x,z} và {y,z} cùng thấy chốt → loại z khỏi ô thấy cả hai càng. */
export function xyWing(b: Board): boolean {
  let progress = false;
  for (let p = 0; p < 81; p++) {
    const pm = b.cand[p] ?? 0;
    if (b.vals[p] !== 0 || POPCOUNT[pm] !== 2) continue;
    const peers = PEERS[p] ?? [];
    for (const a of peers) {
      const am = b.cand[a] ?? 0;
      if (b.vals[a] !== 0 || POPCOUNT[am] !== 2 || POPCOUNT[am & pm] !== 1) continue;
      const z = am & ~pm;
      const want = (pm & ~am) | z;
      for (const c of peers) {
        if (c === a || b.vals[c] !== 0 || b.cand[c] !== want) continue;
        for (const t of PEERS[a] ?? []) {
          if (t !== p && t !== c && sees(t, c) && b.eliminate(t, z)) progress = true;
        }
      }
    }
  }
  return progress;
}

/** XYZ-Wing: chốt {x,y,z}, hai càng {x,z}, {y,z} cùng thấy chốt → loại z khỏi ô thấy cả ba. */
export function xyzWing(b: Board): boolean {
  let progress = false;
  for (let p = 0; p < 81; p++) {
    const pm = b.cand[p] ?? 0;
    if (b.vals[p] !== 0 || POPCOUNT[pm] !== 3) continue;
    const peers = (PEERS[p] ?? []).filter((c) => {
      const m = b.cand[c] ?? 0;
      return b.vals[c] === 0 && POPCOUNT[m] === 2 && (m & ~pm) === 0;
    });
    for (let i = 0; i < peers.length; i++) {
      for (let j = i + 1; j < peers.length; j++) {
        const a = peers[i] ?? 0;
        const c = peers[j] ?? 0;
        const am = b.cand[a] ?? 0;
        const cm = b.cand[c] ?? 0;
        if ((am | cm) !== pm || am === cm) continue;
        const z = am & cm;
        for (const t of PEERS[p] ?? []) {
          if (t !== a && t !== c && sees(t, a) && sees(t, c) && b.eliminate(t, z)) progress = true;
        }
      }
    }
  }
  return progress;
}
