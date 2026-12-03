import type {
  CaseDef,
  Cell,
  CheckResult,
  Clue,
  ClueStatus,
  Conflict,
  Fact,
  Hint,
  ItemKind,
  PieceId,
  Placement,
  RoomKind,
} from "./types";
import { BLOCKING_ITEMS, ITEM_CODES } from "./types";

// Logic Phá Án (id chalk-detective): hàm thuần, tất định (không ngẫu nhiên, không đồng hồ).

/** Bốn ô kề cạnh trực giao (bỏ ô ra ngoài bản đồ). */
function neighbors(size: number, [row, col]: Cell): Cell[] {
  const out: Cell[] = [];
  if (row > 0) out.push([row - 1, col]);
  if (row < size - 1) out.push([row + 1, col]);
  if (col > 0) out.push([row, col - 1]);
  if (col < size - 1) out.push([row, col + 1]);
  return out;
}

function sameCell(a: Cell, b: Cell): boolean {
  return a[0] === b[0] && a[1] === b[1];
}

/**
 * Bản đồ đã giải mã sẵn của một vụ (đồ vật, khoá phòng, loại phòng, ô chắn theo chỉ số r·N+c).
 * Cache theo đối tượng `def` (WeakMap) để web gọi checkPlacement / nextHint mỗi lần chạm vẫn nhanh.
 * Dữ liệu vụ là bất biến nên cache không bao giờ lỗi thời.
 */
interface Geo {
  n: number;
  item: (ItemKind | null)[];
  key: (string | undefined)[];
  room: (RoomKind | undefined)[];
  blocked: boolean[];
}

const GEO_CACHE = new WeakMap<CaseDef, Geo>();

function geo(def: CaseDef): Geo {
  let g = GEO_CACHE.get(def);
  if (g) return g;
  const n = def.size;
  g = { n, item: [], key: [], room: [], blocked: [] };
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      const code = def.items[r]?.[c];
      const item = code === undefined || code === "." ? null : (ITEM_CODES[code] ?? null);
      const key = def.layout[r]?.[c];
      g.item.push(item);
      g.key.push(key);
      g.room.push(key === undefined ? undefined : def.rooms[key]);
      g.blocked.push(item !== null && BLOCKING_ITEMS.includes(item));
    }
  }
  GEO_CACHE.set(def, g);
  return g;
}

/** Chỉ số ô trong Geo, hoặc -1 nếu ngoài bản đồ. */
function cellIndex(g: Geo, cell: Cell): number {
  const [r, c] = cell;
  if (r < 0 || c < 0 || r >= g.n || c >= g.n) return -1;
  return r * g.n + c;
}

/** Đồ vật trên ô, hoặc null. */
export function cellItem(def: CaseDef, cell: Cell): ItemKind | null {
  const g = geo(def);
  const i = cellIndex(g, cell);
  return i < 0 ? null : g.item[i]!;
}

/** Khoá phòng (ký tự trong layout) của ô. */
export function cellRoomKey(def: CaseDef, cell: Cell): string {
  const g = geo(def);
  const i = cellIndex(g, cell);
  const key = i < 0 ? undefined : g.key[i];
  if (key === undefined) throw new Error(`Ô ngoài bản đồ: ${cell[0]},${cell[1]}`);
  return key;
}

/** Loại phòng của ô. */
export function cellRoom(def: CaseDef, cell: Cell): RoomKind {
  const g = geo(def);
  const i = cellIndex(g, cell);
  const room = i < 0 ? undefined : g.room[i];
  if (room === undefined) throw new Error(`Khoá phòng không khai báo: ${cellRoomKey(def, cell)}`);
  return room;
}

/** Ô có đồ vật chắn (không ai đứng được). */
export function isBlocked(def: CaseDef, cell: Cell): boolean {
  const g = geo(def);
  const i = cellIndex(g, cell);
  return i >= 0 && g.blocked[i]!;
}

