import { z } from "zod";
import {
  jigsawBodyBox,
  jigsawHome,
  jigsawLayout,
  jigsawMemberOrigin,
  jigsawNeighbors,
  jigsawRotateVector,
  jigsawScatter,
} from "./layout";
import {
  JIGSAW_COORD_LIMIT,
  JIGSAW_MAX_PIECES,
  JIGSAW_PICTURES,
  JIGSAW_SNAP,
  type JigsawBox,
  type JigsawDifficulty,
  type JigsawLayout,
  type JigsawPicture,
  jigsawLevelId,
} from "./types";

/**
 * Reducer thuần của một ván Ghép Tranh, dùng chung cho chơi một mình (web) và chơi chung (server
 * qua `jigsawCoop`, ADR 0022). Không `Date.now()`: giờ truyền vào `now`. Không sửa state cũ.
 *
 * Luật (server làm trọng tài, sau mỗi `drop` / `rotate`):
 * 1. Kẹp nhóm vào khung bàn (`layout.table`): thân mọi mảnh luôn nằm trong khung.
 * 2. **Vào bảng:** nhóm góc 0 và mốc cách đúng chỗ ≤ `JIGSAW_SNAP` → đặt chính xác, **khoá** (không
 *    kéo/xoay được nữa: `"placed"`).
 * 3. **Gộp:** một mảnh của nhóm có mảnh kề theo lưới ở nhóm khác, cùng góc, đúng vị trí tương đối
 *    (đã xoay) trong ngưỡng → nhóm vừa thả căn chính xác theo nhóm kia rồi gộp (nhóm kia đã khoá thì
 *    nhóm mới khoá; nhóm vừa thả đã khoá thì nhóm kia được kéo vào). Lặp tới khi hết.
 * 4. Mọi mảnh khoá → `solvedAt = now`, sự kiện `"solved"`; sau đó mọi hành động bị từ chối `"solved"`.
 * 5. Không đổi gì (thả lại đúng chỗ cũ) → trả **chính** object state cũ.
 *
 * Hình mảnh và chỗ rải ban đầu KHÔNG nằm trong state: sinh lại từ `(difficulty, seed)`.
 */

/**
 * Thời gian chơi một mình mang sang phòng tối đa (ms) — 24 giờ. Cũng là trần `timeMs` của kết quả
 * (phòng mở quá 24 giờ vẫn ghi được thống kê, ghi 24 giờ).
 */
export const JIGSAW_MAX_ELAPSED_MS = 86_400_000;
/** Số lần thả tối đa (mang sang và đếm). */
export const JIGSAW_MAX_MOVES = 99_999;
/**
 * Sàn thời gian cho bàn mang sang (ms mỗi mảnh "đã có tiến độ"): `elapsedMs` hiệu lực =
 * `max(elapsedMs, JIGSAW_CARRY_MS_PER_PIECE × số mảnh có tiến độ)`. Chặn lối tắt "mang bàn gần xong
 * + `elapsedMs` 0 → thả một lần → thống kê vài giây". 500 ms/mảnh thấp hơn nhiều tốc độ người thật
 * (≈ 8–15 s/mảnh, xem đặc tả) nên không bao giờ phạt người chơi thật.
 */
export const JIGSAW_CARRY_MS_PER_PIECE = 500;

const difficultyField = z.union([z.literal(0), z.literal(1), z.literal(2), z.literal(3)]);
const coordField = z.number().int().min(-JIGSAW_COORD_LIMIT).max(JIGSAW_COORD_LIMIT);
const rotField = z.number().int().min(0).max(3);
const groupField = z
  .number()
  .int()
  .min(0)
  .max(JIGSAW_MAX_PIECES - 1);

