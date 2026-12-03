import type { ItemKind, TargetKind } from "@brain-rizz/arcade";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/*
 * Hình đồ vật và tang vật kiểu phấn vẽ tay: SVG khung 48×48, nét mực tròn đầu, tô màu thương hiệu
 * (giống nhau ở sáng/tối vì luôn đặt trên nền giấy). Chỉ trang trí: tên đọc nằm ở aria-label của ô.
 *
 * Quy ước nét để còn rõ ở ô 28px (lưới 12×12 trên điện thoại, tỉ lệ ~0,6): viền khối chính 2,4–2,6;
 * chi tiết bên trong (gân lá, nếp vải, gáy sách) 1,4–1,8; không nét nào mảnh hơn 1,2. Bóng đổ là
 * ellipse mực mờ, không viền. Thứ tự vẽ: bóng → phần phía sau → phần phía trước.
 */

function Art({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <svg
      viewBox="0 0 48 48"
      aria-hidden
      fill="none"
      strokeWidth={2.4}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={cn("block stroke-ink", className)}
    >
      {children}
    </svg>
  );
}

/** Bóng đổ nhẹ dưới chân đồ vật. */
function Shadow({ cx = 24, cy = 44, rx = 17 }: { cx?: number; cy?: number; rx?: number }) {
  return <ellipse cx={cx} cy={cy} rx={rx} ry={2.6} stroke="none" className="fill-ink/12" />;
}

/** Nét chi tiết mảnh (gân, nếp, vân gỗ). */
const DETAIL = 1.6;

