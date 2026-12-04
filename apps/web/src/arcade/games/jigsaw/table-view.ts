import type { JigsawLayout, JigsawState } from "@brain-rizz/arcade";
import { approach, CURSOR_STALE_MS, cursorBus } from "@/arcade/coop/cursor-bus";
import { SURFACE_TABLE, toTableCursor } from "./cursor-surfaces";
import {
  cellCenter,
  dropOrigin,
  type GroupInfo,
  type GroupKind,
  groupKind,
  groupsOf,
  memberPose,
  type Pose,
  readingOrder,
  rotateGrip,
  toPieceLocal,
  topHit,
} from "./geometry";
import { type HoldTrack, liveHolds, poseFromCursor } from "./peer-holds";
import {
  type ArtColors,
  type PieceShape,
  paintPiece,
  pieceOrigin,
  readArtColors,
  rimBand,
  rimResolution,
  shapePath,
  sizePieceCanvas,
} from "./piece-art";
import {
  clampView,
  countOffscreen,
  edgeScroll,
  fitView,
  initialView,
  NO_OFFSCREEN,
  type Offscreen,
  type Point,
  panBy,
  pinchMinZoom,
  revealPoint,
  type Size,
  sameOffscreen,
  toBoard,
  toScreen,
  type View,
  type ViewFrame,
  type ViewMode,
  viewAfterResize,
  visibleArea,
  ZOOM_MAX,
  ZOOM_STEP,
  zoomAt,
} from "./viewport";

/*
 * Bàn ghép tranh chạy thẳng trên DOM (ADR 0022 mục 4, ui-ux 6.15): mỗi mảnh một canvas 2D vẽ sẵn,
 * di chuyển bằng CSS `transform`; lớp bàn `transform` để phóng / lướt. Kéo mảnh, lướt, chụm, con lăn,
 * phím đều xử lý ở đây bằng sự kiện gốc + requestAnimationFrame — React KHÔNG render lại mỗi lần
 * di chuột (108 mảnh vẫn mượt). React chỉ đưa state ván / tuỳ chọn vào (`setGame`, `setOptions`…) và
 * nhận sự kiện ra (`TableEvents`).
 */

/** Kéo quá ngần này (px) mới nhấc mảnh / mới tính là lướt. */
const DRAG_SLOP = 6;
/** Chạm nhẹ: nhả trước ngần này (ms) mà không kéo. */
const TAP_MS = 250;
/** Nhấn giữ (ms) không kéo: Chuyên gia xoay ngược chiều. */
const LONG_PRESS_MS = 500;
/** Chạm đúp chỗ trống trong ngần này (ms), cách nhau ≤ 30 px: phóng ×2. */
const DOUBLE_TAP_MS = 320;
/** Chạm theo viền nới ra ngần này (px màn hình) mỗi phía. */
const HIT_SLOP_PX = 6;
/** Điện thoại: mảnh nhổ lên lệch ngần này (px) cho ngón tay khỏi che. */
const TOUCH_LIFT_PX = 8;
/** Mảnh nhỏ hơn ngần này (px) trên màn cảm ứng: chạm = phóng tới 36 px, chưa nhấc. */
const TINY_PIECE_PX = 28;
/** Bàn phím: mũi tên dời 1/4 mảnh, Shift + mũi tên 1 mảnh. */
const KEY_STEP = 25;
/** Lướt tới chip mép: 280 ms `ease-glide`. */
const GLIDE_MS = 280;
/** Hằng nội suy (ms) nhóm bạn cầm — như con trỏ (`CursorLayer`) để mảnh và mũi tên đi cùng nhau. */
const PEER_TAU_MS = 70;
/** Nháy viền khi mảnh vừa hít (ms). */
const FLASH_MS = 320;
/** Dừng phóng ngần này (ms) mới vẽ lại bitmap mảnh khi bậc mép bìa đổi (`rimBand`). */
const RIM_SETTLE_MS = 150;

const pixelRatio = () => (typeof window === "undefined" ? 1 : window.devicePixelRatio || 1);

export interface TableViewInfo {
  /** Mức phóng (px / đơn vị bàn). */
  z: number;
  offscreen: Offscreen;
}

export type TableAnnounce =
  | { type: "picked"; count: number }
  | { type: "rotated"; deg: number }
  | { type: "focus"; kind: GroupKind; peer: string | null };

/** Sự kiện bàn gửi ra cho màn chơi. */
export interface TableEvents {
  /** Thả nhóm: gốc mảnh-mốc `(x, y)` (số nguyên), `rot` khi đã xoay trong lúc kéo. */
  drop(group: number, x: number, y: number, rot: number | undefined): void;
  /** Xoay nhóm tại chỗ (`turns` = 1 thuận, 3 ngược). */
  rotate(group: number, turns: number): void;
  /** Nhấc nhóm / điểm nắm đổi (xoay lúc kéo): chơi chung gửi `focus`. */
  lift(group: number, grip: Point, rot: number | undefined, touch: boolean): void;
  /** Hết kéo (đã thả hoặc huỷ). */
  release(): void;
  /** Mảnh đang chọn đổi (nút Xoay / phím R). */
  select(piece: number | null): void;
  /** Chạm vào nhóm bạn đang cầm (màn chơi hiện toast; toast tự được đọc nên bàn không đọc thêm). */
  blocked(peer: string): void;
  view(info: TableViewInfo): void;
  announce(msg: TableAnnounce): void;
  /** Lần đầu kéo mảnh (tắt dải gợi ý). */
  firstDrag(): void;
  /** Phím tắt công cụ: G / P / E. */
  shortcut(tool: "ghost" | "reference" | "edges"): void;
}

export interface TableOptions {
  /** Được nhấc / xoay mảnh (tắt khi đang nối phòng, đã xong). */
  interactive: boolean;
  /** Chỉ hiện nhóm có mảnh viền. */
  edgesOnly: boolean;
  motion: boolean;
  /** Bố cục điện thoại (khung nhìn ban đầu). */
  compact: boolean;
  /** Nhận phím tắt cả trang (tắt khi màn thắng / lỗi). */
  shortcuts: boolean;
}

export interface TablePeer {
  name: string;
  color: string;
}

export interface TableElements {
  viewport: HTMLDivElement;
  world: HTMLDivElement;
  ghost: HTMLDivElement;
  pieces: HTMLDivElement;
  overlay: HTMLDivElement;
}

interface Press {
  pointerId: number;
  piece: number;
  group: number;
  sx: number;
  sy: number;
  t0: number;
  touch: boolean;
  timer: ReturnType<typeof setTimeout> | undefined;
  /** Nhấn giữ đã xoay: nhả ra không tính chạm. */
  used: boolean;
}

interface Drag {
  pointerId: number | null;
  group: number;
  members: number[];
  /** Điểm nắm = tay − gốc mảnh-mốc (đơn vị bàn). */
  grip: Point;
  rot: number;
  /** Góc lúc nhấc (thả mà góc khác thì gửi `rot`). */
  rot0: number;
  /** Tư thế mảnh-mốc lúc nhấc (Esc / huỷ thì về đây). */
  origin: Pose;
  /** Điểm màn hình của tay (px trong khung bàn). */
  screen: Point;
  /** Tay theo đơn vị bàn. */
  hand: Point;
  touch: boolean;
  keyboard: boolean;
}

interface Pan {
  pointerId: number;
  sx: number;
  sy: number;
  lx: number;
  ly: number;
  t0: number;
  moved: boolean;
  touch: boolean;
  /** Chạm vào mảnh quá nhỏ: nhả ra không kéo thì phóng tới 36 px. */
  zoomTap: boolean;
}

interface Pinch {
  ids: [number, number];
  d0: number;
  mid0: Point;
  v0: View;
  min: number;
}

interface Glide {
  from: View;
  to: View;
  t0: number;
}