/** Các quân khác mà manh mối này nhắc tới (rỗng nếu manh mối chỉ phụ thuộc ô của chính quân). */
function cluePartners(clue: Clue): PieceId[] {
  switch (clue.type) {
    case "sameRoomAs":
    case "notSameRoomAs":
    case "diagonalTo":
      return [clue.piece];
    case "direction":
      return [clue.of];
    case "between":
      return [clue.a, clue.b];
    default:
      return [];
  }
}

/** Manh mối chỉ phụ thuộc ô của chính quân (đánh giá được khi chưa đặt quân nào khác). */
function isSelfClue(clue: Clue): boolean {
  return clue.type !== "alone" && cluePartners(clue).length === 0;
}

/** Kết quả một manh mối của quân đang đứng ở `cell`, với cách xếp `placement`. */
function evalClue(
  def: CaseDef,
  placement: Placement,
  piece: PieceId,
  cell: Cell,
  clue: Clue,
): ClueStatus {
  const ok = (v: boolean): ClueStatus => (v ? "ok" : "violated");
  const n = def.size;
  switch (clue.type) {
    case "inRoom":
      return ok(cellRoom(def, cell) === clue.room);
    case "notInRoom":
      return ok(cellRoom(def, cell) !== clue.room);
    case "inRoomOneOf":
      return ok(clue.rooms.includes(cellRoom(def, cell)));
    case "onItem":
      return ok(cellItem(def, cell) === clue.item);
    case "besideItem":
      return ok(neighbors(n, cell).some((nb) => cellItem(def, nb) === clue.item));
    case "notBesideItem":
      return ok(!neighbors(n, cell).some((nb) => cellItem(def, nb) === clue.item));
    case "inRow":
      return ok(cell[0] === clue.row);
    case "inCol":
      return ok(cell[1] === clue.col);
    case "edge":
      return ok(cell[0] === 0 || cell[1] === 0 || cell[0] === n - 1 || cell[1] === n - 1);
    case "notEdge":
      return ok(cell[0] > 0 && cell[1] > 0 && cell[0] < n - 1 && cell[1] < n - 1);
    case "corner":
      return ok((cell[0] === 0 || cell[0] === n - 1) && (cell[1] === 0 || cell[1] === n - 1));
    case "alone": {
      const key = cellRoomKey(def, cell);
      let allPlaced = true;
      for (const other of def.pieces) {
        if (other.id === piece) continue;
        const at = placement[other.id];
        if (!at) {
          allPlaced = false;
          continue;
        }
        if (cellRoomKey(def, at) === key) return "violated";
      }
      return allPlaced ? "ok" : "unknown";
    }
    case "sameRoomAs": {
      const at = placement[clue.piece];
      if (!at) return "unknown";
      return ok(cellRoomKey(def, at) === cellRoomKey(def, cell));
    }
    case "notSameRoomAs": {
      const at = placement[clue.piece];
      if (!at) return "unknown";
      return ok(cellRoomKey(def, at) !== cellRoomKey(def, cell));
    }
    case "diagonalTo": {
      const at = placement[clue.piece];
      if (!at) return "unknown";
      return ok(Math.abs(at[0] - cell[0]) === 1 && Math.abs(at[1] - cell[1]) === 1);
    }
    case "between": {
      // Hàng (hoặc cột) của quân nằm NGHIÊM NGẶT giữa hàng (cột) của a và b; a/b không phân thứ tự.
      const atA = placement[clue.a];
      const atB = placement[clue.b];
      if (!atA || !atB) return "unknown";
      const axis = clue.axis === "row" ? 0 : 1;
      const lo = Math.min(atA[axis], atB[axis]);
      const hi = Math.max(atA[axis], atB[axis]);
      return ok(lo < cell[axis] && cell[axis] < hi);
    }
    case "direction": {
      const at = placement[clue.of];
      if (!at) return "unknown";
      switch (clue.dir) {
        case "north":
          return ok(cell[0] < at[0]);
        case "south":
          return ok(cell[0] > at[0]);
        case "west":
          return ok(cell[1] < at[1]);
        case "east":
          return ok(cell[1] > at[1]);
      }
    }
  }
}

