import type { CoopGameModule } from "../coop/types";
import {
  applyJigsaw,
  createJigsawState,
  type JigsawAction,
  JigsawActionSchema,
  type JigsawParams,
  JigsawParamsSchema,
  type JigsawState,
  jigsawResult,
} from "./state";
import { JIGSAW_MAX_PIECES } from "./types";

/**
 * Ghép Tranh chơi chung (ADR 0022, CR-031): mô-đun co-op chạy trên phòng `arcade` của server. Luật
 * nằm ở reducer `applyJigsaw` (dùng chung với chơi một mình); mô-đun chỉ nối vào hợp đồng
 * `CoopGameModule`: ghế người chơi (`actor.index`) ghi vào `lastBy`, sự kiện kèm `actor.id`.
 *
 * Sự kiện phòng: `"snap"` / `"place"` / `"solved"` với `data: { group }` (nhóm kết quả sau gộp),
 * `"reset"` không kèm dữ liệu.
 *
 * **Đang kéo** (ADR 0022 mục 3) đi bằng tin tạm, không vào state: lúc nhấc nhóm gửi `focus` mã
 * `jigsawFocusTarget(group, dx, dy)`; con trỏ mặt `"table"` mang vị trí tay; thả thì gửi `drop` rồi
 * `focus` `null`. Máy khác đặt mảnh-mốc của nhóm ở `con trỏ·100 − (dx, dy)`.
 *
 * Mặt chơi cho con trỏ: `"table"` — x, y theo **mảnh** (= đơn vị bàn / 100), cùng gốc với bảng.
 */

export const JIGSAW_COOP_SURFACES = ["table"] as const;

/** Bù cộng vào `dx`, `dy` của mã `focus` để không âm: mã nhận `dx`, `dy` ∈ [−2000, 2000]. */
export const JIGSAW_FOCUS_BIAS = 2000;

/** Nhóm người khác đang cầm, đọc từ mã `focus`. */
export interface JigsawFocus {
  /** Nhóm (mảnh-mốc) đang cầm. */
  group: number;
  /** Điểm nắm = vị trí tay − gốc mảnh-mốc, đơn vị bàn (1/100 mảnh). */
  dx: number;
  dy: number;
  /** Góc nhóm lúc kéo nếu đã xoay trong lúc kéo (Chuyên gia); không có = góc trong state. */
  rot?: number;
}

const clampGrip = (n: number) =>
  Math.min(Math.max(Math.round(n), -JIGSAW_FOCUS_BIAS), JIGSAW_FOCUS_BIAS) + JIGSAW_FOCUS_BIAS;

/**
 * Mã `focus` khi nhấc nhóm `group` với điểm nắm `(dx, dy)` (đơn vị bàn, tính từ gốc mảnh-mốc; kẹp
 * về ±`JIGSAW_FOCUS_BIAS`). Dạng `g<nhóm>-<dx+bù>-<dy+bù>`, thêm `-r<góc>` nếu truyền `rot`
 * (vd. `"g12-2150-1980"`, `"g107-4000-0-r3"`); tối đa 17 ký tự, khớp `ArcadeFocusSchema`.
 */
export function jigsawFocusTarget(group: number, dx: number, dy: number, rot?: number): string {
  const base = `g${group}-${clampGrip(dx)}-${clampGrip(dy)}`;
  return rot === undefined ? base : `${base}-r${((rot % 4) + 4) % 4}`;
}

/** Đọc mã `focus`; mã lạ (không phải của Ghép Tranh, nhóm/điểm nắm ngoài khoảng) → `null`. */
export function parseJigsawFocus(target: string | null): JigsawFocus | null {
  if (target === null) return null;
  const m = /^g(\d{1,3})-(\d{1,4})-(\d{1,4})(?:-r([0-3]))?$/.exec(target);
  if (!m) return null;
  const group = Number(m[1]);
  const ex = Number(m[2]);
  const ey = Number(m[3]);
  const limit = 2 * JIGSAW_FOCUS_BIAS;
  if (group >= JIGSAW_MAX_PIECES || ex > limit || ey > limit) return null;
  const focus: JigsawFocus = {
    group,
    dx: ex - JIGSAW_FOCUS_BIAS,
    dy: ey - JIGSAW_FOCUS_BIAS,
  };
  if (m[4] !== undefined) focus.rot = Number(m[4]);
  return focus;
}

export const jigsawCoop: CoopGameModule<JigsawState, JigsawAction, JigsawParams> = {
  id: "jigsaw",
  // Mở ván một mình rồi mời bạn vào giữa chừng được.
  minPlayers: 1,
  maxPlayers: 4,
  paramsSchema: JigsawParamsSchema,
  actionSchema: JigsawActionSchema,

  create(params, ctx) {
    return createJigsawState(params, ctx.now);
  },

  apply(state, action, actor, ctx) {
    const res = applyJigsaw(state, action, actor.index, ctx.now);
    if (!res.ok) return res;
    if (!res.event) return { ok: true, state: res.state };
    const { kind, group } = res.event;
    return {
      ok: true,
      state: res.state,
      event:
        group === undefined
          ? { kind, actor: actor.id }
          : { kind, actor: actor.id, data: { group } },
    };
  },

  result(state) {
    return jigsawResult(state);
  },
};
