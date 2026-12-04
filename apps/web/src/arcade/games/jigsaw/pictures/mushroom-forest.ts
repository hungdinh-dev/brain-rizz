/*
 * Tranh Ghép Tranh "Rừng nấm" (CR-031) — tranh gốc vẽ phấn màu, 1200×900 (4:3).
 *
 * Bố cục: trời chạng vạng (xanh dương trên, đào giữa, sương xanh ngọc sát rừng) lộ qua tán lá; nửa
 * trái là cây cổ thụ (hốc cú mèo, sóc trên cành, rễ to), nửa phải ánh hồng có trăng lưỡi liềm và
 * thân bạch dương. Trung cảnh: hai lớp rừng xa trong sương, suối nhỏ uốn từ chân rừng xuống, cầu gỗ
 * vòm, nấm tím phát sáng. Tiền cảnh: nấm đỏ chấm trắng, nấm cam, nấm xanh giữa rễ, thỏ, nhím, ếch
 * trên lá súng, ốc sên, dương xỉ, hoa. Đom đóm rải theo lưới 12×9 để ô 100×100 nào cũng có chi tiết.
 *
 * Chuỗi SVG tự chứa (không ảnh, chữ, font hay biến CSS): web vẽ ra bitmap qua Image + Blob. Mọi chỗ
 * "ngẫu nhiên" dùng LCG seed cố định nên tranh luôn y hệt. Lớp vật thể đi qua bộ lọc phấn (viền
 * rung + hạt phấn), nền trời không lọc để vẽ nhanh.
 */

/** LCG seed cố định: tranh sinh ra luôn giống hệt nhau (không dùng Math.random). */
function makeRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

const rand = makeRng(31120404);
/** Số trong khoảng [a, b). */
const between = (a: number, b: number) => a + (b - a) * rand();
/** Làm tròn một chữ số thập phân cho chuỗi gọn. */
const r = (v: number) => Math.round(v * 10) / 10;

type Pt = readonly [number, number];

/** Đường cong mượt qua các điểm (nối trung điểm bằng Q). */
function smooth(pts: readonly Pt[]): string {
  const first = pts[0]!;
  let d = `M${r(first[0])} ${r(first[1])}`;
  for (let i = 1; i < pts.length - 1; i++) {
    const p = pts[i]!;
    const q = pts[i + 1]!;
    d += `Q${r(p[0])} ${r(p[1])} ${r((p[0] + q[0]) / 2)} ${r((p[1] + q[1]) / 2)}`;
  }
  const last = pts[pts.length - 1]!;
  return `${d}L${r(last[0])} ${r(last[1])}`;
}

/** Sóng ngang từ x0 tới x1 quanh y (Q rồi T lặp lại). */
function wave(x0: number, x1: number, y: number, amp: number, step: number): string {
  let d = `M${r(x0)} ${r(y)}Q${r(x0 + step / 2)} ${r(y - amp)} ${r(x0 + step)} ${r(y)}`;
  for (let x = x0 + 2 * step; x <= x1 + 0.1; x += step) d += `T${r(x)} ${r(y)}`;
  return d;
}

const INK = "#1d2a24";

/* ---------- Nấm ---------- */

type Shroom = {
  cap: string;
  stem?: string;
  spots?: string;
  glow?: boolean;
};

/** Một cây nấm: chân cong nhẹ, mũ vòm, chấm trên mũ. */
function mushroom(x: number, base: number, w: number, stemH: number, o: Shroom): string {
  const capY = base - stemH;
  const capH = w * 0.42;
  const sw = w * 0.22;
  let spots = "";
  if (o.spots) {
    for (const [dx, dy, k] of [
      [-0.28, -0.42, 0.09],
      [0.05, -0.7, 0.08],
      [0.26, -0.38, 0.1],
      [-0.06, -0.3, 0.06],
      [0.38, -0.12, 0.05],
      [-0.4, -0.12, 0.05],
    ] as const) {
      spots += `<ellipse cx="${r(x + dx * w)}" cy="${r(capY + dy * capH)}" rx="${r(k * w)}" ry="${r(k * w * 0.7)}"/>`;
    }
    spots = `<g fill="${o.spots}" stroke="none">${spots}</g>`;
  }
  return (
    (o.glow
      ? `<circle cx="${x}" cy="${r(capY - capH * 0.4)}" r="${r(w * 0.95)}" fill="url(#shroomGlow)" stroke="none"/>`
      : "") +
    `<path d="M${r(x - sw / 2)} ${base}Q${r(x - sw * 0.7)} ${r(base - stemH / 2)} ${r(x - sw * 0.35)} ${r(capY + 2)}H${r(x + sw * 0.35)}Q${r(x + sw * 0.7)} ${r(base - stemH / 2)} ${r(x + sw / 2)} ${base}Z" fill="${o.stem ?? "#f6ecd8"}"/>` +
    `<path d="M${r(x - w / 2)} ${r(capY)}C${r(x - w / 2)} ${r(capY - capH * 1.3)} ${r(x + w / 2)} ${r(capY - capH * 1.3)} ${r(x + w / 2)} ${r(capY)}Q${x} ${r(capY + capH * 0.22)} ${r(x - w / 2)} ${r(capY)}Z" fill="${o.cap}"/>` +
    spots +
    `<path d="M${r(x - w * 0.34)} ${r(capY - capH * 0.45)}Q${r(x - w * 0.2)} ${r(capY - capH * 0.88)} ${r(x + w * 0.04)} ${r(capY - capH * 0.92)}" fill="none" stroke="#fff" stroke-opacity=".6" stroke-width="${r(Math.max(3, w * 0.04))}"/>`
  );
}

