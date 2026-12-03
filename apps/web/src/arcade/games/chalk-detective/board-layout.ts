import {
  type CaseDef,
  type Cell,
  cellItem,
  cellRoom,
  cellRoomKey,
  type ItemKind,
  isBlocked,
  type RoomKind,
} from "@brain-rizz/arcade";

/**
 * Màu phấn nhạt của phòng (màu thương hiệu pha loãng trên nền giấy, giống ở sáng/tối), chia theo
 * HỌ màu: hai màu trong một họ gần nhau (vàng/cam, xanh trời/xanh dương…), khác họ thì khác hẳn.
 * Tô như tô bản đồ: hai phòng kề nhau không bao giờ cùng họ; trong giới hạn đó ưu tiên họ đang ít
 * dùng nhất để vụ 10 phòng vẫn gần như mỗi phòng một màu. Họ xám chỉ dùng khi 5 họ kia đều bị
 * phòng kề chiếm.
 */
export const ROOM_TINT_FAMILIES: readonly (readonly string[])[] = [
  ["bg-sun/50", "bg-identify/35"],
  ["bg-sky/50", "bg-analyze/30"],
  ["bg-mint/55", "bg-compute/30"],
  ["bg-pink/45", "bg-memorize/25"],
  ["bg-grape/45", "bg-visualize/30"],
  ["bg-ink/10"],
];
const FALLBACK_FAMILY = ROOM_TINT_FAMILIES.length - 1;

export interface CellInfo {
  cell: Cell;
  room: RoomKind;
  /** Lớp màu nền của phòng. */
  tint: string;
  item: ItemKind | null;
  blocked: boolean;
}

export interface BoardLayout {
  cells: CellInfo[];
  /** Nét tường giữa hai phòng (path trong hệ toạ độ ô). */
  walls: string;
  /** Nét lưới mảnh giữa các ô cùng phòng. */
  grid: string;
  /** Nhãn phòng đặt ở ô đầu tiên (theo thứ tự đọc) của mỗi phòng. */
  labels: { key: string; room: RoomKind; cell: Cell }[];
  /** Đường viền quanh từng phòng (tô đỏ khi dữ kiện về phòng đó đang sai). */
  outlines: Map<RoomKind, string>;
  /** Họ màu của từng phòng (theo khoá phòng), để test kiểm hai phòng kề nhau khác họ. */
  families: Map<string, number>;
  /** Các cặp phòng kề nhau (khoá phòng). */
  neighbors: Map<string, Set<string>>;
}

/** Tô màu phòng theo thứ tự xuất hiện: tránh họ của phòng kề, ưu tiên họ ít dùng. */
function colorRooms(order: string[], neighbors: Map<string, Set<string>>) {
  const families = new Map<string, number>();
  const tints = new Map<string, string>();
  const used = ROOM_TINT_FAMILIES.map(() => 0);
  for (const key of order) {
    const banned = new Set<number>();
    for (const other of neighbors.get(key) ?? []) {
      const f = families.get(other);
      if (f !== undefined) banned.add(f);
    }
    let best = 0; // phòng hờ: mọi họ đều bị chiếm (không xảy ra với bản đồ ≤ 10 phòng)
    let bestCost = Number.POSITIVE_INFINITY;
    for (let f = 0; f < ROOM_TINT_FAMILIES.length; f++) {
      if (banned.has(f)) continue;
      // Họ xám chỉ dùng khi bí: coi như đã dùng rất nhiều.
      const cost = f === FALLBACK_FAMILY ? 1e6 : (used[f] ?? 0);
      if (cost < bestCost) {
        best = f;
        bestCost = cost;
      }
    }
    const shades = ROOM_TINT_FAMILIES[best] ?? [];
    tints.set(key, shades[(used[best] ?? 0) % shades.length] ?? "");
    families.set(key, best);
    used[best] = (used[best] ?? 0) + 1;
  }
  return { families, tints };
}

/** Dữ liệu tĩnh của bản đồ (không đổi trong ván). */
export function buildLayout(def: CaseDef): BoardLayout {
  const n = def.size;
  const keyAt = (r: number, c: number) =>
    r >= 0 && c >= 0 && r < n && c < n ? cellRoomKey(def, [r, c]) : null;
  const labels: BoardLayout["labels"] = [];
  const seen = new Set<string>();
  const neighbors = new Map<string, Set<string>>();
  const outlines = new Map<RoomKind, string>();
  let walls = "";
  let grid = "";

  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      const cell: Cell = [r, c];
      const key = cellRoomKey(def, cell);
      const room = cellRoom(def, cell);
      if (!seen.has(key)) {
        seen.add(key);
        labels.push({ key, room, cell });
      }
      if (!neighbors.has(key)) neighbors.set(key, new Set());
      // Cạnh ô giáp phòng khác / mép bản đồ thuộc đường viền phòng.
      let outline = outlines.get(room) ?? "";
      if (keyAt(r - 1, c) !== key) outline += `M${c} ${r}H${c + 1}`;
      if (keyAt(r + 1, c) !== key) outline += `M${c} ${r + 1}H${c + 1}`;
      if (keyAt(r, c - 1) !== key) outline += `M${c} ${r}V${r + 1}`;
      if (keyAt(r, c + 1) !== key) outline += `M${c + 1} ${r}V${r + 1}`;
      outlines.set(room, outline);
      // Cạnh phải và cạnh dưới của ô (mép ngoài do viền khung lo).
      for (const [nr, nc, seg] of [
        [r, c + 1, `M${c + 1} ${r}V${r + 1}`],
        [r + 1, c, `M${c} ${r + 1}H${c + 1}`],
      ] as const) {
        const other = keyAt(nr, nc);
        if (other === null) continue;
        if (other === key) {
          grid += seg;
          continue;
        }
        walls += seg;
        neighbors.get(key)?.add(other);
        if (!neighbors.has(other)) neighbors.set(other, new Set());
        neighbors.get(other)?.add(key);
      }
    }
  }

  // Thứ tự tô = thứ tự đọc (ô trái-trên trước), giống thứ tự nhãn.
  const { families, tints } = colorRooms(
    labels.map((l) => l.key),
    neighbors,
  );
  const cells: CellInfo[] = [];
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      const cell: Cell = [r, c];
      cells.push({
        cell,
        room: cellRoom(def, cell),
        item: cellItem(def, cell),
        blocked: isBlocked(def, cell),
        tint: tints.get(cellRoomKey(def, cell)) ?? "",
      });
    }
  }
  return { cells, walls, grid, labels, outlines, families, neighbors };
}
