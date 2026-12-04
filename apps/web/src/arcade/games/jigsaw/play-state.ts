import {
  applyJigsaw,
  JIGSAW_MAX_ELAPSED_MS,
  JIGSAW_MAX_MOVES,
  type JigsawAction,
  type JigsawDifficulty,
  type JigsawEventKind,
  type JigsawParams,
  type JigsawPicture,
  type JigsawPiecePose,
  type JigsawState,
  jigsawPlacedCount,
} from "@brain-rizz/arcade";

/*
 * Ván Ghép Tranh phía máy (CR-031): tham số phòng khi "Chơi cùng bạn", vẽ trước chỗ thả khi chơi chung
 * (ADR 0022 mục 3 — chờ server mà không giật), đếm mảnh mỗi người ghép. Luật ở reducer dùng chung
 * `applyJigsaw` của gói arcade. Hàm thuần, có test.
 */

/** Bàn mang sang phòng chơi chung (tạo phòng mới / thử lại sau khi mất phòng). */
export interface CoopBoard {
  picture: JigsawPicture;
  difficulty: JigsawDifficulty;
  seed: number;
  /** Tư thế mọi mảnh (`jigsawCarryPieces`); không có = rải như đầu. */
  pieces?: JigsawPiecePose[];
  /** Thời gian đã chơi (ms); `null` = chưa biết (F5 trong phòng, chờ state phòng). */
  elapsed: number | null;
  moves: number;
}

/**
 * Tham số `create` của phòng từ bàn mang sang: `pieces` chỉ gửi khi bàn đã khác lúc rải (server tự
 * rải nếu không có), `elapsedMs` / `moves` kẹp theo giới hạn của schema.
 */
export function coopParams(b: CoopBoard, scattered?: boolean): JigsawParams {
  const params: JigsawParams = { picture: b.picture, difficulty: b.difficulty, seed: b.seed };
  if (b.pieces && !scattered) params.pieces = b.pieces.map((p) => [p[0], p[1], p[2]]);
  const elapsed = Math.round(b.elapsed ?? 0);
  if (elapsed > 0) params.elapsedMs = Math.min(elapsed, JIGSAW_MAX_ELAPSED_MS);
  if (b.moves > 0) params.moves = Math.min(Math.round(b.moves), JIGSAW_MAX_MOVES);
  return params;
}

/** Bàn còn y như lúc rải (chưa đụng vào): khỏi gửi `pieces`, khỏi lưu ván dở. */
export function isScattered(
  state: Pick<JigsawState, "x" | "y" | "rot">,
  scatter: { x: readonly number[]; y: readonly number[]; rot: readonly number[] },
): boolean {
  return state.x.every(
    (x, i) => x === scatter.x[i] && state.y[i] === scatter.y[i] && state.rot[i] === scatter.rot[i],
  );
}

// ---------------------------------------------------------------- vẽ trước khi chơi chung

/**
 * Một hành động đã gửi, chưa thấy server áp. `action` phải **áp lại nhiều lần vẫn ra một kết quả**
 * (`drop` theo toạ độ tuyệt đối, `reset`): state server tới có thể đã gồm nó. `rotate` (tương đối)
 * thì lưu dạng `drop` kèm góc bằng `absoluteRotate`.
 */
export interface PendingAction {
  action: JigsawAction;
  /** Giờ gửi (ms). */
  at: number;
}

/**
 * `rotate` → `drop` tuyệt đối cùng kết quả (để vẽ trước): áp `rotate` lên `state` rồi lấy tư thế mới
 * của mảnh-mốc. Hành động không hợp lệ → `null`.
 */
export function absoluteRotate(
  state: JigsawState,
  group: number,
  turns: number,
  seat: number,
  now: number,
): JigsawAction | null {
  const r = applyJigsaw(state, { type: "rotate", group, turns }, seat, now);
  if (!r.ok) return null;
  return {
    type: "drop",
    group,
    x: r.state.x[group] ?? 0,
    y: r.state.y[group] ?? 0,
    rot: r.state.rot[group] ?? 0,
  };
}

/** Bỏ hành động chờ quá ngần này (ms): server không áp (lỗi lặng / mất tin) thì thôi vẽ trước. */
export const PENDING_TTL_MS = 2_500;

/**
 * State để vẽ khi chơi chung: state server + các hành động mình đã gửi mà chưa thấy áp (áp lần lượt
 * bằng reducer dùng chung; hành động không còn hợp lệ thì bỏ qua). Không có gì chờ → chính `game`.
 */