/** Nhóm nấm cùng nét mực. */
function group(inner: string, width = 3.2): string {
  return `<g stroke="${INK}" stroke-width="${width}" stroke-linejoin="round" stroke-linecap="round">${inner}</g>`;
}

/* ---------- Thú nhỏ ---------- */

/** Cú mèo trong hốc cây. */
function owl(x: number, y: number): string {
  return group(
    `<path d="M${x - 26} ${y - 30}l-6 -18l18 10ZM${x + 26} ${y - 30}l6 -18l-18 10Z" fill="#8a5a3a"/>` +
      `<ellipse cx="${x}" cy="${y}" rx="32" ry="38" fill="#a86f45"/>` +
      `<ellipse cx="${x}" cy="${y + 12}" rx="18" ry="22" fill="#e8c9a0"/>` +
      `<path d="M${x - 8} ${y + 8}q4 4 8 0M${x} ${y + 18}q4 4 8 0M${x - 10} ${y + 22}q4 4 8 0" fill="none" stroke="#a86f45" stroke-width="2.4"/>` +
      `<circle cx="${x - 13}" cy="${y - 12}" r="11" fill="#ffe27a"/><circle cx="${x + 13}" cy="${y - 12}" r="11" fill="#ffe27a"/>` +
      `<circle cx="${x - 13}" cy="${y - 12}" r="5" fill="${INK}"/><circle cx="${x + 13}" cy="${y - 12}" r="5" fill="${INK}"/>` +
      `<path d="M${x - 5} ${y - 2}L${x} ${y + 6}L${x + 5} ${y - 2}Z" fill="#ff9f43"/>`,
  );
}

/** Thỏ ngồi nghiêng, nhìn sang phải. */
function rabbit(x: number, y: number): string {
  return group(
    `<path d="M${x + 6} ${y - 52}Q${x - 4} ${y - 96} ${x + 10} ${y - 100}Q${x + 22} ${y - 80} ${x + 18} ${y - 50}Z" fill="#e8d6bc"/>` +
      `<path d="M${x + 20} ${y - 50}Q${x + 24} ${y - 94} ${x + 38} ${y - 94}Q${x + 44} ${y - 74} ${x + 30} ${y - 46}Z" fill="#e8d6bc"/>` +
      `<path d="M${x + 10} ${y - 92}Q${x + 14} ${y - 76} ${x + 13} ${y - 58}" fill="none" stroke="#f7a8b8" stroke-width="4"/>` +
      `<circle cx="${x - 30}" cy="${y - 14}" r="10" fill="#fff"/>` +
      `<ellipse cx="${x - 6}" cy="${y - 14}" rx="30" ry="24" fill="#e8d6bc"/>` +
      `<circle cx="${x + 22}" cy="${y - 40}" r="20" fill="#e8d6bc"/>` +
      `<path d="M${x + 4} ${y + 8}q-2 -12 10 -16M${x - 26} ${y + 8}h22" fill="none"/>` +
      `<circle cx="${x + 28}" cy="${y - 44}" r="3.5" fill="${INK}"/><path d="M${x + 40} ${y - 36}h0" stroke="#f7a8b8" stroke-width="7"/>`,
  );
}

/** Nhím nhỏ đi sang trái. */
function hedgehog(x: number, y: number): string {
  let spikes = `M${x - 34} ${y}`;
  for (let i = 0; i <= 12; i++) {
    const a = Math.PI + (i / 12) * Math.PI;
    const rr = i % 2 === 0 ? 46 : 34;
    spikes += `L${r(x + 6 + Math.cos(a) * rr)} ${r(y + Math.sin(a) * rr * 0.8)}`;
  }
  return group(
    `<path d="${spikes}Z" fill="#7a5a44"/>` +
      `<path d="M${x - 30} ${y}Q${x - 44} ${y - 26} ${x - 62} ${y - 6}Q${x - 48} ${y + 4} ${x - 30} ${y}Z" fill="#e8c9a0"/>` +
      `<circle cx="${x - 62}" cy="${y - 6}" r="4" fill="${INK}"/><circle cx="${x - 42}" cy="${y - 12}" r="3" fill="${INK}"/>` +
      `<path d="M${x - 20} ${y}v8M${x + 20} ${y}v8" fill="none" stroke-width="5"/>` +
      `<path d="M${x - 6} ${y - 24}l8 -8M${x + 14} ${y - 18}l8 -8" fill="none" stroke="#c9a07a" stroke-width="3"/>`,
  );
}

