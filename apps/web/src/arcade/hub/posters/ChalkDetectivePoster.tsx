import type { RoomKind } from "@brain-rizz/arcade";
import { useId } from "react";
import { useTranslation } from "react-i18next";
import { FloorPatternDefs, floorPatternId } from "@/arcade/games/chalk-detective/floor-art";
import { Character } from "@/components/characters/Character";
import { cn } from "@/lib/utils";

/*
 * Poster thẻ Phá Án trên hub (CR-029 điểm 4): "hiện trường bánh kem". Bản đồ nhà nhìn từ trên (nền
 * nhà dùng chung pattern với màn chơi, floor-art.tsx) ghim trên giấy kẻ ô xanh kiểu bản vẽ nhà
 * (màu analyze = nhóm Phân tích); bánh kem mất một miếng
 * (viền đứt chỗ miếng bánh), vụn bánh + dấu chân dẫn ra vườn tới Tròn còn dính kem trên má; Cam
 * suy nghĩ, Mochi giật mình; kính lúp phóng to dấu chân; ảnh polaroid "?" nối chỉ đỏ tới bánh;
 * băng dính hiện trường ghi tên game.
 *
 * Khung 400×300 (4:3), ba lớp cùng tỉ lệ chồng lên nhau: SVG nền (bản đồ, chỉ đỏ, polaroid) →
 * nhân vật (HTML, component Character) → SVG trước (kính lúp, băng dính).
 * Hover/focus thẻ (thẻ cha có class `group`): kính lúp lia theo dấu chân, ảnh đung đưa, nhân vật
 * cử động. Giảm chuyển động thì đứng yên (motion-safe + khối `char-`/`fx-` cuối characters.css).
 * Toàn màu thương hiệu (giống nhau ở sáng/tối, như màu thẻ): nền poster khác hẳn mặt bảng ở cả
 * hai chế độ nên khung thẻ vẫn rõ trên bảng tối (nền bg-board sẽ lẫn vào trang ở chế độ tối).
 * Chỉ trang trí (aria-hidden): tên, mô tả game nằm ở chữ của thẻ.
 */

type P = readonly [number, number];

/** Ô bản đồ, gốc lưới 7×5 ô (toạ độ poster, trước khi nghiêng). */
const CELL = 44;
const GX = 46;
const GY = 42;
/** Tờ bản đồ nghiêng nhẹ quanh tâm poster. */
const TILT = -2;
const PIVOT: P = [200, 152];

const r1 = (v: number) => Math.round(v * 10) / 10;
const rad = (deg: number) => (deg * Math.PI) / 180;

/** Điểm trên bản đồ → toạ độ poster (sau khi nghiêng), để nối chỉ đỏ đúng vào bánh. */
function tilt([x, y]: P): P {
  const dx = x - PIVOT[0];
  const dy = y - PIVOT[1];
  const c = Math.cos(rad(TILT));
  const s = Math.sin(rad(TILT));
  return [r1(PIVOT[0] + dx * c - dy * s), r1(PIVOT[1] + dx * s + dy * c)];
}

function polar([cx, cy]: P, r: number, deg: number): P {
  return [r1(cx + r * Math.cos(rad(deg))), r1(cy + r * Math.sin(rad(deg)))];
}

const ROOMS: readonly {
  room: RoomKind;
  x: number;
  y: number;
  w: number;
  h: number;
  tint: string;
}[] = [
  { room: "kitchen", x: 0, y: 0, w: 3, h: 3, tint: "fill-pink/45" },
  { room: "living", x: 3, y: 0, w: 4, h: 2, tint: "fill-sun/50" },
  { room: "garden", x: 3, y: 2, w: 4, h: 3, tint: "fill-mint/55" },
  { room: "bedroom", x: 0, y: 3, w: 3, h: 2, tint: "fill-grape/45" },
];

/** Lưới ô đứt nét (giống bản đồ trong game); tường vẽ đè lên. */
const GRID = [
  ...[1, 2, 3, 4, 5, 6].map((c) => `M${GX + CELL * c} ${GY}V${GY + CELL * 5}`),
  ...[1, 2, 3, 4].map((r) => `M${GX} ${GY + CELL * r}H${GX + CELL * 7}`),
].join("");

/** Tường trong, chừa cửa: bếp–khách, bếp–vườn (dấu chân đi qua), khách–vườn, bếp–ngủ. */
const WALLS = "M178 42V64M178 92V138M178 166V262M178 130H284M310 130H354M46 174H96M124 174H178";

