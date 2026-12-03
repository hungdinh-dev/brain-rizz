import type { RoomKind } from "@brain-rizz/arcade";
import { memo, type ReactNode } from "react";

/*
 * Nền nhà theo loại phòng: mỗi loại phòng một <pattern> SVG vẽ chất liệu sàn thật (ván gỗ, gạch men,
 * gạch caro chéo, cỏ, thảm, bê tông…). Hoa văn chỉ là nét/chấm mực bán trong suốt PHỦ LÊN màu phòng
 * (lớp bg-* của ô do board-layout tô), không tự tô màu nền đặc, để giữ thuật toán "hai phòng kề khác
 * họ màu". Bản đồ luôn là nền giấy (bg-paper) ở cả sáng lẫn tối nên nét mực đọc rõ ở cả hai chế độ.
 *
 * Hệ toạ độ: 1 đơn vị = 1 ô (giống SVG tường/lưới trong BoardView, viewBox `0 0 n n`), pattern dùng
 * patternUnits="userSpaceOnUse" nên gạch 0,5 ô luôn là nửa ô và tự to theo khi phóng to bản đồ.
 * Nét KHÔNG dùng vector-effect (trình duyệt không áp nó trong pattern): độ dày tính theo ô, ~0,035 ô
 * ≈ 1px ở ô 28px (12×12 trên điện thoại), ~1,7px ở ô 48px.
 *
 * Cách gắn (làm sau, trong BoardView):
 *   const floorId = useId();
 *   <svg viewBox={`0 0 ${n} ${n}`} preserveAspectRatio="none" className="pointer-events-none absolute inset-0">
 *     <FloorPatternDefs idPrefix={floorId} />
 *     {rooms.map(({ key, room, cells }) => (
 *       // path = hợp các ô của phòng: `M${c} ${r}h1v1h-1z` cho từng ô [r, c]
 *       <path key={key} d={cellsPath(cells)} fill={`url(#${floorPatternId(floorId, room)})`} />
 *     ))}
 *   </svg>
 * Lớp này phải nằm TRÊN màu phòng nhưng DƯỚI đồ vật/quân: hoặc đặt SVG ngay sau lưới ô (z-[1]) và
 * nâng hình trong ô lên z-[2], hoặc chuyển luôn màu phòng vào SVG (path tô màu rồi path hoa văn) và
 * để ô trong suốt. Chỉ một SVG cho cả bản đồ, không vẽ hoa văn riêng từng ô.
 */

/** Độ dày nét chuẩn (đơn vị ô). */
const LINE = 0.035;
/** Nét chi tiết mảnh (vân gỗ, sọc thảm). */
const FINE = 0.022;

interface FloorSpec {
  /** Kích thước ô lặp của pattern, theo đơn vị ô bản đồ. */
  w: number;
  h: number;
  /** Độ mờ chung của cả lớp hoa văn (0,12–0,3): đủ nhận ra chất liệu, không lấn đồ vật. */
  opacity: number;
  /** Nét/chấm mực, vẽ trong hệ toạ độ [0, w] × [0, h]. */
  ink: ReactNode;
  /** Vệt sáng màu giấy (tuỳ chọn), cho gạch men bóng. */
  shine?: ReactNode;
}

/** Số giả ngẫu nhiên cố định (LCG) để rải chấm/cỏ: cùng hình ở mọi lần render, không nhấp nháy. */
function scatter(seed: number, count: number, w: number, h: number, margin: number) {
  let s = seed;
  const next = () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
  return Array.from({ length: count }, () => ({
    x: margin + next() * (w - 2 * margin),
    y: margin + next() * (h - 2 * margin),
    r: next(),
  }));
}

/**
 * Đường ron gạch vuông cạnh `size` trong ô lặp w×h. Nét nằm đúng mép ô lặp bị cắt mất một nửa, nên
 * vẽ cả mép 0 lẫn mép w (h): hai nửa ghép lại thành nét đủ dày.
 */
