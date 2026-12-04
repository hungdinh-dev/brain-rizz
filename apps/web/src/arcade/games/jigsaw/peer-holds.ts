import { type JigsawState, parseJigsawFocus } from "@brain-rizz/arcade";
import type { Pose } from "./geometry";

/*
 * Nhóm bạn cùng phòng đang cầm (ADR 0022 mục 3): đọc từ tin `focus` (`g<nhóm>-<dx>-<dy>[-r<góc>]`)
 * + con trỏ mặt `"table"` của bạn. Hàm thuần, có test.
 *
 * Tin `focus` / con trỏ (tin tạm, tới ngay) và state ván (bản vá Colyseus, tới theo nhịp) KHÔNG đến
 * theo thứ tự cố định, nên mỗi lần cầm là một "vết" có vòng đời:
 * - bạn nhấc nhóm (mã `focus` mới) → vết mới, nhớ tư thế mảnh-mốc trong state lúc đó (`base`);
 * - state đổi mà mảnh-mốc đã khác `base` (bạn thả, `drop` tới trước `focus null`) hoặc nhóm không
 *   còn (bị gộp / khoá) → vết xong (`done`), vẽ theo state; giữ tới khi mã `focus` đổi để không bám
 *   con trỏ lại;
 * - mã `focus` mất (bạn thả, `focus null` tới trước state mới) → vết "vừa thả" (`released`): giữ
 *   nhóm ở chỗ thả cuối tới khi state đổi hoặc quá `LINGER_MS` (thả lại đúng chỗ cũ thì state không
 *   đổi) → khỏi giật về chỗ cũ rồi mới nhảy tới chỗ mới.
 */

/** Giữ nhóm vừa thả ở chỗ cũ tối đa ngần này (ms) khi chờ state mới. */
export const LINGER_MS = 700;

export interface HoldTrack {
  /** sessionId người cầm. */
  id: string;
  /** Mã `focus` của lần cầm này. */
  target: string;
  /** Nhóm (mảnh-mốc) đang cầm. */
  group: number;
  /** Điểm nắm = tay − gốc mảnh-mốc (đơn vị bàn). */
  dx: number;
  dy: number;
  /** Góc khi kéo (đã xoay trong lúc kéo), không có = góc trong state. */
  rot: number | undefined;
  /** Tư thế mảnh-mốc trong state lúc bắt đầu cầm (`null` = nhóm không hợp lệ). */
  base: Pose | null;
  /** Đã thả xong theo state: vẽ theo state. */
  done: boolean;
  /** Vừa mất mã `focus`: giờ + state lúc đó. */
  released: { at: number; game: JigsawState } | null;
}

/**
 * Mã `focus` từ máy khác chỉ được tin khi trỏ tới nhóm rời có thật của ván hiện tại: `parseJigsawFocus`
 * nhận mọi nhóm 0..107 bất kể độ khó, nên nhóm ≥ số mảnh, không phải mảnh-mốc (`group[g] !== g`),
 * đã khoá, hoặc đúng nhóm mình đang cầm (`own`) → bỏ qua (không vẽ, không chặn).
 */
export function isPeerGroupValid(game: JigsawState, g: number, own: number | null = null): boolean {
  return (
    Number.isInteger(g) &&
    g >= 0 &&
    g < game.group.length &&
    game.group[g] === g &&
    game.placed[g] !== true &&
    g !== own
  );
}

/** Tư thế mảnh-mốc `g` nếu `g` đang là nhóm rời (mảnh-mốc, chưa khoá); không thì `null`. */
export function anchorPose(game: JigsawState, g: number): Pose | null {
  if (!isPeerGroupValid(game, g)) return null;
  return { x: game.x[g] ?? 0, y: game.y[g] ?? 0, rot: game.rot[g] ?? 0 };
}

const samePose = (a: Pose | null, b: Pose | null) =>
  a !== null && b !== null && a.x === b.x && a.y === b.y && a.rot === b.rot;

/**
 * Cập nhật các vết theo bản chụp `focus` (sessionId → mã), tập người còn trong phòng (không gồm
 * mình), state hiện tại, giờ `now` (ms) và nhóm mình đang cầm (`own`, nhóm đó không nhận vết của bạn).
 * Trả mảng mới (vết cũ không bị sửa).
 */
export function updateHolds(
  prev: readonly HoldTrack[],
  focus: Readonly<Record<string, string>>,
  peers: ReadonlySet<string>,
  game: JigsawState,
  now: number,
  own: number | null = null,
): HoldTrack[] {
  const out: HoldTrack[] = [];
  const seen = new Set<string>();
  for (const id of peers) {
    const target = focus[id];
    const f = target === undefined ? null : parseJigsawFocus(target);
    if (!f || target === undefined) continue;
    seen.add(id);
    const old = prev.find((t) => t.id === id);
    if (old && old.target === target && old.released === null) {
      // Cùng lần cầm: xong khi mảnh-mốc trong state đã khác lúc bắt đầu (bạn đã thả).
      if (!old.done && !samePose(anchorPose(game, old.group), old.base)) {
        out.push({ ...old, done: true });
      } else {
        out.push(old);
      }
      continue;
    }
    const base = f.group === own ? null : anchorPose(game, f.group);
    out.push({
      id,
      target,
      group: f.group,
      dx: f.dx,
      dy: f.dy,
      rot: f.rot,
      base,
      done: base === null,
      released: null,
    });
  }
  for (const old of prev) {
    if (seen.has(old.id) || old.done) continue;
    if (old.released === null) {
      out.push({ ...old, released: { at: now, game } });
    } else if (old.released.game === game && now - old.released.at <= LINGER_MS) {
      out.push(old);
    }
  }
  return out;
}

/** Vết còn phải vẽ theo tay bạn (chưa xong, chưa hết hạn chờ). */
export function liveHolds(tracks: readonly HoldTrack[], game: JigsawState, now: number) {
  return tracks.filter(
    (t) =>
      !t.done &&
      (t.released === null || (t.released.game === game && now - t.released.at <= LINGER_MS)),
  );
}

/** Nhóm (mảnh-mốc) bạn đang cầm → sessionId người cầm (vết chưa thả). */
export function heldGroups(tracks: readonly HoldTrack[]): Map<number, string> {
  const out = new Map<number, string>();
  for (const t of tracks) if (!t.done && t.released === null) out.set(t.group, t.id);
  return out;
}

/** Tư thế mảnh-mốc theo con trỏ bạn (đơn vị mảnh) và điểm nắm. */
export function poseFromCursor(track: HoldTrack, game: JigsawState, cx: number, cy: number): Pose {
  return {
    x: cx * 100 - track.dx,
    y: cy * 100 - track.dy,
    rot: track.rot ?? game.rot[track.group] ?? 0,
  };
}