/** Bánh kem: tâm, bán kính; miếng bị ăn từ −10° tới 50° (hướng về cửa ra vườn). */
const CAKE: P = [112, 110];
const CAKE_R = 18;
const BITE = [-10, 50] as const;
const BITE_A = polar(CAKE, CAKE_R, BITE[0]);
const BITE_B = polar(CAKE, CAKE_R, BITE[1]);
const CAKE_PATH = `M${BITE_B.join(" ")}A${CAKE_R} ${CAKE_R} 0 1 1 ${BITE_A.join(" ")}L${CAKE.join(" ")}Z`;
const BITE_PATH = `M${CAKE.join(" ")}L${BITE_A.join(" ")}A${CAKE_R} ${CAKE_R} 0 0 1 ${BITE_B.join(" ")}Z`;
/** Chấm kem viền bánh và dâu, tránh chỗ miếng bị ăn. */
const CREAM = [70, 105, 140, 175, 210, 245, 280, 315].map((a) => polar(CAKE, 13.5, a));
const BERRIES = [125, 215, 305].map((a) => polar(CAKE, 6.5, a));

/** Vụn bánh rơi từ miếng bị ăn ra phía cửa: x, y, bán kính, màu. */
const CRUMBS: readonly [number, number, number, string][] = [
  [126, 116, 1.8, "fill-pink"],
  [131, 121, 2.2, "fill-pink"],
  [137, 117, 1.6, "fill-sun"],
  [141, 126, 2, "fill-pink"],
  [148, 130, 1.5, "fill-paper"],
  [155, 136, 1.9, "fill-pink"],
  [162, 133, 1.4, "fill-sun"],
  [168, 143, 1.7, "fill-pink"],
  [190, 151, 1.5, "fill-pink"],
  [204, 156, 1.3, "fill-sun"],
  // Cuối dấu chân, quanh chân Tròn
  [270, 212, 1.6, "fill-pink"],
  [286, 226, 1.8, "fill-sun"],
  [327, 229, 1.6, "fill-pink"],
];

/** Dấu chân gấu dọc đường cong bậc hai từ bàn ăn, qua cửa, ra vườn; trái/phải xen kẽ. */
const TRAIL_A: P = [146, 140];
const TRAIL_B: P = [210, 150];
const TRAIL_C: P = [268, 204];
const PAWS = Array.from({ length: 8 }, (_, i) => {
  const t = 0.1 + i * 0.11;
  const u = 1 - t;
  const x = u * u * TRAIL_A[0] + 2 * t * u * TRAIL_B[0] + t * t * TRAIL_C[0];
  const y = u * u * TRAIL_A[1] + 2 * t * u * TRAIL_B[1] + t * t * TRAIL_C[1];
  const dx = 2 * u * (TRAIL_B[0] - TRAIL_A[0]) + 2 * t * (TRAIL_C[0] - TRAIL_B[0]);
  const dy = 2 * u * (TRAIL_B[1] - TRAIL_A[1]) + 2 * t * (TRAIL_C[1] - TRAIL_B[1]);
  const len = Math.hypot(dx, dy);
  const side = i % 2 === 0 ? -4 : 4;
  return {
    x: r1(x - (dy / len) * side),
    y: r1(y + (dx / len) * side),
    a: r1((Math.atan2(dy, dx) * 180) / Math.PI + 90),
  };
});

/** Chỉ đỏ: từ ghim polaroid tới ghim trên mép đĩa bánh, võng nhẹ. */
const PIN: P = [350, 14];
const CAKE_PIN = tilt([126, 90]);
const STRING = `M${PIN.join(" ")}Q${r1((PIN[0] + CAKE_PIN[0]) / 2)} ${r1((PIN[1] + CAKE_PIN[1]) / 2 + 22)} ${CAKE_PIN.join(" ")}`;

/**
 * Kính lúp: lúc nghỉ đặt đúng tâm dấu chân thứ 4 (PAWS[3] sau khi nghiêng), hover thì lia
 * (44,5; 15,5) tới tâm dấu chân thứ 7 (PAWS[6]). Số viết tay vì class Tailwind phải tĩnh; đổi
 * TRAIL_* thì tính lại hai điểm này.
 */
const LENS: P = [198.5, 160.4];
const LENS_R = 29;
const GLIDE =
  "motion-safe:transition-[translate] motion-safe:duration-[1100ms] motion-safe:ease-glide";