/** Mã lỗi khi `pieces` không hợp với ván (zod `message`). */
export const JIGSAW_PARAMS_ISSUES = {
  /** Số mảnh khác số mảnh của độ khó. */
  count: "pieces-count",
  /** Có mảnh xoay ở độ khó không xoay. */
  rotation: "pieces-rotation",
  /** Thân mảnh ra ngoài khung bàn. */
  bounds: "pieces-bounds",
  /** Mọi mảnh đã đúng chỗ: không còn gì để chơi. */
  solved: "pieces-solved",
} as const;

/** Tư thế một mảnh mang sang: `[x, y, rot]` (gốc theo đơn vị bàn, góc 0..3). */
export type JigsawPiecePose = [x: number, y: number, rot: number];

/** Vấn đề đầu tiên của `pieces` với ván `difficulty`, hoặc `null` nếu hợp lệ. */
function piecesIssue(difficulty: JigsawDifficulty, pieces: readonly JigsawPiecePose[]) {
  const layout = jigsawLayout(difficulty);
  if (pieces.length !== layout.count) return JIGSAW_PARAMS_ISSUES.count;
  let solved = true;
  for (let i = 0; i < pieces.length; i++) {
    // Phòng hờ khi gọi không qua zod (hoặc refine chạy trên dữ liệu chưa kiểm): phần tử phải là bộ ba.
    const pose: unknown = pieces[i];
    if (!Array.isArray(pose) || pose.length !== 3) return JIGSAW_PARAMS_ISSUES.bounds;
    const [x, y, rot] = pose as JigsawPiecePose;
    if (!Number.isInteger(x) || !Number.isInteger(y) || !Number.isInteger(rot)) {
      return JIGSAW_PARAMS_ISSUES.bounds;
    }
    if (rot < 0 || rot > 3 || (!layout.rotates && rot !== 0)) return JIGSAW_PARAMS_ISSUES.rotation;
    if (!insideTable(layout, jigsawBodyBox(layout, x, y, rot))) return JIGSAW_PARAMS_ISSUES.bounds;
    const home = jigsawHome(layout, i);
    if (rot !== 0 || x !== home.x || y !== home.y) solved = false;
  }
  return solved ? JIGSAW_PARAMS_ISSUES.solved : null;
}

/**
 * Tham số ván: `picture`, `difficulty`, `seed` (0..2³¹−1). Tuỳ chọn khi mang ván một mình sang phòng
 * ("Chơi cùng bạn" giữa chừng):
 * - `pieces`: tư thế `[x, y, rot]` của **đủ** mọi mảnh (thứ tự chỉ số mảnh), thân mảnh trong khung
 *   bàn, góc 0 nếu độ khó không xoay. Server KHÔNG nhận nhóm/khoá từ máy khách: tự suy lại từ vị trí
 *   (mảnh kề khớp chính xác → cùng nhóm; đúng chỗ trên bảng, góc 0 → khoá). Không nhận bàn đã xong.
 *   Độ dài mảng kiểm **trước** khi duyệt từng phần tử (mảng dài bất thường bị bỏ ngay).
 * - `elapsedMs`: thời gian đã chơi (≤ 24 giờ) — `startedAt = now − elapsedMs`, nhưng không ít hơn
 *   sàn `JIGSAW_CARRY_MS_PER_PIECE` × số mảnh mang sang đã có tiến độ (xem `createJigsawState`).
 * - `moves`: số lần thả đã có (0..`JIGSAW_MAX_MOVES`).
 */
export const JigsawParamsSchema = z
  .object({
    picture: z.enum(JIGSAW_PICTURES),
    difficulty: difficultyField,
    seed: z
      .number()
      .int()
      .min(0)
      .max(2 ** 31 - 1),
    // Độ dài trước (phần tử chưa kiểm), rồi mới kiểm từng `[x, y, rot]`.
    pieces: z
      .array(z.unknown())
      .max(JIGSAW_MAX_PIECES)
      .pipe(z.array(z.tuple([coordField, coordField, rotField])))
      .optional(),
    elapsedMs: z.number().int().min(0).max(JIGSAW_MAX_ELAPSED_MS).optional(),
    moves: z.number().int().min(0).max(JIGSAW_MAX_MOVES).optional(),
  })
  .superRefine((p, ctx) => {
    // Zod vẫn chạy refine sau lỗi độ dài (`too_big` không chặn): bỏ qua, lỗi đó đã đủ.
    if (!Array.isArray(p.pieces) || p.pieces.length > JIGSAW_MAX_PIECES) return;
    const issue = piecesIssue(p.difficulty, p.pieces);
    if (issue) ctx.addIssue({ code: "custom", path: ["pieces"], message: issue });
  });