/** Trạng thái manh mối thứ `clueIndex` của quân `piece` (unknown khi quân liên quan chưa đặt). */
export function clueStatus(
  def: CaseDef,
  placement: Placement,
  piece: PieceId,
  clueIndex: number,
): ClueStatus {
  const clue = def.pieces.find((p) => p.id === piece)?.clues[clueIndex];
  if (!clue) throw new Error(`Không có manh mối ${piece}#${clueIndex}`);
  const cell = placement[piece];
  if (!cell) return "unknown";
  return evalClue(def, placement, piece, cell, clue);
}

/** Số quân đã đặt trong phòng loại `room` và số quân của vụ chưa đặt. */
function roomTally(def: CaseDef, placement: Placement, room: RoomKind) {
  let inRoom = 0;
  let unplaced = 0;
  for (const p of def.pieces) {
    const at = placement[p.id];
    if (!at) unplaced++;
    else if (cellRoom(def, at) === room) inRoom++;
  }
  return { inRoom, unplaced };
}

function evalFact(def: CaseDef, placement: Placement, fact: Fact): ClueStatus {
  switch (fact.type) {
    case "roomCount": {
      const { inRoom, unplaced } = roomTally(def, placement, fact.room);
      // Chắc chắn sai: phòng đã quá số quân, hoặc đặt hết quân còn lại vào phòng cũng không đủ.
      if (inRoom > fact.count || inRoom + unplaced < fact.count) return "violated";
      return unplaced === 0 ? "ok" : "unknown";
    }
  }
}

/**
 * Trạng thái dữ kiện chung thứ `factIndex` (`CaseDef.facts`): violated ngay khi chắc chắn sai
 * (phòng đã quá số quân, hoặc số quân chưa đặt không đủ lấp), ok khi mọi quân đã đặt và đúng,
 * còn lại unknown.
 */
export function factStatus(def: CaseDef, placement: Placement, factIndex: number): ClueStatus {
  const fact = def.facts?.[factIndex];
  if (!fact) throw new Error(`Không có dữ kiện #${factIndex}`);
  return evalFact(def, placement, fact);
}

/**
 * Mọi lời giải (dừng khi đủ `limit`, mặc định 2 — đủ để biết có duy nhất hay không).
 * Quay lui theo quân: mỗi bước chọn quân còn ít ô khả thi nhất (kiểm tra trước mọi manh mối liên
 * quan + dữ kiện), nên giải lưới 7×7 vẫn nhanh.
 */