const LENS_MOVE =
  "motion-safe:group-hover:translate-x-[44.5px] motion-safe:group-hover:translate-y-[15.5px] motion-safe:group-focus-visible:translate-x-[44.5px] motion-safe:group-focus-visible:translate-y-[15.5px]";
/** Nội dung phóng to dịch ngược (trước khi ×2) để kính luôn soi đúng chỗ bên dưới. */
const LENS_COUNTER =
  "motion-safe:group-hover:-translate-x-[44.5px] motion-safe:group-hover:-translate-y-[15.5px] motion-safe:group-focus-visible:-translate-x-[44.5px] motion-safe:group-focus-visible:-translate-y-[15.5px]";
const SWING =
  "[transform-box:fill-box] origin-top motion-safe:transition-[rotate] motion-safe:duration-700 motion-safe:ease-pop motion-safe:group-hover:-rotate-6 motion-safe:group-focus-visible:-rotate-6";

/** Nét mực chung cho hình vẽ (giống art.tsx: viền tròn đầu). */
const INKED = { strokeLinecap: "round", strokeLinejoin: "round" } as const;

/** Một dấu chân gấu: đệm chân + 4 ngón, hướng ngón theo chiều đi. */
function Paw({ x, y, a }: { x: number; y: number; a: number }) {
  return (
    <g transform={`translate(${x} ${y}) rotate(${a})`}>
      <ellipse cy={1.9} rx={3.8} ry={3.2} />
      <circle cx={-3.9} cy={-2.9} r={1.45} />
      <circle cx={-1.35} cy={-4.7} r={1.45} />
      <circle cx={1.35} cy={-4.7} r={1.45} />
      <circle cx={3.9} cy={-2.9} r={1.45} />
    </g>
  );
}

/** Bóng đổ dưới chân nhân vật (lớp nền, không nghiêng). */
function Shadow({ cx, cy, rx }: { cx: number; cy: number; rx: number }) {
  return <ellipse cx={cx} cy={cy} rx={rx} ry={4.5} className="fill-ink/25" />;
}