/** Ếch xanh ngồi trên lá súng. */
function frog(x: number, y: number): string {
  return group(
    `<path d="M${x - 46} ${y + 6}A46 16 0 1 0 ${x + 46} ${y + 6}L${x + 10} ${y + 2}Z" fill="#4f9f5a"/>` +
      `<ellipse cx="${x}" cy="${y - 8}" rx="24" ry="16" fill="#7fdc8e"/>` +
      `<circle cx="${x - 12}" cy="${y - 22}" r="8" fill="#7fdc8e"/><circle cx="${x + 12}" cy="${y - 22}" r="8" fill="#7fdc8e"/>` +
      `<circle cx="${x - 12}" cy="${y - 23}" r="3.5" fill="${INK}"/><circle cx="${x + 12}" cy="${y - 23}" r="3.5" fill="${INK}"/>` +
      `<path d="M${x - 10} ${y - 6}q10 8 20 0" fill="none"/><path d="M${x - 16} ${y - 2}h0M${x + 16} ${y - 2}h0" stroke="#f7a8b8" stroke-width="5"/>`,
  );
}

/** Sóc cam trên cành, đuôi xù cuộn. */
function squirrel(x: number, y: number): string {
  return group(
    `<path d="M${x + 14} ${y + 4}C${x + 60} ${y + 4} ${x + 66} ${y - 60} ${x + 34} ${y - 66}C${x + 12} ${y - 66} ${x + 20} ${y - 40} ${x + 32} ${y - 44}C${x + 40} ${y - 30} ${x + 30} ${y - 8} ${x + 14} ${y - 10}Z" fill="#e08a4a"/>` +
      `<ellipse cx="${x}" cy="${y - 12}" rx="18" ry="16" fill="#e8a060"/>` +
      `<circle cx="${x - 16}" cy="${y - 28}" r="12" fill="#e8a060"/><path d="M${x - 18} ${y - 38}l2 -10l6 8Z" fill="#e8a060"/>` +
      `<circle cx="${x - 20}" cy="${y - 30}" r="2.8" fill="${INK}"/><ellipse cx="${x - 2}" cy="${y - 8}" rx="8" ry="7" fill="#f6dcb8"/>`,
  );
}

/** Ốc sên bò trên mũ nấm. */
function snail(x: number, y: number): string {
  return group(
    `<path d="M${x - 24} ${y}Q${x - 30} ${y - 16} ${x - 22} ${y - 18}L${x - 18} ${y - 28}M${x - 22} ${y - 18}L${x - 28} ${y - 26}" fill="none"/>` +
      `<path d="M${x - 26} ${y}H${x + 20}Q${x + 24} ${y + 4} ${x + 16} ${y + 6}H${x - 24}Z" fill="#cbb7e8"/>` +
      `<circle cx="${x + 2}" cy="${y - 12}" r="14" fill="#f2a65a"/><path d="M${x + 2} ${y - 12}m-8 0a8 8 0 1 1 8 8a4 4 0 1 1 -4 -4" fill="none" stroke-width="2.4"/>`,
    2.6,
  );
}

/** Bướm hai cánh màu. */
function butterfly(x: number, y: number, c: string): string {
  return group(
    `<path d="M${x} ${y}Q${x - 22} ${y - 22} ${x - 18} ${y - 2}Q${x - 20} ${y + 14} ${x} ${y}Q${x + 20} ${y + 14} ${x + 18} ${y - 2}Q${x + 22} ${y - 22} ${x} ${y}Z" fill="${c}"/>` +
      `<path d="M${x} ${y - 8}V${y + 8}M${x} ${y - 8}l-5 -8M${x} ${y - 8}l5 -8" fill="none"/>`,
    2.4,
  );
}

/* ---------- Dựng tranh ---------- */

