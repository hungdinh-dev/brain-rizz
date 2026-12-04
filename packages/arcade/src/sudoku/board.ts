import { ALL_DIGITS, CELL_COUNT, digitBit, PEERS, sees } from "./grid";
import type { SudokuCage } from "./types";

/**
 * Bảng ứng viên cho bộ chấm kỹ thuật (`grader.ts`): giá trị đã điền + mặt nạ ứng viên từng ô.
 * Đặt một chữ số thì xoá chữ số đó khỏi ứng viên của các ô cùng hàng/cột/khối và cùng lồng.
 */
export class Board {
  readonly vals = new Uint8Array(CELL_COUNT);
  readonly cand = new Uint16Array(CELL_COUNT);
  readonly cages: readonly SudokuCage[];
  /** Ô → chỉ số lồng (`-1` nếu Cổ điển). */
  readonly cageOf = new Int16Array(CELL_COUNT).fill(-1);
  /** Có ô trống hết ứng viên hoặc đặt trùng: kỹ thuật sai hoặc đề sai. */
  broken = false;
  filled = 0;

  constructor(givens: ArrayLike<number>, cages: readonly SudokuCage[]) {
    this.cages = cages;
    cages.forEach((cage, k) => {
      for (const cell of cage.cells) this.cageOf[cell] = k;
    });
    this.cand.fill(ALL_DIGITS);
    for (let cell = 0; cell < CELL_COUNT; cell++) {
      const d = givens[cell] ?? 0;
      if (d !== 0) this.place(cell, d);
    }
  }

  get solved(): boolean {
    return this.filled === CELL_COUNT;
  }

  place(cell: number, d: number): void {
    if (this.vals[cell] !== 0) {
      if (this.vals[cell] !== d) this.broken = true;
      return;
    }
    const bit = digitBit(d);
    if (!((this.cand[cell] ?? 0) & bit)) this.broken = true;
    this.vals[cell] = d;
    this.cand[cell] = 0;
    this.filled += 1;
    for (const p of PEERS[cell] ?? []) this.eliminate(p, bit);
    const k = this.cageOf[cell] ?? -1;
    if (k >= 0) {
      for (const p of this.cages[k]?.cells ?? []) if (p !== cell) this.eliminate(p, bit);
    }
  }

  /** Bỏ các chữ số trong `mask` khỏi ứng viên ô trống; `true` nếu có đổi. */
  eliminate(cell: number, mask: number): boolean {
    if (this.vals[cell] !== 0) return false;
    const before = this.cand[cell] ?? 0;
    const after = before & ~mask;
    if (after === before) return false;
    this.cand[cell] = after;
    if (after === 0) this.broken = true;
    return true;
  }

  /** Chỉ giữ các chữ số trong `mask`; `true` nếu có đổi. */
  restrict(cell: number, mask: number): boolean {
    return this.eliminate(cell, ALL_DIGITS & ~mask);
  }

  /** Hai ô (khác nhau) bắt buộc khác số: cùng hàng/cột/khối hoặc cùng lồng. */
  mustDiffer(a: number, b: number): boolean {
    if (a === b) return false;
    const ka = this.cageOf[a] ?? -1;
    if (ka >= 0 && ka === this.cageOf[b]) return true;
    return sees(a, b);
  }
}