/** Thông tin vẽ đã ghi lần cuối của một mảnh (bỏ qua ghi DOM khi không đổi). */
interface PieceDom {
  canvas: HTMLCanvasElement;
  overlay: SVGSVGElement | null;
  transform: string;
  /** Góc hiển thị cộng dồn (độ) để chuyển động xoay đi đường ngắn. */
  deg: number;
  rot: number;
  z: number;
  hidden: boolean;
  ease: boolean;
  look: "loose" | "placed" | "skeleton" | null;
  classes: string;
  line: string;
}

const SVG_NS = "http://www.w3.org/2000/svg";

export class TableView {
  private readonly els: TableElements;
  private readonly layout: JigsawLayout;
  private readonly shapes: readonly PieceShape[];
  private readonly events: TableEvents;
  private readonly dom: PieceDom[];
  private readonly hitCtx: CanvasRenderingContext2D | null;
  private readonly ro: ResizeObserver;

  private game: JigsawState;
  private groups: Map<number, GroupInfo>;
  private picture: HTMLCanvasElement | null = null;
  private colors: ArtColors;
  private opts: TableOptions = {
    interactive: true,
    edgesOnly: false,
    motion: true,
    compact: true,
    shortcuts: true,
  };

  private holds: readonly HoldTrack[] = [];
  private peers: ReadonlyMap<string, TablePeer> = new Map();
  /** Tư thế nội suy của nhóm bạn cầm (khoá = sessionId + mã focus). */
  private holdPose = new Map<string, Pose>();
  /** Nhóm → tư thế mảnh-mốc ghi đè trong khung hình này (mình kéo / bạn cầm / vừa thả). */
  private override = new Map<number, Pose>();
  /** Nhóm bạn đang cầm → sessionId. */
  private heldBy = new Map<number, string>();
  private badges = new Map<string, HTMLDivElement>();

  private view: View = { z: 1, tx: 0, ty: 0 };
  private size: Size = { width: 0, height: 0 };
  private sized = false;
  /** Cỡ khung + bố cục lúc tính khung nhìn đầu gần nhất. */
  private basis: ViewFrame | null = null;
  /** Cỡ khung + bố cục mà `view` đang đặt cho (đổi cỡ thì giữ điểm giữa theo khung này). */
  private laidOut: ViewFrame | null = null;
  /** Khung nhìn theo khung nhìn đầu / vừa màn / người chơi tự chỉnh (quyết cách đổi cỡ khung). */
  private mode: ViewMode = "initial";
  /** Độ phân giải bitmap mảnh (px / đơn vị bàn). */
  private readonly r: number;
  /** Dải mép bìa đang vẽ trong bitmap (đơn vị bàn, `rimBand`); 0 = chưa vẽ. */
  private rim = 0;
  private rimZ = 0;
  private rimTimer: ReturnType<typeof setTimeout> | null = null;
  /** Khung đổi cỡ / đổi bố cục: xử lý gộp ở khung hình kế tiếp. */
  private resizePending = false;
  private info: TableViewInfo = { z: 1, offscreen: NO_OFFSCREEN };

  private pointers = new Map<number, Point & { touch: boolean }>();
  private press: Press | null = null;
  private drag: Drag | null = null;
  private pan: Pan | null = null;
  private pinch: Pinch | null = null;
  private glide: Glide | null = null;
  /** Vừa thả: giữ tư thế thả tới khi state mới về (khỏi nháy về chỗ cũ một khung hình). */
  private dropped: { group: number; pose: Pose; at: number } | null = null;
  private lastTap: { t: number; x: number; y: number } | null = null;
  private space = false;
  private hover: number | null = null;
  private selected: number | null = null;
  /** Nhóm đang focus bằng phím (mảnh-mốc). */
  private focusGroup: number | null = null;
  private topZ = 0;
  private frame = 0;
  private lastFrame = 0;
  private viewDirty = true;
  private firstDragSent = false;
  private flashTimers = new Map<number, ReturnType<typeof setTimeout>>();
  private destroyed = false;
  private readonly offActivity: () => void;

  constructor(
    els: TableElements,
    layout: JigsawLayout,
    shapes: readonly PieceShape[],
    game: JigsawState,
    r: number,
    events: TableEvents,
    opts: TableOptions,
  ) {
    this.els = els;
    this.layout = layout;
    this.shapes = shapes;
    this.events = events;
    this.opts = opts;
    this.r = r;
    this.game = game;
    this.groups = groupsOf(layout, game);
    this.colors = readArtColors();
    this.hitCtx = document.createElement("canvas").getContext("2d");

    els.pieces.replaceChildren();
    els.overlay.replaceChildren();
    // Chưa đo được khung (cỡ 0 lúc mới gắn): ẩn lớp bàn tới khi có khung nhìn ban đầu, khỏi một khung
    // hình bàn ở 100 % lệch góc.
    els.world.style.visibility = "hidden";
    this.dom = shapes.map((_, i) => {
      const canvas = document.createElement("canvas");
      canvas.className = "jg-piece";
      canvas.setAttribute("aria-hidden", "true");
      els.pieces.append(canvas);
      this.topZ = Math.max(this.topZ, i + 2);
      return {
        canvas,
        overlay: null,
        transform: "",
        deg: (game.rot[i] ?? 0) * 90,
        rot: game.rot[i] ?? 0,
        z: -1,
        hidden: false,
        ease: false,
        look: null,
        classes: "",
        line: "",
      };
    });

    const vp = els.viewport;
    vp.addEventListener("pointerdown", this.onPointerDown);
    vp.addEventListener("pointermove", this.onPointerMove);
    vp.addEventListener("pointerup", this.onPointerUp);
    vp.addEventListener("pointercancel", this.onPointerCancel);
    vp.addEventListener("pointerleave", this.onPointerLeave);
    vp.addEventListener("wheel", this.onWheel, { passive: false });
    vp.addEventListener("contextmenu", this.onContextMenu);
    vp.addEventListener("keydown", this.onKeyDown);
    vp.addEventListener("focus", this.onFocus);
    vp.addEventListener("blur", this.onBlur);
    window.addEventListener("keydown", this.onWindowKey);
    window.addEventListener("keyup", this.onWindowKeyUp);
    // Con trỏ bạn đang cầm nhóm di chuyển: chạy vòng khung hình để nhóm bám theo.
    this.offActivity = cursorBus.onActivity(() => {
      if (this.holds.length > 0) this.schedule();
    });
    this.ro = new ResizeObserver(() => this.measure());
    this.ro.observe(vp);
    // Đo được khung thì `measure` đã đặt cỡ + vẽ mảnh theo mức phóng đầu; chưa thì vẽ theo 100 %.
    this.measure();
    if (this.rim === 0) this.applyRim();
    this.sync();
    // Chốt kiểu (style) với tư thế đầu ngay. `measure` đã buộc tính kiểu lúc mảnh chưa có `transform`;
    // lần `sync` sau gắn `jg-ease` (trượt `transform`) thì mọi mảnh trượt từ góc bảng vào (F5 / mở
    // ván thấy một đống mảnh ở góc trên-trái).
    void this.els.pieces.getBoundingClientRect();
  }