function gridPath(size: number, w: number, h: number) {
  const parts: string[] = [];
  for (let x = 0; x <= w + 1e-9; x += size) parts.push(`M${round(x)} 0V${h}`);
  for (let y = 0; y <= h + 1e-9; y += size) parts.push(`M0 ${round(y)}H${w}`);
  return parts.join("");
}

function round(v: number) {
  return Math.round(v * 10000) / 10000;
}

/** Ron thảm xốp ghép có răng: sóng vuông lồi lõm, vẽ ở cả hai mép để hai nửa răng đều hiện. */
function puzzleEdges(size: number, span: number) {
  const tooth = size * 0.1;
  const seg = (a: number) => [a + size * 0.2, a + size * 0.34, a + size * 0.66, a + size * 0.8];
  const parts: string[] = [];
  for (let k = 0; k <= span / size + 1e-9; k++) {
    const line = round(k * size);
    for (let a = 0; a < span - 1e-9; a += size) {
      const [p1, p2, p3, p4] = seg(a).map(round);
      // Cạnh ngang tại y = line: răng xuống ở đoạn đầu, răng lên ở đoạn sau
      parts.push(
        `M${round(a)} ${line}H${p1}V${round(line + tooth)}H${p2}V${line}H${p3}V${round(line - tooth)}H${p4}V${line}H${round(a + size)}`,
      );
      // Cạnh dọc tại x = line: răng phải rồi răng trái
      parts.push(
        `M${line} ${round(a)}V${p1}H${round(line - tooth)}V${p2}H${line}V${p3}H${round(line + tooth)}V${p4}H${line}V${round(a + size)}`,
      );
    }
  }
  return parts.join("");
}

/** Bụi cỏ ba lá tại (x, y), cao `s` ô. */
function tuft(x: number, y: number, s: number) {
  return `M${round(x)} ${round(y)}l${round(-s * 0.45)} ${round(-s * 0.8)}M${round(x)} ${round(y)}l${round(s * 0.05)} ${round(-s)}M${round(x)} ${round(y)}l${round(s * 0.5)} ${round(-s * 0.75)}`;
}

/** Vệt màu loang (bãi sơn) tâm (x, y) bán kính r: hình sao mềm + vài giọt bắn. */
function splat(x: number, y: number, r: number) {
  const pts = Array.from({ length: 10 }, (_, i) => {
    const a = (i / 10) * Math.PI * 2;
    const k = i % 2 === 0 ? 1 : 0.62;
    return `${round(x + Math.cos(a) * r * k)} ${round(y + Math.sin(a) * r * k)}`;
  });
  return `M${pts.join("L")}Z`;
}

const HEX_S = 1 / 6;
const HEX_H = (Math.sqrt(3) / 2) * HEX_S;

const grass = scatter(7, 30, 2, 2, 0.1);
const flowers = scatter(31, 5, 2, 2, 0.12);
const chips = scatter(11, 26, 1, 1, 0.05);
const concrete = scatter(23, 46, 2, 2, 0.02);

