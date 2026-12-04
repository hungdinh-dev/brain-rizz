/*
 * Tranh Ghép Tranh "Thành phố đêm" (CR-031) — tranh gốc vẽ phấn màu, 1200×900 (4:3).
 *
 * Bố cục: hậu cảnh là trời đêm chuyển chàm (trên) → tím → cam ấm sát đường chân trời, nửa trái ánh
 * xanh ngọc có sao băng + khinh khí cầu, nửa phải có trăng to và mây sáng. Trung cảnh: hai lớp nhà
 * cao tầng mỗi toà một màu, ô cửa sáng nhiều màu; cầu treo đỏ gạch có đèn và xe chạy; bờ phải có
 * vòng quay đèn màu. Tiền cảnh: sông phản chiếu ánh đèn, phà, thuyền nhỏ, đèn hoa đăng trôi.
 * Sao, gợn sóng rải theo lưới 12×9 để ô 100×100 nào cũng có chi tiết, dù nền tối.
 *
 * Chuỗi SVG tự chứa (không ảnh, chữ, font hay biến CSS): web vẽ ra bitmap qua Image + Blob. Mọi chỗ
 * "ngẫu nhiên" dùng LCG seed cố định nên tranh luôn y hệt. Lớp vật thể đi qua bộ lọc phấn (viền
 * rung + hạt phấn), nền trời/sông không lọc để vẽ nhanh.
 */

/** LCG seed cố định: tranh sinh ra luôn giống hệt nhau (không dùng Math.random). */
function makeRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

const rand = makeRng(31120402);
/** Số trong khoảng [a, b). */
const between = (a: number, b: number) => a + (b - a) * rand();
/** Làm tròn một chữ số thập phân cho chuỗi gọn. */
const r = (v: number) => Math.round(v * 10) / 10;

/** Sóng ngang từ x0 tới x1 quanh y (Q rồi T lặp lại). */
function wave(x0: number, x1: number, y: number, amp: number, step: number): string {
  let d = `M${r(x0)} ${r(y)}Q${r(x0 + step / 2)} ${r(y - amp)} ${r(x0 + step)} ${r(y)}`;
  for (let x = x0 + 2 * step; x <= x1 + 0.1; x += step) d += `T${r(x)} ${r(y)}`;
  return d;
}

const INK = "#171433";
/** Viền phấn sáng cho vật trên nền tối. */
const EDGE = `stroke="#f6f3ea" stroke-opacity=".55" stroke-width="2.6"`;
/** Mặt sông bắt đầu ở đây; chân nhà ngay trên. */
const BANK = 612;

/* ---------- Trời ---------- */

/** Sao lấp lánh 4 cánh. */
function sparkle(x: number, y: number, k: number): string {
  const a = r(k);
  const b = r(k * 0.25);
  return `M${r(x)} ${r(y - a)}Q${r(x + b)} ${r(y - b)} ${r(x + a)} ${r(y)}Q${r(x + b)} ${r(y + b)} ${r(x)} ${r(y + a)}Q${r(x - b)} ${r(y + b)} ${r(x - a)} ${r(y)}Q${r(x - b)} ${r(y - b)} ${r(x)} ${r(y - a)}Z`;
}

/** Đám mây phấn: chuỗi vòm tròn trên một đáy phẳng. */
function cloud(x: number, y: number, w: number, fill: string, rim: string): string {
  const bumps = 4;
  const step = w / bumps;
  let d = `M${x} ${y}`;
  for (let i = 0; i < bumps; i++) {
    // Vòm nửa elip: rộng một bước, hai vòm giữa cao hơn.
    const ry = step * (i === 1 || i === 2 ? 0.85 : 0.55);
    d += `A${r(step / 2)} ${r(ry)} 0 0 1 ${r(x + step * (i + 1))} ${y}`;
  }
  return `<path d="${d}Z" fill="${fill}" stroke="${rim}" stroke-width="3" stroke-linejoin="round"/>`;
}

