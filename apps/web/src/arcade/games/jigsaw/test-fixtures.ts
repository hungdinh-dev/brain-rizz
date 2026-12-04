import {
  applyJigsaw,
  createJigsawState,
  type JigsawAction,
  type JigsawDifficulty,
  type JigsawState,
  jigsawHome,
  jigsawLayout,
} from "@brain-rizz/arcade";

/*
 * Ván mẫu cho test Ghép Tranh phía web (chỉ test import file này). Dựng bằng chính reducer dùng chung
 * nên luôn khớp luật hiện hành.
 */

export const T0 = 1_000_000;

export function fresh(difficulty: JigsawDifficulty = 0, seed = 11): JigsawState {
  return createJigsawState({ picture: "cat-garden", difficulty, seed }, T0);
}

/** Áp hành động, phải hợp lệ. */
export function act(state: JigsawState, action: JigsawAction, seat = 0, now = T0 + 1_000) {
  const r = applyJigsaw(state, action, seat, now);
  if (!r.ok) throw new Error(`hành động bị từ chối: ${r.error}`);
  return r;
}

/** Thả mảnh `i` (đang là nhóm lẻ) vào đúng chỗ trên bảng. */
export function placeHome(state: JigsawState, i: number, seat = 0, now = T0 + 1_000) {
  const home = jigsawHome(jigsawLayout(state.difficulty), i);
  return act(state, { type: "drop", group: i, x: home.x, y: home.y, rot: 0 }, seat, now);
}

/**
 * Ván có nhóm hai mảnh 0 + 1 (ngoài bảng): thử các seed tới khi thả mảnh 1 sát phải mảnh 0 ra sự
 * kiện `snap` (mảnh 0 nằm quá sát mép phải bàn thì reducer kẹp, không dính).
 */
export function withPair(difficulty: JigsawDifficulty = 0): JigsawState {
  const layout = jigsawLayout(difficulty);
  for (let seed = 1; seed < 200; seed++) {
    const s = fresh(difficulty, seed);
    if ((s.rot[0] ?? 0) !== 0 || (s.rot[1] ?? 0) !== 0) continue;
    const x = (s.x[0] ?? 0) + layout.pieceW;
    const y = s.y[0] ?? 0;
    const r = applyJigsaw(s, { type: "drop", group: 1, x, y }, 0, T0 + 1_000);
    if (r.ok && r.event?.kind === "snap") return r.state;
  }
  throw new Error("không dựng được nhóm mẫu");
}

/** Ghép xong cả ván (Dễ): thả từng mảnh về đúng chỗ. */
export function solveAll(state: JigsawState): JigsawState {
  let s = state;
  for (let i = 0; i < s.group.length; i++) {
    if (s.group[i] !== i || s.placed[i]) continue;
    s = placeHome(s, i).state;
  }
  return s;
}
