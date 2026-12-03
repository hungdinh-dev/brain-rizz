import { CHALK_DETECTIVE_CASES } from "@brain-rizz/arcade";
import i18next from "i18next";
import { createRef } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { initReactI18next } from "react-i18next";
import { beforeAll, describe, expect, it } from "vitest";
import { viArcade } from "@/arcade/i18n/vi";
import { vi as viText } from "@/i18n/locales/vi";
import { buildLayout } from "../board-layout";
import type { BoardZoom } from "../use-board-zoom";
import { BoardView } from "./BoardView";

/**
 * Nền nhà trên bản đồ (BoardView, dựng bằng renderToStaticMarkup): mỗi loại phòng đúng một path,
 * path phủ đúng các ô của phòng đó (không sót, không chồng), tô bằng pattern có trong cùng SVG.
 */

beforeAll(async () => {
  await i18next.use(initReactI18next).init({
    lng: "vi",
    resources: { vi: { common: viText, arcade: viArcade } },
    defaultNS: "common",
    interpolation: { escapeValue: false },
  });
});

/** Zoom giả: chưa đo cỡ (fit 0), không phóng. */
function fakeZoom(): BoardZoom {
  return {
    enabled: false,
    zoom: 1,
    fit: 0,
    zoomed: false,
    canZoomIn: false,
    canZoomOut: false,
    zoomIn: () => {},
    zoomOut: () => {},
    regionRef: createRef(),
    viewportRef: createRef(),
    rowLabelsRef: createRef(),
    colLabelsRef: createRef(),
    viewportHandlers: { onPointerDown: () => {}, onClickCapture: () => {} },
  };
}

const EMPTY = new Set<never>();

function renderBoard(index: number) {
  const def = CHALK_DETECTIVE_CASES[index];
  if (!def) throw new Error(`thiếu vụ ${index}`);
  const html = renderToStaticMarkup(
    <BoardView
      def={def}
      board={{ placement: {}, marks: [] }}
      selected={null}
      dragging={null}
      conflictPieces={EMPTY}
      conflictRows={EMPTY}
      conflictCols={EMPTY}
      conflictRooms={EMPTY}
      hintCell={null}
      hintPiece={null}
      hint={null}
      moods={{}}
      locked={false}
      zoom={fakeZoom()}
      onCell={() => {}}
      onPiecePointerDown={() => {}}
    />,
  );
  return { def, html };
}

describe("BoardView: nền nhà theo loại phòng", () => {
  // Vụ đầu (4×4), một vụ 7×7 và vụ cuối (12×12, nhiều phòng nhất)
  const picks = [
    0,
    CHALK_DETECTIVE_CASES.findIndex((c) => c.size === 7),
    CHALK_DETECTIVE_CASES.length - 1,
  ];

  for (const index of picks) {
    it(`vụ ${index + 1}: mỗi loại phòng một path phủ đúng ô của phòng`, () => {
      const { def, html } = renderBoard(index);
      const layout = buildLayout(def);
      const paths = [...html.matchAll(/<path d="([^"]+)" fill="url\(#([^)]+)-floor-([a-z]+)\)"/g)];
      const rooms = new Set(layout.cells.map((c) => c.room));
      expect(paths).toHaveLength(rooms.size);

      const seen = new Set<string>();
      for (const [, d = "", prefix = "", room = ""] of paths) {
        // Pattern được tham chiếu phải có trong cùng markup
        expect(html).toContain(`<pattern id="${prefix}-floor-${room}"`);
        for (const [, x, y] of d.matchAll(/M(\d+) (\d+)h1v1h-1z/g)) {
          const key = `${y},${x}`;
          expect(seen.has(key), `ô ${key} bị phủ hai lần`).toBe(false);
          seen.add(key);
          const info = layout.cells.find((c) => `${c.cell[0]},${c.cell[1]}` === key);
          expect(info?.room).toBe(room);
        }
      }
      expect(seen.size).toBe(def.size * def.size);
    });
  }

  it("lớp nền nằm dưới hình trong ô: SVG nền z-[1], đồ vật z-[2]", () => {
    const { html } = renderBoard(CHALK_DETECTIVE_CASES.length - 1);
    expect(html).toMatch(
      /<svg aria-hidden="true" viewBox="0 0 12 12"[^>]*class="[^"]*z-\[1\][^"]*"><defs><pattern/,
    );
    expect(html).toMatch(/class="[^"]*absolute z-\[2\] inset-\[14%\]"/);
  });
});