export type JigsawParams = z.infer<typeof JigsawParamsSchema>;

export const JigsawActionSchema = z.discriminatedUnion("type", [
  /**
   * Thả nhóm `group` (= chỉ số mảnh-mốc của nhóm) sao cho gốc mảnh-mốc ở `(x, y)` (đơn vị bàn).
   * `rot` (tuỳ chọn, chỉ Chuyên gia): góc mới của cả nhóm (xoay trong lúc kéo).
   */
  z.object({
    type: z.literal("drop"),
    group: groupField,
    x: coordField,
    y: coordField,
    rot: rotField.optional(),
  }),
  /** Chỉ Chuyên gia: xoay nhóm `turns` × 90° thuận chiều kim đồng hồ quanh tâm nhóm (mặc định 1; 3 = ngược chiều). */
  z.object({
    type: z.literal("rotate"),
    group: groupField,
    turns: z.number().int().min(1).max(3).optional(),
  }),
  /** Rải lại mọi mảnh như lúc đầu (bỏ hết nhóm, khoá); giữ đồng hồ và số lần thả. */
  z.object({ type: z.literal("reset") }),
]);
export type JigsawAction = z.infer<typeof JigsawActionSchema>;

/**
 * State ván (JSON thuần, đi xuống client qua `snapshot` khi chơi chung). Các mảng song song theo chỉ
 * số mảnh; toạ độ là số nguyên đơn vị bàn. Nhóm cứng: xem `layout.ts`.
 */
export interface JigsawState {
  picture: JigsawPicture;
  difficulty: JigsawDifficulty;
  seed: number;
  /** Gốc từng mảnh (góc trên-trái ô chữ nhật khi chưa xoay). */
  x: number[];
  y: number[];
  /** Góc từng mảnh 0..3 (×90° thuận chiều kim đồng hồ quanh tâm ô); mọi mảnh một nhóm cùng góc. */
  rot: number[];
  /** Nhóm của từng mảnh = chỉ số mảnh nhỏ nhất trong nhóm (mảnh-mốc). */
  group: number[];
  /** Mảnh đã khoá vào bảng (cả nhóm khoá cùng lúc; mảnh khoá luôn đúng chỗ, góc 0). */
  placed: boolean[];
  /** Số lần thả có thay đổi (cả phòng). */
  moves: number;
  /** Ghế (chỉ số màu) người làm thay đổi gần nhất; `null` khi chưa ai (kể cả sau khi mở ván). */
  lastBy: number | null;
  /** Giờ mở ván (ms epoch, giờ server khi chơi chung). */
  startedAt: number;
  /** Giờ ghép xong; `null` khi chưa xong. */
  solvedAt: number | null;
}

/** Mã lỗi `applyJigsaw` (web dịch / bỏ qua). */
export const JIGSAW_ERRORS = [
  /** Ván đã xong. */
  "solved",
  /** Không có nhóm này (chỉ số không phải mảnh-mốc — có thể nhóm vừa bị gộp). */
  "no-group",
  /** Nhóm đã khoá vào bảng. */
  "placed",
  /** Độ khó không xoay mảnh. */
  "no-rotate",
  /** Hành động sai hình dạng — khi gọi không qua zod. */
  "invalid",
] as const;
export type JigsawError = (typeof JIGSAW_ERRORS)[number];