const FLOORS: Record<RoomKind, FloorSpec> = {
  // Phòng khách: ván gỗ 1 ô × 0,25 ô lát so le, có vân gỗ.
  living: {
    w: 1,
    h: 0.5,
    opacity: 0.22,
    ink: (
      <>
        <path d="M0 0.125H1M0 0.375H1M0.35 0.125V0.375M0.85 0.375V0.5M0.85 0V0.125" />
        <path
          d="M0.06 0.26q0.12-0.035 0.24 0M0.45 0.22q0.15 0.03 0.32 0M0.2 0.45q0.15 0.03 0.3 0M0.1 0.06q0.15-0.03 0.3 0M0.88 0.06q0.06 0.02 0.1 0"
          strokeWidth={FINE}
        />
      </>
    ),
  },
  // Bếp: gạch vuông 0,5 ô, góc có vệt men bóng.
  kitchen: {
    w: 0.5,
    h: 0.5,
    opacity: 0.24,
    ink: <path d={gridPath(0.5, 0.5, 0.5)} />,
    shine: <path d="M0.07 0.17L0.17 0.07M0.07 0.26L0.11 0.22" />,
  },
  // Phòng tắm/WC: gạch mosaic 0,25 ô, vài viên đậm hơn.
  bathroom: {
    w: 1,
    h: 1,
    opacity: 0.24,
    ink: (
      <>
        <path d={gridPath(0.25, 1, 1)} />
        <g stroke="none" className="fill-ink" fillOpacity={0.35}>
          <rect x={0.25} y={0} width={0.25} height={0.25} />
          <rect x={0.75} y={0.5} width={0.25} height={0.25} />
          <rect x={0} y={0.75} width={0.25} height={0.25} />
        </g>
      </>
    ),
    shine: <path d="M0.04 0.09L0.09 0.04M0.54 0.59L0.59 0.54" />,
  },
  // Vườn: cỏ mọc thành bụi lá ngắn, lác đác hoa nhỏ.
  garden: {
    w: 2,
    h: 2,
    opacity: 0.3,
    ink: (
      <>
        <path d={grass.map((p) => tuft(p.x, p.y + 0.06, 0.09 + p.r * 0.05)).join("")} />
        {flowers.map((p) => (
          <circle key={`${p.x}`} cx={p.x} cy={p.y} r={0.03} strokeWidth={FINE} />
        ))}
      </>
    ),
  },
  // Lớp học: sàn đá mài (terrazzo) liền tấm, rải mảnh đá nhỏ nhiều cỡ.
  classroom: {
    w: 1,
    h: 1,
    opacity: 0.22,
    ink: (
      <g stroke="none" className="fill-ink">
        {chips.map((p) => {
          const s = 0.018 + p.r * 0.03;
          return (
            <path
              key={`${p.x}`}
              d={`M${round(p.x - s)} ${round(p.y)}L${round(p.x + s * 0.3)} ${round(p.y - s)}L${round(p.x + s)} ${round(p.y + s * 0.6)}Z`}
            />
          );
        })}
      </g>
    ),
  },
  // Thư viện: sàn gỗ lát kiểu đan rổ (basket weave), ô 0,5 ô gồm 3 thanh, xoay ngang/dọc xen kẽ.
  library: {
    w: 1,
    h: 1,
    opacity: 0.22,
    ink: (
      <>
        <path d={gridPath(0.5, 1, 1)} />
        <path
          d="M0 0.1667H0.5M0 0.3333H0.5M0.5 0.6667H1M0.5 0.8333H1M0.6667 0V0.5M0.8333 0V0.5M0.1667 0.5V1M0.3333 0.5V1"
          strokeWidth={FINE}
        />
      </>
    ),
  },
  // Sảnh: gạch lục giác cạnh 1/6 ô.
  hall: {
    w: 3 * HEX_S,
    h: 2 * HEX_H,
    opacity: 0.22,
    ink: (
      <path
        d={`M${round(2 * HEX_S)} ${round(HEX_H)}L${round(1.5 * HEX_S)} ${round(2 * HEX_H)}H${round(0.5 * HEX_S)}L0 ${round(HEX_H)}L${round(0.5 * HEX_S)} 0H${round(1.5 * HEX_S)}ZM${round(2 * HEX_S)} ${round(HEX_H)}H${round(3 * HEX_S)}M${round(0.5 * HEX_S)} ${round(2 * HEX_H)}H${round(1.5 * HEX_S)}`}
      />
    ),
  },
  // Phòng ăn: gạch caro xoay 45° (ô thoi đậm xen ô thoi nhạt), cạnh thoi 0,35 ô.
  // Nhạt hơn các nền khác để không lẫn với sọc chéo đánh dấu ô bị chắn.
  dining: {
    w: 0.5,
    h: 0.5,
    opacity: 0.16,
    ink: (
      <path
        d="M0.25 0L0.5 0.25L0.25 0.5L0 0.25Z"
        className="fill-ink"
        fillOpacity={0.32}
        strokeLinejoin="miter"
      />
    ),
  },
  // Phòng nhạc: gỗ lát xương cá kiểu chevron (hai cột thanh chéo đối xứng).
  music: {
    w: 0.5,
    h: 1 / 6,
    opacity: 0.22,
    ink: (
      <>
        <path d="M0 0.1667L0.25 0L0.5 0.1667" />
        <path d="M0.25 0V0.1667M0 0V0.1667M0.5 0V0.1667" strokeWidth={FINE} />
      </>
    ),
  },
  // Gác mái: ván thô rộng 1/3 ô dài đúng 1 ô, có mắt gỗ và đinh hai đầu.
  attic: {
    w: 1,
    h: 1 / 3,
    opacity: 0.24,
    ink: (
      <>
        <path d="M0 0H1M0 0.3333H1M0 0V0.3333M1 0V0.3333" />
        <path d="M0.12 0.12q0.2 0.04 0.36 0M0.55 0.24q0.15-0.03 0.3 0" strokeWidth={FINE} />
        <ellipse cx={0.66} cy={0.12} rx={0.06} ry={0.028} strokeWidth={FINE} />
        <g stroke="none" className="fill-ink">
          <circle cx={0.07} cy={0.1} r={0.02} />
          <circle cx={0.07} cy={0.23} r={0.02} />
          <circle cx={0.93} cy={0.1} r={0.02} />
          <circle cx={0.93} cy={0.23} r={0.02} />
        </g>
      </>
    ),
  },
  // Phòng đồ chơi: thảm xốp ghép 0,5 ô có răng khớp, hai tấm xen kẽ đậm nhạt.
  playroom: {
    w: 1,
    h: 1,
    opacity: 0.24,
    ink: (
      <>
        <g stroke="none" className="fill-ink" fillOpacity={0.3}>
          <rect x={0.5} y={0} width={0.5} height={0.5} />
          <rect x={0} y={0.5} width={0.5} height={0.5} />
        </g>
        <path d={puzzleEdges(0.5, 1)} strokeLinecap="butt" strokeLinejoin="miter" />
      </>
    ),
  },
  // Phòng làm việc: thảm tấm 0,5 ô, sọc mịn xoay ngang/dọc xen kẽ (lát kiểu quarter-turn).
  office: {
    w: 1,
    h: 1,
    opacity: 0.2,
    ink: (
      <>
        <path d={gridPath(0.5, 1, 1)} />
        <path
          d={[0.0833, 0.1667, 0.25, 0.3333, 0.4167]
            .map((t) => `M0.03 ${t}H0.47M0.53 ${t + 0.5}H0.97M${t + 0.5} 0.03V0.47M${t} 0.53V0.97`)
            .join("")}
          strokeWidth={FINE * 0.8}
        />
      </>
    ),
  },
  // Ban công: sàn gỗ ngoài trời, thanh 0,2 ô có khe hở, mối nối so le, vít hai bên mối nối.
  balcony: {
    w: 2,
    h: 0.6,
    opacity: 0.24,
    ink: (
      <>
        <path d="M0 0H2M0 0.2H2M0 0.4H2M0 0.6H2" strokeWidth={LINE * 1.4} />
        <path d="M0.7 0V0.2M1.5 0.2V0.4M0.25 0.4V0.6" />
        <g stroke="none" className="fill-ink">
          {(
            [
              [0.7, 0.1],
              [1.5, 0.3],
              [0.25, 0.5],
            ] as const
          ).flatMap(([x, y]) => [
            <circle key={`${x}a`} cx={x - 0.06} cy={y} r={0.018} />,
            <circle key={`${x}b`} cx={x + 0.06} cy={y} r={0.018} />,
          ])}
        </g>
      </>
    ),
  },
  // Nhà để xe: bê tông lốm đốm, khe co giãn mỗi 2 ô, một vết nứt và một vệt dầu.
  garage: {
    w: 2,
    h: 2,
    opacity: 0.24,
    ink: (
      <>
        <path d="M0 0H2M0 2H2M0 0V2M2 0V2" />
        <path d="M0.35 1.2l0.12 0.08 0.05 0.14 0.13 0.05 0.04 0.12" strokeWidth={FINE} />
        <ellipse
          cx={1.35}
          cy={0.6}
          rx={0.22}
          ry={0.14}
          stroke="none"
          className="fill-ink"
          fillOpacity={0.25}
        />
        <g stroke="none" className="fill-ink">
          {concrete.map((p) => (
            <circle key={`${p.x}`} cx={p.x} cy={p.y} r={0.008 + p.r * 0.014} />
          ))}
        </g>
      </>
    ),
  },
  // Phòng vẽ: ván gỗ rộng 1/3 ô lát so le, lốm đốm vệt sơn bắn.
  art: {
    w: 2,
    h: 2,
    opacity: 0.22,
    ink: (
      <>
        <path d="M0 0H2M0 0.3333H2M0 0.6667H2M0 1H2M0 1.3333H2M0 1.6667H2M0 2H2M0.6 0V0.3333M1.6 0.3333V0.6667M1.1 0.6667V1M0.3 1V1.3333M1.3 1.3333V1.6667M0.8 1.6667V2" />
        <g stroke="none" className="fill-ink" fillOpacity={0.55}>
          <path d={splat(1.25, 0.5, 0.16)} />
          <circle cx={1.5} cy={0.32} r={0.03} />
          <circle cx={1.02} cy={0.62} r={0.022} />
          <circle cx={1.47} cy={0.7} r={0.018} />
          <path d={splat(0.4, 1.45, 0.12)} />
          <circle cx={0.62} cy={1.3} r={0.025} />
          <circle cx={0.2} cy={1.62} r={0.02} />
          <path d={splat(1.7, 1.75, 0.07)} />
        </g>
      </>
    ),
  },
  // Phòng ngủ: thảm trải sàn lông mịn, chấm nhỏ lệch hàng.
  bedroom: {
    w: 0.25,
    h: 0.25,
    opacity: 0.26,
    ink: (
      <g stroke="none" className="fill-ink">
        <circle cx={0.0625} cy={0.0625} r={0.02} />
        <circle cx={0.1875} cy={0.1875} r={0.02} />
      </g>
    ),
  },
};

