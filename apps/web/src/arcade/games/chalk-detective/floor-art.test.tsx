import { ITEM_KINDS, ROOM_KINDS, TARGET_KINDS } from "@brain-rizz/arcade";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ItemArt, TargetArt } from "./art";
import { FloorPatternDefs, floorPatternId } from "./floor-art";

describe("floorPatternId", () => {
  it("làm sạch ký tự của useId để dùng được trong url(#…)", () => {
    expect(floorPatternId("«r1»", "living")).toBe("_r1_-floor-living");
    expect(floorPatternId(":r2:", "garden")).toBe("_r2_-floor-garden");
  });

  it("mỗi loại phòng một id khác nhau", () => {
    const ids = new Set(ROOM_KINDS.map((room) => floorPatternId("b", room)));
    expect(ids.size).toBe(ROOM_KINDS.length);
  });
});

describe("FloorPatternDefs", () => {
  it("có đúng một pattern cho mỗi loại phòng, theo đơn vị ô", () => {
    const html = renderToStaticMarkup(
      <svg aria-hidden>
        <FloorPatternDefs idPrefix="«r9»" />
      </svg>,
    );
    expect(html.match(/<pattern /g)).toHaveLength(ROOM_KINDS.length);
    for (const room of ROOM_KINDS) expect(html).toContain(`id="${floorPatternId("«r9»", room)}"`);
    expect(html).not.toMatch(/NaN|undefined/);
    // Hoa văn chỉ là lớp phủ mực: không pattern nào tô nền đặc màu thương hiệu
    expect(html).not.toMatch(/fill-(sun|pink|mint|sky|grape)/);
  });
});

describe("art", () => {
  it("vẽ được mọi đồ vật và tang vật", () => {
    for (const kind of ITEM_KINDS)
      expect(renderToStaticMarkup(<ItemArt kind={kind} />)).toContain('viewBox="0 0 48 48"');
    for (const kind of TARGET_KINDS)
      expect(renderToStaticMarkup(<TargetArt kind={kind} />)).not.toMatch(/NaN|undefined/);
  });
});