/** Mã sự kiện `applyJigsaw`. */
export const JIGSAW_EVENTS = ["snap", "place", "solved", "reset"] as const;
export type JigsawEventKind = (typeof JIGSAW_EVENTS)[number];

export interface JigsawEvent {
  kind: JigsawEventKind;
  /** Nhóm kết quả (sau gộp) — có ở `snap`, `place`, `solved`. */
  group?: number;
}

export type JigsawApply =
  | { ok: true; state: JigsawState; event?: JigsawEvent }
  | { ok: false; error: JigsawError };

// ---------------------------------------------------------------- tiện ích cho web

/** Các mảnh của nhóm `group` (tăng dần). */
export function jigsawGroupMembers(state: Pick<JigsawState, "group">, group: number): number[] {
  const out: number[] = [];
  for (let i = 0; i < state.group.length; i++) if (state.group[i] === group) out.push(i);
  return out;
}

/** Khung thân (không tính tai) của cả nhóm `group`. */
export function jigsawGroupBox(
  state: Pick<JigsawState, "difficulty" | "x" | "y" | "rot" | "group">,
  group: number,
): JigsawBox {
  return groupBox(jigsawLayout(state.difficulty), state, group);
}

/** Số mảnh đã khoá vào bảng. */
export function jigsawPlacedCount(state: Pick<JigsawState, "placed">): number {
  let n = 0;
  for (const p of state.placed) if (p) n++;
  return n;
}

/** Tư thế mọi mảnh để gửi `pieces` khi "Chơi cùng bạn" giữa ván. */
export function jigsawCarryPieces(state: Pick<JigsawState, "x" | "y" | "rot">): JigsawPiecePose[] {
  return state.x.map((x, i) => [x, state.y[i] ?? 0, state.rot[i] ?? 0]);
}

// ---------------------------------------------------------------- phần trong reducer

/** Bản nháp có thể sửa của các mảng state (reducer sao chép rồi sửa trên bản nháp). */
interface Draft {
  x: number[];
  y: number[];
  rot: number[];
  group: number[];
  placed: boolean[];
}

const at = (arr: readonly number[], i: number) => arr[i] ?? 0;

function draftOf(state: JigsawState): Draft {
  return {
    x: state.x.slice(),
    y: state.y.slice(),
    rot: state.rot.slice(),
    group: state.group.slice(),
    placed: state.placed.slice(),
  };
}

function insideTable(layout: JigsawLayout, box: JigsawBox): boolean {
  const t = layout.table;
  return box.minX >= t.minX && box.maxX <= t.maxX && box.minY >= t.minY && box.maxY <= t.maxY;
}

function groupBox(
  layout: JigsawLayout,
  d: Pick<Draft, "x" | "y" | "rot" | "group">,
  g: number,
): JigsawBox {
  const box = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity };
  for (let i = 0; i < d.group.length; i++) {
    if (d.group[i] !== g) continue;
    const b = jigsawBodyBox(layout, at(d.x, i), at(d.y, i), at(d.rot, i));
    box.minX = Math.min(box.minX, b.minX);
    box.minY = Math.min(box.minY, b.minY);
    box.maxX = Math.max(box.maxX, b.maxX);
    box.maxY = Math.max(box.maxY, b.maxY);
  }
  return box;
}

/** Đặt cả nhóm theo gốc mảnh-mốc `(ax, ay)` và góc `rot`. */
function poseGroup(layout: JigsawLayout, d: Draft, g: number, ax: number, ay: number, rot: number) {
  for (let i = 0; i < d.group.length; i++) {
    if (d.group[i] !== g) continue;
    const o = jigsawMemberOrigin(layout, g, i, ax, ay, rot);
    d.x[i] = o.x;
    d.y[i] = o.y;
    d.rot[i] = rot;
  }
}