export function predictState(
  game: JigsawState,
  pending: readonly PendingAction[],
  seat: number,
  now: number,
): JigsawState {
  let s = game;
  for (const p of pending) {
    const r = applyJigsaw(s, p.action, seat, now);
    if (r.ok) s = r.state;
  }
  return s;
}

/**
 * State server mới tới: bỏ hành động đầu hàng chờ nếu state đó là của mình (`lastBy` = ghế mình và
 * state đổi), bỏ hành động quá hạn.
 */
export function settlePending(
  pending: readonly PendingAction[],
  prev: JigsawState | null,
  game: JigsawState,
  seat: number | null,
  now: number,
): PendingAction[] {
  if (prev !== null && (game.seed !== prev.seed || game.startedAt !== prev.startedAt)) return [];
  const rest = pending.filter((p) => now - p.at <= PENDING_TTL_MS);
  if (prev !== null && prev !== game && seat !== null && game.lastBy === seat) return rest.slice(1);
  return rest;
}

// ---------------------------------------------------------------- mỗi người ghép bao nhiêu

/**
 * Cộng số mảnh mới vào bảng cho ghế đổi gần nhất (`lastBy`) khi state chuyển `prev` → `next`.
 * State chung không ghi ai khoá mảnh nào, nên máy tự đếm từ lúc mình ở phòng (vào giữa chừng thì
 * phần trước đó không ai được tính). Đếm lại từ đầu khi: ván mới (seed / giờ mở ván khác), số mảnh
 * trên bảng giảm (Rải lại; sự kiện `reset` cũng xoá, phòng khi lỡ mất sự kiện), hoặc số đang đếm đã
 * vượt số mảnh trên bảng (số cũ còn sót). Vì vậy tổng các ghế không bao giờ vượt số mảnh trên bảng.
 */
export function tallyPlaced(
  tally: ReadonlyMap<number, number>,
  prev: JigsawState | null,
  next: JigsawState,
): Map<number, number> {
  if (!prev || prev.seed !== next.seed || prev.startedAt !== next.startedAt) return new Map();
  const before = jigsawPlacedCount(prev);
  const now = jigsawPlacedCount(next);
  let counted = 0;
  for (const n of tally.values()) counted += n;
  const out = now < before || counted > before ? new Map<number, number>() : new Map(tally);
  const added = now - before;
  if (added > 0 && next.lastBy !== null) {
    out.set(next.lastBy, (out.get(next.lastBy) ?? 0) + added);
  }
  return out;
}

/** Sự kiện của một lần áp (một mình) → tiếng / hiệu ứng; `null` khi không có gì đáng báo. */
export function feedbackOf(kind: JigsawEventKind | undefined): "place" | "snap" | "solved" | null {
  if (kind === "solved") return "solved";
  if (kind === "place") return "place";
  if (kind === "snap") return "snap";
  return null;
}

/** Phản hồi khi state chung đổi (chơi chung): tiếng + câu đọc màn hình. */
export type BoardFeedback =
  | { kind: "solved" }
  | { kind: "place"; placed: number }
  | { kind: "snap"; size: number }
  | null;

const groupSizes = (s: Pick<JigsawState, "group">) => {
  const out = new Map<number, number>();
  for (const g of s.group) out.set(g, (out.get(g) ?? 0) + 1);
  return out;
};

/**
 * So state chung trước / sau một bản vá: ghép xong, có mảnh mới vào bảng (kèm số đã ghép), hay hai
 * nhóm dính nhau (kèm cỡ nhóm lớn nhất vừa lớn lên). Ván khác (seed / giờ mở) hoặc không đổi → `null`.
 */
export function diffFeedback(prev: JigsawState | null, next: JigsawState): BoardFeedback {
  if (!prev || prev === next || prev.seed !== next.seed || prev.startedAt !== next.startedAt) {
    return null;
  }
  if (next.solvedAt !== null && prev.solvedAt === null) return { kind: "solved" };
  const placed = jigsawPlacedCount(next);
  if (placed > jigsawPlacedCount(prev)) return { kind: "place", placed };
  const before = groupSizes(prev);
  let size = 0;
  for (const [g, n] of groupSizes(next)) {
    if (n > (before.get(g) ?? 1) && n > size) size = n;
  }
  return size > 0 ? { kind: "snap", size } : null;
}