/** Khinh khí cầu sọc với giỏ mây và ánh lửa đốt. */
function balloon(x: number, y: number, s: number, base: string, mid: string, band: string): string {
  return (
    `<g transform="translate(${x} ${y}) scale(${s})" stroke="${INK}" stroke-width="${r(3.4 / s)}" stroke-linejoin="round" stroke-linecap="round">` +
    `<circle cx="0" cy="84" r="34" fill="url(#glow)" stroke="none"/>` +
    `<path d="M-14 76L-12 96M14 76L12 96" fill="none"/>` +
    `<path d="M-15 96H15L12 118H-12Z" fill="#b9814f"/><path d="M-13 104H13M-12 111H12" fill="none" stroke="#7a4f2c"/>` +
    `<path d="M0 -84C58 -84 76 -32 62 10C52 42 24 62 15 78H-15C-24 62 -52 42 -62 10C-76 -32 -58 -84 0 -84Z" fill="${base}"/>` +
    `<path d="M0 -84C28 -84 34 -24 28 16C24 46 10 66 7 78H-7C-10 66 -24 46 -28 16C-34 -24 -28 -84 0 -84Z" fill="${mid}"/>` +
    `<path d="M-60 20Q0 40 60 20L52 36Q0 54 -52 36Z" fill="${band}"/>` +
    `<path d="M-44 -50Q-30 -76 -6 -80" fill="none" stroke="#fff" stroke-opacity=".7" stroke-width="${r(5 / s)}"/>` +
    `<path d="M-4 88Q0 78 4 88Q2 94 0 94Q-2 94 -4 88Z" fill="#ffd166" stroke-width="1.5"/></g>`
  );
}

/* ---------- Nhà ---------- */

type Roof = "flat" | "spire" | "dome" | "step" | "gable" | "tank" | "antenna";
type Building = {
  x: number;
  w: number;
  top: number;
  body: string;
  win: string;
  roof: Roof;
};

const FRONT: readonly Building[] = [
  { x: -6, w: 112, top: 410, body: "#2f6f7a", win: "#ffe27a", roof: "tank" },
  { x: 106, w: 100, top: 330, body: "#8a3f4f", win: "#ffb36b", roof: "step" },
  { x: 206, w: 74, top: 452, body: "#5b4a9a", win: "#8ef0ff", roof: "flat" },
  { x: 280, w: 100, top: 272, body: "#3a5fa0", win: "#fff3b0", roof: "antenna" },
  { x: 380, w: 92, top: 418, body: "#3e7f5f", win: "#d4ff8a", roof: "dome" },
  { x: 472, w: 90, top: 360, body: "#a0603a", win: "#ffb3d1", roof: "gable" },
  { x: 562, w: 80, top: 470, body: "#4a5878", win: "#ffffff", roof: "flat" },
  { x: 642, w: 120, top: 300, body: "#8a3f86", win: "#ffe27a", roof: "step" },
  { x: 762, w: 80, top: 412, body: "#2c4f80", win: "#ffb36b", roof: "tank" },
  { x: 842, w: 116, top: 248, body: "#9a7a3a", win: "#fff6d8", roof: "spire" },
  { x: 958, w: 84, top: 432, body: "#2f7f78", win: "#ffb3d1", roof: "dome" },
  { x: 1042, w: 92, top: 350, body: "#8a4a3a", win: "#8ef0ff", roof: "gable" },
  { x: 1134, w: 72, top: 420, body: "#6a4a9a", win: "#ffe27a", roof: "flat" },
];