/** Làm sạch idPrefix (useId trả về ký tự như «»/:), để dùng an toàn trong url(#…). */
function safePrefix(idPrefix: string) {
  return idPrefix.replace(/[^A-Za-z0-9_-]/g, "_");
}

/** Id của pattern nền nhà cho một loại phòng; dùng `fill={`url(#${floorPatternId(p, room)})`}`. */
export function floorPatternId(idPrefix: string, room: RoomKind): string {
  return `${safePrefix(idPrefix)}-floor-${room}`;
}

/** `<defs>` chứa một `<pattern>` nền nhà cho mỗi loại phòng (đơn vị = ô bản đồ). memo: props chỉ có `idPrefix` nên không vẽ lại theo bàn cờ. */
export const FloorPatternDefs = memo(function FloorPatternDefs({ idPrefix }: { idPrefix: string }) {
  return (
    <defs>
      {(Object.keys(FLOORS) as RoomKind[]).map((room) => {
        const f = FLOORS[room];
        return (
          <pattern
            key={room}
            id={floorPatternId(idPrefix, room)}
            patternUnits="userSpaceOnUse"
            width={f.w}
            height={f.h}
          >
            <g
              opacity={f.opacity}
              fill="none"
              strokeWidth={LINE}
              strokeLinecap="round"
              strokeLinejoin="round"
              className="stroke-ink"
            >
              {f.ink}
            </g>
            {f.shine && (
              <g
                opacity={0.7}
                fill="none"
                strokeWidth={LINE}
                strokeLinecap="round"
                className="stroke-paper"
              >
                {f.shine}
              </g>
            )}
          </pattern>
        );
      })}
    </defs>
  );
});