  destroy() {
    this.destroyed = true;
    const vp = this.els.viewport;
    vp.removeEventListener("pointerdown", this.onPointerDown);
    vp.removeEventListener("pointermove", this.onPointerMove);
    vp.removeEventListener("pointerup", this.onPointerUp);
    vp.removeEventListener("pointercancel", this.onPointerCancel);
    vp.removeEventListener("pointerleave", this.onPointerLeave);
    vp.removeEventListener("wheel", this.onWheel);
    vp.removeEventListener("contextmenu", this.onContextMenu);
    vp.removeEventListener("keydown", this.onKeyDown);
    vp.removeEventListener("focus", this.onFocus);
    vp.removeEventListener("blur", this.onBlur);
    window.removeEventListener("keydown", this.onWindowKey);
    window.removeEventListener("keyup", this.onWindowKeyUp);
    this.ro.disconnect();
    this.offActivity();
    cancelAnimationFrame(this.frame);
    if (this.rimTimer) clearTimeout(this.rimTimer);
    if (this.press?.timer) clearTimeout(this.press.timer);
    for (const t of this.flashTimers.values()) clearTimeout(t);
    if (this.drag) this.events.release();
    // Trả bộ nhớ bitmap ngay (điện thoại giới hạn tổng bộ nhớ canvas).
    for (const d of this.dom) {
      d.canvas.width = 0;
      d.canvas.height = 0;
    }
    this.els.pieces.replaceChildren();
    this.els.overlay.replaceChildren();
  }

  // ------------------------------------------------------------------ vào từ React

  setGame(game: JigsawState) {
    if (game === this.game) return;
    const prev = this.game;
    this.game = game;
    this.groups = groupsOf(this.layout, game);
    this.dropped = null;
    // Nhóm đang kéo không còn (bị gộp / khoá bởi người khác): thả tay, vẽ theo state.
    if (
      this.drag &&
      (game.group[this.drag.group] !== this.drag.group || game.placed[this.drag.group])
    ) {
      this.endDrag(false);
    }
    if (game.seed !== prev.seed || game.startedAt !== prev.startedAt) {
      this.selected = null;
      this.focusGroup = null;
    }
    // Nhóm đổi chỗ (mình / bạn thả, xoay) lên trên cùng; mảnh vừa khoá / vừa dính nháy viền.
    const bumped = new Set<number>();
    const flash: number[] = [];
    for (let i = 0; i < game.group.length; i++) {
      const g = game.group[i] ?? i;
      const moved =
        game.x[i] !== prev.x[i] || game.y[i] !== prev.y[i] || game.rot[i] !== prev.rot[i];
      if (moved || g !== prev.group[i]) bumped.add(g);
      if ((game.placed[i] && !prev.placed[i]) || (g !== prev.group[i] && !game.placed[i])) {
        flash.push(i);
      }
    }
    for (const g of bumped) this.raise(g);
    // Mảnh khoá / mở khoá (rải lại): vẽ lại kiểu mảnh.
    for (let i = 0; i < this.dom.length; i++) {
      if (game.placed[i] !== prev.placed[i]) this.paint(i);
    }
    if (flash.length > 0 && game.seed === prev.seed) this.flash(flash);
    this.sync();
  }

  setHolds(holds: readonly HoldTrack[], peers: ReadonlyMap<string, TablePeer>) {
    this.holds = holds;
    this.peers = peers;
    for (const t of holds) if (!t.done && t.released === null) this.raise(t.group);
    this.sync();
    this.schedule();
  }

  setOptions(opts: TableOptions) {
    const prev = this.opts;
    this.opts = opts;
    if (!opts.interactive && this.drag) this.cancelDrag();
    if (
      prev.edgesOnly !== opts.edgesOnly ||
      prev.motion !== opts.motion ||
      prev.compact !== opts.compact
    ) {
      this.viewDirty = true;
    }
    // Điện thoại ⇄ máy tính: xét tính lại khung nhìn đầu (gộp với đổi cỡ khung ở khung hình sau).
    if (prev.compact !== opts.compact && this.sized) this.resizePending = true;
    this.sync();
    this.schedule();
  }

  setPicture(picture: HTMLCanvasElement | null) {
    if (this.picture === picture) return;
    this.picture = picture;
    if (picture) {
      picture.className = "jg-ghost-canvas";
      picture.style.width = `${this.layout.boardW}px`;
      picture.style.height = `${this.layout.boardH}px`;
      this.els.ghost.replaceChildren(picture);
    } else {
      this.els.ghost.replaceChildren();
    }
    this.paintAll();
  }

  /** Đổi sáng / tối: vẽ lại mảnh (viền, bóng theo chế độ). */
  repaint() {
    this.colors = readArtColors();
    this.paintAll();
  }

  zoomBy(factor: number) {
    const c = { x: this.size.width / 2, y: this.size.height / 2 };
    this.setView(zoomAt(this.view, this.view.z * factor, c.x, c.y));
  }

  zoomIn() {
    this.zoomBy(ZOOM_STEP);
  }

  zoomOut() {
    this.zoomBy(1 / ZOOM_STEP);
  }

  /** Nút "Vừa màn": cả bàn vừa phần còn thấy; đổi cỡ khung sau đó thì vừa màn lại. */
  fit() {
    this.glideTo(fitView(this.layout, this.size, this.opts.compact));
    this.mode = "fit";
  }

  /** Chip mép: lướt 70 % khung nhìn về phía đó. */
  glideBy(dir: "left" | "right" | "below") {
    const dx =
      dir === "left" ? this.size.width * 0.7 : dir === "right" ? -this.size.width * 0.7 : 0;
    const dy = dir === "below" ? -this.visible().height * 0.6 : 0;
    this.glideTo(panBy(this.view, dx, dy));
  }

  /** Nút Xoay / phím R ngoài lúc kéo: xoay nhóm đang chọn. */
  rotateSelected(turns: number) {
    if (this.drag) {
      this.rotateCarried(turns);
      return;
    }
    const g = this.currentTarget();
    if (g === null || !this.layout.rotates || !this.opts.interactive) return;
    this.events.rotate(g, turns);
    this.events.announce({ type: "rotated", deg: turns === 3 ? -90 : 90 * turns });
  }

  get dragging(): boolean {
    return this.drag !== null;
  }

  /** Điểm màn hình → con trỏ chơi chung (mặt `"table"`, đơn vị mảnh). */
  cursorSpot(cx: number, cy: number): Point | null {
    return toTableCursor(this.view, this.els.viewport.getBoundingClientRect(), cx, cy);
  }

  /** Con trỏ chơi chung → điểm màn hình (dùng cho `CursorLayer`). */
  cursorPoint(x: number, y: number): Point {
    const rect = this.els.viewport.getBoundingClientRect();
    const p = toScreen(this.view, x * 100, y * 100);
    return {
      x: Math.min(Math.max(rect.left + p.x, rect.left + 6), rect.right - 6),
      y: Math.min(Math.max(rect.top + p.y, rect.top + 6), rect.bottom - 6),
    };
  }

  // ------------------------------------------------------------------ vẽ

  private paintAll() {
    for (let i = 0; i < this.dom.length; i++) this.paint(i);
  }

  private paint(i: number) {
    const d = this.dom[i];
    const shape = this.shapes[i];
    if (!d || !shape) return;
    const look = !this.picture ? "skeleton" : this.game.placed[i] ? "placed" : "loose";
    d.look = look;
    paintPiece(d.canvas, shape, this.layout, look, this.picture, this.colors, this.rim);
  }

  /**
   * Mép bìa vẽ sẵn trong bitmap: mức phóng đổi bậc (`rimBand`) thì đặt lại cỡ canvas (lề nới theo mép)
   * và vẽ lại mọi mảnh. Gọi lúc mở bàn và khi người chơi dừng phóng (`queueRim`).
   */
  private applyRim() {
    const band = rimBand(this.view.z, pixelRatio());
    if (band === this.rim) return;
    this.rim = band;
    this.rimZ = this.view.z;
    const r = rimResolution(this.shapes, this.r, band);
    for (let i = 0; i < this.dom.length; i++) {
      const d = this.dom[i];
      const shape = this.shapes[i];
      if (d && shape) sizePieceCanvas(d.canvas, this.layout, shape, r, band);
    }
    this.paintAll();
  }