const defs =
  `<defs>` +
  `<linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3b5a92"/><stop offset=".28" stop-color="#e9a48e"/><stop offset=".48" stop-color="#a8d4bf"/><stop offset=".62" stop-color="#5f9a78"/><stop offset="1" stop-color="#2f5a3c"/></linearGradient>` +
  `<linearGradient id="side" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#173c38" stop-opacity=".55"/><stop offset=".4" stop-color="#173c38" stop-opacity="0"/><stop offset=".65" stop-color="#ff9fb4" stop-opacity="0"/><stop offset="1" stop-color="#ff9fb4" stop-opacity=".32"/></linearGradient>` +
  `<linearGradient id="ground" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#6aa65a"/><stop offset="1" stop-color="#2f5f36"/></linearGradient>` +
  `<linearGradient id="water" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#bfe8f0"/><stop offset="1" stop-color="#3f8fc4"/></linearGradient>` +
  `<radialGradient id="fly"><stop offset="0" stop-color="#fbffb0" stop-opacity=".95"/><stop offset=".35" stop-color="#e8ff7a" stop-opacity=".45"/><stop offset="1" stop-color="#e8ff7a" stop-opacity="0"/></radialGradient>` +
  `<radialGradient id="shroomGlow"><stop offset="0" stop-color="#e0b8ff" stop-opacity=".7"/><stop offset="1" stop-color="#c3a6ff" stop-opacity="0"/></radialGradient>` +
  `<filter id="chalk" x="0" y="0" width="1200" height="900" filterUnits="userSpaceOnUse">` +
  `<feTurbulence type="fractalNoise" baseFrequency=".022" numOctaves="2" seed="2" result="w"/>` +
  `<feDisplacementMap in="SourceGraphic" in2="w" scale="5" xChannelSelector="R" yChannelSelector="G" result="d"/>` +
  `<feTurbulence type="fractalNoise" baseFrequency=".75" seed="17" result="g"/>` +
  `<feColorMatrix in="g" values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 -2.6 2.05" result="m"/>` +
  `<feComposite in="d" in2="m" operator="in"/></filter>` +
  `</defs>`;

const back = `<rect width="1200" height="900" fill="url(#sky)"/><rect width="1200" height="900" fill="url(#side)"/>`;

const front: string[] = [];

// Trăng lưỡi liềm và sao sớm ở khoảng trời bên phải.
front.push(
  `<path d="M1010 60A46 46 0 1 0 1060 128A38 38 0 1 1 1010 60Z" fill="#fff3c2" stroke="#fff" stroke-width="3"/>` +
    `<path d="M880 70h0M940 150h0M1100 60h0M820 130h0M1150 170h0M760 60h0" stroke="#fff6d8" stroke-width="5" stroke-linecap="round"/>`,
);

// Mây chiều hồng tím và đàn chim bay về tổ.
function cloud(x: number, y: number, w: number, fill: string): string {
  const step = w / 4;
  let d = `M${x} ${y}`;
  for (let i = 0; i < 4; i++) {
    const ry = step * (i === 1 || i === 2 ? 0.85 : 0.55);
    d += `A${r(step / 2)} ${r(ry)} 0 0 1 ${r(x + step * (i + 1))} ${y}`;
  }
  return `<path d="${d}Z" fill="${fill}" stroke="#fff6ea" stroke-width="3" stroke-linejoin="round"/>`;
}
let birds = "";
for (const [bx, by, bs] of [
  [470, 214, 1],
  [510, 236, 0.8],
  [548, 204, 0.9],
  [590, 228, 0.7],
  [628, 250, 0.6],
] as const) {
  birds += `M${bx} ${by}q${r(9 * bs)} ${r(-9 * bs)} ${r(18 * bs)} 0q${r(9 * bs)} ${r(-9 * bs)} ${r(18 * bs)} 0`;
}
front.push(
  cloud(330, 262, 170, "#f2b8c6") +
    cloud(720, 300, 150, "#d9b8e8") +
    cloud(860, 214, 110, "#f7c6b0") +
    `<path d="${birds}" fill="none" stroke="#3a3050" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/>`,
);

// Rừng xa trong sương: lớp thông xanh nhạt, lớp cây tròn đậm hơn, dải sương.
let pines = "";
for (let x = 260; x < 1240; x += between(38, 60)) {
  const top = between(300, 380);
  const w = between(30, 46);
  pines += `M${r(x - w)} 540L${r(x - w * 0.55)} ${r(top + 90)}L${r(x - w * 0.8)} ${r(top + 90)}L${r(x)} ${r(top)}L${r(x + w * 0.8)} ${r(top + 90)}L${r(x + w * 0.55)} ${r(top + 90)}L${r(x + w)} 540Z`;
}
let rounds = "";
for (let x = 280; x < 1240; x += between(60, 90)) {
  const rr = between(34, 52);
  rounds += `M${r(x - rr)} 560A${r(rr)} ${r(rr * 1.2)} 0 0 1 ${r(x + rr)} 560Z`;
}
front.push(
  `<path d="${pines}" fill="#86b4b0" stroke="#d6f0ea" stroke-opacity=".5" stroke-width="2"/>` +
    `<path d="${rounds}" fill="#5f9688" stroke="#bfe8d8" stroke-opacity=".5" stroke-width="2"/>` +
    `<path d="M240 520Q500 480 760 520T1240 510V560H240Z" fill="#e6fff6" fill-opacity=".35"/>`,
);

