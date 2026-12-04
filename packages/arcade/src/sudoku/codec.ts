import { CELL_COUNT } from "./grid";

/**
 * Mã hoá gọn một đề trong kho (ADR 0021): chuỗi ASCII, gzip nén tốt.
 *
 * - Lưới (81 ký tự): ô cho sẵn chữ số `d` → `"1".."9"`; ô trống có lời giải `d` → `"a".."i"`.
 *   Một chuỗi mang cả lời giải lẫn mặt nạ ô cho sẵn.
 * - Killer thêm 81 ký tự chỉ số lồng của từng ô (bảng chữ `CAGE_ALPHABET`, lồng đánh số theo ô đầu
 *   tiên). Tổng lồng không lưu: tính lại từ lời giải.
 */

export const CAGE_ALPHABET = "0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ";

export interface BankRecord {
  givens: number[];
  solution: number[];
  /** Ô → chỉ số lồng; `null` với Cổ điển. */
  cageIds: number[] | null;
}

export function encodeRecord(rec: BankRecord): string {
  let out = "";
  for (let i = 0; i < CELL_COUNT; i++) {
    const d = rec.solution[i] ?? 0;
    out += rec.givens[i] ? String(d) : String.fromCharCode(96 + d);
  }
  if (rec.cageIds) {
    // Đánh số lại theo thứ tự ô đầu tiên để cùng cách chia lồng → cùng chuỗi.
    const remap = new Map<number, number>();
    for (const id of rec.cageIds) {
      if (!remap.has(id)) remap.set(id, remap.size);
      out += CAGE_ALPHABET[remap.get(id) ?? 0];
    }
  }
  return out;
}

export function decodeRecord(code: string): BankRecord {
  const givens = new Array<number>(CELL_COUNT);
  const solution = new Array<number>(CELL_COUNT);
  for (let i = 0; i < CELL_COUNT; i++) {
    const ch = code.charCodeAt(i);
    if (ch >= 97) {
      solution[i] = ch - 96;
      givens[i] = 0;
    } else {
      solution[i] = ch - 48;
      givens[i] = ch - 48;
    }
  }
  let cageIds: number[] | null = null;
  if (code.length >= 2 * CELL_COUNT) {
    cageIds = new Array<number>(CELL_COUNT);
    for (let i = 0; i < CELL_COUNT; i++) {
      cageIds[i] = CAGE_ALPHABET.indexOf(code.charAt(CELL_COUNT + i));
    }
  }
  return { givens, solution, cageIds };
}