export function solveCase(def: CaseDef, limit = 2): Placement[] {
  const n = def.size;
  const pieces = def.pieces;
  const results: Placement[] = [];
  if (pieces.length !== n) return results;
  const facts = def.facts ?? [];
  const placement: Placement = {};
  const usedRow = new Array<boolean>(n).fill(false);
  const usedCol = new Array<boolean>(n).fill(false);

  // Ô ứng viên tĩnh của từng quân: không chắn + manh mối không phụ thuộc quân khác.
  const candidates: Cell[][] = pieces.map((p) => {
    const out: Cell[] = [];
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        const cell: Cell = [r, c];
        let fine = !isBlocked(def, cell);
        for (const clue of p.clues) {
          if (!fine) break;
          if (isSelfClue(clue)) {
            fine = evalClue(def, {}, p.id, cell, clue) === "ok";
          } else if (clue.type === "between") {
            // Nằm nghiêm ngặt giữa hai chỉ số → không thể ở hàng/cột đầu hoặc cuối.
            const v = clue.axis === "row" ? r : c;
            fine = v > 0 && v < n - 1;
          }
        }
        if (fine) out.push(cell);
      }
    }
    return out;
  });

  // Manh mối cần kiểm lại khi đặt quân i: manh mối có quan hệ của chính nó, manh mối của quân
  // khác nhắc tới nó, và mọi manh mối "ở một mình" của quân khác.
  const watchers: { owner: PieceId; clue: Clue }[][] = pieces.map((p) => {
    const out: { owner: PieceId; clue: Clue }[] = [];
    for (const q of pieces) {
      for (const clue of q.clues) {
        if (isSelfClue(clue)) continue;
        if (q.id === p.id || clue.type === "alone" || cluePartners(clue).includes(p.id)) {
          out.push({ owner: q.id, clue });
        }
      }
    }
    return out;
  });

  /** Đặt thử quân i vào ô có làm vỡ manh mối / dữ kiện nào đã chắc chắn sai không. */
  const feasible = (i: number, cell: Cell): boolean => {
    const id = pieces[i]!.id;
    placement[id] = cell;
    let fine = true;
    for (const { owner, clue } of watchers[i]!) {
      const at = placement[owner];
      if (at && evalClue(def, placement, owner, at, clue) === "violated") {
        fine = false;
        break;
      }
    }
    if (fine) {
      for (const fact of facts) {
        if (fact.type === "roomCount" && cellRoom(def, cell) === fact.room) {
          if (roomTally(def, placement, fact.room).inRoom > fact.count) {
            fine = false;
            break;
          }
        }
      }
    }
    delete placement[id];
    return fine;
  };

  /** Dữ kiện đếm phòng còn đạt được: số hàng/cột trống còn chứa ô đứng được của phòng đủ lấp. */
  const factsReachable = (): boolean => {
    for (const fact of facts) {
      if (fact.type !== "roomCount") continue;
      const { inRoom } = roomTally(def, placement, fact.room);
      const need = fact.count - inRoom;
      if (need < 0) return false;
      if (need === 0) continue;
      const rows = new Set<number>();
      const cols = new Set<number>();
      for (let r = 0; r < n; r++) {
        if (usedRow[r]) continue;
        for (let c = 0; c < n; c++) {
          if (usedCol[c]) continue;
          const cell: Cell = [r, c];
          if (!isBlocked(def, cell) && cellRoom(def, cell) === fact.room) {
            rows.add(r);
            cols.add(c);
          }
        }
      }
      if (Math.min(rows.size, cols.size) < need) return false;
    }
    return true;
  };

  /** Một lựa chọn nhánh: quân thứ i vào ô cell. */
  type Option = { i: number; cell: Cell };

  const indexOf = new Map<PieceId, number>(pieces.map((p, i) => [p.id, i]));
  // Manh mối quan hệ một-đối-một (chủ → bạn) dùng để lọc chéo miền hai quân cùng chưa đặt.
  const pairClues: { owner: number; partner: number; clue: Clue }[] = [];
  pieces.forEach((p, owner) => {
    for (const clue of p.clues) {
      if (
        clue.type === "sameRoomAs" ||
        clue.type === "notSameRoomAs" ||
        clue.type === "diagonalTo" ||
        clue.type === "direction"
      ) {
        const partner = indexOf.get(cluePartners(clue)[0]!);
        if (partner !== undefined) pairClues.push({ owner, partner, clue });
      }
    }
  });
  const g = geo(def);
  const keyAt = (cell: Cell) => g.key[cell[0] * n + cell[1]];
  /** Quan hệ của manh mối một-đối-một giữa ô chủ x và ô bạn y có thể đúng không. */
  const pairOk = (clue: Clue, x: Cell, y: Cell): boolean => {
    switch (clue.type) {
      case "sameRoomAs":
        return keyAt(x) === keyAt(y);
      case "notSameRoomAs":
        return keyAt(x) !== keyAt(y);
      case "diagonalTo":
        return Math.abs(x[0] - y[0]) === 1 && Math.abs(x[1] - y[1]) === 1;
      case "direction":
        if (clue.dir === "north") return x[0] < y[0];
        if (clue.dir === "south") return x[0] > y[0];
        if (clue.dir === "west") return x[1] < y[1];
        return x[1] > y[1];
      default:
        return true;
    }
  };

  const search = (): boolean => {
    // 1. Ô khả thi của từng quân chưa đặt (kiểm với quân đã đặt + dữ kiện).
    const opts: (Cell[] | null)[] = new Array(pieces.length).fill(null);
    let anyUnplaced = false;
    for (let i = 0; i < pieces.length; i++) {
      if (placement[pieces[i]!.id]) continue;
      anyUnplaced = true;
      const cells: Cell[] = [];
      for (const cell of candidates[i]!) {
        if (!usedRow[cell[0]] && !usedCol[cell[1]] && feasible(i, cell)) cells.push(cell);
      }
      if (cells.length === 0) return false;
      opts[i] = cells;
    }
    if (!anyUnplaced) {
      results.push({ ...placement });
      return results.length >= limit;
    }
    // 2. Dữ kiện đếm phòng: đủ quân còn vào được phòng; vừa đủ thì những quân đó buộc vào phòng.
    for (const fact of facts) {
      if (fact.type !== "roomCount") continue;
      const need = fact.count - roomTally(def, placement, fact.room).inRoom;
      if (need <= 0) continue;
      const inRoom = (cell: Cell) => g.room[cell[0] * n + cell[1]] === fact.room;
      const able = opts.flatMap((o, i) => (o?.some(inRoom) ? [i] : []));
      if (able.length < need) return false;
      if (able.length === need) for (const i of able) opts[i] = opts[i]!.filter(inRoom);
    }
    // 3. Lọc chéo một lượt cho manh mối một-đối-một khi cả hai quân chưa đặt.
    for (const { owner, partner, clue } of pairClues) {
      const ox = opts[owner];
      const py = opts[partner];
      if (!ox || !py) continue;
      const keptX = ox.filter((x) => py.some((y) => pairOk(clue, x, y)));
      if (keptX.length === 0) return false;
      const keptY = py.filter((y) => keptX.some((x) => pairOk(clue, x, y)));
      if (keptY.length === 0) return false;
      opts[owner] = keptX;
      opts[partner] = keptY;
    }
    // 4. Mỗi hàng, mỗi cột trống phải lấp được; nhánh theo tập lựa chọn nhỏ nhất trong
    //    (miền một quân, các cách lấp một hàng, các cách lấp một cột).
    const byRow: Option[][] = Array.from({ length: n }, () => []);
    const byCol: Option[][] = Array.from({ length: n }, () => []);
    let best: Option[] | null = null;
    opts.forEach((cells, i) => {
      if (!cells) return;
      const list = cells.map((cell) => ({ i, cell }));
      for (const opt of list) {
        byRow[opt.cell[0]]!.push(opt);
        byCol[opt.cell[1]]!.push(opt);
      }
      if (!best || list.length < best.length) best = list;
    });
    for (let v = 0; v < n; v++) {
      if (!usedRow[v]) {
        if (byRow[v]!.length === 0) return false;
        if (byRow[v]!.length < best!.length) best = byRow[v]!;
      }
      if (!usedCol[v]) {
        if (byCol[v]!.length === 0) return false;
        if (byCol[v]!.length < best!.length) best = byCol[v]!;
      }
    }
    for (const { i, cell } of best!) {
      const id = pieces[i]!.id;
      placement[id] = cell;
      usedRow[cell[0]] = true;
      usedCol[cell[1]] = true;
      const stop = factsReachable() && search();
      usedRow[cell[0]] = false;
      usedCol[cell[1]] = false;
      delete placement[id];
      if (stop) return true;
    }
    return false;
  };

  search();
  return results;
}

