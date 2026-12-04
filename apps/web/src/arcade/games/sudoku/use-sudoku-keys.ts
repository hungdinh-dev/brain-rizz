import { useEffect, useRef } from "react";

/** Lệnh từ một phím (máy tính, ui-ux 6.14 "Phím tắt"). */
export type KeyCommand =
  | { type: "digit"; digit: number; note: boolean }
  | { type: "move"; key: "ArrowUp" | "ArrowDown" | "ArrowLeft" | "ArrowRight" }
  | { type: "erase" }
  | { type: "notes" }
  | { type: "hint" }
  | { type: "undo" };

interface KeyLike {
  key: string;
  code: string;
  shiftKey: boolean;
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
}

const ARROWS = new Set(["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"]);

/**
 * Phím → lệnh: 1–9 điền, Shift + số ghi chú (đọc `code` vì Shift đổi `key` thành ký tự khác),
 * mũi tên di chuyển, Backspace / Delete / 0 xoá, N bật ghi chú, H gợi ý, Ctrl / Cmd + Z hoàn tác.
 * Phím khác (hoặc kèm Alt) → `null`.
 */
export function readKey(e: KeyLike): KeyCommand | null {
  if (e.altKey) return null;
  const mod = e.ctrlKey || e.metaKey;
  if (mod) return e.key.toLowerCase() === "z" && !e.shiftKey ? { type: "undo" } : null;
  const m = /^(?:Digit|Numpad)([0-9])$/.exec(e.code);
  const fromCode = m ? Number(m[1]) : null;
  const fromKey = /^[0-9]$/.test(e.key) ? Number(e.key) : null;
  const digit = fromCode ?? fromKey;
  if (digit !== null) {
    return digit === 0 ? { type: "erase" } : { type: "digit", digit, note: e.shiftKey };
  }
  if (ARROWS.has(e.key)) return { type: "move", key: e.key as "ArrowUp" };
  if (e.key === "Backspace" || e.key === "Delete") return { type: "erase" };
  const k = e.key.toLowerCase();
  if (k === "n") return { type: "notes" };
  if (k === "h") return { type: "hint" };
  return null;
}

/** Đang gõ chữ hoặc đang mở hộp thoại: phím tắt của bảng không chạy. */
function shouldIgnore(target: EventTarget | null): boolean {
  if (document.querySelector('[role="dialog"], [role="alertdialog"]')) return true;
  if (!(target instanceof HTMLElement)) return false;
  return target.isContentEditable || /^(?:INPUT|TEXTAREA|SELECT)$/.test(target.tagName);
}

/** Phím tắt của màn chơi (nghe trên `window`). `enabled = false` (đã thắng…) thì bỏ qua. */
export function useSudokuKeys(enabled: boolean, run: (cmd: KeyCommand) => void) {
  const runRef = useRef(run);
  useEffect(() => {
    runRef.current = run;
  }, [run]);

  useEffect(() => {
    if (!enabled) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || shouldIgnore(e.target)) return;
      const cmd = readKey(e);
      if (!cmd) return;
      e.preventDefault();
      runRef.current(cmd);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [enabled]);
}