// Nhà gỗ nhỏ sáng đèn trong rừng xa (khói bếp), thác nhỏ nơi suối bắt đầu.
front.push(
  group(
    `<path d="M466 440V412h12V448" fill="#8a5a3a"/>` +
      `<path d="M410 520V474H490V520Z" fill="#a86f45"/><path d="M400 478L450 440L500 478Z" fill="#c4584a"/>` +
      `<path d="M424 488H446V508H424Z" fill="#ffd166"/><path d="M458 520V490H476V520Z" fill="#6f4528"/>` +
      `<path d="M472 404q-10 -12 0 -22t2 -24" fill="none" stroke="#f6f3ea" stroke-opacity=".7" stroke-width="5"/>`,
    2.8,
  ) +
    `<circle cx="435" cy="498" r="26" fill="url(#fly)"/>` +
    group(
      `<path d="M682 548Q684 470 708 462H736Q758 470 760 548Z" fill="#8f9aa6"/>` +
        `<path d="M710 466H734V548H710Z" fill="#cdeef6"/>` +
        `<path d="M716 474V540M726 470V530" stroke="#fff" stroke-width="3"/>` +
        `<path d="M700 548q10 -10 22 -2q12 -10 22 2" fill="#fff" stroke-width="2.4"/>`,
      2.8,
    ),
);

// Mặt đất có đồi thoải.
front.push(
  `<path d="M0 560Q300 520 600 548T1200 540V900H0Z" fill="url(#ground)" stroke="${INK}" stroke-width="3"/>`,
);

// Suối: đường giữa uốn lượn, nở rộng dần xuống tiền cảnh.
const flow: readonly (readonly [number, number, number])[] = [
  [720, 548, 18],
  [690, 590, 40],
  [740, 650, 80],
  [700, 730, 120],
  [770, 810, 160],
  [740, 910, 220],
];
const leftBank: Pt[] = flow.map(([x, y, w]) => [x - w / 2, y]);
const rightBank: Pt[] = flow.map(([x, y, w]): Pt => [x + w / 2, y]).reverse();
const stream = `${smooth(leftBank)}L${smooth(rightBank).slice(1)}Z`;
let ripples = "";
for (const [x, y, w] of [
  [700, 600, 24],
  [736, 690, 50],
  [700, 750, 70],
  [760, 790, 60],
  [690, 850, 80],
  [800, 870, 70],
  [730, 640, 36],
] as const) {
  ripples += wave(x - w / 2, x + w / 2, y, 4, 16);
}
front.push(
  `<path d="${stream}" fill="url(#water)" stroke="${INK}" stroke-width="3.4" stroke-linejoin="round"/>` +
    `<path d="${ripples}" fill="none" stroke="#fff" stroke-opacity=".8" stroke-width="3" stroke-linecap="round"/>`,
);
// Đá ven suối.
let stones = "";
for (const [sx, sy, sr] of [
  [640, 700, 14],
  [626, 790, 18],
  [860, 760, 16],
  [880, 860, 20],
  [610, 880, 14],
  [842, 690, 10],
] as const) {
  stones += `<ellipse cx="${sx}" cy="${sy}" rx="${sr}" ry="${r(sr * 0.65)}"/>`;
}
front.push(group(`<g fill="#a9b4bf">${stones}</g>`, 3));

// Hoa nhỏ và cỏ trên nền đất, rải theo lưới để ô nào cũng có (tránh mặt suối).
/** Điểm (x, y) có nằm trên mặt suối không (nội suy đường giữa và bề rộng). */
function inStream(x: number, y: number): boolean {
  for (let i = 0; i < flow.length - 1; i++) {
    const [x0, y0, w0] = flow[i]!;
    const [x1, y1, w1] = flow[i + 1]!;
    if (y < y0 || y > y1) continue;
    const t = (y - y0) / (y1 - y0);
    return Math.abs(x - (x0 + (x1 - x0) * t)) < (w0 + (w1 - w0) * t) / 2 + 12;
  }
  return false;
}
const flowerColors = ["#fff6ea", "#ffd166", "#ff8fb8", "#8ec5ff"] as const;
const petals: string[] = ["", "", "", ""];
let centers = "";
let grass = "";
for (let row = 6; row < 9; row++) {
  for (let col = 0; col < 12; col++) {
    const x = col * 100 + between(10, 90);
    const y = row * 100 + between(10, 90);
    const gx = col * 100 + between(10, 90);
    const gy = row * 100 + between(20, 95);
    const c = Math.floor(rand() * flowerColors.length);
    if (y > 570 && !inStream(x, y)) {
      for (let p = 0; p < 5; p++) {
        const a = (p / 5) * Math.PI * 2;
        petals[c] += `M${r(x + Math.cos(a) * 6)} ${r(y + Math.sin(a) * 6)}h0`;
      }
      centers += `M${r(x)} ${r(y)}h0`;
    }
    if (gy > 580 && !inStream(gx, gy)) {
      grass += `M${r(gx)} ${r(gy)}l-6 -16M${r(gx)} ${r(gy)}l2 -20M${r(gx)} ${r(gy)}l9 -14`;
    }
  }
}
front.push(
  `<path d="${grass}" fill="none" stroke="#8fd16a" stroke-width="3.4" stroke-linecap="round"/>` +
    petals
      .map(
        (d, i) =>
          `<path d="${d}" stroke="${flowerColors[i]}" stroke-width="8" stroke-linecap="round"/>`,
      )
      .join("") +
    `<path d="${centers}" stroke="#ff9f43" stroke-width="5" stroke-linecap="round"/>`,
);

