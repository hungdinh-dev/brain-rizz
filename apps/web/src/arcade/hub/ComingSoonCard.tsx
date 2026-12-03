import { SparklesIcon } from "lucide-react";
import { useTranslation } from "react-i18next";

/*
 * Ô "Thêm game sắp ra mắt" cuối lưới hub (CR-029 điểm 4): bóng phấn mờ của hai kiểu game sắp có,
 * vẽ chung chung (không nhân vật/thương hiệu thật): giếng xếp khối với khối chữ T đang rơi đúng
 * vào chỗ trống, và bảng nối cặp thú (thỏ, mèo, gấu) có đường nối hai lần rẽ giữa hai ô giống nhau.
 * Nét phấn sần nhờ filter #chalk (ChalkDefs trong ArcadeShell). Khối T lơ lửng nhẹ, tắt khi giảm
 * chuyển động (motion-safe + lớp `fx-` bị tắt ở characters.css).
 */

/** Cạnh ô giếng xếp khối; đáy trong giếng ở y = 149, mép trái x = 17. */
const BLOCK = 18;
const block = (col: number, row: number) => ({
  x: 17 + col * BLOCK + 1,
  y: 149 - (row + 1) * BLOCK + 1,
});

/** Khối đã xếp (cột, hàng tính từ đáy): chừa đúng hình chữ T ở cột 2–4. */
const SETTLED: readonly [number, number][] = [
  [0, 0],
  [1, 0],
  [2, 0],
  [4, 0],
  [5, 0],
  [0, 1],
  [1, 1],
  [5, 1],
  [0, 2],
];
const FALLING: readonly [number, number][] = [
  [2, 5],
  [3, 5],
  [4, 5],
  [3, 4],
];

type Face = "bunny" | "cat" | "bear" | null;
/** Bảng nối cặp 3×3, cột giữa đã được xoá; hai thỏ ở hai góc nối được bằng đường 2 lần rẽ. */
const TILES: readonly { c: number; r: number; face: Face }[] = [
  ["bunny", null, "cat"],
  ["cat", null, "bear"],
  ["bear", null, "bunny"],
].flatMap((row, r) => row.map((face, c) => ({ c, r, face: face as Face })));
const TILE_X = 190;
const TILE_Y = 22;
const PITCH = 38;

function FaceArt({ face }: { face: Exclude<Face, null> }) {
  return (
    <g strokeWidth={2.2}>
      {face === "bunny" && (
        <>
          <ellipse cx={11.5} cy={8} rx={3} ry={6.5} />
          <ellipse cx={20.5} cy={8} rx={3} ry={6.5} />
        </>
      )}
      {face === "cat" && <path d="M9.5 13 10 5l5 5.5M22.5 13 22 5l-5 5.5" />}
      {face === "bear" && (
        <>
          <circle cx={9.5} cy={10.5} r={3.6} />
          <circle cx={22.5} cy={10.5} r={3.6} />
        </>
      )}
      <circle cx={16} cy={face === "bunny" ? 20 : 18.5} r={face === "bunny" ? 8.5 : 9} />
      <g stroke="none" fill="currentColor">
        <circle cx={13} cy={19} r={1.4} />
        <circle cx={19} cy={19} r={1.4} />
      </g>
    </g>
  );
}

function ComingSoonArt() {
  const cell = (cx: number, cy: number) =>
    `translate(${TILE_X + cx * PITCH + 3} ${TILE_Y + cy * PITCH + 3})`;
  return (
    <svg
      aria-hidden
      viewBox="0 0 320 170"
      className="chalk-stroke w-full max-w-72 overflow-visible text-chalk/55"
      stroke="currentColor"
    >
      {/* Giếng xếp khối */}
      <path d="M14 26V152H128V26" />
      {SETTLED.map(([c, r]) => (
        <rect
          key={`${c}-${r}`}
          {...block(c, r)}
          width={16}
          height={16}
          rx={3}
          fill="currentColor"
          fillOpacity={0.15}
          strokeWidth={3}
        />
      ))}
      <g className="motion-safe:animate-[fx-rise_3.2s_ease-in-out_infinite]">
        <path d="M62 24v8M80 18v12M98 24v8" strokeWidth={2.5} strokeDasharray="3 4" />
        {FALLING.map(([c, r]) => (
          <rect
            key={`${c}-${r}`}
            {...block(c, r)}
            width={16}
            height={16}
            rx={3}
            className="fill-sun/40 stroke-sun"
            strokeWidth={3}
          />
        ))}
      </g>

      {/* Bảng nối cặp thú */}
      {TILES.map(({ c, r, face }) =>
        face ? (
          <g key={`${r}-${c}`} transform={cell(c, r)}>
            <rect
              width={32}
              height={32}
              rx={7}
              fill="currentColor"
              fillOpacity={0.1}
              strokeWidth={3}
            />
            <FaceArt face={face} />
          </g>
        ) : (
          <rect
            key={`${r}-${c}`}
            transform={cell(c, r)}
            width={32}
            height={32}
            rx={7}
            strokeWidth={1.6}
            strokeDasharray="3 5"
          />
        ),
      )}
      <path
        d={`M${TILE_X + 35} ${TILE_Y + 19}H${TILE_X + PITCH + 19}V${TILE_Y + PITCH * 2 + 19}H${TILE_X + PITCH * 2 + 3}`}
        className="stroke-sun"
        strokeWidth={3.5}
      />
    </svg>
  );
}

/** Ô cuối lưới hub, chỉ trang trí (aria-hidden như trước). */
export function ComingSoonCard() {
  const { t } = useTranslation("arcade");
  return (
    <li
      aria-hidden
      className="flex min-h-52 flex-col items-center justify-center gap-3 rounded-3xl border-[3px] border-dashed border-chalk/60 p-4 text-center"
    >
      <ComingSoonArt />
      <span className="flex items-center gap-2 font-display text-lg font-extrabold text-chalk-muted">
        <SparklesIcon className="size-5" />
        {t("hub.more")}
      </span>
    </li>
  );
}