/** Mái nhà theo kiểu. */
function roof(b: Building): string {
  const { x, w, top, body } = b;
  const cx = x + w / 2;
  switch (b.roof) {
    case "spire":
      return `<path d="M${x + 10} ${top}L${cx} ${top - 70}L${x + w - 10} ${top}Z" fill="${body}" ${EDGE}/><path d="M${cx} ${top - 70}V${top - 112}" stroke="#f6f3ea" stroke-width="4"/><circle cx="${cx}" cy="${top - 114}" r="6" fill="#ff6b6b"/>`;
    case "antenna":
      return `<path d="M${x + 22} ${top}V${top - 22}H${x + w - 22}V${top}Z" fill="${body}" ${EDGE}/><path d="M${cx} ${top - 22}V${top - 80}M${cx - 12} ${top - 52}H${cx + 12}" stroke="#f6f3ea" stroke-width="4"/><circle cx="${cx}" cy="${top - 84}" r="7" fill="#ff5d73"/><circle cx="${cx}" cy="${top - 84}" r="20" fill="url(#glowRed)"/>`;
    case "dome":
      return `<path d="M${x + 6} ${top}A${w / 2 - 6} ${w / 3} 0 0 1 ${x + w - 6} ${top}Z" fill="${body}" ${EDGE}/><path d="M${cx} ${top - w / 3}v-18" stroke="#f6f3ea" stroke-width="4"/>`;
    case "step":
      return `<path d="M${x + 12} ${top}V${top - 24}H${x + w - 12}V${top}ZM${x + 28} ${top - 24}V${top - 44}H${x + w - 28}V${top - 24}Z" fill="${body}" ${EDGE}/>`;
    case "gable":
      return `<path d="M${x - 4} ${top}L${cx} ${top - 46}L${x + w + 4} ${top}Z" fill="#5a3048" ${EDGE}/><circle cx="${cx}" cy="${top - 16}" r="9" fill="${b.win}"/>`;
    case "tank":
      return `<path d="M${cx - 20} ${top}V${top - 20}M${cx + 20} ${top}V${top - 20}" stroke="#f6f3ea" stroke-width="3"/><path d="M${cx - 24} ${top - 20}V${top - 46}Q${cx} ${top - 58} ${cx + 24} ${top - 46}V${top - 20}Z" fill="#7a5a3c" ${EDGE}/>`;
    default:
      return `<path d="M${x + 6} ${top - 10}H${x + w - 6}V${top}H${x + 6}Z" fill="${body}" ${EDGE}/>`;
  }
}

/** Một toà nhà: thân, mái, cửa sổ sáng (nét đứng dày = một ô cửa). */
function building(b: Building): string {
  const { x, w, top, body, win } = b;
  const pitch = 18;
  const cols = Math.max(1, Math.floor((w - 14) / pitch));
  const left = x + (w - cols * pitch) / 2 + 4;
  let lit = "";
  let accent = "";
  let dark = "";
  for (let y = top + 16; y < BANK - 18; y += 24) {
    for (let c = 0; c < cols; c++) {
      const seg = `M${r(left + c * pitch + 5)} ${y}v13`;
      const roll = rand();
      if (roll < 0.62) lit += seg;
      else if (roll < 0.72) accent += seg;
      else dark += seg;
    }
  }
  return (
    `<path d="M${x} ${BANK}V${top}H${x + w}V${BANK}" fill="${body}" ${EDGE}/>` +
    roof(b) +
    `<path d="${dark}" stroke="#1a1638" stroke-opacity=".55" stroke-width="10"/>` +
    `<path d="${lit}" stroke="${win}" stroke-width="10"/>` +
    `<path d="${accent}" stroke="#fff6d8" stroke-width="10"/>` +
    `<path d="M${x + 6} ${top + 4}V${BANK - 4}" stroke="#fff" stroke-opacity=".25" stroke-width="5"/>`
  );
}

/* ---------- Cầu, xe, vòng quay ---------- */

/** Xe con trên cầu: thân, kính, đèn pha toả trước. */
function car(x: number, y: number, body: string, right: boolean, long = false): string {
  const len = long ? 74 : 46;
  const dir = right ? 1 : -1;
  const front = right ? x + len : x;
  return (
    `<path d="M${front} ${y - 8}l${dir * 46} -10v24Z" fill="#fff3b0" fill-opacity=".35"/>` +
    `<g stroke="${INK}" stroke-width="3" stroke-linejoin="round">` +
    `<path d="M${x} ${y}V${y - 12}Q${x + 4} ${y - 16} ${x + 10} ${y - 16}L${x + (long ? 6 : 14)} ${y - 26}H${x + len - (long ? 6 : 14)}L${x + len - 10} ${y - 16}Q${x + len - 4} ${y - 16} ${x + len} ${y - 12}V${y}Z" fill="${body}"/>` +
    `<path d="M${x + (long ? 12 : 17)} ${y - 18}H${x + len - (long ? 12 : 17)}" stroke="#bfe8ff" stroke-width="6"/>` +
    `<circle cx="${x + 11}" cy="${y}" r="6" fill="#2a2540"/><circle cx="${x + len - 11}" cy="${y}" r="6" fill="#2a2540"/>` +
    `<circle cx="${front}" cy="${y - 8}" r="3.5" fill="#fff3b0" stroke="none"/><circle cx="${right ? x : x + len}" cy="${y - 8}" r="3.5" fill="#ff4d6d" stroke="none"/></g>`
  );
}

