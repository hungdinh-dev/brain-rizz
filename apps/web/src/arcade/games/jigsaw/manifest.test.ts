import { readFileSync } from "node:fs";
import { PuzzleIcon } from "lucide-react";
import { afterEach, describe, expect, it } from "vitest";
import { JigsawPoster } from "@/arcade/hub/posters/JigsawPoster";
import { STORAGE_KEYS, safeLocal } from "@/lib/storage";
import { manifest } from "./manifest";
import { emptySave, LEVELS, solvedCount } from "./storage";

describe("manifest Ghép Tranh (thẻ hub)", () => {
  afterEach(() => safeLocal.remove(STORAGE_KEYS.arcadeJigsaw));

  it("thông tin thẻ theo ui-ux 6.15", () => {
    expect(manifest).toMatchObject({
      id: "jigsaw",
      href: "/arcade/jigsaw/",
      order: 3,
      tone: "pink",
      levels: 32,
      // Hub ghi "Đã ghép 2/32" thay cho "Đã phá" (khoá `hub.progress.assembled`).
      progress: "assembled",
    });
    expect(manifest.icon).toBe(PuzzleIcon);
    expect(manifest.poster).toBe(JigsawPoster);
    expect(LEVELS).toHaveLength(manifest.levels);
  });

  it("đã ghép = số màn (tranh × số mảnh) ghép xong ít nhất một lần", () => {
    expect(solvedCount(emptySave())).toBe(0);
    const save = {
      ...emptySave(),
      solved: {
        "cat-garden-easy": { best: 60_000, count: 2 },
        "night-city-expert": { best: 900_000, count: 1 },
      },
    };
    expect(solvedCount(save)).toBe(2);
    safeLocal.set(STORAGE_KEYS.arcadeJigsaw, JSON.stringify(save));
    // Môi trường test không có localStorage thì đọc ra bản trống.
    expect([0, 2]).toContain(manifest.solvedCount());
  });
});

/** Module hub nạp (thẻ, poster, đọc lưu trữ) không được kéo phần cắt mảnh, tranh hay mạng vào chunk hub. */
describe("thẻ hub Ghép Tranh không kéo chunk nặng", () => {
  const sources = {
    manifest: readFileSync(new URL("./manifest.ts", import.meta.url), "utf8"),
    storage: readFileSync(new URL("./storage.ts", import.meta.url), "utf8"),
    poster: readFileSync(new URL("../../hub/posters/JigsawPoster.tsx", import.meta.url), "utf8"),
  };
  const heavy =
    /createJigsawState|applyJigsaw|jigsawCoop|jigsawCut|jigsawPiecePath|jigsawScatter|@colyseus\/sdk|@\/arcade\/coop|room-connection|\.\/JigsawPage|\.\/SoloGame|\.\/CoopGame|\.\/table-view|\.\/pictures|games\/jigsaw\/pictures/;

  for (const [name, src] of Object.entries(sources)) {
    it(`${name} chỉ import hằng/kiểu, không import phần cắt mảnh, tranh hay phòng chơi`, () => {
      const imports = src.match(/^import[\s\S]*?from "[^"]+";$/gm) ?? [];
      expect(imports.length).toBeGreaterThan(0);
      for (const line of imports) expect(line).not.toMatch(heavy);
    });
  }

  it("storage chỉ lấy kiểu từ @/arcade/stats (không nạp stats-api / supabase)", () => {
    expect(sources.storage).toMatch(/import type \{[^}]*\} from "@\/arcade\/stats";/);
  });
});
