import {
  type CaseDef,
  type Cell,
  isBlocked,
  type PieceId,
  type Placement,
} from "@brain-rizz/arcade";

/**
 * Trạng thái bàn cờ phía người chơi (chỉ giao diện, không chấm): cách xếp + ô gạch ✗, kèm lịch sử
 * Hoàn tác / Làm lại. Đúng sai do `checkPlacement` của packages/arcade quyết định.
 */

export interface Board {
  placement: Placement;
  /** Ô đã gạch, dạng "hàng,cột". */
  marks: readonly string[];
}

export interface PlayState {
  board: Board;
  /** Ô có đồ chắn ("hàng,cột"): không gạch ✗ được (vốn không ai đứng được). Cố định theo vụ. */
  blocked: ReadonlySet<string>;
  past: readonly Board[];
  future: readonly Board[];
}

export type PlayAction =
  /** Đặt quân vào ô. Ô đã có quân khác: quân kia đổi sang chỗ cũ của quân này (hoặc về khay). */
  | { type: "place"; piece: PieceId; cell: Cell }
  /** Cất quân về khay. */
  | { type: "remove"; piece: PieceId }
  /** Gạch / bỏ gạch ô trống (ô chắn thì bỏ qua). */
  | { type: "mark"; cell: Cell }
  | { type: "reset" }
  | { type: "undo" }
  | { type: "redo" };

/** Giữ tối đa chừng này bước Hoàn tác. */
const HISTORY_LIMIT = 200;

export const cellKey = (cell: Cell) => `${cell[0]},${cell[1]}`;

const sameCell = (a: Cell, b: Cell) => a[0] === b[0] && a[1] === b[1];

/** Quân đang đứng ở ô (nếu có). */
export function pieceAt(placement: Placement, cell: Cell): PieceId | null {
  for (const [piece, at] of Object.entries(placement) as [PieceId, Cell | undefined][]) {
    if (at && sameCell(at, cell)) return piece;
  }
  return null;
}

/** Bàn sau thao tác, hoặc null nếu không đổi gì (không ghi lịch sử). */
function apply(board: Board, action: PlayAction, blocked: ReadonlySet<string>): Board | null {
  switch (action.type) {
    case "place": {
      const { piece, cell } = action;
      const from = board.placement[piece];
      if (from && sameCell(from, cell)) return null;
      const placement: Placement = { ...board.placement, [piece]: cell };
      const other = pieceAt(board.placement, cell);
      if (other && other !== piece) {
        if (from) placement[other] = from;
        else delete placement[other];
      }
      const key = cellKey(cell);
      return { placement, marks: board.marks.filter((m) => m !== key) };
    }
    case "remove": {
      if (!board.placement[action.piece]) return null;
      const { [action.piece]: _removed, ...placement } = board.placement;
      return { ...board, placement };
    }
    case "mark": {
      const key = cellKey(action.cell);
      if (blocked.has(key) || pieceAt(board.placement, action.cell)) return null;
      const marks = board.marks.includes(key)
        ? board.marks.filter((m) => m !== key)
        : [...board.marks, key];
      return { ...board, marks };
    }
    case "reset":
      if (Object.keys(board.placement).length === 0 && board.marks.length === 0) return null;
      return { placement: {}, marks: [] };
    default:
      return null;
  }
}

export function playReducer(state: PlayState, action: PlayAction): PlayState {
  if (action.type === "undo") {
    const prev = state.past.at(-1);
    if (!prev) return state;
    return {
      ...state,
      board: prev,
      past: state.past.slice(0, -1),
      future: [state.board, ...state.future],
    };
  }
  if (action.type === "redo") {
    const [next, ...future] = state.future;
    if (!next) return state;
    return { ...state, board: next, past: [...state.past, state.board], future };
  }
  const board = apply(state.board, action, state.blocked);
  if (!board) return state;
  return { ...state, board, past: [...state.past, state.board].slice(-HISTORY_LIMIT), future: [] };
}

export function initialPlay(
  board: Board = { placement: {}, marks: [] },
  blocked: ReadonlySet<string> = new Set(),
): PlayState {
  return { board, blocked, past: [], future: [] };
}

/** Khoá các ô có đồ chắn của vụ (cho `initialPlay`). */
export function blockedKeys(def: CaseDef): ReadonlySet<string> {
  const keys = new Set<string>();
  for (let r = 0; r < def.size; r++) {
    for (let c = 0; c < def.size; c++) if (isBlocked(def, [r, c])) keys.add(cellKey([r, c]));
  }
  return keys;
}

/**
 * Bàn từ bản lưu, lọc theo vụ: chỉ quân có trong vụ, ô trong lưới, mỗi ô một quân, ô gạch không
 * trùng quân và không phải ô chắn.
 */
export function restoreBoard(def: CaseDef, saved?: Partial<Board>): Board {
  const inside = (cell: Cell) => cell[0] < def.size && cell[1] < def.size;
  const placement: Placement = {};
  for (const { id } of def.pieces) {
    const cell = saved?.placement?.[id];
    if (cell && inside(cell) && !pieceAt(placement, cell)) placement[id] = cell;
  }
  const taken = new Set(Object.values(placement).map((c) => cellKey(c)));
  const marks = [...new Set(saved?.marks ?? [])].filter((key) => {
    const [r = -1, c = -1] = key.split(",").map(Number);
    return !taken.has(key) && r >= 0 && c >= 0 && inside([r, c]) && !isBlocked(def, [r, c]);
  });
  return { placement, marks };
}
