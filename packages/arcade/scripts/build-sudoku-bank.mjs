// Dựng kho đề Sudoku (ADR 0021, CR-030) → `src/sudoku/bank-data.ts`.
//
// Chạy: `pnpm --filter @brain-rizz/arcade sudoku-bank` (Node ≥ 22.18: tự bỏ kiểu TypeScript).
// Tất định: seed cố định → chạy lại (cùng mã nguồn) ra đúng kho cũ. Đổi bộ giải/bộ chấm/thứ tự gọi
// RNG trong `builder.ts` thì kho mới sẽ khác — commit cả kho mới, test kho kiểm lại mọi đề.
//
// Không cần tsx: móc `resolve` dưới đây cho phép import TypeScript không ghi đuôi `.ts` (quy ước của
// repo) và thư mục có `index.ts`.

import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";

// Cần Node tự bỏ kiểu TypeScript (22.18+ hoặc 23.6+) và `module.registerHooks`. `engines` của repo
// cho phép 22.12 nên kiểm trước, báo rõ thay vì lỗi khó hiểu khi import `.ts`.
const [major = 0, minor = 0] = process.versions.node.split(".").map(Number);
const supported = major >= 24 || (major === 23 && minor >= 6) || (major === 22 && minor >= 18);
if (!supported) {
  console.error(
    `Script dựng kho Sudoku cần Node ≥ 22.18 (hoặc ≥ 23.6) để chạy thẳng TypeScript; máy đang dùng Node ${process.versions.node}. Hãy nâng Node rồi chạy lại.`,
  );
  process.exit(1);
}

// Import động: Node cũ không có `registerHooks` thì import tĩnh đã lỗi trước khi kịp kiểm phiên bản.
const { registerHooks } = await import("node:module");
registerHooks({
  resolve(specifier, context, nextResolve) {
    try {
      return nextResolve(specifier, context);
    } catch (err) {
      if (!specifier.startsWith(".")) throw err;
      try {
        return nextResolve(`${specifier}.ts`, context);
      } catch {
        return nextResolve(`${specifier}/index.ts`, context);
      }
    }
  },
});

const { bankBaseSeed, buildEntries, SUDOKU_BANK_COUNT, SUDOKU_BANK_SEED } = await import(
  "../src/sudoku/builder.ts"
);

const COUNT = SUDOKU_BANK_COUNT;
const MODES = ["classic", "killer"];
const NAMES = ["Dễ", "Vừa", "Khó", "Chuyên gia"];

const banks = {};
const report = [];
for (const mode of MODES) {
  banks[mode] = [];
  for (const difficulty of [0, 1, 2, 3]) {
    const started = performance.now();
    const { codes, stats } = buildEntries(
      mode,
      difficulty,
      COUNT,
      bankBaseSeed(mode),
      (n, tries) => {
        if (n % 10 === 0)
          process.stdout.write(`  ${mode}/${difficulty}: ${n} đề / ${tries} lần thử\n`);
      },
    );
    banks[mode].push(codes);
    const avg = (xs) => xs.reduce((a, b) => a + b, 0) / Math.max(1, xs.length);
    report.push({
      mode,
      difficulty: NAMES[difficulty],
      puzzles: codes.length,
      tries: stats.tries,
      givensAvg: Number(avg(stats.givens).toFixed(1)),
      givensMin: Math.min(...stats.givens),
      givensMax: Math.max(...stats.givens),
      stepsAvg: Number(avg(stats.steps).toFixed(1)),
      seconds: Number(((performance.now() - started) / 1000).toFixed(1)),
      uses: Object.fromEntries(
        Object.entries(stats.uses).map(([id, n]) => [id, Number((n / codes.length).toFixed(2))]),
      ),
    });
  }
}

const list = (name, doc, levels) =>
  [
    `/** ${doc} */`,
    `export const ${name}: readonly (readonly string[])[] = [`,
    ...levels.map((codes) => ["  [", ...codes.map((c) => `    "${c}",`), "  ],"].join("\n")),
    "];",
  ].join("\n");

const out = [
  "// Tệp sinh tự động bởi `packages/arcade/scripts/build-sudoku-bank.mjs` — KHÔNG sửa tay.",
  `// Kho đề Sudoku (ADR 0021): seed ${SUDOKU_BANK_SEED}, ${COUNT} đề gốc mỗi chế độ × độ khó, mã hoá theo`,
  "// `codec.ts`. Mỗi mảng con là một độ khó 0..3 (Dễ / Vừa / Khó / Chuyên gia).",
  "",
  list("CLASSIC_BANK", "Kho Cổ điển: 81 ký tự mỗi đề.", banks.classic),
  "",
  list("KILLER_BANK", "Kho Killer: 81 ký tự lưới + 81 ký tự chỉ số lồng mỗi đề.", banks.killer),
  "",
].join("\n");

const target = new URL("../src/sudoku/bank-data.ts", import.meta.url);
writeFileSync(target, out);
const kib = (n) => (n / 1024).toFixed(1);
console.log(
  `Đã ghi ${fileURLToPath(target)}: ${kib(Buffer.byteLength(out))} KiB thô, ${kib(gzipSync(out).length)} KiB gzip`,
);
console.log(JSON.stringify(report, null, 2));