export function ChalkDetectivePoster() {
  const { t, i18n } = useTranslation("arcade");
  const uid = useId().replace(/[^A-Za-z0-9_-]/g, "");
  const mapId = `${uid}-map`;
  const clipId = `${uid}-lens`;
  const name = t("games.chalk-detective.name").toLocaleUpperCase(i18n.language);
  // Ba lần tên game, chạy tràn hai mép như băng dính thật (lần giữa luôn hiện trọn)
  const tape = `${name} • ${name} • ${name}`;

  return (
    <div
      aria-hidden
      className="relative flex h-full items-center overflow-hidden bg-analyze [background-image:radial-gradient(ellipse_at_20%_20%,rgb(255_255_255/0.16),transparent_55%),linear-gradient(rgb(255_255_255/0.16)_1.5px,transparent_1.5px),linear-gradient(90deg,rgb(255_255_255/0.16)_1.5px,transparent_1.5px)] [background-size:100%_100%,18px_18px,18px_18px] [background-position:center]"
    >
      <div className="relative aspect-[4/3] w-full">
        {/* Lớp nền: bản đồ, chỉ đỏ, polaroid, bóng nhân vật */}
        <svg aria-hidden viewBox="0 0 400 300" className="absolute inset-0 size-full" fill="none">
          <FloorPatternDefs idPrefix={uid} />
          <g id={mapId} transform={`rotate(${TILT} ${PIVOT[0]} ${PIVOT[1]})`} {...INKED}>
            {/* Tờ giấy + bóng kiểu nhãn dán, băng dính giấy hai góc dưới */}
            <rect x={24} y={29} width={352} height={256} rx={8} className="fill-ink/30" />
            <rect
              x={24}
              y={24}
              width={352}
              height={256}
              rx={8}
              className="fill-paper stroke-ink"
              strokeWidth={3.5}
            />
            {/* Sàn: màu phòng + chất liệu sàn (pattern theo ô, như màn chơi) */}
            <g transform={`translate(${GX} ${GY}) scale(${CELL})`}>
              {ROOMS.map((r) => (
                <g key={r.room}>
                  <rect x={r.x} y={r.y} width={r.w} height={r.h} className={r.tint} />
                  <rect
                    x={r.x}
                    y={r.y}
                    width={r.w}
                    height={r.h}
                    fill={`url(#${floorPatternId(uid, r.room)})`}
                  />
                </g>
              ))}
            </g>
            <path d={GRID} className="stroke-ink/20" strokeWidth={1.2} strokeDasharray="3 4" />

            {/* Bếp: kệ bếp (2 bếp nấu, bồn rửa), bàn tròn, hai ghế */}
            <rect
              x={86}
              y={46}
              width={84}
              height={15}
              rx={2.5}
              className="fill-paper stroke-ink"
              strokeWidth={2.2}
            />
            <circle cx={100} cy={53.5} r={4.5} className="stroke-ink" strokeWidth={1.6} />
            <circle cx={115} cy={53.5} r={4.5} className="stroke-ink" strokeWidth={1.6} />
            <rect
              x={134}
              y={49}
              width={26}
              height={9}
              rx={2}
              className="fill-sky stroke-ink"
              strokeWidth={1.6}
            />
            <rect
              x={62}
              y={102}
              width={16}
              height={16}
              rx={4}
              className="fill-identify stroke-ink"
              strokeWidth={2}
            />
            <rect
              x={104}
              y={147}
              width={16}
              height={14}
              rx={4}
              className="fill-identify stroke-ink"
              strokeWidth={2}
            />
            <circle
              cx={CAKE[0]}
              cy={CAKE[1]}
              r={33}
              className="fill-sun stroke-ink"
              strokeWidth={3}
            />
            <path
              d="M86 96q12-6 24-3M120 135q10 3 18-3M84 120q4 6 10 9"
              className="stroke-identify"
              strokeWidth={1.5}
            />

            {/* Bánh kem nhìn từ trên: đĩa, bánh thiếu một miếng, viền đứt chỗ miếng bánh */}
            <circle
              cx={CAKE[0]}
              cy={CAKE[1]}
              r={24}
              className="fill-paper stroke-ink"
              strokeWidth={2.4}
            />
            <circle cx={CAKE[0]} cy={CAKE[1]} r={20} className="stroke-ink/20" strokeWidth={1.2} />
            <path d={CAKE_PATH} className="fill-pink stroke-ink" strokeWidth={2.4} />
            <path
              d={BITE_PATH}
              className="stroke-ink"
              strokeWidth={1.5}
              strokeDasharray="2.6 2.6"
            />
            {CREAM.map(([x, y]) => (
              <circle
                key={`${x}-${y}`}
                cx={x}
                cy={y}
                r={2.5}
                className="fill-paper stroke-ink"
                strokeWidth={1.1}
              />
            ))}
            {BERRIES.map(([x, y]) => (
              <circle
                key={`${x}-${y}`}
                cx={x}
                cy={y}
                r={3.2}
                className="fill-memorize stroke-ink"
                strokeWidth={1.3}
              />
            ))}
            <circle
              cx={CAKE[0]}
              cy={CAKE[1]}
              r={2.4}
              className="fill-sky stroke-ink"
              strokeWidth={1.2}
            />
            {CRUMBS.map(([x, y, r, fill]) => (
              <circle
                key={`${x}-${y}`}
                cx={x}
                cy={y}
                r={r}
                className={cn(fill, "stroke-ink")}
                strokeWidth={1}
              />
            ))}
            <g className="fill-ink/70">
              {PAWS.map((p) => (
                <Paw key={`${p.x}-${p.y}`} {...p} />
              ))}
            </g>

            {/* Phòng khách: sofa sát tường trên, thảm, chậu cây góc */}
            <rect
              x={188}
              y={46}
              width={70}
              height={18}
              rx={4}
              className="fill-visualize stroke-ink"
              strokeWidth={2.2}
            />
            <rect
              x={196}
              y={53}
              width={54}
              height={11}
              rx={3}
              className="fill-grape stroke-ink"
              strokeWidth={1.6}
            />
            <rect
              x={208}
              y={76}
              width={78}
              height={44}
              rx={4}
              className="fill-pink stroke-ink"
              strokeWidth={2}
            />
            <rect
              x={213}
              y={81}
              width={68}
              height={34}
              rx={2}
              className="stroke-paper"
              strokeWidth={1.4}
              strokeDasharray="4 3"
            />
            <circle cx={336} cy={112} r={9} className="fill-identify stroke-ink" strokeWidth={2} />
            <path
              d="M336 112l-9-9M336 112l10-8M336 112l-2 -13M336 112l-11 3M336 112l11 4"
              className="stroke-compute"
              strokeWidth={4.5}
            />
            <path
              d="M336 112l-9-9M336 112l10-8M336 112l-2 -13"
              className="stroke-mint"
              strokeWidth={2}
            />

            {/* Phòng ngủ: giường sát tường trái */}
            <rect
              x={52}
              y={182}
              width={40}
              height={72}
              rx={4}
              className="fill-identify stroke-ink"
              strokeWidth={2.4}
            />
            <rect
              x={55}
              y={204}
              width={34}
              height={46}
              rx={3}
              className="fill-grape stroke-ink"
              strokeWidth={2}
            />
            <path d="M55 212h34" className="stroke-paper" strokeWidth={1.6} />
            <rect
              x={58}
              y={187}
              width={28}
              height={12}
              rx={4}
              className="fill-paper stroke-ink"
              strokeWidth={2}
            />

            {/* Vườn: bụi cây, vài bông hoa */}
            <g className="fill-compute stroke-ink" strokeWidth={2.2}>
              <circle cx={198} cy={244} r={10} />
              <circle cx={212} cy={238} r={11} />
              <circle cx={214} cy={251} r={9} />
            </g>
            <path d="M206 234q4-3 8 0M193 242q3-3 6-1" className="stroke-mint" strokeWidth={1.8} />
            {(
              [
                [244, 252],
                [334, 150],
                [342, 246],
              ] as const
            ).map(([x, y]) => (
              <g key={x}>
                <circle cx={x} cy={y} r={4} className="fill-pink stroke-ink" strokeWidth={1.4} />
                <circle cx={x} cy={y} r={1.5} className="fill-sun" />
              </g>
            ))}

            {/* Tường */}
            <path d={WALLS} className="stroke-ink" strokeWidth={5} />
            <rect
              x={GX}
              y={GY}
              width={CELL * 7}
              height={CELL * 5}
              rx={3}
              className="stroke-ink"
              strokeWidth={5}
            />

            {/* Băng dính giấy hai góc dưới tờ bản đồ */}
            <rect
              x={-17}
              y={-6}
              width={34}
              height={12}
              transform="translate(32 276) rotate(38)"
              className="fill-mint/80 stroke-ink/40"
              strokeWidth={1.2}
            />
            <rect
              x={-17}
              y={-6}
              width={34}
              height={12}
              transform="translate(368 276) rotate(-38)"
              className="fill-pink/80 stroke-ink/40"
              strokeWidth={1.2}
            />
          </g>

          {/* Bóng dưới chân ba nghi phạm (khớp vị trí lớp nhân vật) */}
          <Shadow cx={127} cy={241} rx={17} />
          <Shadow cx={246} cy={123} rx={17} />
          <Shadow cx={304} cy={227} rx={18} />

          {/* Chỉ đỏ từ ảnh tới bánh, ghim ở mép đĩa */}
          <path d={STRING} className="stroke-memorize" strokeWidth={2.2} strokeLinecap="round" />
          <circle
            cx={CAKE_PIN[0]}
            cy={CAKE_PIN[1]}
            r={3.6}
            className="fill-memorize stroke-ink"
            strokeWidth={1.6}
          />

          {/* Ảnh polaroid nghi phạm "?" ghim trên bảng; đung đưa quanh ghim khi hover */}
          <g transform={`translate(${PIN[0]} ${PIN[1] - 2}) rotate(7)`} {...INKED}>
            <g className={SWING}>
              <rect x={-32} y={2} width={68} height={82} rx={3} className="fill-ink/30" />
              <rect
                x={-34}
                y={-2}
                width={68}
                height={82}
                rx={3}
                className="fill-paper stroke-ink"
                strokeWidth={2.5}
              />
              <rect x={-28} y={5} width={56} height={52} rx={1.5} className="fill-ink" />
              <g className="fill-visualize">
                <circle cx={-10} cy={22} r={6} />
                <circle cx={10} cy={22} r={6} />
                <circle cx={0} cy={35} r={14} />
                <path d="M-22 57c2-9 11-13 22-13s20 4 22 13z" />
              </g>
              <text
                y={43}
                textAnchor="middle"
                fontSize={24}
                fontWeight={800}
                className="fill-sun stroke-ink font-display"
                strokeWidth={1.5}
                paintOrder="stroke"
              >
                ?
              </text>
              <path
                d="M-22 67q3-3 6 0t6 0 6 0 6 0 6 0M-22 74h18"
                className="stroke-ink/60"
                strokeWidth={1.6}
              />
            </g>
            <circle cx={0} cy={2} r={5.5} className="fill-memorize stroke-ink" strokeWidth={2} />
            <circle cx={-1.6} cy={0.4} r={1.6} className="fill-paper/80" />
          </g>
        </svg>

        {/*
         * Ba nghi phạm (component Character của Brain Rizz), vị trí theo % khung 400×300.
         * Hoạt ảnh nhân vật dừng (play-state paused, `!` để thắng lớp char-/fx- không nằm trong
         * layer) và chạy khi hover/focus thẻ.
         */}
        <div className="absolute inset-0 **:[animation-play-state:paused]! group-hover:**:[animation-play-state:running]! group-focus-visible:**:[animation-play-state:running]!">
          <Character
            id="mochi"
            mood="surprised"
            size={60}
            className="absolute top-[61.3%] left-[24%] aspect-square w-[15%] [&_svg]:size-full"
          />
          <Character
            id="cam"
            mood="thinking"
            size={60}
            className="absolute top-[22%] left-[54%] aspect-square w-[15%] [&_svg]:size-full"
          />
          {/* Tròn cuối dấu chân, má dính kem: kem vẽ đè nên nhún cả khối (char-happy ở lớp bọc) */}
          <span className="char-happy absolute top-[55.3%] left-[68%] block aspect-square w-[16%]">
            <Character
              id="tron"
              mood="happy"
              size={64}
              animated={false}
              className="block size-full [&_svg]:size-full"
            />
            <svg
              aria-hidden
              viewBox="0 0 200 200"
              className="absolute inset-0 size-full overflow-visible"
              {...INKED}
            >
              <path
                d="M116 134c2-9 15-13 22-6 5 5 2 11-3 11 0 6-6 9-10 4-6 2-11-3-9-9z"
                className="fill-pink stroke-ink"
                strokeWidth={4.5}
              />
              <circle cx={127} cy={133} r={4} className="fill-memorize" />
              <circle cx={152} cy={156} r={5} className="fill-sun stroke-ink" strokeWidth={3.5} />
            </svg>
          </span>
        </div>

        {/* Lớp trước: kính lúp (soi dấu chân, lia theo khi hover), băng dính hiện trường */}
        <svg
          aria-hidden
          viewBox="0 0 400 300"
          className="absolute inset-0 size-full"
          fill="none"
          {...INKED}
        >
          <defs>
            <clipPath id={clipId}>
              <circle r={LENS_R - 1.5} />
            </clipPath>
          </defs>
          <g className={cn(GLIDE, LENS_MOVE)}>
            <g transform={`translate(${LENS[0]} ${LENS[1]})`}>
              <g transform="rotate(125)">
                <rect
                  x={LENS_R + 2}
                  y={-5.5}
                  width={30}
                  height={11}
                  rx={5.5}
                  className="fill-identify stroke-ink"
                  strokeWidth={2.6}
                />
                <rect x={LENS_R - 1} y={-6.5} width={8} height={13} rx={2} className="fill-ink" />
              </g>
              <g clipPath={`url(#${clipId})`}>
                <circle r={LENS_R} className="fill-paper" />
                <g transform="scale(2)">
                  <g className={cn(GLIDE, LENS_COUNTER)}>
                    <use href={`#${mapId}`} transform={`translate(${-LENS[0]} ${-LENS[1]})`} />
                  </g>
                </g>
                <circle r={LENS_R} className="fill-sky/20" />
              </g>
              <circle r={LENS_R} className="stroke-ink" strokeWidth={8} />
              <circle r={LENS_R} className="stroke-sun" strokeWidth={3.5} />
              <path d="M-19 -9a21 21 0 0 1 12-12" className="stroke-paper/90" strokeWidth={3.5} />
            </g>
          </g>

          <g transform="translate(50 50) rotate(-38)">
            <rect
              x={-130}
              y={-12}
              width={260}
              height={24}
              className="fill-sun stroke-ink"
              strokeWidth={2.5}
            />
            <text
              y={4.5}
              textAnchor="middle"
              fontSize={12.5}
              fontWeight={800}
              letterSpacing={1}
              className="fill-ink font-display"
            >
              {tape}
            </text>
          </g>
        </svg>
      </div>
    </div>
  );
}