/** Cầu treo đỏ gạch: hai trụ, cáp võng, dây treo, đèn trên mặt cầu. */
function bridge(): string {
  const deck = 632;
  const towers = [230, 650] as const;
  const topY = 392;
  // Cáp chính: nhịp giữa võng giữa hai trụ, hai nhịp bên đổ xuống mặt cầu.
  const cable = `M-20 560Q110 590 ${towers[0]} ${topY}Q440 690 ${towers[1]} ${topY}Q780 560 910 ${deck - 6}`;
  let hangers = "";
  for (let x = 250; x < 640; x += 26) {
    const t = (x - towers[0]) / (towers[1] - towers[0]);
    // Điểm trên đường cong bậc hai (xấp xỉ theo x).
    const cy = (1 - t) ** 2 * topY + 2 * t * (1 - t) * 690 + t * t * topY;
    hangers += `M${x} ${r(cy)}V${deck}`;
  }
  for (let x = 30; x < 220; x += 26)
    hangers += `M${x} ${r(560 + ((x + 20) / 250) ** 1.6 * -150 + 8)}V${deck}`;
  for (let x = 670; x < 900; x += 26)
    hangers += `M${x} ${r(topY + ((x - 650) / 260) ** 0.8 * 230)}V${deck}`;
  let lamps = "";
  let glows = "";
  for (let x = 60; x < 900; x += 84) {
    lamps += `M${x} ${deck}V${deck - 34}`;
    glows += `<circle cx="${x}" cy="${deck - 36}" r="20" fill="url(#glow)"/><circle cx="${x}" cy="${deck - 36}" r="5" fill="#fff6c8"/>`;
  }
  let lattice = `M-10 ${deck + 12}`;
  for (let x = 10; x <= 910; x += 20) lattice += `L${x} ${x % 40 === 10 ? deck + 26 : deck + 12}`;
  let towersSvg = "";
  for (const tx of towers) {
    towersSvg +=
      `<path d="M${tx - 22} 740V${topY}H${tx - 6}V740ZM${tx + 6} 740V${topY}H${tx + 22}V740Z" fill="#c4584a"/>` +
      `<path d="M${tx - 6} ${topY + 30}H${tx + 6}M${tx - 6} ${topY + 110}H${tx + 6}M${tx - 6} ${topY + 190}H${tx + 6}" stroke-width="10" stroke="#a9443a"/>` +
      `<path d="M${tx - 26} ${topY}H${tx + 26}" stroke-width="8"/><circle cx="${tx}" cy="${topY - 10}" r="6" fill="#ff5d73"/><circle cx="${tx}" cy="${topY - 10}" r="22" fill="url(#glowRed)" stroke="none"/>`;
  }
  return (
    `<g stroke="${INK}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">` +
    `<path d="${hangers}" fill="none" stroke="#f3b8a0" stroke-width="2.4"/>` +
    `<path d="${cable}" fill="none" stroke="${INK}" stroke-width="9"/><path d="${cable}" fill="none" stroke="#ff8f70" stroke-width="5"/>` +
    towersSvg +
    `<path d="M-10 ${deck}H910V${deck + 14}H-10Z" fill="#6b5a8a"/>` +
    `<path d="${lattice}" fill="none" stroke="#9d8cc0" stroke-width="3"/><path d="M-10 ${deck + 26}H910" stroke="#9d8cc0" stroke-width="4"/>` +
    `<path d="${lamps}" stroke="#d8d2ee" stroke-width="3"/></g>` +
    glows +
    car(100, deck - 2, "#ef5b5b", true) +
    car(330, deck - 2, "#ffd166", false) +
    car(500, deck - 2, "#4f9ae8", true) +
    car(740, deck - 2, "#5fcf7a", false, true)
  );
}

