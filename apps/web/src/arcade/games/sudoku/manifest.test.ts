import { readFileSync } from "node:fs";
import { SUDOKU_DIFFICULTIES, SUDOKU_MODES, sudokuLevelId } from "@brain-rizz/arcade";
import { Grid3x3Icon } from "lucide-react";
import { afterEach, describe, expect, it } from "vitest";
import { SudokuPoster } from "@/arcade/hub/posters/SudokuPoster";
import { STORAGE_KEYS, safeLocal } from "@/lib/storage";
import { manifest } from "./manifest";
import { emptySave, LEVELS, levelIdOf, solvedCount } from "./storage";

describe("manifest Sudoku (thẻ hub)", () => {
  afterEach(() => safeLocal.remove(STORAGE_KEYS.arcadeSudoku));

  it("thông tin thẻ theo ui-ux 6.14", () => {
    expect(manifest).toMatchObject({
      id: "sudoku",
      href: "/arcade/sudoku/",
      order: 2,
      tone: "grape",
      levels: 8,
      sizes: [9, 9],
    });
    expect(manifest.icon).toBe(Grid3x3Icon);
    expect(manifest.poster).toBe(SudokuPoster);
  });

  it("mã tổ hợp trên web khớp levelId của gói arcade (server ghi thống kê theo mã này)", () => {
    for (const mode of SUDOKU_MODES) {
      for (const d of SUDOKU_DIFFICULTIES) expect(levelIdOf(mode, d)).toBe(sudokuLevelId(mode, d));
    }
    expect(LEVELS).toHaveLength(manifest.levels);
  });

  it("đã giải = số tổ hợp giải xong ít nhất một lần", () => {
    expect(solvedCount(emptySave())).toBe(0);
    const save = {
      ...emptySave(),
      solved: {
        "classic-easy": { best: 1000, count: 4 },
        "killer-expert": { best: 9000, count: 1 },
      },
    };
    expect(solvedCount(save)).toBe(2);
    safeLocal.set(STORAGE_KEYS.arcadeSudoku, JSON.stringify(save));
    // Môi trường test không có localStorage thì đọc ra bản trống.
    expect([0, 2]).toContain(manifest.solvedCount());
  });
});

/** Module hub nạp (thẻ, poster, đọc lưu trữ) không được kéo bộ sinh, kho câu đố hay mạng vào chunk hub. */
describe("thẻ hub Sudoku không kéo chunk nặng", () => {
  const sources = {
    manifest: readFileSync(new URL("./manifest.ts", import.meta.url), "utf8"),
    storage: readFileSync(new URL("./storage.ts", import.meta.url), "utf8"),
    poster: readFileSync(new URL("../../hub/posters/SudokuPoster.tsx", import.meta.url), "utf8"),
  };
  const heavy =
    /generateSudoku|createSudokuState|applySudoku|sudokuCoop|bank-data|@colyseus\/sdk|@\/arcade\/coop|room-connection|\.\/SudokuPage|\.\/SoloGame|\.\/CoopGame/;

  for (const [name, src] of Object.entries(sources)) {
    it(`${name} chỉ import hằng/kiểu, không import bộ sinh, kho câu đố hay phòng chơi`, () => {
      const imports = src.match(/^import[\s\S]*?from "[^"]+";$/gm) ?? [];
      expect(imports.length).toBeGreaterThan(0);
      for (const line of imports) expect(line).not.toMatch(heavy);
    });
  }

  it("storage chỉ lấy kiểu từ @/arcade/stats (không nạp stats-api / supabase)", () => {
    expect(sources.storage).toMatch(/import type \{[^}]*\} from "@\/arcade\/stats";/);
  });
});