/** Kiểm cách xếp hiện tại: xung đột hàng/cột, ô chắn, manh mối và dữ kiện bị vi phạm. */
export function checkPlacement(def: CaseDef, placement: Placement): CheckResult {
  const conflicts: Conflict[] = [];
  const byRow = new Map<number, PieceId[]>();
  const byCol = new Map<number, PieceId[]>();
  for (const p of def.pieces) {
    const cell = placement[p.id];
    if (!cell) continue;
    byRow.set(cell[0], [...(byRow.get(cell[0]) ?? []), p.id]);
    byCol.set(cell[1], [...(byCol.get(cell[1]) ?? []), p.id]);
  }
  for (const [row, ids] of [...byRow].sort((a, b) => a[0] - b[0])) {
    if (ids.length > 1) conflicts.push({ kind: "row", row, pieces: ids });
  }
  for (const [col, ids] of [...byCol].sort((a, b) => a[0] - b[0])) {
    if (ids.length > 1) conflicts.push({ kind: "col", col, pieces: ids });
  }
  for (const p of def.pieces) {
    const cell = placement[p.id];
    if (cell && isBlocked(def, cell)) conflicts.push({ kind: "blocked", piece: p.id });
  }
  for (const p of def.pieces) {
    p.clues.forEach((_, clueIndex) => {
      if (clueStatus(def, placement, p.id, clueIndex) === "violated") {
        conflicts.push({ kind: "clue", piece: p.id, clueIndex });
      }
    });
  }
  (def.facts ?? []).forEach((_, factIndex) => {
    if (factStatus(def, placement, factIndex) === "violated") {
      conflicts.push({ kind: "fact", factIndex });
    }
  });
  const complete = def.pieces.every((p) => placement[p.id] !== undefined);
  return { conflicts, complete, solved: complete && conflicts.length === 0 };
}

