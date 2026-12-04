import { useId } from "react";
import { ArtPiece, artPiece, JigsawScene } from "@/arcade/games/jigsaw/art";
import { BrainMascot } from "@/components/brand";
import { cn } from "@/lib/utils";

/*
 * Poster thẻ Ghép Tranh trên hub (CR-031): khay ghép dở trên nền hồng đỏ chấm phấn. Khung gỗ, mặt
 * bảng mực; tranh minh hoạ (đồi, nhà mái đỏ, khinh khí cầu) đã ghép gần xong, các chỗ còn trống hiện
 * tranh mờ + nét phấn đứt. Mảnh "nhà" đang được một bạn cùng phòng nhấc lên (viền màu ghế pink, con
 * trỏ pink bám theo, bóng nổi); một nhóm hai mảnh nằm vắt trên mép khung; một mảnh góc bị xoay 90°
 * (Chuyên gia) nằm ngoài khay. Não Rizz đứng góc dưới phải.
 *
 * Khung 400×300 (4:3), hai lớp: SVG (khay, mảnh, con trỏ) → linh vật (HTML, BrainMascot).
 * Hover/focus thẻ (thẻ cha có class `group`): mảnh nhà lướt về đúng chỗ và hít vào (viền màu ghế,
 * bóng nổi mờ đi, viền phấn loé + lấp lánh), mảnh góc xoay về thẳng, Não Rizz nhún. Giảm chuyển động
 * thì đứng yên (mọi thay đổi khi hover đều `motion-safe:`; linh vật dùng `char-`).
 * Toàn màu thương hiệu (giống nhau ở sáng/tối): nền `memorize` khác hẳn mặt bảng ở cả hai chế độ và
 * khác màu thẻ đề xuất (`tone: "pink"`). Chỉ trang trí (aria-hidden), không có chữ.
 */

/** Gốc tranh 240 × 180 trong khay (trước khi nghiêng); khay nghiêng nhẹ quanh tâm. */
const PX = 48;
const PY = 44;
const TILT = "rotate(-3 168 134)";

/** Mảnh nhà (2, 1) đang được nhấc: lệch (40, −58) so với chỗ đúng. Hover dời ngược lại. */
const LIFT = { dx: 40, dy: -58 } as const;
const GLIDE =
  "motion-safe:transition-[translate] motion-safe:duration-[900ms] motion-safe:ease-glide";
const DRAG_MOVE =
  "motion-safe:group-hover:-translate-x-[40px] motion-safe:group-hover:translate-y-[58px] motion-safe:group-focus-visible:-translate-x-[40px] motion-safe:group-focus-visible:translate-y-[58px]";
/** Bóng nổi + viền màu ghế mờ đi khi mảnh vừa chạm chỗ (mảnh đã khoá thì không còn viền). */
const LIFT_FADE =
  "motion-safe:transition-opacity motion-safe:delay-[700ms] motion-safe:duration-300 motion-safe:group-hover:opacity-0 motion-safe:group-focus-visible:opacity-0";
/** Viền phấn loé + lấp lánh quanh chỗ vừa hít vào. */
const SNAP_FLASH =
  "opacity-0 motion-safe:transition-opacity motion-safe:delay-[850ms] motion-safe:duration-200 motion-safe:group-hover:opacity-100 motion-safe:group-focus-visible:opacity-100";
/** Mảnh góc xoay từ 90° về thẳng. */
const TURN =
  "[transform-box:fill-box] origin-center motion-safe:transition-[rotate] motion-safe:delay-300 motion-safe:duration-700 motion-safe:ease-pop motion-safe:group-hover:-rotate-90 motion-safe:group-focus-visible:-rotate-90";

const INKED = { strokeLinecap: "round", strokeLinejoin: "round" } as const;

/** Chỗ trống trên khay (cột, hàng). */
const HOLES = [
  [2, 1],
  [0, 0],
  [0, 2],
  [1, 2],
] as const;

function Sparkle({ x, y, r, className }: { x: number; y: number; r: number; className?: string }) {
  const k = r * 0.28;
  return (
    <path
      transform={`translate(${x} ${y})`}
      d={`M0 ${-r}C${k} ${-k} ${k} ${-k} ${r} 0C${k} ${k} ${k} ${k} 0 ${r}C${-k} ${k} ${-k} ${k} ${-r} 0C${-k} ${-k} ${-k} ${-k} 0 ${-r}Z`}
      className={cn("fill-sun stroke-ink", className)}
      strokeWidth={2}
    />
  );
}