// Lá súng + ếch, cánh hoa súng.
front.push(
  group(
    `<path d="M700 800A26 10 0 1 0 752 800L726 796Z" fill="#4f9f5a"/><circle cx="790" cy="742" r="8" fill="#ffb3d1"/><path d="M784 742h12M790 736v12" stroke="#fff" stroke-width="2"/>`,
    3,
  ),
);
front.push(frog(780, 870));

// Cầu gỗ vòm bắc qua suối.
let planks = "";
for (let x = 626; x <= 854; x += 12) {
  const t = (x - 740) / 114;
  const yTop = 642 - (1 - t * t) * 34;
  planks += `M${x} ${r(yTop)}v14`;
}
let posts = "";
for (let x = 640; x <= 840; x += 40) {
  const t = (x - 740) / 114;
  const yTop = 642 - (1 - t * t) * 34;
  posts += `M${x} ${r(yTop)}v-30`;
}
front.push(
  group(
    `<path d="M620 662Q740 590 860 662" fill="none" stroke="#6f4528" stroke-width="20"/>` +
      `<path d="M620 656Q740 584 860 656" fill="none" stroke="#c98a52" stroke-width="12"/>` +
      `<path d="${planks}" stroke="#8a5a34" stroke-width="2.4"/>` +
      `<path d="${posts}" stroke="#8a5a34" stroke-width="7"/>` +
      `<path d="M628 622Q740 548 852 622" fill="none" stroke="#c98a52" stroke-width="7"/>` +
      `<path d="M640 690V668M840 690V668" stroke="#6f4528" stroke-width="10"/>`,
  ),
);

// Thân bạch dương bên phải (trắng sọc đen) + tán lá.
front.push(
  group(
    `<path d="M1120 730V0H1176V730Z" fill="#f2eee4"/>` +
      `<path d="M1124 80h22M1150 160h22M1124 250h18M1146 330h26M1124 420h20M1150 500h22M1124 590h24M1156 660h16" stroke="#2a2a30" stroke-width="7"/>` +
      `<path d="M1120 300L1060 240M1176 200L1200 170" fill="none" stroke="#f2eee4" stroke-width="12"/>`,
  ),
);

/** Khối lá: viền mực chung cho cả cụm (vẽ viền trước, phủ màu sau), thêm mảng sáng lệch trái trên. */
function leafMass(circles: readonly (readonly [number, number, number])[]): string {
  let d = "";
  let light = "";
  let marks = "";
  for (const [x, y, rr] of circles) {
    d += `M${r(x - rr)} ${r(y)}a${r(rr)} ${r(rr)} 0 1 0 ${r(rr * 2)} 0a${r(rr)} ${r(rr)} 0 1 0 ${r(-rr * 2)} 0Z`;
    const lr = rr * 0.55;
    const lx = x - rr * 0.25;
    const ly = y - rr * 0.3;
    light += `M${r(lx - lr)} ${r(ly)}a${r(lr)} ${r(lr)} 0 1 0 ${r(lr * 2)} 0a${r(lr)} ${r(lr)} 0 1 0 ${r(-lr * 2)} 0Z`;
    marks += `M${r(x - rr * 0.5)} ${r(y - rr * 0.45)}q${r(rr * 0.3)} ${r(-rr * 0.3)} ${r(rr * 0.7)} ${r(-rr * 0.2)}M${r(x + rr * 0.2)} ${r(y + rr * 0.3)}l8 -6`;
  }
  return (
    `<path d="${d}" fill="none" stroke="${INK}" stroke-width="7"/><path d="${d}" fill="#3a7f46"/>` +
    `<path d="${light}" fill="#57a556"/>` +
    `<path d="${marks}" fill="none" stroke="#b5e88f" stroke-width="4" stroke-linecap="round"/>`
  );
}