  /** Mức phóng vừa đổi: bậc mép khác bậc đang vẽ thì hẹn vẽ lại khi dừng phóng (đếm lại từ đầu). */
  private noteZoom(z: number) {
    if (z === this.rimZ) return;
    this.rimZ = z;
    if (this.rimTimer === null && rimBand(z, pixelRatio()) === this.rim) return;
    if (this.rimTimer) clearTimeout(this.rimTimer);
    this.rimTimer = setTimeout(this.settleRim, RIM_SETTLE_MS);
  }

  private readonly settleRim = () => {
    this.rimTimer = null;
    if (this.destroyed) return;
    // Đang kéo mảnh / lướt bàn / chụm / bàn tự lướt: chưa vẽ lại (vẽ 108 mảnh giữa chừng là giật).
    if (this.drag || this.pan || this.pinch || this.glide) {
      this.rimTimer = setTimeout(this.settleRim, RIM_SETTLE_MS);
      return;
    }
    this.applyRim();
  };

  private raise(g: number) {
    const info = this.groups.get(g);
    if (!info || info.placed) return;
    this.topZ += 1;
    for (const m of info.members) {
      const d = this.dom[m];
      if (d) d.z = this.topZ;
    }
  }

  private flash(pieces: number[]) {
    if (!this.opts.motion) return;
    for (const i of pieces) {
      const ov = this.overlayOf(i);
      ov.classList.remove("fx-jigsaw-flash");
      // Đọc layout để chạy lại hoạt ảnh lần nữa.
      void ov.getBoundingClientRect();
      ov.classList.add("fx-jigsaw-flash");
      const old = this.flashTimers.get(i);
      if (old) clearTimeout(old);
      this.flashTimers.set(
        i,
        setTimeout(() => {
          ov.classList.remove("fx-jigsaw-flash");
          this.flashTimers.delete(i);
        }, FLASH_MS),
      );
    }
  }

  private overlayOf(i: number): SVGSVGElement {
    const d = this.dom[i] as PieceDom;
    if (d.overlay) return d.overlay;
    const shape = this.shapes[i] as PieceShape;
    const svg = document.createElementNS(SVG_NS, "svg");
    svg.setAttribute("class", "jg-ov");
    svg.setAttribute("aria-hidden", "true");
    svg.setAttribute("width", String(shape.w));
    svg.setAttribute("height", String(shape.h));
    svg.setAttribute("viewBox", `${shape.minX} ${shape.minY} ${shape.w} ${shape.h}`);
    svg.style.transformOrigin = pieceOrigin(this.layout, shape);
    // Lót (viền đôi cho vòng focus) → viền trạng thái → viền loé khi hít.
    for (const cls of ["jg-ov-halo", "jg-ov-line", "jg-ov-flash"]) {
      const path = document.createElementNS(SVG_NS, "path");
      path.setAttribute("d", shape.d);
      path.setAttribute("class", cls);
      path.setAttribute("vector-effect", "non-scaling-stroke");
      svg.append(path);
    }
    svg.style.transform = d.transform;
    this.els.overlay.append(svg);
    d.overlay = svg;
    return svg;
  }

  /** Tư thế hiển thị của mọi nhóm bị ghi đè trong khung hình này. */
  private computeOverrides(now: number, dt: number) {
    this.override.clear();
    this.heldBy.clear();
    const game = this.game;
    for (const t of liveHolds(this.holds, game, Date.now())) {
      if (t.released === null) this.heldBy.set(t.group, t.id);
      const key = `${t.id}|${t.target}`;
      let pose = this.holdPose.get(key) ?? null;
      if (t.released === null) {
        const c = cursorBus.get(t.id);
        if (c && c.surface === SURFACE_TABLE && now - c.at < CURSOR_STALE_MS) {
          const target = poseFromCursor(t, game, c.x, c.y);
          if (!pose) pose = target;
          else {
            const tau = this.opts.motion ? PEER_TAU_MS : 0;
            pose = {
              x: approach(pose.x, target.x, dt, tau),
              y: approach(pose.y, target.y, dt, tau),
              rot: target.rot,
            };
          }
        } else if (!pose && t.base) {
          pose = { ...t.base, rot: t.rot ?? t.base.rot };
        }
      }
      if (pose) {
        this.holdPose.set(key, pose);
        if (this.drag?.group !== t.group) this.override.set(t.group, pose);
      }
    }
    // Bỏ tư thế của vết đã hết.
    const keep = new Set(this.holds.map((t) => `${t.id}|${t.target}`));
    for (const k of this.holdPose.keys()) if (!keep.has(k)) this.holdPose.delete(k);

    if (this.dropped) {
      if (now - this.dropped.at > 400) this.dropped = null;
      else this.override.set(this.dropped.group, this.dropped.pose);
    }
    const drag = this.drag;
    if (drag) {
      this.override.set(drag.group, {
        x: drag.hand.x - drag.grip.x,
        y: drag.hand.y - drag.grip.y,
        rot: drag.rot,
      });
    }
  }

  /** Ghi tư thế + lớp của mọi mảnh ra DOM (chỉ chỗ đổi). */
  private sync(now = performance.now(), dt = 16) {
    if (this.destroyed) return;
    this.computeOverrides(now, dt);
    const game = this.game;
    const layout = this.layout;
    const drag = this.drag;
    const motion = this.opts.motion;
    for (let i = 0; i < this.dom.length; i++) {
      const d = this.dom[i] as PieceDom;
      const shape = this.shapes[i] as PieceShape;
      const g = game.group[i] ?? i;
      const info = this.groups.get(g);
      const placed = game.placed[i] === true;
      const anchorPose = this.override.get(g);
      const pose: Pose = anchorPose
        ? memberPose(layout, g, i, anchorPose)
        : { x: game.x[i] ?? 0, y: game.y[i] ?? 0, rot: game.rot[i] ?? 0 };

      // Góc cộng dồn: đi đường ngắn nhất (270° → 0° là +90°, không quay ngược 270°).
      if (pose.rot !== d.rot) {
        let delta = (((pose.rot - d.rot) % 4) + 4) % 4;
        if (delta === 3) delta = -1;
        d.deg += delta * 90;
        d.rot = pose.rot;
      }
      const mine = drag?.group === g;
      const peer = this.heldBy.get(g);
      const lifted = mine && !drag?.keyboard;
      const single = (info?.members.length ?? 1) === 1;
      const transform = `translate(${pose.x + shape.minX}px,${pose.y + shape.minY}px) rotate(${d.deg}deg)${lifted && single ? " scale(1.05)" : ""}`;
      // Lần vẽ đầu (mở ván / F5): đặt thẳng chỗ, không trượt từ góc bàn tới.
      const first = d.transform === "";
      if (transform !== d.transform) {
        d.transform = transform;
        d.canvas.style.transform = transform;
        if (d.overlay) d.overlay.style.transform = transform;
      }
      // Đang bám tay (mình / bạn) thì không chuyển động; còn lại trượt nốt tới chỗ mới.
      const ease = motion && !first && !mine && !peer && !this.override.has(g);
      if (ease !== d.ease) {
        d.ease = ease;
        d.canvas.classList.toggle("jg-ease", ease);
        d.overlay?.classList.toggle("jg-ease", ease);
      }
      const hidden = this.opts.edgesOnly && !placed && info?.border !== true;
      if (hidden !== d.hidden) {
        d.hidden = hidden;
        d.canvas.style.display = hidden ? "none" : "";
        if (d.overlay) d.overlay.style.display = hidden ? "none" : "";
      }
      const z = placed ? 1 : mine || peer ? 1_000_000 + d.z : Math.max(2, d.z);
      if (d.canvas.style.zIndex !== String(z)) d.canvas.style.zIndex = String(z);

      const classes = [
        lifted ? "jg-lifted" : "",
        peer ? "jg-peer" : "",
        !lifted && !peer && this.hover !== null && game.group[this.hover] === g && !placed
          ? "jg-hover"
          : "",
      ]
        .filter(Boolean)
        .join(" ");
      if (classes !== d.classes) {
        for (const c of d.classes.split(" ")) if (c) d.canvas.classList.remove(c);
        for (const c of classes.split(" ")) if (c) d.canvas.classList.add(c);
        d.classes = classes;
      }

      // Viền trạng thái: bạn cầm (màu ghế) > focus phím > đang chọn.
      const selectedGroup =
        this.selected !== null && !placed ? (game.group[this.selected] ?? null) : null;
      const line = peer
        ? "peer"
        : this.focusGroup === g && !placed
          ? "focus"
          : selectedGroup === g || mine
            ? "select"
            : "";
      if (line !== d.line) {
        d.line = line;
        if (line || d.overlay) {
          const ov = this.overlayOf(i);
          ov.dataset.line = line;
        }
      }
      if (d.overlay) {
        const color = peer ? (this.peers.get(peer)?.color ?? "") : "";
        if (d.overlay.style.getPropertyValue("--seat") !== color) {
          d.overlay.style.setProperty("--seat", color);
        }
      }
    }
    this.syncBadges();
    this.updateCursor();
  }