/** Vòng quay đèn màu trên bờ phải. */
function ferrisWheel(cx: number, cy: number, R: number): string {
  const colors = ["#ff8fb8", "#ffd166", "#8ef0ff", "#9ef08a", "#ffb36b", "#c3a6ff"] as const;
  let spokes = "";
  let cabins = "";
  let bulbs = "";
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const px = cx + Math.cos(a) * R;
    const py = cy + Math.sin(a) * R;
    spokes += `M${cx} ${cy}L${r(px)} ${r(py)}`;
    cabins += `<path d="M${r(px)} ${r(py)}v6" stroke="#f6f3ea" stroke-width="2.4"/><rect x="${r(px - 11)}" y="${r(py + 6)}" width="22" height="18" rx="6" fill="${colors[i % colors.length]}"/>`;
  }
  for (let i = 0; i < 24; i++) {
    const a = ((i + 0.5) / 24) * Math.PI * 2;
    bulbs += `M${r(cx + Math.cos(a) * R)} ${r(cy + Math.sin(a) * R)}h0`;
  }
  return (
    `<g stroke="${INK}" stroke-width="3" stroke-linejoin="round" stroke-linecap="round">` +
    `<path d="M${cx} ${cy}L${cx - 60} 676M${cx} ${cy}L${cx + 60} 676" stroke="#d8d2ee" stroke-width="9"/>` +
    `<path d="${spokes}" stroke="#d8d2ee" stroke-width="2.4"/>` +
    `<circle cx="${cx}" cy="${cy}" r="${R}" fill="none" stroke="#f6f3ea" stroke-width="6"/>` +
    `<circle cx="${cx}" cy="${cy}" r="${R * 0.62}" fill="none" stroke="#ff8fb8" stroke-width="3"/>` +
    `<path d="${bulbs}" stroke="#ffe27a" stroke-width="7"/>` +
    cabins +
    `<circle cx="${cx}" cy="${cy}" r="12" fill="#ffd166"/></g>`
  );
}

/** Đèn hoa đăng trôi sông: hoa sen hồng + ngọn nến. */
function lantern(x: number, y: number, s: number): string {
  return (
    `<circle cx="${x}" cy="${y - 6}" r="${r(34 * s)}" fill="url(#glow)"/>` +
    `<g transform="translate(${x} ${y}) scale(${s})" stroke="${INK}" stroke-width="2.6" stroke-linejoin="round">` +
    `<path d="M-26 0Q0 12 26 0Q14 8 0 8Q-14 8 -26 0Z" fill="#3d7f5a"/>` +
    `<path d="M-22 -2Q-26 -18 -12 -22Q-10 -8 -6 0ZM22 -2Q26 -18 12 -22Q10 -8 6 0Z" fill="#ff9ec4"/>` +
    `<path d="M-10 0Q-14 -24 0 -30Q14 -24 10 0Z" fill="#ffc2dc"/>` +
    `<path d="M0 -26Q-6 -36 0 -46Q6 -36 0 -26Z" fill="#ffd166"/></g>`
  );
}

/* ---------- Dựng tranh ---------- */

const defs =
  `<defs>` +
  `<linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#15123f"/><stop offset=".3" stop-color="#2f2870"/><stop offset=".5" stop-color="#6a3f8e"/><stop offset=".64" stop-color="#e08470"/><stop offset=".68" stop-color="#2e2668"/><stop offset="1" stop-color="#120f33"/></linearGradient>` +
  `<linearGradient id="side" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#1fb0a6" stop-opacity=".42"/><stop offset=".4" stop-color="#1fb0a6" stop-opacity="0"/><stop offset=".65" stop-color="#d84f9a" stop-opacity="0"/><stop offset="1" stop-color="#d84f9a" stop-opacity=".3"/></linearGradient>` +
  `<radialGradient id="moonGlow" cx="1040" cy="140" r="320" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#fff2b8" stop-opacity=".55"/><stop offset=".4" stop-color="#f7d58a" stop-opacity=".18"/><stop offset="1" stop-color="#f7d58a" stop-opacity="0"/></radialGradient>` +
  `<radialGradient id="glow"><stop offset="0" stop-color="#fff2a8" stop-opacity=".9"/><stop offset=".35" stop-color="#ffd166" stop-opacity=".45"/><stop offset="1" stop-color="#ffd166" stop-opacity="0"/></radialGradient>` +
  `<radialGradient id="glowRed"><stop offset="0" stop-color="#ff5d73" stop-opacity=".8"/><stop offset="1" stop-color="#ff5d73" stop-opacity="0"/></radialGradient>` +
  `<filter id="chalk" x="0" y="0" width="1200" height="900" filterUnits="userSpaceOnUse">` +
  `<feTurbulence type="fractalNoise" baseFrequency=".022" numOctaves="2" seed="5" result="w"/>` +
  `<feDisplacementMap in="SourceGraphic" in2="w" scale="5" xChannelSelector="R" yChannelSelector="G" result="d"/>` +
  `<feTurbulence type="fractalNoise" baseFrequency=".75" seed="11" result="g"/>` +
  `<feColorMatrix in="g" values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 -2.6 2.05" result="m"/>` +
  `<feComposite in="d" in2="m" operator="in"/></filter>` +
  `</defs>`;