// Tán lá phía trên (sau thân cây): trái dày, phải thưa để lộ trời.
const crown: [number, number, number][] = [];
for (let x = -30; x < 1100; x += 52) {
  const right = x > 640;
  if (right && rand() < 0.45) continue;
  crown.push([
    x,
    right ? between(-14, 24) : between(0, 70),
    right ? between(30, 46) : between(46, 72),
  ]);
}
front.push(leafMass(crown));

// Cây cổ thụ bên trái: rễ, thân, vân vỏ, hốc có cú, cành dài sang phải.
const trunk =
  "M-20 840Q60 800 70 740Q40 790 -20 790ZM330 840Q250 810 230 740Q270 800 340 800Z" +
  "M40 820Q70 760 60 600Q50 400 70 160L230 150Q220 400 226 600Q230 760 270 820Q200 790 160 800Q120 790 40 820Z";
front.push(
  group(
    `<path d="${trunk}" fill="#8a5a3a"/>` +
      `<path d="M90 780Q100 600 92 420Q88 300 100 200M140 790Q150 600 146 360M190 780Q186 560 196 300M120 560q14 10 10 30M180 470q-12 14 -6 34" fill="none" stroke="#5f3a24" stroke-width="4"/>` +
      `<path d="M222 160Q340 120 470 150Q520 160 560 140" fill="none" stroke="${INK}" stroke-width="30"/>` +
      `<path d="M222 160Q340 120 470 150Q520 160 560 140" fill="none" stroke="#8a5a3a" stroke-width="24"/>` +
      `<path d="M380 140Q420 100 450 70" fill="none" stroke="${INK}" stroke-width="16"/><path d="M380 140Q420 100 450 70" fill="none" stroke="#8a5a3a" stroke-width="10"/>` +
      `<ellipse cx="146" cy="400" rx="48" ry="62" fill="#3a2418"/>`,
  ),
);
front.push(owl(146, 410));
// Nấm kệ bám thân cây.
front.push(
  group(
    `<path d="M226 520Q262 512 268 530Q250 540 226 536ZM226 556Q252 550 258 566Q244 574 226 570ZM60 640Q28 632 22 650Q40 660 60 656ZM62 300Q36 294 30 310Q44 318 62 316Z" fill="#f2b45a"/>` +
      `<path d="M232 528q14 -6 28 0M232 562q10 -4 20 0M56 648q-12 -6 -26 0" fill="none" stroke="#c97a2a" stroke-width="2.4"/>`,
    3,
  ),
);
front.push(squirrel(330, 120));

// Đám lá che ngọn thân, cuối cành dài và trên bạch dương (trước thân cây).
front.push(
  leafMass([
    [90, 124, 46],
    [176, 130, 44],
    [130, 96, 42],
  ]) +
    leafMass([
      [560, 130, 44],
      [470, 70, 40],
      [610, 100, 34],
      [520, 120, 30],
    ]) +
    leafMass([
      [1050, 232, 30],
      [1082, 214, 26],
      [1070, 250, 22],
    ]) +
    leafMass([
      [1176, 150, 30],
      [1200, 120, 30],
    ]),
);
// Dây leo rủ xuống có lá nhỏ.
let vines = "";
let vineLeaves = "";
for (const [vx, len] of [
  [300, 150],
  [520, 120],
  [760, 170],
  [900, 110],
] as const) {
  vines += `M${vx} 40q-14 ${len / 2} 0 ${len}`;
  for (let k = 1; k < 5; k++) {
    const y = 40 + (len * k) / 5;
    vineLeaves += `<ellipse cx="${vx + (k % 2 ? -8 : 8)}" cy="${r(y)}" rx="8" ry="5" transform="rotate(${k % 2 ? 30 : -30} ${vx} ${r(y)})"/>`;
  }
}
front.push(
  `<path d="${vines}" fill="none" stroke="#2f6a3a" stroke-width="4"/>` +
    group(`<g fill="#7fbf5a">${vineLeaves}</g>`, 2),
);

// Nấm tím phát sáng (phải giữa), nấm vàng cao (giữa trái), nấm xanh giữa rễ.
front.push(
  group(
    mushroom(960, 640, 60, 70, { cap: "#b07ee8", spots: "#ead8ff", glow: true, stem: "#e8dcff" }) +
      mushroom(1010, 650, 44, 92, {
        cap: "#c79cff",
        spots: "#f3e8ff",
        glow: true,
        stem: "#e8dcff",
      }) +
      mushroom(1056, 660, 34, 50, {
        cap: "#9a6ad8",
        spots: "#ead8ff",
        glow: true,
        stem: "#e8dcff",
      }),
  ),
);
front.push(
  group(
    mushroom(470, 640, 40, 100, { cap: "#ffd166", stem: "#fff3d6" }) +
      mushroom(506, 646, 30, 70, { cap: "#ffe08a", stem: "#fff3d6" }) +
      mushroom(440, 650, 24, 50, { cap: "#ffc247", stem: "#fff3d6" }),
  ),
);
front.push(
  group(
    mushroom(160, 812, 40, 44, { cap: "#5fa8e8", spots: "#d8f0ff" }) +
      mushroom(196, 820, 28, 30, { cap: "#8ec5ff", spots: "#e8f6ff" }) +
      mushroom(124, 826, 26, 26, { cap: "#4f86e8", spots: "#d8f0ff" }),
  ),
);