const ITEMS: Record<ItemKind, ReactNode> = {
  // Thảm nhìn từ trên: viền đỏ có răng cưa, nền hồng, hoa văn hình thoi ở giữa, tua hai đầu.
  rug: (
    <>
      <path
        d="M7 13.5h-3.5M7 17.5h-3.5M7 21.5h-3.5M7 26.5h-3.5M7 30.5h-3.5M7 34.5h-3.5M41 13.5h3.5M41 17.5h3.5M41 21.5h3.5M41 26.5h3.5M41 30.5h3.5M41 34.5h3.5"
        strokeWidth={DETAIL}
      />
      <rect x={7} y={10} width={34} height={28} rx={2} className="fill-memorize" />
      <rect x={11.5} y={14.5} width={25} height={19} rx={1} className="fill-pink" />
      <path
        d="M10 12.2l2 -1.4 2 1.4 2 -1.4 2 1.4 2 -1.4 2 1.4 2 -1.4 2 1.4 2 -1.4 2 1.4 2 -1.4 2 1.4 2 -1.4 2 1.4M10 35.8l2 1.4 2 -1.4 2 1.4 2 -1.4 2 1.4 2 -1.4 2 1.4 2 -1.4 2 1.4 2 -1.4 2 1.4 2 -1.4 2 1.4 2 -1.4"
        strokeWidth={1.3}
        className="stroke-paper"
      />
      <path d="M24 17.5l7 6.5 -7 6.5 -7 -6.5z" className="fill-sun" strokeWidth={2} />
      <circle cx={24} cy={24} r={2.2} className="fill-sky" strokeWidth={1.6} />
      <path
        d="M14.5 17.5l2.5 2.5M33.5 17.5l-2.5 2.5M14.5 30.5l2.5 -2.5M33.5 30.5l-2.5 -2.5"
        strokeWidth={DETAIL}
      />
    </>
  ),
  // Ghế gỗ lưng tựa nan, mặt ngồi nhìn chéo, đệm hồng.
  chair: (
    <>
      <Shadow rx={15} />
      <rect x={15} y={34} width={3} height={7} rx={1} className="fill-identify" />
      <rect x={30} y={34} width={3} height={7} rx={1} className="fill-identify" />
      <path d="M20.5 11v15M24 11v15M27.5 11v15" strokeWidth={2} />
      <rect x={12.5} y={4} width={5} height={25} rx={2} className="fill-sun" />
      <rect x={30.5} y={4} width={5} height={25} rx={2} className="fill-sun" />
      <rect x={11.5} y={5} width={25} height={6.5} rx={2.5} className="fill-sun" />
      <path d="M14 8h6" strokeWidth={1.4} className="stroke-paper" />
      <path d="M12 26h24l3.5 5.5h-31z" className="fill-sun" />
      <path d="M15.5 26.8h17l1.6 3H13.9z" className="fill-pink" strokeWidth={1.4} />
      <rect x={8.5} y={31.5} width={31} height={4} rx={1.2} className="fill-identify" />
      <rect x={9.5} y={35.5} width={4} height={8} rx={1.3} className="fill-sun" />
      <rect x={34.5} y={35.5} width={4} height={8} rx={1.3} className="fill-sun" />
    </>
  ),
  // Giường nhìn ngang: đầu giường cao, gối, đệm trắng, chăn gấp mép, chân giường.
  bed: (
    <>
      <Shadow rx={20} />
      <rect x={8} y={27} width={33} height={9} rx={2} className="fill-paper" />
      <rect x={8} y={34} width={33} height={5} rx={1.2} className="fill-identify" />
      <path d="M11 30.5c3 1 6 1 9 0" strokeWidth={1.4} />
      <rect x={10} y={20} width={11} height={8} rx={3.5} className="fill-paper" />
      <path d="M15.5 21.5c-.8 1.5-.8 3.5 0 5" strokeWidth={1.4} />
      <path d="M21 25c0-1.6 1.4-3 3-3h14.5a3 3 0 0 1 3 3v9.5H21z" className="fill-grape" />
      <path d="M21 25c0-1.6 1.4-3 3-3h14.5a3 3 0 0 1 3 3v2.5H21z" className="fill-pink" />
      <path d="M27.5 29v4M34 29v4" strokeWidth={1.4} strokeDasharray="1.6 2" />
      <rect x={3.5} y={9} width={7} height={34} rx={2.5} className="fill-sun" />
      <path d="M3.5 15h7" strokeWidth={DETAIL} />
      <circle cx={7} cy={12} r={1} stroke="none" className="fill-ink" />
      <rect x={39.5} y={22} width={5} height={21} rx={2} className="fill-sun" />
    </>
  ),
  // Sofa: khung tím đậm, lưng có hai gối tựa (có cúc), hai đệm ngồi, tay vịn tròn, chân gỗ.
  sofa: (
    <>
      <Shadow rx={21} />
      <path d="M10 37l-1 5M38 37l1 5" strokeWidth={2.6} />
      <rect x={8} y={10} width={32} height={18} rx={5} className="fill-visualize" />
      <rect x={10.5} y={13} width={13} height={13} rx={3.5} className="fill-grape" />
      <rect x={24.5} y={13} width={13} height={13} rx={3.5} className="fill-grape" />
      <circle cx={17} cy={19.5} r={0.9} stroke="none" className="fill-ink" />
      <circle cx={31} cy={19.5} r={0.9} stroke="none" className="fill-ink" />
      <rect x={7} y={29} width={34} height={8.5} rx={2.5} className="fill-visualize" />
      <rect x={10} y={24.5} width={14} height={7} rx={2.5} className="fill-grape" />
      <rect x={24} y={24.5} width={14} height={7} rx={2.5} className="fill-grape" />
      <rect x={3} y={19} width={9} height={18.5} rx={4} className="fill-visualize" />
      <rect x={36} y={19} width={9} height={18.5} rx={4} className="fill-visualize" />
      <path d="M5.5 23h4M38.5 23h4" strokeWidth={1.4} className="stroke-paper" />
    </>
  ),
  // Cửa sổ: khung gỗ chia 4 ô kính, vệt sáng, rèm hồng buộc dây hai bên, thanh treo, bậu cửa.
  window: (
    <>
      <rect x={8} y={6} width={32} height={31} rx={2} className="fill-identify" />
      <rect x={11} y={9} width={26} height={25} rx={1} className="fill-sky" />
      <path d="M24 9v25M11 21.5h26" strokeWidth={2.2} />
      <path
        d="M14 18l4-4.5M27 30l4-4.5M28 18l2-2.2"
        strokeWidth={DETAIL}
        className="stroke-paper"
      />
      <path d="M5 5h9c0 7-1.5 13-4 18 1.5 4 2.5 9 2 15H5z" className="fill-pink" />
      <path d="M43 5h-9c0 7 1.5 13 4 18-1.5 4-2.5 9-2 15h7z" className="fill-pink" />
      <path d="M8 7v13M8 27v9M40 7v13M40 27v9" strokeWidth={1.4} />
      <path d="M5.5 23.5h6M42.5 23.5h-6" strokeWidth={2.2} className="stroke-memorize" />
      <path d="M3 4.5h42" strokeWidth={2.6} />
      <circle cx={3} cy={4.5} r={1.6} className="fill-sun" strokeWidth={1.4} />
      <circle cx={45} cy={4.5} r={1.6} className="fill-sun" strokeWidth={1.4} />
      <rect x={4} y={37.5} width={40} height={5} rx={1.5} className="fill-paper" />
    </>
  ),
  // Bàn gỗ nhìn chéo: mặt bàn hình thang có vân gỗ, cạnh dày, 4 chân (2 chân sau ngắn), bóng.
  table: (
    <>
      <Shadow rx={21} />
      <rect x={12.5} y={24} width={3.5} height={13} rx={1} className="fill-identify" />
      <rect x={32} y={24} width={3.5} height={13} rx={1} className="fill-identify" />
      <path d="M9.5 11h29l5.5 9H4z" className="fill-sun" />
      <path
        d="M14 14h9M27 14h7M10 17.5h5M19 17.5h16"
        strokeWidth={1.4}
        className="stroke-identify"
      />
      <rect x={3.5} y={19.5} width={41} height={5} rx={1.5} className="fill-identify" />
      <rect x={6} y={24} width={4.5} height={19} rx={1.4} className="fill-sun" />
      <rect x={37.5} y={24} width={4.5} height={19} rx={1.4} className="fill-sun" />
      <path d="M7.5 27v6M39 27v6" strokeWidth={1.4} className="stroke-paper" />
    </>
  ),
  // Cây cảnh: chậu đất nung có viền miệng, đất, năm lá hai tông xanh có gân giữa.
  plant: (
    <>
      <Shadow rx={12} />
      <path d="M23 29C15 29 8 24 6.5 15.5 15 15 21 20 23 29z" className="fill-compute" />
      <path d="M25 29c8 0 15-5 16.5-13.5C33 15 27 20 25 29z" className="fill-compute" />
      <path d="M24 29c-5-7-5.5-17 0-25 5.5 8 5 18 0 25z" className="fill-mint" />
      <path d="M23.5 29.5c-5.5 0-10-3-11.5-8 5.5-.5 10 2.5 11.5 8z" className="fill-mint" />
      <path d="M24.5 29.5c5.5 0 10-3 11.5-8-5.5-.5-10 2.5-11.5 8z" className="fill-mint" />
      <path
        d="M22 27.5C17 23 13 19.5 9 17M26 27.5c5-4.5 9-8 13-10.5M24 26V8M22.5 28.5c-2.5-1.5-5-3.5-8-5M25.5 28.5c2.5-1.5 5-3.5 8-5"
        strokeWidth={1.4}
      />
      <ellipse cx={24} cy={30} rx={10} ry={2.4} stroke="none" className="fill-ink/70" />
      <path d="M14 31.5h20l-2.6 12h-14.8z" className="fill-identify" />
      <rect x={12} y={28.5} width={24} height={5} rx={1.8} className="fill-identify" />
      <path d="M17.5 36.5l.8 4.5" strokeWidth={DETAIL} className="stroke-paper" />
    </>
  ),
  // Kệ sách gỗ 3 tầng: sách nhiều màu cao thấp khác nhau, một cuốn nghiêng, một chậu cây nhỏ.
  shelf: (
    <>
      <Shadow rx={19} />
      <rect x={6} y={3.5} width={36} height={39} rx={2} className="fill-identify" />
      <rect x={9} y={6.5} width={30} height={33} stroke="none" className="fill-ink/25" />
      <g strokeWidth={1.8}>
        <rect x={10} y={8} width={3.6} height={9} rx={0.6} className="fill-sky" />
        <rect x={13.6} y={9.5} width={3.2} height={7.5} rx={0.6} className="fill-memorize" />
        <rect x={16.8} y={7.5} width={4} height={9.5} rx={0.6} className="fill-sun" />
        <rect x={20.8} y={9} width={3} height={8} rx={0.6} className="fill-mint" />
        <rect
          x={27.5}
          y={8.5}
          width={3.6}
          height={8.5}
          rx={0.6}
          transform="rotate(-18 31 17)"
          className="fill-grape"
        />
        <rect x={33} y={10.5} width={5} height={6.5} rx={0.6} className="fill-pink" />
        <rect x={10} y={22} width={3.2} height={8} rx={0.6} className="fill-mint" />
        <rect x={13.2} y={21} width={3.8} height={9} rx={0.6} className="fill-grape" />
        <rect x={17} y={23} width={3} height={7} rx={0.6} className="fill-sky" />
        <path d="M30 30h6l-.6-4h-4.8z" className="fill-memorize" />
        <path
          d="M33 26c-2-1.5-2.5-3.5-2-5.5 1.8.6 2.4 2.6 2 5.5zM33 26c2-1.5 2.5-3.5 2-5.5-1.8.6-2.4 2.6-2 5.5z"
          className="fill-mint"
        />
        <rect x={10} y={35} width={4} height={6} rx={0.6} className="fill-sun" />
        <rect x={14} y={33.5} width={3.4} height={7.5} rx={0.6} className="fill-pink" />
        <rect x={17.4} y={34.5} width={3.4} height={6.5} rx={0.6} className="fill-analyze" />
        <rect x={26} y={36.5} width={11} height={4.5} rx={0.6} className="fill-sky" />
        <rect x={27} y={33} width={9} height={3.5} rx={0.6} className="fill-mint" />
      </g>
      <path d="M11.8 11v3M18.8 10.5v4M15.2 25v3" strokeWidth={1.2} className="stroke-paper" />
      <path d="M6 18h36M6 31h36" strokeWidth={2.6} />
      <path d="M8 42.5v2M40 42.5v2" strokeWidth={2.6} />
    </>
  ),
  // Đàn piano đứng: thân đen, giá nhạc có bản nhạc, phím trắng/đen, chân và hai bàn đạp vàng.
  piano: (
    <>
      <Shadow rx={20} />
      <rect x={5} y={6} width={38} height={20} rx={2} className="fill-ink" />
      <rect x={3.5} y={4} width={41} height={4} rx={1.5} className="fill-ink" />
      <path d="M7 10.5h5" strokeWidth={1.4} className="stroke-paper/50" />
      <rect x={16} y={9.5} width={16} height={11} rx={1} className="fill-paper" strokeWidth={1.4} />
      <path d="M18 13h12M18 16.5h12" strokeWidth={0.9} />
      <circle cx={21} cy={13.6} r={1} stroke="none" className="fill-ink" />
      <circle cx={25.5} cy={16.4} r={1} stroke="none" className="fill-ink" />
      <path d="M22 13.6v-3M26.5 16.4v-3" strokeWidth={0.9} />
      <rect x={4} y={24.5} width={40} height={7} rx={1} className="fill-paper" />
      <path
        d="M9 24.5v7M14 24.5v7M19 24.5v7M24 24.5v7M29 24.5v7M34 24.5v7M39 24.5v7"
        strokeWidth={1.2}
      />
      <g stroke="none" className="fill-ink">
        <rect x={7.6} y={24.5} width={2.8} height={4.2} rx={0.5} />
        <rect x={12.6} y={24.5} width={2.8} height={4.2} rx={0.5} />
        <rect x={22.6} y={24.5} width={2.8} height={4.2} rx={0.5} />
        <rect x={27.6} y={24.5} width={2.8} height={4.2} rx={0.5} />
        <rect x={32.6} y={24.5} width={2.8} height={4.2} rx={0.5} />
      </g>
      <rect x={6} y={31.5} width={36} height={9} rx={1} className="fill-ink" />
      <path d="M7 40.5v3.5M41 40.5v3.5" strokeWidth={2.8} />
      <circle cx={21} cy={39} r={1.6} stroke="none" className="fill-sun" />
      <circle cx={27} cy={39} r={1.6} stroke="none" className="fill-sun" />
    </>
  ),
};

