/**
 * Hình học lưới 9×9 và phép toán mặt nạ chữ số dùng chung cho bộ đếm nghiệm, bộ chấm độ khó và
 * tiện ích giao diện. Mặt nạ: bit `d − 1` bật = chữ số `d` (1..9) còn khả dĩ; `ALL_DIGITS` = 0x1ff.
 */

export const CELL_COUNT = 81;
export const ALL_DIGITS = 0x1ff;

export const rowOf = (cell: number): number => Math.floor(cell / 9);
export const colOf = (cell: number): number => cell % 9;
export const boxOf = (cell: number): number =>
  3 * Math.floor(cell / 27) + Math.floor((cell % 9) / 3);

/** Mặt nạ của chữ số `d` (1..9). */
export const digitBit = (d: number): number => 1 << (d - 1);

/** 27 đơn vị: 0..8 hàng, 9..17 cột, 18..26 khối; mỗi đơn vị 9 ô tăng dần. */
export const UNITS: readonly (readonly number[])[] = (() => {
  const units: number[][] = [];
  for (let r = 0; r < 9; r++) units.push(Array.from({ length: 9 }, (_, c) => r * 9 + c));
  for (let c = 0; c < 9; c++) units.push(Array.from({ length: 9 }, (_, r) => r * 9 + c));
  for (let b = 0; b < 9; b++) {
    const r0 = 3 * Math.floor(b / 3);
    const c0 = 3 * (b % 3);
    units.push(Array.from({ length: 9 }, (_, k) => (r0 + Math.floor(k / 3)) * 9 + c0 + (k % 3)));
  }
  return units;
})();

/** 20 ô cùng hàng/cột/khối với mỗi ô (không gồm chính nó), tăng dần. */
export const PEERS: readonly (readonly number[])[] = Array.from(
  { length: CELL_COUNT },
  (_, cell) => {
    const set = new Set<number>();
    for (const u of [rowOf(cell), 9 + colOf(cell), 18 + boxOf(cell)]) {
      for (const p of UNITS[u] ?? []) if (p !== cell) set.add(p);
    }
    return [...set].sort((a, b) => a - b);
  },
);

/** Ô `cell` có cùng hàng, cột hoặc khối với ô `other` (khác ô). */
export function sees(cell: number, other: number): boolean {
  return (
    cell !== other &&
    (rowOf(cell) === rowOf(other) || colOf(cell) === colOf(other) || boxOf(cell) === boxOf(other))
  );
}

/** Số bit bật của mặt nạ 9 bit. */
export const POPCOUNT: Uint8Array = (() => {
  const t = new Uint8Array(512);
  for (let m = 1; m < 512; m++) t[m] = (t[m >> 1] ?? 0) + (m & 1);
  return t;
})();

/** Tổng các chữ số trong mặt nạ. */
export const MASK_SUM: Uint8Array = (() => {
  const t = new Uint8Array(512);
  for (let m = 1; m < 512; m++) {
    let s = 0;
    for (let d = 1; d <= 9; d++) if (m & digitBit(d)) s += d;
    t[m] = s;
  }
  return t;
})();

/** Chữ số nhỏ nhất trong mặt nạ (0 nếu rỗng). */
export function lowestDigit(mask: number): number {
  return mask === 0 ? 0 : 32 - Math.clz32(mask & -mask);
}

/** Các chữ số trong mặt nạ, tăng dần. */
export function digitsOf(mask: number): number[] {
  const out: number[] = [];
  for (let d = 1; d <= 9; d++) if (mask & digitBit(d)) out.push(d);
  return out;
}

let unionTable: Uint16Array | null = null;

/**
 * Hợp các tổ hợp `k` chữ số **khác nhau**, không dùng chữ số trong `used`, có tổng `sum`: những
 * chữ số còn có thể nằm ở các ô trống của một lồng còn `k` ô trống và còn thiếu `sum`.
 * `0` = không tổ hợp nào. Tra bảng 512 × 10 × 46 (~0,5 MB) dựng lười một lần — dùng cho bộ giải
 * và bộ chấm (gọi rất nhiều lần); giao diện dùng `comboUnionOf` (không cần bảng).
 */
export function comboUnion(k: number, sum: number, used: number): number {
  if (k <= 0 || k > 9 || sum < 1 || sum > 45) return 0;
  if (!unionTable) {
    const table = new Uint16Array(512 * 10 * 46);
    for (let set = 1; set < 512; set++) {
      const size = POPCOUNT[set] ?? 0;
      const total = MASK_SUM[set] ?? 0;
      const free = ALL_DIGITS ^ set;
      // Duyệt mọi tập con `u` của phần bù (kể cả rỗng).
      for (let u = free; ; u = (u - 1) & free) {
        const at = (u * 10 + size) * 46 + total;
        table[at] = (table[at] ?? 0) | set;
        if (u === 0) break;
      }
    }
    unionTable = table;
  }
  return unionTable[((used & ALL_DIGITS) * 10 + k) * 46 + sum] ?? 0;
}

/** Như `comboUnion` nhưng duyệt danh sách tổ hợp (≤ 12 phần tử), không dựng bảng. */
export function comboUnionOf(k: number, sum: number, used: number): number {
  let out = 0;
  for (const set of combosOf(k, sum)) if ((set & used) === 0) out |= set;
  return out;
}

let comboLists: number[][] | null = null;

/** Mọi tập `k` chữ số khác nhau có tổng `sum` (mặt nạ, tăng dần). */
export function combosOf(k: number, sum: number): readonly number[] {
  if (!comboLists) {
    const lists: number[][] = Array.from({ length: 10 * 46 }, () => []);
    for (let set = 1; set < 512; set++) {
      lists[(POPCOUNT[set] ?? 0) * 46 + (MASK_SUM[set] ?? 0)]?.push(set);
    }
    comboLists = lists;
  }
  if (k <= 0 || k > 9 || sum < 1 || sum > 45) return [];
  return comboLists[k * 46 + sum] ?? [];
}