  /** Khoá tròn màu ghế ở góc trên-phải nhóm bạn đang cầm. */
  private syncBadges() {
    const want = new Map<string, { group: number; color: string }>();
    for (const [g, id] of this.heldBy) {
      want.set(id, { group: g, color: this.peers.get(id)?.color ?? "" });
    }
    for (const [id, el] of this.badges) {
      if (!want.has(id)) {
        el.remove();
        this.badges.delete(id);
      }
    }
    const inv = 1 / this.view.z;
    for (const [id, { group, color }] of want) {
      let el = this.badges.get(id);
      if (!el) {
        el = document.createElement("div");
        el.className = "jg-lock";
        el.setAttribute("aria-hidden", "true");
        el.innerHTML =
          '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>';
        this.els.overlay.append(el);
        this.badges.set(id, el);
      }
      el.style.backgroundColor = color;
      const info = this.groups.get(group);
      const anchor = this.override.get(group);
      if (!info || !anchor) continue;
      let maxX = Number.NEGATIVE_INFINITY;
      let minY = Number.POSITIVE_INFINITY;
      for (const m of info.members) {
        const p = memberPose(this.layout, group, m, anchor);
        maxX = Math.max(maxX, p.x + this.layout.pieceW);
        minY = Math.min(minY, p.y);
      }
      el.style.transform = `translate(${maxX}px,${minY}px) scale(${inv})`;
    }
  }

  private updateCursor() {
    const vp = this.els.viewport;
    const c =
      this.drag || this.pan?.moved || this.pinch ? "grabbing" : this.hover !== null ? "grab" : "";
    if (vp.dataset.cursor !== c) vp.dataset.cursor = c;
  }

  // ------------------------------------------------------------------ khung nhìn

  private readSize(): Size | null {
    const r = this.els.viewport.getBoundingClientRect();
    return r.width > 0 && r.height > 0 ? { width: r.width, height: r.height } : null;
  }

  private measure() {
    const size = this.readSize();
    if (!size) return;
    const was = this.size;
    this.size = size;
    if (!this.sized) {
      this.sized = true;
      this.view = clampView(initialView(this.layout, size, this.opts.compact), this.layout, size);
      this.basis = { size, compact: this.opts.compact };
      this.laidOut = this.basis;
      // Mép bìa theo mức phóng đầu (lớp bàn còn ẩn nên vẽ ngay được).
      this.applyRim();
      // Ghi khung nhìn ngay (không chờ khung hình sau) rồi mới hiện lớp bàn; khung hình sau đếm lại
      // chip mép khi đã biết mảnh nào ẩn (Chỉ viền).
      this.writeView();
      this.els.world.style.visibility = "";
    } else if (was.width !== size.width || was.height !== size.height) {
      // Chưa đụng `view` (giữ điểm giữa cần khung nhìn chưa kẹp): quyết ở khung hình kế tiếp, gộp với
      // đổi bố cục điện thoại ⇄ máy tính (`setOptions`) nếu tới cùng lúc.
      this.resizePending = true;
    }
    this.viewDirty = true;
    this.schedule();
  }

  /**
   * Đổi cỡ / bố cục đã gộp, theo `mode` (`viewAfterResize`): khung nhìn đầu / vừa màn thì tính lại cho
   * cỡ mới, người chơi đã tự chỉnh thì giữ điểm giữa rồi kẹp. Đang lướt dở thì nhảy tới đích trước.
   */
  private applyResize() {
    this.resizePending = false;
    const size = this.readSize();
    if (!size || !this.basis) return;
    this.size = size;
    const before = this.view;
    const settled = this.glide ? this.glide.to : before;
    this.glide = null;
    const to: ViewFrame = { size, compact: this.opts.compact };
    const from = this.laidOut ?? to;
    const next = viewAfterResize(settled, this.layout, from, to, this.basis, this.mode);
    this.laidOut = to;
    if (next.refit) this.basis = to;
    this.view = next.view;
    this.viewDirty = true;
    if (next.view !== before) this.els.viewport.dispatchEvent(new Event("scroll"));
  }

  /** Phần khung bàn không bị thanh công cụ nổi che (chip mép, lướt tới mảnh focus). */
  private visible(): Size {
    return visibleArea(this.size, this.opts.compact);
  }

  /** Người chơi đổi khung nhìn (lướt, phóng, chip mép, focus phím kéo bàn theo); "Vừa màn" đặt lại `fit`. */
  private markManual(to: View) {
    const v = this.view;
    if (to.z !== v.z || to.tx !== v.tx || to.ty !== v.ty) this.mode = "manual";
  }

  private setView(v: View) {
    this.glide = null;
    const to = clampView(v, this.layout, this.size);
    this.markManual(to);
    this.view = to;
    this.viewDirty = true;
    // Bàn dời dưới con trỏ đứng yên: báo cho bộ gửi con trỏ (nghe `scroll`) gửi lại vị trí mới.
    this.els.viewport.dispatchEvent(new Event("scroll"));
    this.schedule();
  }

  private glideTo(v: View) {
    const to = clampView(v, this.layout, this.size);
    this.markManual(to);
    if (!this.opts.motion) {
      this.setView(to);
      return;
    }
    this.glide = { from: this.view, to, t0: performance.now() };
    this.schedule();
  }

  private writeView() {
    const v = this.view;
    this.noteZoom(v.z);
    this.els.world.style.transform = `translate(${v.tx}px,${v.ty}px) scale(${v.z})`;
    this.els.world.style.setProperty("--jz-inv", String(1 / v.z));
    const centers: Point[] = [];
    const counted = new Set<number>();
    for (let i = 0; i < this.dom.length; i++) {
      const g = this.game.group[i] ?? i;
      if (this.game.placed[i] || (this.dom[i] as PieceDom).hidden || this.heldBy.has(g)) continue;
      counted.add(i);
      const pose = this.override.get(g)
        ? memberPose(this.layout, g, i, this.override.get(g) as Pose)
        : { x: this.game.x[i] ?? 0, y: this.game.y[i] ?? 0, rot: 0 };
      centers.push(cellCenter(this.layout, pose.x, pose.y));
    }
    const offscreen = countOffscreen(v, this.visible(), centers);
    const z = Math.round(v.z * 1000) / 1000;
    if (z !== this.info.z || !sameOffscreen(offscreen, this.info.offscreen)) {
      this.info = { z, offscreen };
      this.events.view(this.info);
    }
    this.syncBadges();
  }

  // ------------------------------------------------------------------ vòng khung hình

  private schedule() {
    if (!this.frame && !this.destroyed) this.frame = requestAnimationFrame(this.tick);
  }