const back: string[] = [];
// Trời + sông: dọc chàm → tím → cam chân trời → sông tím sẫm; ngang xanh ngọc (trái) → hồng (phải).
back.push(
  `<rect width="1200" height="900" fill="url(#sky)"/><rect width="1200" height="900" fill="url(#side)"/><rect width="1200" height="${BANK}" fill="url(#moonGlow)"/>`,
);
// Dải sương sáng sau phố (chân trời ấm).
back.push(
  `<path d="M0 470Q300 440 600 470T1200 460V${BANK}H0Z" fill="#ff9e7a" fill-opacity=".22"/>`,
);

const front: string[] = [];

// Sao: mỗi ô trời 2–3 chấm + vài sao lấp lánh, màu trắng / vàng nhạt / xanh nhạt.
const starColors = ["#ffffff", "#fff2b8", "#bfe8ff", "#ffd1ea"] as const;
const dots: string[] = ["", "", "", ""];
let sparkles = "";
for (let row = 0; row < 5; row++) {
  for (let col = 0; col < 12; col++) {
    const count = row < 3 ? 3 : 2;
    for (let k = 0; k < count; k++) {
      const c = Math.floor(rand() * starColors.length);
      dots[c] += `M${r(col * 100 + between(6, 94))} ${r(row * 100 + between(6, 94))}h0`;
    }
    if (rand() < 0.4) {
      sparkles += sparkle(col * 100 + between(15, 85), row * 100 + between(15, 85), between(6, 11));
    }
  }
}
front.push(
  dots
    .map(
      (d, i) =>
        `<path d="${d}" stroke="${starColors[i]}" stroke-width="${i === 0 ? 4.5 : 3.6}" stroke-linecap="round"/>`,
    )
    .join(""),
);
front.push(`<path d="${sparkles}" fill="#fff6d8"/>`);

// Sao băng góc trái trên.
front.push(
  `<g stroke-linecap="round"><path d="M40 118L176 46" stroke="#bfe8ff" stroke-opacity=".35" stroke-width="10"/><path d="M90 92L176 46" stroke="#fff" stroke-width="4"/>` +
    `<path d="${sparkle(178, 45, 14)}" fill="#fff"/></g>`,
);

// Trăng tròn có miệng hố + quầng.
front.push(
  `<circle cx="1040" cy="140" r="96" fill="none" stroke="#fff2b8" stroke-opacity=".3" stroke-width="6"/>` +
    `<circle cx="1040" cy="140" r="72" fill="#fff3c2" stroke="#f6f3ea" stroke-width="3"/>` +
    `<circle cx="1015" cy="118" r="15" fill="#f0dc98"/><circle cx="1064" cy="160" r="20" fill="#f0dc98"/><circle cx="1070" cy="108" r="8" fill="#f0dc98"/><circle cx="1010" cy="170" r="9" fill="#f0dc98"/>` +
    `<path d="M986 110Q1000 82 1030 74" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round"/>`,
);

// Mây: tím nhạt dưới trăng, xanh ngọc bên trái.
front.push(cloud(960, 262, 220, "#7d6bc0", "#d9cff7"));
front.push(cloud(40, 318, 180, "#3d8f9a", "#b8f0ee"));
front.push(cloud(520, 214, 150, "#5d4f9e", "#cbbff2"));