export function JigsawPoster() {
  const uid = useId().replace(/[^A-Za-z0-9_-]/g, "");
  const scene = `${uid}-scene`;
  const house = artPiece(2, 1);
  const seams = Array.from({ length: 12 }, (_, i) => artPiece(i % 4, Math.floor(i / 4))).join("");

  return (
    <div
      aria-hidden
      className="relative flex h-full items-center overflow-hidden bg-memorize [background-image:radial-gradient(ellipse_at_80%_10%,rgb(255_255_255/0.2),transparent_55%),radial-gradient(rgb(255_255_255/0.24)_1.4px,transparent_1.6px)] [background-size:100%_100%,16px_16px]"
    >
      <div className="relative aspect-[4/3] w-full">
        <svg
          aria-hidden
          viewBox="0 0 400 300"
          className="absolute inset-0 size-full"
          fill="none"
          {...INKED}
        >
          <defs>
            <g id={scene}>
              <JigsawScene />
            </g>
            {HOLES.map(([c, r]) => (
              <clipPath key={`${c}${r}`} id={`${uid}-h${c}${r}`}>
                <path d={artPiece(c, r)} />
              </clipPath>
            ))}
          </defs>

          <Sparkle x={22} y={22} r={8} />
          <Sparkle x={384} y={150} r={6} />

          <g transform={TILT}>
            {/* Khung gỗ + bóng nhãn dán */}
            <rect x={31} y={34} width={274} height={214} rx={16} className="fill-ink/30" />
            <rect
              x={31}
              y={27}
              width={274}
              height={214}
              rx={16}
              className="fill-identify stroke-ink"
              strokeWidth={4}
            />
            <path
              d="M58 33q50-3 90 0M190 34q50-2 90 1M72 235q60 3 120 0M37 80q-2 40 0 80M299 110q2 50 0 90"
              className="stroke-ink/20"
              strokeWidth={1.8}
            />
            <rect x={PX} y={PY} width={240} height={180} rx={4} className="fill-ink" />

            {/* Tranh đã ghép, nét nối mờ, chỗ trống: mặt bảng + tranh mờ + nét phấn đứt */}
            <g transform={`translate(${PX} ${PY})`}>
              <use href={`#${scene}`} />
              <path d={seams} className="stroke-ink/25" strokeWidth={1.2} />
              {HOLES.map(([c, r]) => {
                const d = artPiece(c, r);
                return (
                  <g key={`${c}${r}`}>
                    <path d={d} className="fill-ink" />
                    <g clipPath={`url(#${uid}-h${c}${r})`} opacity={0.2}>
                      <use href={`#${scene}`} />
                    </g>
                    <path
                      d={d}
                      className="stroke-paper/60"
                      strokeWidth={1.6}
                      strokeDasharray="4 4"
                    />
                  </g>
                );
              })}
            </g>

            {/* Mảnh nhà đang được bạn nhấc (viền pink, bóng nổi, con trỏ bám theo); hover: hít vào */}
            <g className={cn(GLIDE, DRAG_MOVE)}>
              <g transform={`translate(${PX + LIFT.dx} ${PY + LIFT.dy})`}>
                <g className={LIFT_FADE}>
                  <path d={house} transform="translate(5 11)" className="fill-ink/25" />
                  <path d={house} className="stroke-pink" strokeWidth={8} />
                </g>
              </g>
              <ArtPiece
                scene={scene}
                clipId={`${uid}-p21`}
                c={2}
                r={1}
                x={PX + 120 + LIFT.dx}
                y={PY + 60 + LIFT.dy}
                lift={-3}
              />
              <g transform={`translate(${PX + 158 + LIFT.dx} ${PY + 98 + LIFT.dy})`}>
                <path d="M0 3.2V21.7L5.2 17l3.4 7.6 3.6-1.6-3.3-7.4h7.1z" className="fill-ink" />
                <path
                  d="M0 0V18.5L5.2 13.8l3.4 7.6 3.6-1.6-3.3-7.4h7.1z"
                  className="fill-pink stroke-ink"
                  strokeWidth={2.2}
                />
              </g>
            </g>

            {/* Hít vào: viền phấn loé quanh chỗ đúng + lấp lánh */}
            <g className={SNAP_FLASH}>
              <path
                d={house}
                transform={`translate(${PX} ${PY})`}
                className="stroke-paper"
                strokeWidth={3.5}
              />
              <Sparkle x={PX + 118} y={PY + 52} r={9} className="fx fx-sparkle" />
              <Sparkle
                x={PX + 186}
                y={PY + 124}
                r={6}
                className="fx fx-sparkle [animation-delay:0.4s]"
              />
            </g>
          </g>

          {/* Nhóm hai mảnh (0, 2) + (1, 2) đã dính nhau, nằm vắt trên mép khung dưới */}
          <g transform="translate(14 64) rotate(5 108 194)">
            <ArtPiece scene={scene} clipId={`${uid}-p02`} c={0} r={2} x={PX} y={PY + 120} />
            <ArtPiece scene={scene} clipId={`${uid}-p12`} c={1} r={2} x={PX + 60} y={PY + 120} />
          </g>

          {/* Mảnh góc (0, 0) bị xoay 90° ngoài khay; hover xoay về thẳng */}
          <g className={TURN}>
            <ArtPiece scene={scene} clipId={`${uid}-p00`} c={0} r={0} x={318} y={34} angle={90} />
          </g>
        </svg>

        {/* Não Rizz đứng góc dưới phải; nhún khi hover/focus thẻ */}
        <span className="char-happy absolute top-[60%] left-[75%] block aspect-square w-[26%] [animation-play-state:paused]! group-hover:[animation-play-state:running]! group-focus-visible:[animation-play-state:running]!">
          <BrainMascot mood="grin" className="size-full" />
        </span>
      </div>
    </div>
  );
}
