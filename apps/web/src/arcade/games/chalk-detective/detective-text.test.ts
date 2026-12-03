import { type CaseDef, CHALK_DETECTIVE_CASES, type Clue, type Fact } from "@brain-rizz/arcade";
import { createInstance, type TFunction } from "i18next";
import { beforeAll, describe, expect, it } from "vitest";
import { enArcade } from "@/arcade/i18n/en";
import { viArcade } from "@/arcade/i18n/vi";
import { en } from "@/i18n/locales/en";
import { vi } from "@/i18n/locales/vi";
import { caseIntro, caseTitle, makeDetectiveText } from "./detective-text";

/**
 * Chữ Phá Án qua i18next thật (vi + en): đủ mọi kiểu manh mối (kể cả 6 kiểu nâng cao), câu dữ kiện
 * `roomCount` (0 / 1 / n), tiêu đề + lời dẫn của mọi vụ hiện có.
 */

type Lng = "vi" | "en";
const T = {} as Record<Lng, { t: TFunction<"arcade">; tc: TFunction }>;

beforeAll(async () => {
  for (const lng of ["vi", "en"] as const) {
    const i18n = createInstance();
    await i18n.init({
      lng,
      resources: {
        vi: { common: vi, arcade: viArcade },
        en: { common: en, arcade: enArcade },
      },
      defaultNS: "common",
      interpolation: { escapeValue: false },
    });
    T[lng] = { t: i18n.getFixedT(lng, "arcade"), tc: i18n.getFixedT(lng, "common") };
  }
});

const DEF = CHALK_DETECTIVE_CASES[0] as CaseDef;
const textOf = (lng: Lng) => makeDetectiveText({ ...DEF, target: "cake" }, T[lng].t, T[lng].tc);

/** Mỗi kiểu manh mối một mẫu: thêm kiểu mới vào `Clue` mà quên ở đây thì TypeScript báo. */
const SAMPLES: { [K in Clue["type"]]: Extract<Clue, { type: K }> } = {
  inRoom: { type: "inRoom", room: "kitchen" },
  notInRoom: { type: "notInRoom", room: "garden" },
  onItem: { type: "onItem", item: "rug" },
  besideItem: { type: "besideItem", item: "plant" },
  inRow: { type: "inRow", row: 0 },
  inCol: { type: "inCol", col: 6 },
  alone: { type: "alone" },
  sameRoomAs: { type: "sameRoomAs", piece: "target" },
  direction: { type: "direction", dir: "north", of: "target" },
  edge: { type: "edge" },
  corner: { type: "corner" },
  notBesideItem: { type: "notBesideItem", item: "piano" },
  notSameRoomAs: { type: "notSameRoomAs", piece: "target" },
  diagonalTo: { type: "diagonalTo", piece: "target" },
  between: { type: "between", a: "target", b: "target", axis: "col" },
  inRoomOneOf: { type: "inRoomOneOf", rooms: ["kitchen", "hall", "dining"] },
  notEdge: { type: "notEdge" },
};

describe("clueText", () => {
  it.each(["vi", "en"] as const)("mọi kiểu manh mối có câu thật (%s)", (lng) => {
    const text = textOf(lng);
    for (const clue of Object.values(SAMPLES)) {
      const s = text.clueText(clue);
      expect(s, clue.type).not.toMatch(/detective\.|\{\{/);
      expect(s.length, clue.type).toBeGreaterThan(5);
    }
  });

  it("manh mối nâng cao, tiếng Việt", () => {
    const text = textOf("vi");
    expect(text.clueText(SAMPLES.notBesideItem)).toBe("Không đứng cạnh đàn piano.");
    expect(text.clueText(SAMPLES.notSameRoomAs)).toBe("Không ở cùng phòng với bánh kem.");
    expect(text.clueText(SAMPLES.diagonalTo)).toBe("Đứng chéo góc, sát ngay bánh kem.");
    expect(text.clueText({ type: "between", a: "target", b: "target", axis: "row" })).toBe(
      "Ở hàng nằm giữa bánh kem và bánh kem.",
    );
    expect(text.clueText(SAMPLES.inRoomOneOf)).toBe("Ở trong bếp, sảnh hoặc phòng ăn.");
    expect(text.clueText({ type: "inRoomOneOf", rooms: ["kitchen", "hall"] })).toBe(
      "Ở trong bếp hoặc sảnh.",
    );
    expect(text.clueText(SAMPLES.notEdge)).toBe("Không đứng sát mép bản đồ.");
    expect(text.clueText(SAMPLES.inCol)).toBe("Ở cột 7.");
  });

  it("manh mối nâng cao, tiếng Anh", () => {
    const text = textOf("en");
    expect(text.clueText(SAMPLES.between)).toBe("In a column between the cake and the cake.");
    expect(text.clueText(SAMPLES.inRoomOneOf)).toBe("In the kitchen, hall or dining room.");
    expect(text.clueText(SAMPLES.diagonalTo)).toBe("Diagonally next to the cake.");
  });
});

describe("factText", () => {
  const fact = (count: number): Fact => ({ type: "roomCount", room: "library", count });

  it("roomCount 0 / 1 / n", () => {
    const viText = textOf("vi");
    expect(viText.factText(fact(0))).toBe("Trong thư viện không có ai, kể cả tang vật.");
    expect(viText.factText(fact(1))).toBe("Trong thư viện có đúng một quân.");
    expect(viText.factText(fact(3))).toBe("Trong thư viện có đúng 3 quân.");
    const enText = textOf("en");
    expect(enText.factText(fact(0))).toBe("Nobody is in the library, not even the evidence.");
    expect(enText.factText(fact(1))).toBe("Exactly one piece is in the library.");
    expect(enText.factText(fact(2))).toBe("Exactly 2 pieces are in the library.");
  });
});

describe("tiêu đề + lời dẫn vụ", () => {
  it.each(["vi", "en"] as const)("mọi vụ hiện có đều có chữ (%s)", (lng) => {
    const { t } = T[lng];
    for (const def of CHALK_DETECTIVE_CASES) {
      for (const s of [caseTitle(t, def.id), caseIntro(t, def.id)]) {
        // Thiếu khoá thì i18next trả lại chính khoá "detective.caseText.…"
        expect(s, def.id).not.toMatch(/^detective\.caseText\./);
        expect(s.trim().length, def.id).toBeGreaterThan(0);
      }
    }
  });

  it("mọi manh mối + dữ kiện của các vụ hiện có đều ra câu", () => {
    for (const lng of ["vi", "en"] as const) {
      for (const def of CHALK_DETECTIVE_CASES) {
        const text = makeDetectiveText(def, T[lng].t, T[lng].tc);
        const lines = [
          ...def.pieces.flatMap((p) => p.clues.map(text.clueText)),
          ...(def.facts ?? []).map(text.factText),
        ];
        for (const s of lines) expect(s, def.id).not.toMatch(/^detective\.|characters\.\w|\{\{/);
      }
    }
  });
});