// Khinh khí cầu: lớn đỏ–vàng bên trái, nhỏ xanh–trắng giữa.
front.push(balloon(236, 140, 1, "#ef5b5b", "#ffd166", "#5fcf7a"));
front.push(balloon(700, 120, 0.55, "#4f9ae8", "#f6f3ea", "#ff8fb8"));

// Lớp nhà xa: bóng tím có cửa mờ.
let farBody = "";
let farWin = "";
for (let x = -10; x < 1200; ) {
  const w = between(50, 90);
  const top = between(330, 420);
  farBody += `M${r(x)} ${BANK}V${r(top)}H${r(x + w)}V${BANK}Z`;
  for (let y = top + 14; y < BANK - 30; y += 22) {
    for (let wx = x + 10; wx < x + w - 10; wx += 16) {
      if (rand() < 0.35) farWin += `M${r(wx)} ${r(y)}v9`;
    }
  }
  x += w - 4;
}
front.push(
  `<path d="${farBody}" fill="#3d3577" stroke="#a99be0" stroke-opacity=".45" stroke-width="2"/><path d="${farWin}" stroke="#e6d9ff" stroke-opacity=".5" stroke-width="7"/>`,
);

// Lớp nhà gần: mỗi toà một màu, cửa sáng nhiều màu.
front.push(FRONT.map(building).join(""));

// Biển đèn neon hình trái tim trên toà tím, đồng hồ trên toà nâu đỏ.
front.push(
  `<path d="M702 360q-14 -16 -26 -2q-10 14 26 38q36 -24 26 -38q-12 -14 -26 2Z" fill="none" stroke="#ff8fd1" stroke-width="5" stroke-linejoin="round"/>` +
    `<circle cx="1088" cy="390" r="18" fill="#fff6d8" stroke="${INK}" stroke-width="3"/><path d="M1088 390V378M1088 390H1098" stroke="${INK}" stroke-width="3" stroke-linecap="round"/>`,
);

// Bờ xa: dải đèn đường.
let bankLights = "";
for (let x = 14; x < 1200; x += 28) bankLights += `M${x} ${BANK - 4}h0`;
front.push(
  `<path d="M0 ${BANK - 8}H1200V${BANK + 4}H0Z" fill="#2a2450"/><path d="${bankLights}" stroke="#ffe27a" stroke-width="5" stroke-linecap="round"/>`,
);

// Phản chiếu dưới sông: vệt đèn mỗi toà, trăng, đèn cầu.
let reflections = "";
for (const b of FRONT) {
  for (let y = 690; y < 880; y += between(22, 34)) {
    const len = b.w * between(0.25, 0.6);
    const x = b.x + between(0, b.w - len);
    reflections += `<path d="M${r(x)} ${r(y)}h${r(len)}" stroke="${rand() < 0.5 ? b.win : b.body}" stroke-opacity=".55"/>`;
  }
}
let moonPath = "";
for (let y = 700, i = 0; y < 900; y += 18, i++) {
  const half = 42 - i * 2.5 + between(-6, 6);
  moonPath += `M${r(1040 - half)} ${y}h${r(half * 2)}`;
}
front.push(
  `<g stroke-width="6" stroke-linecap="round">${reflections}<path d="${moonPath}" stroke="#fff2b8" stroke-opacity=".6"/></g>`,
);

// Gợn sóng: mỗi ô mặt sông vài nét lượn.
let ripples = "";
for (let row = 6; row < 9; row++) {
  for (let col = 0; col < 12; col++) {
    for (let k = 0; k < 2; k++) {
      const x = col * 100 + between(4, 70);
      const y = row * 100 + between(10, 92);
      if (y < 660) continue;
      ripples += wave(x, x + 26, y, 3, 13);
    }
  }
}
front.push(
  `<path d="${ripples}" fill="none" stroke="#c9bdf5" stroke-opacity=".6" stroke-width="2.6" stroke-linecap="round"/>`,
);