// Thỏ bên bờ trái cầu, nhím bên phải.
front.push(rabbit(570, 700));
front.push(hedgehog(960, 770));

// Nấm đỏ chấm trắng lớn (tiền cảnh trái) có ốc sên; nấm cam (tiền cảnh phải); nấm nâu, hồng nhỏ.
front.push(
  group(
    mushroom(400, 880, 190, 120, { cap: "#e8483e", spots: "#fff6ea" }) +
      mushroom(300, 884, 90, 64, { cap: "#ef5b5b", spots: "#fff6ea" }) +
      mushroom(520, 890, 60, 40, { cap: "#a86f45", stem: "#f2dcc0" }),
    3.6,
  ),
);
front.push(snail(410, 726));
front.push(
  group(
    mushroom(1060, 884, 150, 100, { cap: "#ff9f43", spots: "#ffe0b8" }) +
      mushroom(1160, 880, 80, 70, { cap: "#ffb36b", spots: "#fff0d8" }) +
      mushroom(960, 890, 54, 40, { cap: "#f4a259" }) +
      mushroom(880, 680, 26, 24, { cap: "#ff8fb8" }) +
      mushroom(600, 620, 22, 20, { cap: "#ff8fb8" }) +
      mushroom(330, 640, 26, 26, { cap: "#ff8fb8" }) +
      mushroom(250, 600, 30, 30, { cap: "#c3a6ff" }),
    3.4,
  ),
);

// Dương xỉ hai góc dưới.
function fern(x: number, y: number, len: number, angle: number): string {
  let d = `M${x} ${y}`;
  let leaves = "";
  const ex = x + Math.cos(angle) * len;
  const ey = y + Math.sin(angle) * len;
  d += `Q${r((x + ex) / 2 + 20)} ${r((y + ey) / 2 - 10)} ${r(ex)} ${r(ey)}`;
  for (let k = 1; k < 8; k++) {
    const t = k / 8;
    const px = x + (ex - x) * t;
    const py = y + (ey - y) * t;
    const l = 26 * (1 - t * 0.7);
    leaves += `M${r(px)} ${r(py)}l${r(Math.cos(angle - 1.2) * l)} ${r(Math.sin(angle - 1.2) * l)}M${r(px)} ${r(py)}l${r(Math.cos(angle + 1.2) * l)} ${r(Math.sin(angle + 1.2) * l)}`;
  }
  return `<path d="${d}${leaves}" fill="none" stroke="#2f6a3a" stroke-width="9" stroke-linecap="round"/><path d="${d}${leaves}" fill="none" stroke="#6fbf5a" stroke-width="5" stroke-linecap="round"/>`;
}
front.push(
  fern(10, 900, 130, -1.2) +
    fern(40, 900, 110, -0.7) +
    fern(1190, 900, 120, -2.1) +
    fern(1170, 900, 90, -2.6) +
    fern(560, 566, 40, -2) +
    fern(880, 562, 36, -1.1),
);

front.push(butterfly(300, 520, "#8ec5ff"));
front.push(butterfly(860, 470, "#ffd166"));
front.push(butterfly(660, 760, "#ff8fb8"));

// Đom đóm: quầng sáng + chấm vàng chanh, mỗi ô 1–2 con (dày hơn ở giữa tranh).
let flies = "";
let flyDots = "";
for (let row = 0; row < 9; row++) {
  for (let col = 0; col < 12; col++) {
    const count = row >= 2 && row <= 6 ? 2 : 1;
    for (let k = 0; k < count; k++) {
      if (rand() < 0.15) continue;
      const x = col * 100 + between(10, 90);
      const y = row * 100 + between(10, 90);
      flies += `<circle cx="${r(x)}" cy="${r(y)}" r="${r(between(12, 20))}"/>`;
      flyDots += `M${r(x)} ${r(y)}h0`;
    }
  }
}
front.push(
  `<g fill="url(#fly)">${flies}</g><path d="${flyDots}" stroke="#fbffb0" stroke-width="6" stroke-linecap="round"/>`,
);

const svg =
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 900" width="1200" height="900">` +
  `${defs}${back}<g filter="url(#chalk)">${front.join("")}</g></svg>`;

export default svg;