const TARGETS: Record<TargetKind, ReactNode> = {
  // Bánh kem: đĩa, hai tầng bánh có lớp kem giữa, kem chảy, dâu, nến sọc có lửa.
  cake: (
    <>
      <ellipse cx={24} cy={41.5} rx={20} ry={4} className="fill-paper" />
      <rect x={8} y={24} width={32} height={17} rx={3} className="fill-pink" />
      <path d="M8 33.5h32" strokeWidth={3.2} className="stroke-paper" />
      <path d="M8.5 31.8h31M8.5 35.2h31" strokeWidth={1.3} />
      <path
        d="M10 21h28a3 3 0 0 1 3 3v3c-3 3-5 0-8 2s-5-1-8 1-5-1-8 1-5-2-8 0v-7a3 3 0 0 1 3-3z"
        className="fill-paper"
      />
      <circle cx={14} cy={21.5} r={2.6} className="fill-memorize" strokeWidth={1.6} />
      <circle cx={34} cy={21.5} r={2.6} className="fill-memorize" strokeWidth={1.6} />
      <rect x={22} y={10} width={4} height={11} rx={1.5} className="fill-sky" />
      <path d="M22.3 14l3.4-2M22.3 18l3.4-2" strokeWidth={1.3} className="stroke-paper" />
      <path
        d="M24 2.5c3.2 3 3.2 5.2 0 6.3-3.2-1.1-3.2-3.3 0-6.3z"
        className="fill-sun"
        strokeWidth={1.8}
      />
      <path d="M24 5.5c1 1 1 2 0 2.4-1-.4-1-1.4 0-2.4z" stroke="none" className="fill-identify" />
    </>
  ),
  // Hũ bánh quy thuỷ tinh: nắp đỏ có núm, vòng cổ hũ, vệt sáng, bánh quy chấm sô-cô-la.
  "cookie-jar": (
    <>
      <ellipse cx={24} cy={44} rx={14} ry={2.4} stroke="none" className="fill-ink/12" />
      <rect x={9} y={14} width={30} height={29} rx={7} className="fill-sky" />
      <rect x={12} y={13} width={24} height={4} rx={1.5} className="fill-sky" strokeWidth={1.8} />
      <circle cx={19} cy={31} r={5.5} className="fill-identify" />
      <circle cx={29.5} cy={34} r={5} className="fill-identify" />
      <circle cx={25} cy={25} r={4.5} className="fill-sun" />
      <g stroke="none" className="fill-ink">
        <circle cx={17.5} cy={29.5} r={0.9} />
        <circle cx={20.8} cy={32.4} r={0.9} />
        <circle cx={17.8} cy={33.4} r={0.8} />
        <circle cx={28.4} cy={32.6} r={0.9} />
        <circle cx={31} cy={35.6} r={0.9} />
        <circle cx={24} cy={24} r={0.8} />
        <circle cx={26.5} cy={26.3} r={0.8} />
      </g>
      <path d="M13 21v12" strokeWidth={2.2} className="stroke-paper" />
      <path d="M13 36.5v1.5" strokeWidth={2.2} className="stroke-paper" />
      <rect x={10.5} y={7.5} width={27} height={6.5} rx={2.5} className="fill-memorize" />
      <rect x={21} y={3} width={6} height={4.5} rx={2} className="fill-memorize" />
      <path d="M14 10.5h6" strokeWidth={1.4} className="stroke-paper" />
    </>
  ),
  // Cúp vàng: thân cúp có ngôi sao, hai quai, cổ cúp, đế hai tầng có biển tên, vệt sáng.
  trophy: (
    <>
      <path d="M14 9H8.5c0 6.5 3 9.5 7 9.5M34 9h5.5c0 6.5-3 9.5-7 9.5" strokeWidth={2.6} />
      <path d="M13 5h22v11a11 11 0 0 1-22 0z" className="fill-sun" />
      <path
        d="M24 9.2l1.5 3 3.3.5-2.4 2.3.6 3.3-3-1.6-3 1.6.6-3.3-2.4-2.3 3.3-.5z"
        className="fill-paper"
        strokeWidth={1.4}
      />
      <path d="M16.5 9v6" strokeWidth={DETAIL} className="stroke-paper" />
      <path d="M21.5 27h5l1 5h-7z" className="fill-sun" />
      <rect x={17} y={32} width={14} height={4} rx={1.2} className="fill-identify" />
      <rect x={13.5} y={36} width={21} height={7} rx={1.5} className="fill-identify" />
      <rect x={19.5} y={38} width={9} height={3} rx={0.6} className="fill-sun" strokeWidth={1.2} />
    </>
  ),
  // Hộp phấn: hộp xanh có nhãn, nắp mở, các viên phấn màu đầu tròn, vài hạt bụi phấn.
  "chalk-box": (
    <>
      <path d="M9.5 22l3-10h24l3 10z" className="fill-analyze" />
      <rect x={12.5} y={8} width={5} height={18} rx={2} className="fill-paper" />
      <rect x={19.5} y={5} width={5} height={21} rx={2} className="fill-pink" />
      <rect x={26.5} y={9} width={5} height={17} rx={2} className="fill-sun" />
      <rect x={33} y={12} width={5} height={14} rx={2} className="fill-mint" />
      <path
        d="M13.5 10.5h3M20.5 7.5h3M27.5 11.5h3M34 14.5h3"
        strokeWidth={1.2}
        className="stroke-ink/40"
      />
      <rect x={8} y={22} width={33} height={20} rx={3} className="fill-sky" />
      <rect x={13} y={27} width={23} height={9} rx={1.5} className="fill-paper" strokeWidth={1.8} />
      <path d="M16.5 31.5h16" strokeWidth={1.6} />
      <g stroke="none" className="fill-ink/35">
        <circle cx={42} cy={17} r={1} />
        <circle cx={44.5} cy={21} r={0.7} />
        <circle cx={6} cy={11} r={0.8} />
      </g>
    </>
  ),
  // Bánh flan: đĩa, thân flan vàng, caramel chảy trên đỉnh, quả anh đào có cuống và lá, vệt sáng.
  pudding: (
    <>
      <ellipse cx={24} cy={40} rx={20} ry={5} className="fill-paper" />
      <path d="M24 42c7 0 12-.6 14-1.6" strokeWidth={1.3} className="stroke-ink/40" />
      <path d="M13 16h22l4 22H9z" className="fill-sun" />
      <path d="M14.5 21.5l-2.2 13" strokeWidth={2} className="stroke-paper" />
      <path
        d="M13 16c2-4 20-4 22 0 0 3-1 6-3 6s-2-3-4-2-1 5-4 5-2-4-4-3.5-1 3.5-3 3.5-3-3-3-6.5z"
        className="fill-identify"
      />
      <path d="M17 15.5c2-1 4-1.2 6-1.2" strokeWidth={1.4} className="stroke-paper" />
      <path d="M24 9c.5-3 2.5-5.5 5.5-6.5" strokeWidth={DETAIL} />
      <path
        d="M28 3.5c2-1.5 5-1.3 6.5.4-2.2 1.5-5 1.3-6.5-.4z"
        className="fill-compute"
        strokeWidth={1.4}
      />
      <circle cx={24} cy={11.5} r={4} className="fill-memorize" />
      <path d="M22 10.5l1-1" strokeWidth={1.4} className="stroke-paper" />
    </>
  ),
};

export function ItemArt({ kind, className }: { kind: ItemKind; className?: string }) {
  return <Art className={className}>{ITEMS[kind]}</Art>;
}

export function TargetArt({ kind, className }: { kind: TargetKind; className?: string }) {
  return <Art className={className}>{TARGETS[kind]}</Art>;
}

/** Dấu ✗ gạch ô kiểu phấn. */
export function MarkArt({ className }: { className?: string }) {
  return (
    <Art className={className}>
      <path d="M14 14l20 20M34 14 14 34" strokeWidth={4} />
    </Art>
  );
}