  private readonly tick = (t: number) => {
    this.frame = 0;
    const dt = this.lastFrame ? Math.min(100, t - this.lastFrame) : 16;
    this.lastFrame = t;
    let again = false;

    if (this.resizePending) this.applyResize();

    if (this.glide) {
      const k = Math.min(1, (t - this.glide.t0) / GLIDE_MS);
      // ease-glide ≈ cubic-bezier(0.45, 0, 0.25, 1): dùng smoothstep cho gọn.
      const e = k * k * (3 - 2 * k);
      const { from, to } = this.glide;
      this.view = {
        z: from.z + (to.z - from.z) * e,
        tx: from.tx + (to.tx - from.tx) * e,
        ty: from.ty + (to.ty - from.ty) * e,
      };
      this.viewDirty = true;
      if (k >= 1) this.glide = null;
      else again = true;
    }

    const drag = this.drag;
    if (drag && !drag.keyboard) {
      // Kéo sát mép khung bàn: bàn tự lướt.
      const s = edgeScroll(drag.screen, this.size, dt);
      if (s.dx !== 0 || s.dy !== 0) {
        const before = this.view;
        this.view = clampView(panBy(this.view, s.dx, s.dy), this.layout, this.size);
        if (this.view !== before) {
          this.mode = "manual";
          this.viewDirty = true;
          this.els.viewport.dispatchEvent(new Event("scroll"));
        }
        again = true;
      }
      drag.hand = toBoard(this.view, drag.screen.x, drag.screen.y);
    }

    const peersMoving = this.holds.some((h) => !h.done && h.released === null);
    this.sync(t, dt);
    if (this.viewDirty) {
      this.viewDirty = false;
      this.writeView();
    }
    if (
      again ||
      peersMoving ||
      this.dropped ||
      liveHolds(this.holds, this.game, Date.now()).length > 0
    ) {
      this.schedule();
    } else {
      this.lastFrame = 0;
    }
  };

  // ------------------------------------------------------------------ chạm trúng

  private hitOrder(): number[] {
    const order: number[] = [];
    for (let i = 0; i < this.dom.length; i++) {
      const d = this.dom[i] as PieceDom;
      if (this.game.placed[i] || d.hidden) continue;
      order.push(i);
    }
    order.sort((a, b) => {
      const za = Number((this.dom[a] as PieceDom).canvas.style.zIndex) || 0;
      const zb = Number((this.dom[b] as PieceDom).canvas.style.zIndex) || 0;
      return za - zb || a - b;
    });
    return order;
  }

  /** Mảnh rời dưới điểm màn hình `(sx, sy)` (px trong khung bàn), theo đường viền, nới vài px. */
  private pieceAt(sx: number, sy: number): number | null {
    const ctx = this.hitCtx;
    if (!ctx) return null;
    const b = toBoard(this.view, sx, sy);
    const slop = HIT_SLOP_PX / this.view.z;
    ctx.lineWidth = slop * 2;
    return topHit(this.hitOrder(), (i) => {
      const shape = this.shapes[i] as PieceShape;
      const g = this.game.group[i] ?? i;
      const anchor = this.override.get(g);
      const pose = anchor
        ? memberPose(this.layout, g, i, anchor)
        : { x: this.game.x[i] ?? 0, y: this.game.y[i] ?? 0, rot: this.game.rot[i] ?? 0 };
      const p = toPieceLocal(this.layout, pose, b.x, b.y);
      if (
        p.x < shape.minX - slop ||
        p.y < shape.minY - slop ||
        p.x > shape.minX + shape.w + slop ||
        p.y > shape.minY + shape.h + slop
      ) {
        return false;
      }
      const path = shapePath(shape);
      return ctx.isPointInPath(path, p.x, p.y) || ctx.isPointInStroke(path, p.x, p.y);
    });
  }

  private local(e: PointerEvent | WheelEvent | MouseEvent): Point {
    const r = this.els.viewport.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }

  // ------------------------------------------------------------------ chuột / cảm ứng

  private readonly onPointerDown = (e: PointerEvent) => {
    if (e.pointerType === "mouse" && e.button !== 0 && e.button !== 2) return;
    const p = this.local(e);
    const touch = e.pointerType === "touch";
    this.pointers.set(e.pointerId, { ...p, touch });
    this.glide = null;

    // Đang kéo mà chạm ngón thứ hai: xoay thuận tại chỗ (Chuyên gia).
    if (this.drag && !this.drag.keyboard && touch && e.pointerId !== this.drag.pointerId) {
      this.rotateCarried(1);
      return;
    }
    if (this.drag) return;

    // Hai ngón: chụm phóng (không áp dụng khi đang cầm mảnh).
    if (touch && this.pointers.size === 2) {
      this.cancelPress();
      this.pan = null;
      const [a, b] = [...this.pointers.entries()];
      if (a && b) {
        this.pinch = {
          ids: [a[0], b[0]],
          d0: Math.max(1, Math.hypot(a[1].x - b[1].x, a[1].y - b[1].y)),
          mid0: { x: (a[1].x + b[1].x) / 2, y: (a[1].y + b[1].y) / 2 },
          v0: this.view,
          min: pinchMinZoom(this.layout, this.view.z),
        };
      }
      return;
    }
    if (this.pinch || this.pointers.size > 1) return;

    this.els.viewport.setPointerCapture?.(e.pointerId);
    const piece = this.space ? null : this.pieceAt(p.x, p.y);
    const tiny = touch && this.view.z * this.layout.pieceW < TINY_PIECE_PX;
    if (piece !== null && e.button === 2) {
      // Chuột phải: Chuyên gia xoay ngược chiều (menu chuột phải đã chặn).
      const g = this.game.group[piece] ?? piece;
      if (this.heldBy.has(g)) this.blocked(g);
      else if (this.layout.rotates && this.opts.interactive) {
        this.select(piece);
        this.events.rotate(g, 3);
        this.events.announce({ type: "rotated", deg: -90 });
      }
      return;
    }
    if (e.button === 2) return;
    if (piece !== null && !tiny && this.opts.interactive) {
      const g = this.game.group[piece] ?? piece;
      const press: Press = {
        pointerId: e.pointerId,
        piece,
        group: g,
        sx: p.x,
        sy: p.y,
        t0: performance.now(),
        touch,
        timer: undefined,
        used: false,
      };
      if (this.layout.rotates && !this.heldBy.has(g)) {
        press.timer = setTimeout(() => {
          if (this.press !== press || this.drag) return;
          press.used = true;
          this.select(piece);
          this.events.rotate(this.game.group[piece] ?? piece, 3);
          this.events.announce({ type: "rotated", deg: -90 });
        }, LONG_PRESS_MS);
      }
      this.press = press;
      return;
    }
    this.pan = {
      pointerId: e.pointerId,
      sx: p.x,
      sy: p.y,
      lx: p.x,
      ly: p.y,
      t0: performance.now(),
      moved: false,
      touch,
      zoomTap: piece !== null && tiny,
    };
  };

