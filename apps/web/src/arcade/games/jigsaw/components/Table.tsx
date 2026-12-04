import type { JigsawState } from "@brain-rizz/arcade";
import { type ReactNode, useEffect, useLayoutEffect, useRef } from "react";
import { cn } from "@/lib/utils";
import { useTheme } from "@/stores/theme.store";
import type { HoldTrack } from "../peer-holds";
import { type TableEvents, type TableOptions, type TablePeer, TableView } from "../table-view";
import type { JigsawArt } from "../use-jigsaw-art";

/** Bề dày khung gỗ quanh bảng (đơn vị bàn). */
const FRAME = 14;

const NO_HOLDS: readonly HoldTrack[] = [];
const NO_PEERS: ReadonlyMap<string, TablePeer> = new Map();

interface TableProps {
  art: JigsawArt;
  /** State để vẽ (chơi chung: đã gồm các lần thả mình vừa gửi). */
  game: JigsawState;
  options: TableOptions;
  ghost: boolean;
  /** Nhãn bàn cho trình đọc màn hình (kèm cách dùng phím). */
  label: string;
  events: TableEvents;
  holds?: readonly HoldTrack[];
  peers?: ReadonlyMap<string, TablePeer>;
  /** Nhận bàn (nút phóng / Vừa màn, con trỏ chơi chung); `null` khi bàn bị gỡ. */
  onView?(view: TableView | null): void;
  /** Lớp nổi trên bàn (viên đếm, đồng hồ, cột phóng, chip mép…). */
  children?: ReactNode;
  className?: string;
}

/**
 * Bàn ghép (ui-ux 6.15, ADR 0022 mục 4): khung React mỏng quanh `TableView` (DOM + canvas 2D, không
 * WebGL). React chỉ chuyển state ván / tuỳ chọn vào; kéo thả, phóng, lướt chạy thẳng trên DOM.
 */
export function Table({
  art,
  game,
  options,
  ghost,
  label,
  events,
  holds = NO_HOLDS,
  peers = NO_PEERS,
  onView,
  children,
  className,
}: TableProps) {
  const viewportRef = useRef<HTMLDivElement>(null);
  const worldRef = useRef<HTMLDivElement>(null);
  const ghostRef = useRef<HTMLDivElement>(null);
  const piecesRef = useRef<HTMLDivElement>(null);
  const overlayRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef<TableView | null>(null);
  const theme = useTheme((s) => s.resolved);

  // Sự kiện / tuỳ chọn mới nhất (bàn dựng một lần cho mỗi bộ mảnh, không dựng lại khi props đổi).
  const eventsRef = useRef(events);
  const optionsRef = useRef(options);
  const gameRef = useRef(game);
  const onViewRef = useRef(onView);
  useLayoutEffect(() => {
    eventsRef.current = events;
    optionsRef.current = options;
    gameRef.current = game;
    onViewRef.current = onView;
  });

  const { layout, shapes, r } = art;
  useLayoutEffect(() => {
    const els = {
      viewport: viewportRef.current,
      world: worldRef.current,
      ghost: ghostRef.current,
      pieces: piecesRef.current,
      overlay: overlayRef.current,
    };
    if (!els.viewport || !els.world || !els.ghost || !els.pieces || !els.overlay) return;
    const proxy: TableEvents = {
      drop: (...a) => eventsRef.current.drop(...a),
      rotate: (...a) => eventsRef.current.rotate(...a),
      lift: (...a) => eventsRef.current.lift(...a),
      release: () => eventsRef.current.release(),
      select: (p) => eventsRef.current.select(p),
      blocked: (p) => eventsRef.current.blocked(p),
      view: (i) => eventsRef.current.view(i),
      announce: (m) => eventsRef.current.announce(m),
      firstDrag: () => eventsRef.current.firstDrag(),
      shortcut: (tool) => eventsRef.current.shortcut(tool),
    };
    const view = new TableView(
      {
        viewport: els.viewport,
        world: els.world,
        ghost: els.ghost,
        pieces: els.pieces,
        overlay: els.overlay,
      },
      layout,
      shapes,
      gameRef.current,
      r,
      proxy,
      optionsRef.current,
    );
    viewRef.current = view;
    onViewRef.current?.(view);
    return () => {
      view.destroy();
      viewRef.current = null;
      onViewRef.current?.(null);
    };
  }, [layout, shapes, r]);

  useLayoutEffect(() => {
    viewRef.current?.setGame(game);
  }, [game]);
  useLayoutEffect(() => {
    viewRef.current?.setOptions(options);
  }, [options]);
  useLayoutEffect(() => {
    viewRef.current?.setHolds(holds, peers);
  }, [holds, peers]);
  // biome-ignore lint/correctness/useExhaustiveDependencies: bàn mới (đổi bộ mảnh) cũng phải nhận tranh
  useLayoutEffect(() => {
    viewRef.current?.setPicture(art.picture);
  }, [art.picture, layout, shapes, r]);
  // Đổi sáng / tối: viền, bóng vẽ sẵn trong bitmap mảnh → vẽ lại.
  // biome-ignore lint/correctness/useExhaustiveDependencies: chỉ chạy khi đổi giao diện
  useEffect(() => {
    viewRef.current?.repaint();
  }, [theme]);

  return (
    <div className={cn("relative min-h-0 flex-1 overflow-hidden", className)}>
      <div
        ref={viewportRef}
        role="application"
        // biome-ignore lint/a11y/noNoninteractiveTabindex: bàn ghép nhận phím (mũi tên, Tab qua mảnh, R, +/−) nên phải focus được
        tabIndex={0}
        aria-label={label}
        // Vòng focus viền đôi ở `jigsaw.css` (`.jg-table-bg:focus-visible`): `ring` chung không đủ 3:1 trên bảng xanh.
        className="jg-table-bg absolute inset-0 touch-none overflow-hidden outline-none select-none data-[cursor=grab]:cursor-grab data-[cursor=grabbing]:cursor-grabbing"
      >
        <div ref={worldRef} className="absolute top-0 left-0 origin-top-left">
          <div
            aria-hidden
            className="jg-frame"
            style={{
              left: -FRAME,
              top: -FRAME,
              width: layout.boardW + 2 * FRAME,
              height: layout.boardH + 2 * FRAME,
            }}
          />
          <div
            aria-hidden
            className="jg-face"
            style={{ width: layout.boardW, height: layout.boardH }}
          >
            <div ref={ghostRef} className="jg-ghost" data-off={ghost ? undefined : ""} />
          </div>
          <div ref={piecesRef} aria-hidden className="absolute top-0 left-0" />
          <div ref={overlayRef} aria-hidden className="absolute top-0 left-0" />
        </div>
      </div>
      {children}
    </div>
  );
}