/** Nghi phạm duy nhất cùng phòng với tang vật theo cách xếp (null nếu 0 hoặc ≥ 2 người). */
export function culpritOf(def: CaseDef, placement: Placement): PieceId | null {
  const targetCell = placement.target;
  if (!targetCell) return null;
  const key = cellRoomKey(def, targetCell);
  const inRoom = def.pieces.filter((p) => {
    if (p.id === "target") return false;
    const cell = placement[p.id];
    return cell !== undefined && cellRoomKey(def, cell) === key;
  });
  return inRoom.length === 1 ? inRoom[0]!.id : null;
}

/**
 * Số ô ứng viên của quân `piece` (chưa đặt): ô không chắn, hàng và cột còn trống, mọi manh mối
 * riêng của quân và mọi dữ kiện không bị vi phạm khi đặt thử vào đó.
 */
function candidateCount(def: CaseDef, placement: Placement, piece: PieceId): number {
  const def_ = def.pieces.find((p) => p.id === piece);
  if (!def_) return 0;
  const usedRows = new Set<number>();
  const usedCols = new Set<number>();
  for (const p of def.pieces) {
    const at = placement[p.id];
    if (at) {
      usedRows.add(at[0]);
      usedCols.add(at[1]);
    }
  }
  const facts = def.facts ?? [];
  // Một bản sao dùng chung cho mọi ô thử (không tạo object mới mỗi ô).
  const trial: Placement = { ...placement };
  let count = 0;
  for (let r = 0; r < def.size; r++) {
    if (usedRows.has(r)) continue;
    for (let c = 0; c < def.size; c++) {
      if (usedCols.has(c)) continue;
      const cell: Cell = [r, c];
      if (isBlocked(def, cell)) continue;
      trial[piece] = cell;
      if (
        def_.clues.every((clue) => evalClue(def, trial, piece, cell, clue) !== "violated") &&
        facts.every((fact) => evalFact(def, trial, fact) !== "violated")
      ) {
        count++;
      }
    }
  }
  return count;
}

/** Gợi ý tiếp theo: chỉ ra quân đặt sai trước, rồi tới bước đặt dễ suy ra nhất. */
export function nextHint(def: CaseDef, placement: Placement): Hint {
  const solution = def.solution;
  for (const p of def.pieces) {
    const at = placement[p.id];
    const want = solution[p.id];
    if (at && (!want || !sameCell(at, want))) return { type: "wrong", piece: p.id };
  }
  let best: { piece: PieceId; count: number } | null = null;
  for (const p of def.pieces) {
    if (placement[p.id] || !solution[p.id]) continue;
    const count = candidateCount(def, placement, p.id);
    if (!best || count < best.count) best = { piece: p.id, count };
  }
  if (!best) return { type: "none" };
  return { type: "place", piece: best.piece, cell: solution[best.piece]! };
}