// Bờ phải: kè đá, cỏ, cây có đèn dây, vòng quay.
front.push(ferrisWheel(1060, 470, 118));
let bricks = "";
for (let y = 672; y < 724; y += 14) {
  for (let x = 896 + ((y / 14) % 2) * 14; x < 1200; x += 30) bricks += `M${x} ${y}h20`;
}
front.push(
  `<path d="M884 640Q1000 620 1200 628V728H884Z" fill="#4a4566" stroke="#f6f3ea" stroke-opacity=".5" stroke-width="2.6"/>` +
    `<path d="M884 640Q1000 620 1200 628V662H884Z" fill="#2f6f52"/>` +
    `<path d="${bricks}" stroke="#7a6f9e" stroke-width="3" stroke-linecap="round"/>`,
);
let treeLights = "";
for (const [tx, ty] of [
  [930, 610],
  [1185, 612],
] as const) {
  front.push(
    `<path d="M${tx} ${ty + 24}V${ty + 40}" stroke="#7a4f2c" stroke-width="8"/><circle cx="${tx}" cy="${ty}" r="28" fill="#2f7f52" stroke="#bff0c8" stroke-opacity=".5" stroke-width="2.6"/>`,
  );
  for (let i = 0; i < 7; i++) {
    treeLights += `M${r(tx + between(-20, 20))} ${r(ty + between(-20, 20))}h0`;
  }
}
front.push(`<path d="${treeLights}" stroke="#ffe27a" stroke-width="6" stroke-linecap="round"/>`);

// Cầu treo trước phố.
front.push(bridge());

// Phà sáng đèn bên trái, thuyền nhỏ có đèn lồng bên phải.
let ferryWin = "";
for (let x = 228; x < 360; x += 22) ferryWin += `M${x} 752v14`;
let stringLights = "";
for (let i = 0; i <= 10; i++) {
  const x = 210 + i * 17;
  stringLights += `M${x} ${r(726 + Math.sin((i / 10) * Math.PI) * 10)}h0`;
}
front.push(
  `<g stroke="${INK}" stroke-width="3" stroke-linejoin="round" stroke-linecap="round">` +
    `<path d="M214 740H378V780H214Z" fill="#f6f3ea"/><path d="${ferryWin}" stroke="#ffd166" stroke-width="12"/>` +
    `<path d="M340 740V716H362V740Z" fill="#ef5b5b"/>` +
    `<path d="M170 780H420L392 812H200Z" fill="#c4584a"/><path d="M186 792H408" stroke="#f6f3ea" stroke-width="4"/>` +
    `<path d="M206 726Q295 746 384 726" fill="none" stroke="#d8d2ee" stroke-width="2"/></g>` +
    `<path d="${stringLights}" stroke="#ff8fd1" stroke-width="6" stroke-linecap="round"/>` +
    `<path d="M200 826h190M226 846h140M250 866h90" stroke="#c4584a" stroke-opacity=".45" stroke-width="6" stroke-linecap="round"/>`,
);
front.push(
  `<circle cx="760" cy="770" r="40" fill="url(#glow)"/>` +
    `<g stroke="${INK}" stroke-width="3" stroke-linejoin="round" stroke-linecap="round">` +
    `<path d="M700 800H820L804 822H716Z" fill="#a0603a"/><path d="M760 800V744" stroke="#d8d2ee" stroke-width="3"/>` +
    `<path d="M752 756H768V778H752Z" fill="#ffd166"/><path d="M750 752H770" stroke-width="4"/></g>` +
    `<path d="M716 836h90M736 852h50" stroke="#a0603a" stroke-opacity=".45" stroke-width="6" stroke-linecap="round"/>`,
);

// Đèn hoa đăng trôi khắp mặt sông.
for (const [lx, ly, ls] of [
  [70, 858, 0.9],
  [120, 760, 0.7],
  [470, 860, 1],
  [560, 780, 0.75],
  [620, 878, 0.85],
  [900, 818, 0.8],
  [1050, 870, 1],
  [1150, 790, 0.75],
] as const) {
  front.push(lantern(lx, ly, ls));
}

const svg =
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 900" width="1200" height="900">` +
  `${defs}${back.join("")}<g filter="url(#chalk)">${front.join("")}</g></svg>`;

export default svg;