function shiftGroup(d: Draft, g: number, dx: number, dy: number) {
  for (let i = 0; i < d.group.length; i++) {
    if (d.group[i] !== g) continue;
    d.x[i] = at(d.x, i) + dx;
    d.y[i] = at(d.y, i) + dy;
  }
}

/** Kẹp nhóm vào khung bàn (dời nguyên nhóm). Trả `true` nếu đã dời. */
function clampGroup(layout: JigsawLayout, d: Draft, g: number): boolean {
  const box = groupBox(layout, d, g);
  const t = layout.table;
  let dx = 0;
  let dy = 0;
  if (box.minX < t.minX) dx = Math.ceil(t.minX - box.minX);
  else if (box.maxX > t.maxX) dx = Math.floor(t.maxX - box.maxX);
  if (box.minY < t.minY) dy = Math.ceil(t.minY - box.minY);
  else if (box.maxY > t.maxY) dy = Math.floor(t.maxY - box.maxY);
  if (dx === 0 && dy === 0) return false;
  shiftGroup(d, g, dx, dy);
  return true;
}

const SNAP2 = JIGSAW_SNAP * JIGSAW_SNAP;

/**
 * Hít cho nhóm `g` vừa thả/xoay: vào bảng rồi gộp với nhóm kề, lặp tới khi hết. Trả nhóm kết quả
 * và có gộp hay không. Thứ tự duyệt cố định (mảnh tăng dần; trên, phải, dưới, trái) → tất định.
 */
function snapGroup(layout: JigsawLayout, d: Draft, g0: number): { g: number; merged: boolean } {
  let g = g0;
  let merged = false;
  for (;;) {
    // Vào bảng: góc 0, mốc gần đúng chỗ.
    if (!d.placed[g] && at(d.rot, g) === 0) {
      const home = jigsawHome(layout, g);
      const ex = at(d.x, g) - home.x;
      const ey = at(d.y, g) - home.y;
      if (ex * ex + ey * ey <= SNAP2) {
        poseGroup(layout, d, g, home.x, home.y, 0);
        for (let i = 0; i < d.group.length; i++) if (d.group[i] === g) d.placed[i] = true;
      }
    }
    // Gộp với một nhóm kề (cùng góc, đúng vị trí tương đối trong ngưỡng).
    let partner = -1;
    let ex = 0;
    let ey = 0;
    scan: for (let m = 0; m < d.group.length; m++) {
      if (d.group[m] !== g) continue;
      const rot = at(d.rot, m);
      const hm = jigsawHome(layout, m);
      for (const q of jigsawNeighbors(layout, m)) {
        if (d.group[q] === g || at(d.rot, q) !== rot) continue;
        const hq = jigsawHome(layout, q);
        const off = jigsawRotateVector(hq.x - hm.x, hq.y - hm.y, rot);
        const qx = at(d.x, q) - (at(d.x, m) + off.x);
        const qy = at(d.y, q) - (at(d.y, m) + off.y);
        if (qx * qx + qy * qy <= SNAP2) {
          partner = at(d.group, q);
          ex = qx;
          ey = qy;
          break scan;
        }
      }
    }
    if (partner < 0) return { g, merged };
    const gPlaced = d.placed[g] === true;
    const hPlaced = d.placed[partner] === true;
    // Nhóm đã khoá đứng yên; còn lại nhóm vừa thả căn theo nhóm kia.
    if (gPlaced && !hPlaced) shiftGroup(d, partner, -ex, -ey);
    else if (!gPlaced) shiftGroup(d, g, ex, ey);
    const id = Math.min(g, partner);
    const placed = gPlaced || hPlaced;
    for (let i = 0; i < d.group.length; i++) {
      if (d.group[i] === g || d.group[i] === partner) {
        d.group[i] = id;
        d.placed[i] = placed;
      }
    }
    g = id;
    merged = true;
  }
}