  private readonly onPointerMove = (e: PointerEvent) => {
    const p = this.local(e);
    const ptr = this.pointers.get(e.pointerId);
    if (ptr) {
      ptr.x = p.x;
      ptr.y = p.y;
    }

    if (this.pinch) {
      const a = this.pointers.get(this.pinch.ids[0]);
      const b = this.pointers.get(this.pinch.ids[1]);
      if (!a || !b) return;
      const { d0, mid0, v0, min } = this.pinch;
      const d = Math.max(1, Math.hypot(a.x - b.x, a.y - b.y));
      const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      const z = Math.min(ZOOM_MAX, Math.max(min, (v0.z * d) / d0));
      const at = toBoard(v0, mid0.x, mid0.y);
      this.setView({ z, tx: mid.x - at.x * z, ty: mid.y - at.y * z });
      return;
    }

    const press = this.press;
    if (press && press.pointerId === e.pointerId) {
      if (Math.hypot(p.x - press.sx, p.y - press.sy) > DRAG_SLOP && !press.used) {
        this.cancelPress();
        this.startDrag(
          press.group,
          press.piece,
          { x: press.sx, y: press.sy },
          press.touch,
          e.pointerId,
        );
        if (this.drag) {
          this.drag.screen = p;
          this.drag.hand = toBoard(this.view, p.x, p.y);
          this.schedule();
        }
      }
      return;
    }

    const drag = this.drag;
    if (drag && drag.pointerId === e.pointerId) {
      drag.screen = p;
      drag.hand = toBoard(this.view, p.x, p.y);
      this.schedule();
      return;
    }

    const pan = this.pan;
    if (pan && pan.pointerId === e.pointerId) {
      if (!pan.moved && Math.hypot(p.x - pan.sx, p.y - pan.sy) <= DRAG_SLOP) return;
      pan.moved = true;
      this.setView(panBy(this.view, p.x - pan.lx, p.y - pan.ly));
      pan.lx = p.x;
      pan.ly = p.y;
      return;
    }

    // Rê chuột (máy tính): mảnh dưới chuột nhích lên.
    if (e.pointerType === "mouse" && this.pointers.size === 0) {
      const hit = this.opts.interactive ? this.pieceAt(p.x, p.y) : null;
      if (hit !== this.hover) {
        this.hover = hit;
        this.sync();
      }
    }
  };

  private readonly onPointerUp = (e: PointerEvent) => {
    const p = this.local(e);
    this.pointers.delete(e.pointerId);
    if (this.pinch) {
      if (!this.pinch.ids.includes(e.pointerId)) return;
      this.pinch = null;
      // Ngón còn lại tiếp tục lướt.
      const [rest] = [...this.pointers.entries()];
      if (rest) {
        this.pan = {
          pointerId: rest[0],
          sx: rest[1].x,
          sy: rest[1].y,
          lx: rest[1].x,
          ly: rest[1].y,
          t0: performance.now(),
          moved: true,
          touch: true,
          zoomTap: false,
        };
      }
      this.updateCursor();
      return;
    }

    const press = this.press;
    if (press && press.pointerId === e.pointerId) {
      this.cancelPress();
      if (press.used) return;
      // Chạm nhẹ: Chuyên gia xoay 90° thuận; mức khác chọn + đưa lên trên.
      const g = this.game.group[press.piece] ?? press.piece;
      if (this.heldBy.has(g)) {
        this.blocked(g);
        return;
      }
      this.select(press.piece);
      this.raise(g);
      if (this.layout.rotates && performance.now() - press.t0 < LONG_PRESS_MS) {
        this.events.rotate(g, 1);
        this.events.announce({ type: "rotated", deg: 90 });
      }
      this.sync();
      return;
    }

    const drag = this.drag;
    if (drag && drag.pointerId === e.pointerId) {
      drag.screen = p;
      drag.hand = toBoard(this.view, p.x, p.y);
      this.endDrag(true);
      return;
    }

    const pan = this.pan;
    if (pan && pan.pointerId === e.pointerId) {
      this.pan = null;
      if (!pan.moved) this.tapEmpty(p, pan);
      this.updateCursor();
    }
  };

  private readonly onPointerCancel = (e: PointerEvent) => {
    this.pointers.delete(e.pointerId);
    if (this.press?.pointerId === e.pointerId) this.cancelPress();
    if (this.drag?.pointerId === e.pointerId) this.cancelDrag();
    if (this.pan?.pointerId === e.pointerId) this.pan = null;
    if (this.pinch?.ids.includes(e.pointerId)) this.pinch = null;
    this.updateCursor();
  };

  private readonly onPointerLeave = (e: PointerEvent) => {
    if (e.pointerType === "mouse" && this.hover !== null && !this.drag) {
      this.hover = null;
      this.sync();
    }
  };

  private tapEmpty(p: Point, pan: Pan) {
    const now = performance.now();
    if (pan.zoomTap) {
      // Mảnh quá nhỏ: phóng tới 36 px / mảnh quanh chỗ chạm.
      this.glideTo(zoomAt(this.view, 0.36, p.x, p.y));
      return;
    }
    if (now - pan.t0 > TAP_MS) return;
    const last = this.lastTap;
    if (last && now - last.t < DOUBLE_TAP_MS && Math.hypot(p.x - last.x, p.y - last.y) < 30) {
      this.lastTap = null;
      if (this.view.z >= ZOOM_MAX - 1e-6) this.fit();
      else this.glideTo(zoomAt(this.view, this.view.z * 2, p.x, p.y));
      return;
    }
    this.lastTap = { t: now, x: p.x, y: p.y };
    if (this.selected !== null) this.select(null);
  }

  private readonly onWheel = (e: WheelEvent) => {
    e.preventDefault();
    this.glide = null;
    const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? this.size.height : 1;
    if (e.ctrlKey || e.metaKey) {
      const p = this.local(e);
      const f = Math.exp((-e.deltaY * unit) / 300);
      this.setView(zoomAt(this.view, this.view.z * f, p.x, p.y));
      return;
    }
    const dx = (e.shiftKey && e.deltaX === 0 ? e.deltaY : e.deltaX) * unit;
    const dy = (e.shiftKey && e.deltaX === 0 ? 0 : e.deltaY) * unit;
    this.setView(panBy(this.view, -dx, -dy));
  };

  private readonly onContextMenu = (e: Event) => e.preventDefault();

  private cancelPress() {
    if (this.press?.timer) clearTimeout(this.press.timer);
    this.press = null;
  }

  private blocked(g: number) {
    const peer = this.heldBy.get(g);
    if (!peer) return;
    const info = this.groups.get(g);
    if (this.opts.motion && info) {
      for (const m of info.members) {
        const c = (this.dom[m] as PieceDom).canvas;
        c.classList.remove("fx-jigsaw-shake");
        void c.getBoundingClientRect();
        c.classList.add("fx-jigsaw-shake");
        setTimeout(() => c.classList.remove("fx-jigsaw-shake"), 220);
      }
    }
    this.events.blocked(peer);
  }

  private select(piece: number | null) {
    if (this.selected === piece) return;
    this.selected = piece;
    this.events.select(piece);
    this.sync();
  }

  /** Nhóm đích của nút Xoay / phím R: nhóm focus phím, không thì nhóm đang chọn. */
  private currentTarget(): number | null {
    const g =
      this.focusGroup ?? (this.selected === null ? null : (this.game.group[this.selected] ?? null));
    if (g === null || this.game.group[g] !== g || this.game.placed[g] || this.heldBy.has(g)) {
      return null;
    }
    return g;
  }

  // ------------------------------------------------------------------ kéo

  private startDrag(
    g: number,
    piece: number,
    at: Point,
    touch: boolean,
    pointerId: number | null,
    keyboard = false,
  ) {
    if (!this.opts.interactive || this.game.group[g] !== g || this.game.placed[g]) return;
    if (this.heldBy.has(g)) {
      this.blocked(g);
      return;
    }
    const info = this.groups.get(g);
    if (!info) return;
    const origin: Pose = {
      x: this.game.x[g] ?? 0,
      y: this.game.y[g] ?? 0,
      rot: this.game.rot[g] ?? 0,
    };
    const hand = keyboard
      ? cellCenter(this.layout, origin.x, origin.y)
      : toBoard(this.view, at.x, at.y);
    const grip = { x: hand.x - origin.x, y: hand.y - origin.y };
    // Điện thoại: mảnh nổi lệch lên một chút để ngón tay không che.
    if (touch) grip.y += TOUCH_LIFT_PX / this.view.z;
    this.drag = {
      pointerId,
      group: g,
      members: info.members,
      grip,
      rot: origin.rot,
      rot0: origin.rot,
      origin,
      screen: toScreen(this.view, hand.x, hand.y),
      hand,
      touch,
      keyboard,
    };
    this.raise(g);
    this.select(piece);
    this.hover = null;
    for (const m of info.members) (this.dom[m] as PieceDom).canvas.style.willChange = "transform";
    this.events.lift(g, grip, undefined, touch);
    this.events.announce({ type: "picked", count: info.members.length });
    if (!this.firstDragSent) {
      this.firstDragSent = true;
      this.events.firstDrag();
    }
    this.sync();
    this.schedule();
  }

