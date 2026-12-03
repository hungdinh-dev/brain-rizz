import { CHALK_DETECTIVE_CASES } from "@brain-rizz/arcade";
import { describe, expect, it } from "vitest";
import { CASE_TEXTS_EN } from "./cases.en";
import { CASE_TEXTS_VI } from "./cases.vi";

const ids = CHALK_DETECTIVE_CASES.map((d) => d.id).sort();

describe("tiêu đề + lời dẫn vụ Phá Án", () => {
  it("cases.vi.ts có đúng một mục cho mỗi vụ, không thừa", () => {
    expect(Object.keys(CASE_TEXTS_VI).sort()).toEqual(ids);
  });

  it("cases.en.ts cùng bộ khoá với bản tiếng Việt", () => {
    expect(Object.keys(CASE_TEXTS_EN).sort()).toEqual(ids);
  });

  it("tiêu đề ngắn, lời dẫn không rỗng, các tiêu đề không trùng nhau", () => {
    for (const texts of [CASE_TEXTS_VI, CASE_TEXTS_EN] as const) {
      const entries = Object.values(texts) as { title: string; intro: string }[];
      for (const { title, intro } of entries) {
        expect(title.trim().length).toBeGreaterThan(0);
        expect(title.length).toBeLessThanOrEqual(40);
        expect(intro.trim().length).toBeGreaterThan(20);
        expect(intro.length).toBeLessThanOrEqual(200);
      }
      expect(new Set(entries.map((e) => e.title)).size).toBe(entries.length);
    }
  });
});