function sameArrays<T>(a: readonly T[], b: readonly T[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
}

function unchanged(state: JigsawState, d: Draft): boolean {
  return (
    sameArrays(state.x, d.x) &&
    sameArrays(state.y, d.y) &&
    sameArrays(state.rot, d.rot) &&
    sameArrays(state.group, d.group) &&
    sameArrays(state.placed, d.placed)
  );
}

/** Sau khi đặt tư thế mới cho nhóm `g` trên bản nháp: kẹp, hít, rồi dựng state + sự kiện. */
function settle(
  state: JigsawState,
  layout: JigsawLayout,
  d: Draft,
  g0: number,
  actorIndex: number,
  now: number,
  isDrop: boolean,
): JigsawApply {
  const placedBefore = jigsawPlacedCount(state);
  let g = g0;
  let merged = false;
  clampGroup(layout, d, g);
  // Hít có thể dời nhóm tối đa `JIGSAW_SNAP` ra ngoài khung → kẹp lại rồi hít lần nữa (có giới hạn).
  for (let round = 0; round < 4; round++) {
    const res = snapGroup(layout, d, g);
    g = res.g;
    merged ||= res.merged;
    if (d.placed[g] || !clampGroup(layout, d, g)) break;
  }
  if (unchanged(state, d)) return { ok: true, state };

  const next: JigsawState = {
    ...state,
    ...d,
    moves: isDrop ? Math.min(state.moves + 1, JIGSAW_MAX_MOVES) : state.moves,
    lastBy: actorIndex,
  };
  const placedAfter = jigsawPlacedCount(next);
  if (placedAfter === layout.count) {
    next.solvedAt = now;
    return { ok: true, state: next, event: { kind: "solved", group: g } };
  }
  if (placedAfter > placedBefore)
    return { ok: true, state: next, event: { kind: "place", group: g } };
  if (merged) return { ok: true, state: next, event: { kind: "snap", group: g } };
  return { ok: true, state: next };
}

/**
 * Suy nhóm và mảnh khoá từ tư thế (dùng khi mang bàn sang phòng): hai mảnh kề cùng góc, đúng vị
 * trí tương đối **chính xác** → cùng nhóm; nhóm = chỉ số nhỏ nhất. Mảnh góc 0 ở đúng chỗ → khoá.
 */
function inferGroups(
  layout: JigsawLayout,
  x: readonly number[],
  y: readonly number[],
  rot: readonly number[],
): { group: number[]; placed: boolean[] } {
  const parent = Array.from({ length: layout.count }, (_, i) => i);
  const find = (i: number): number => {
    let r = i;
    while (parent[r] !== r) r = parent[r] ?? r;
    let c = i;
    while (parent[c] !== r) {
      const n = parent[c] ?? r;
      parent[c] = r;
      c = n;
    }
    return r;
  };
  for (let m = 0; m < layout.count; m++) {
    const hm = jigsawHome(layout, m);
    for (const q of jigsawNeighbors(layout, m)) {
      if (q < m || at(rot, q) !== at(rot, m)) continue;
      const hq = jigsawHome(layout, q);
      const off = jigsawRotateVector(hq.x - hm.x, hq.y - hm.y, at(rot, m));
      if (at(x, q) !== at(x, m) + off.x || at(y, q) !== at(y, m) + off.y) continue;
      const a = find(m);
      const b = find(q);
      // Gốc = chỉ số nhỏ hơn → gốc của mỗi tập luôn là mảnh nhỏ nhất của tập.
      if (a !== b) parent[Math.max(a, b)] = Math.min(a, b);
    }
  }
  const group = parent.map((_, i) => find(i));
  const placed = group.map((_, i) => {
    const home = jigsawHome(layout, i);
    return at(rot, i) === 0 && at(x, i) === home.x && at(y, i) === home.y;
  });
  // Nhóm có một mảnh khoá thì mọi mảnh của nhóm đều đúng chỗ (nhóm cứng) — giữ cho chắc.
  for (let i = 0; i < group.length; i++) if (placed[i]) placed[at(group, i)] = true;
  return { group, placed: group.map((g, i) => placed[i] === true || placed[g] === true) };
}

/**
 * Số mảnh "đã có tiến độ" của một bàn: đã khoá, trong nhóm ≥ 2 mảnh, hoặc đang nằm trong ngưỡng hít
 * của chỗ đúng trên bảng (góc 0) hay của một mảnh kề (cùng góc, đúng vị trí tương đối). Hai điều kiện
 * đầu là trường hợp riêng của điều kiện sau (khớp chính xác = khoảng cách 0). Bàn rải ban đầu → 0.
 */
function progressCount(
  layout: JigsawLayout,
  x: readonly number[],
  y: readonly number[],
  rot: readonly number[],
): number {
  let n = 0;
  for (let i = 0; i < layout.count; i++) {
    const r = at(rot, i);
    const hi = jigsawHome(layout, i);
    const ex = at(x, i) - hi.x;
    const ey = at(y, i) - hi.y;
    let near = r === 0 && ex * ex + ey * ey <= SNAP2;
    for (const q of near ? [] : jigsawNeighbors(layout, i)) {
      if (at(rot, q) !== r) continue;
      const hq = jigsawHome(layout, q);
      const off = jigsawRotateVector(hq.x - hi.x, hq.y - hi.y, r);
      const qx = at(x, q) - (at(x, i) + off.x);
      const qy = at(y, q) - (at(y, i) + off.y);
      if (qx * qx + qy * qy <= SNAP2) {
        near = true;
        break;
      }
    }
    if (near) n++;
  }
  return n;
}

/**
 * Ván mới từ tham số (đã qua `JigsawParamsSchema`). `pieces` không hợp lệ thì bỏ qua (rải như
 * đầu); `elapsedMs` / `moves` ngoài khoảng thì kẹp lại (phòng hờ khi gọi không qua zod).
 *
 * Bàn mang sang: `elapsedMs` hiệu lực không dưới `JIGSAW_CARRY_MS_PER_PIECE` × số mảnh đã có tiến
 * độ (`progressCount`), kẹp 24 giờ — chặn lối tắt qua phòng để ghi thống kê thời gian ảo. Thống kê
 * chơi một mình vẫn do máy khách gửi (RPC), nên đây không phải chống gian lận đầy đủ.
 */
export function createJigsawState(params: JigsawParams, now: number): JigsawState {
  const layout = jigsawLayout(params.difficulty);
  const pieces = params.pieces;
  let x: number[];
  let y: number[];
  let rot: number[];
  let floor = 0;
  if (pieces !== undefined && piecesIssue(params.difficulty, pieces) === null) {
    x = pieces.map((p) => p[0]);
    y = pieces.map((p) => p[1]);
    rot = pieces.map((p) => p[2]);
    floor = JIGSAW_CARRY_MS_PER_PIECE * progressCount(layout, x, y, rot);
  } else {
    ({ x, y, rot } = jigsawScatter(params.difficulty, params.seed));
  }
  const { group, placed } = inferGroups(layout, x, y, rot);
  const claimed = Number.isFinite(params.elapsedMs) ? Math.floor(params.elapsedMs as number) : 0;
  const elapsed = Math.min(Math.max(0, claimed, floor), JIGSAW_MAX_ELAPSED_MS);
  const moves = Number.isFinite(params.moves)
    ? Math.min(Math.max(0, Math.floor(params.moves as number)), JIGSAW_MAX_MOVES)
    : 0;
  return {
    picture: params.picture,
    difficulty: params.difficulty,
    seed: params.seed,
    x,
    y,
    rot,
    group,
    placed,
    moves,
    lastBy: null,
    startedAt: now - elapsed,
    solvedAt: null,
  };
}

const isCoord = (n: unknown): n is number =>
  Number.isInteger(n) && Math.abs(n as number) <= JIGSAW_COORD_LIMIT;

/** Kiểm nhóm: lỗi hoặc `null` khi nhóm hợp lệ, chưa khoá. */
function groupError(state: JigsawState, g: unknown): JigsawError | null {
  if (!Number.isInteger(g) || (g as number) < 0 || (g as number) >= state.group.length) {
    return "no-group";
  }
  if (state.placed[g as number]) return "placed";
  if (state.group[g as number] !== g) return "no-group";
  return null;
}

/** Áp một hành động của người ngồi ghế `actorIndex` lúc `now`. Lỗi → state giữ nguyên. */
export function applyJigsaw(
  state: JigsawState,
  action: JigsawAction,
  actorIndex: number,
  now: number,
): JigsawApply {
  if (state.solvedAt !== null) return { ok: false, error: "solved" };
  const layout = jigsawLayout(state.difficulty);

  switch (action.type) {
    case "drop": {
      const { group: g, x, y } = action;
      if (!isCoord(x) || !isCoord(y)) return { ok: false, error: "invalid" };
      const bad = groupError(state, g);
      if (bad) return { ok: false, error: bad };
      let rot = at(state.rot, g);
      if (action.rot !== undefined) {
        if (!Number.isInteger(action.rot) || action.rot < 0 || action.rot > 3) {
          return { ok: false, error: "invalid" };
        }
        if (!layout.rotates && action.rot !== 0) return { ok: false, error: "no-rotate" };
        rot = action.rot;
      }
      const d = draftOf(state);
      poseGroup(layout, d, g, x, y, rot);
      return settle(state, layout, d, g, actorIndex, now, true);
    }

    case "rotate": {
      const { group: g } = action;
      const turns = action.turns ?? 1;
      if (!Number.isInteger(turns) || turns < 1 || turns > 3)
        return { ok: false, error: "invalid" };
      const bad = groupError(state, g);
      if (bad) return { ok: false, error: bad };
      if (!layout.rotates) return { ok: false, error: "no-rotate" };
      // Xoay quanh tâm khung thân của nhóm: mảnh lẻ xoay tại chỗ.
      const d = draftOf(state);
      const box = groupBox(layout, d, g);
      const gx = (box.minX + box.maxX) / 2;
      const gy = (box.minY + box.maxY) / 2;
      const cx = at(d.x, g) + layout.pieceW / 2 - gx;
      const cy = at(d.y, g) + layout.pieceH / 2 - gy;
      const c = jigsawRotateVector(cx, cy, turns);
      const ax = Math.round(gx + c.x - layout.pieceW / 2);
      const ay = Math.round(gy + c.y - layout.pieceH / 2);
      poseGroup(layout, d, g, ax, ay, (at(d.rot, g) + turns) % 4);
      return settle(state, layout, d, g, actorIndex, now, false);
    }

    case "reset": {
      const s = jigsawScatter(state.difficulty, state.seed);
      const identity = state.group.map((_, i) => i);
      const d: Draft = {
        x: s.x,
        y: s.y,
        rot: s.rot,
        group: identity,
        placed: identity.map(() => false),
      };
      if (unchanged(state, d)) return { ok: true, state };
      return {
        ok: true,
        state: { ...state, ...d, lastBy: actorIndex },
        event: { kind: "reset" },
      };
    }

    default:
      return { ok: false, error: "invalid" };
  }
}

/**
 * Ván xong: `levelId` thống kê (`jigsawLevelId`) và thời gian từ lúc mở ván, kẹp
 * 0..`JIGSAW_MAX_ELAPSED_MS` (RPC thống kê từ chối quá 24 giờ); chưa xong → `null`.
 */
export function jigsawResult(state: JigsawState): { levelId: string; timeMs: number } | null {
  if (state.solvedAt === null) return null;
  return {
    levelId: jigsawLevelId(state.picture, state.difficulty),
    timeMs: Math.min(Math.max(0, state.solvedAt - state.startedAt), JIGSAW_MAX_ELAPSED_MS),
  };
}