  /** Xoay nhóm đang cầm quanh tay (chỉ trên máy; thả thì gửi `drop` kèm góc). */
  private rotateCarried(turns: number) {
    const drag = this.drag;
    if (!drag || !this.layout.rotates) return;
    drag.grip = rotateGrip(this.layout, drag.grip, turns);
    drag.rot = (drag.rot + turns) % 4;
    this.events.lift(drag.group, drag.grip, drag.rot, drag.touch);
    this.events.announce({ type: "rotated", deg: turns === 3 ? -90 : 90 * turns });
    this.sync();
    this.schedule();
  }

  private endDrag(commit: boolean) {
    const drag = this.drag;
    if (!drag) return;
    this.drag = null;
    for (const m of drag.members) {
      const c = this.dom[m]?.canvas;
      if (c) c.style.willChange = "";
    }
    if (commit) {
      const o = dropOrigin(drag.hand, drag.grip);
      this.dropped = {
        group: drag.group,
        pose: { x: o.x, y: o.y, rot: drag.rot },
        at: performance.now(),
      };
      this.events.drop(drag.group, o.x, o.y, drag.rot !== drag.rot0 ? drag.rot : undefined);
    }
    this.events.release();
    this.sync();
    this.schedule();
  }

  /** Huỷ kéo (Esc, mất ngón): nhóm về chỗ cũ, không gửi gì. */
  private cancelDrag() {
    this.endDrag(false);
  }

  // ------------------------------------------------------------------ bàn phím

  private readonly onFocus = () => {
    if (this.focusGroup !== null) return;
    if (!this.els.viewport.matches(":focus-visible")) return;
    const order = this.tabOrder();
    if (order[0] !== undefined) this.focusOn(order[0]);
  };

  private readonly onBlur = () => {
    if (this.drag?.keyboard) this.cancelDrag();
    if (this.focusGroup !== null) {
      this.focusGroup = null;
      this.sync();
    }
  };

  private tabOrder(): number[] {
    return readingOrder(
      this.layout,
      this.game,
      (g) => this.heldBy.has(g) || (this.opts.edgesOnly && this.groups.get(g)?.border !== true),
    );
  }

  private focusOn(g: number) {
    this.focusGroup = g;
    const info = this.groups.get(g);
    if (info) {
      this.events.announce({ type: "focus", kind: groupKind(info), peer: null });
      const c = cellCenter(this.layout, this.game.x[g] ?? 0, this.game.y[g] ?? 0);
      this.setView(revealPoint(this.view, this.visible(), c.x, c.y));
    }
    this.sync();
  }

  private readonly onKeyDown = (e: KeyboardEvent) => {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    const drag = this.drag?.keyboard ? this.drag : null;
    switch (e.key) {
      case "Tab": {
        if (drag) {
          e.preventDefault();
          return;
        }
        const order = this.tabOrder();
        if (order.length === 0) return;
        const at = this.focusGroup === null ? -1 : order.indexOf(this.focusGroup);
        const next = e.shiftKey ? (at === -1 ? order.length - 1 : at - 1) : at + 1;
        // Hết vòng: để Tab rời bàn như bình thường.
        if (next < 0 || next >= order.length) {
          this.focusGroup = null;
          this.sync();
          return;
        }
        e.preventDefault();
        this.focusOn(order[next] as number);
        return;
      }
      case "Enter":
      case " ": {
        e.preventDefault();
        if (drag) {
          this.endDrag(true);
          return;
        }
        const g = this.focusGroup;
        if (g === null || this.game.group[g] !== g || this.game.placed[g]) return;
        if (this.heldBy.has(g)) {
          this.blocked(g);
          return;
        }
        this.startDrag(g, g, { x: 0, y: 0 }, false, null, true);
        return;
      }
      case "Escape":
        if (drag) {
          e.preventDefault();
          this.cancelDrag();
        }
        return;
      case "ArrowLeft":
      case "ArrowRight":
      case "ArrowUp":
      case "ArrowDown": {
        e.preventDefault();
        const step = e.shiftKey ? this.layout.pieceW : KEY_STEP;
        const dx = e.key === "ArrowLeft" ? -step : e.key === "ArrowRight" ? step : 0;
        const dy = e.key === "ArrowUp" ? -step : e.key === "ArrowDown" ? step : 0;
        if (drag) {
          const t = this.layout.table;
          drag.hand = {
            x: Math.min(Math.max(drag.hand.x + dx, t.minX), t.maxX),
            y: Math.min(Math.max(drag.hand.y + dy, t.minY), t.maxY),
          };
          drag.screen = toScreen(this.view, drag.hand.x, drag.hand.y);
          this.setView(revealPoint(this.view, this.visible(), drag.hand.x, drag.hand.y));
        } else {
          this.setView(panBy(this.view, (-dx * 60) / step, (-dy * 60) / step));
        }
        return;
      }
      case "r":
      case "R":
        e.preventDefault();
        this.rotateSelected(e.shiftKey ? 3 : 1);
        return;
    }
  };

  /**
   * Phím tắt cả trang (ui-ux 6.15): R / Shift + R xoay (đang kéo chuột thì xoay nhóm đang cầm),
   * Esc huỷ kéo, + / − / 0 phóng / thu / vừa màn, G / P / E bật tắt công cụ, Space + kéo để lướt.
   * Bỏ qua khi đang gõ chữ, trong hộp thoại, hoặc phím đã được bàn (đang focus) xử lý.
   */
  private readonly onWindowKey = (e: KeyboardEvent) => {
    if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
    const onTable = document.activeElement === this.els.viewport;
    if (e.key === " " && !onTable && !isTyping(e, true)) this.space = true;
    if (isTyping(e, false)) return;
    if (e.key === "Escape" && this.drag && !this.drag.keyboard) {
      this.cancelDrag();
      return;
    }
    if (!this.opts.shortcuts) return;
    switch (e.key) {
      case "r":
      case "R":
        if (onTable) return;
        e.preventDefault();
        this.rotateSelected(e.shiftKey ? 3 : 1);
        return;
      case "+":
      case "=":
        e.preventDefault();
        this.zoomIn();
        return;
      case "-":
      case "_":
        e.preventDefault();
        this.zoomOut();
        return;
      case "0":
        e.preventDefault();
        this.fit();
        return;
      case "g":
      case "G":
        this.events.shortcut("ghost");
        return;
      case "p":
      case "P":
        this.events.shortcut("reference");
        return;
      case "e":
      case "E":
        this.events.shortcut("edges");
        return;
    }
  };

  private readonly onWindowKeyUp = (e: KeyboardEvent) => {
    if (e.key === " ") this.space = false;
  };
}

/** Phím gõ vào ô nhập / trong hộp thoại (nút đang focus cũng nhận Space) → không phải phím tắt. */
function isTyping(e: KeyboardEvent, buttons: boolean): boolean {
  const t = e.target as HTMLElement | null;
  if (!t) return false;
  if (t.closest?.('[role="dialog"],[role="alertdialog"]')) return true;
  return (
    t.isContentEditable ||
    (buttons ? /^(INPUT|TEXTAREA|SELECT|BUTTON)$/ : /^(INPUT|TEXTAREA|SELECT)$/).test(t.tagName)
  );
}
