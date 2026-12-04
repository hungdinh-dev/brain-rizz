/**
 * Tranh ghép "Phố đèn lồng" (CR-031, game Ghép Tranh): phố cổ ven sông đêm rằm — dãy nhà mái ngói
 * mỗi nhà một màu tường, đèn lồng nhiều màu, cầu đá, cây đa bên kia sông, thuyền và hoa đăng trôi.
 * Tác phẩm gốc của Brain Rizz, vẽ kiểu phấn màu trên bảng tối.
 *
 * Bố cục để cắt tới 12×9 mảnh (~100 px) mảnh nào cũng nhận ra chỗ: trên trái dây đèn + sao, trên
 * phải trăng tròn, giữa trái mặt nhà (vàng, xanh trời, hồng, bạc hà, cam), giữa phải cầu đá + cây,
 * dưới là sông (vệt đèn phản chiếu, hoa đăng, thuyền, lá sen).
 *
 * Chuỗi SVG tự chứa (không font, ảnh, script, biến CSS) để web vẽ ra bitmap qua Image + Blob.
 * Sinh bằng code thuần với LCG seed cố định nên luôn giống hệt nhau. Chất phấn là một filter:
 * nhiễu thưa làm nét run như tay vẽ, nhiễu hạt mịn làm lộ nền bảng.
 */

const W = 1200;
const H = 900;

/** LCG 32 bit seed cố định: tranh sinh ra luôn giống hệt nhau (không Math.random). */
function lcg(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

const rand = lcg(0x1a7e5);
const rr = (a: number, b: number) => a + (b - a) * rand();
const pick = <T>(list: readonly T[]): T => list[Math.floor(rand() * list.length)]!;
/** Số cho chuỗi gọn: toạ độ lớn làm tròn nguyên, số nhỏ giữ một chữ số thập phân. */
const f = (v: number) => `${Math.abs(v) >= 20 ? Math.round(v) : Math.round(v * 10) / 10}`;

const rect = (x: number, y: number, w: number, h: number) =>
  `M${f(x)} ${f(y)}h${f(w)}v${f(h)}h${f(-w)}z`;
const ell = (cx: number, cy: number, rx: number, ry = rx) =>
  `M${f(cx - rx)} ${f(cy)}a${f(rx)} ${f(ry)} 0 1 0 ${f(2 * rx)} 0a${f(rx)} ${f(ry)} 0 1 0 ${f(-2 * rx)} 0z`;
/** Ngôi sao lấp lánh bốn cánh. */
const sparkle = (x: number, y: number, r: number) =>
  `M${f(x)} ${f(y - r)}Q${f(x)} ${f(y)} ${f(x + r)} ${f(y)}Q${f(x)} ${f(y)} ${f(x)} ${f(y + r)}Q${f(x)} ${f(y)} ${f(x - r)} ${f(y)}Q${f(x)} ${f(y)} ${f(x)} ${f(y - r)}z`;
/** Chấm tròn = nét dài 0 với đầu tròn (độ to = stroke-width), gọn hơn ellipse. */
const dot = (x: number, y: number) => `M${f(x)} ${f(y)}h0`;
const path = (d: string, attrs: string) => `<path d="${d}" ${attrs}/>`;
const op = (o?: number) => (o === undefined ? "" : ` opacity="${`${o}`.replace(/^0./, ".")}"`);
const fill = (c: string, o?: number) => `fill="${c}"${op(o)}`;
/** Nét phấn: nhóm gốc đã đặt fill=none + đầu/góc nét tròn nên chỉ cần màu, độ dày. */
const line = (c: string, w: number, o?: number) => `stroke="${c}" stroke-width="${w}"${op(o)}`;
const use = (id: string, x: number, y: number, s: number, color: string) =>
  `<use href="#${id}" transform="matrix(${f(s)} 0 0 ${f(s)} ${f(x)} ${f(y)})" fill="${color}"/>`;

/** Mặt phố (chân tường các nhà). */
const G = 624;
/** Tâm trăng: vệt trăng dưới sông đi qua lòng vòm cầu. */
const MOON_X = 1056;
const MOON_Y = 128;
const WOOD = "#5b2f1c";
const LAMPS = [
  "#e85d75",
  "#f2a541",
  "#ffd166",
  "#7fd1ae",
  "#4d9de0",
  "#b07cd8",
  "#ff7f50",
  "#ff9ec4",
] as const;

const DEFS = `<defs>
<filter id="ch" x="-20" y="-20" width="${W + 40}" height="${H + 40}" filterUnits="userSpaceOnUse" color-interpolation-filters="sRGB">
<feTurbulence type="fractalNoise" baseFrequency="0.04" numOctaves="2" seed="7" result="w"/>
<feDisplacementMap in="SourceGraphic" in2="w" scale="6" xChannelSelector="R" yChannelSelector="G" result="d"/>
<feTurbulence type="fractalNoise" baseFrequency="0.8" numOctaves="1" seed="3" result="g"/>
<feColorMatrix in="g" values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 -3 2.6" result="m"/>
<feComposite in="d" in2="m" operator="in"/>
</filter>
<pattern id="cap" width="10" height="7" patternUnits="userSpaceOnUse"><path d="M0 0a5 6 0 0 0 10 0z" fill="#8c3a2c"/></pattern>
<pattern id="lv" width="6" height="5" patternUnits="userSpaceOnUse"><path d="M0 4h6" stroke="#1f1b3a" stroke-opacity=".35" stroke-width="1.5"/></pattern>
<pattern id="bal" width="9" height="30" patternUnits="userSpaceOnUse"><path d="M4.5 0v30" stroke="${WOOD}" stroke-width="3"/></pattern>
<linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
<stop offset="0" stop-color="#15123a"/><stop offset=".45" stop-color="#2b2464"/><stop offset=".8" stop-color="#4f3579"/><stop offset="1" stop-color="#7c4b7f"/>
</linearGradient>
<linearGradient id="water" x1="0" y1="0" x2="0" y2="1">
<stop offset="0" stop-color="#2c3f7c"/><stop offset=".5" stop-color="#1f3168"/><stop offset="1" stop-color="#132353"/>
</linearGradient>
<linearGradient id="in" x1="0" y1="0" x2="0" y2="1">
<stop offset="0" stop-color="#ffe6a0"/><stop offset="1" stop-color="#f29343"/>
</linearGradient>
<radialGradient id="gw"><stop offset="0" stop-color="#ffe7a3" stop-opacity=".6"/><stop offset="1" stop-color="#ffe7a3" stop-opacity="0"/></radialGradient>
<radialGradient id="warm"><stop offset="0" stop-color="#ffb35c" stop-opacity=".35"/><stop offset="1" stop-color="#ffb35c" stop-opacity="0"/></radialGradient>
<radialGradient id="moon"><stop offset=".25" stop-color="#fff3c4" stop-opacity=".5"/><stop offset="1" stop-color="#fff3c4" stop-opacity="0"/></radialGradient>
<g id="L"><circle cy="15" r="30" fill="url(#gw)"/><path d="M0 0v4" stroke="#3b2a26" stroke-width="1.6"/><path d="M-5 2h10v4h-10z" fill="${WOOD}"/><ellipse cy="15.5" rx="11.5" ry="10"/><path d="M-5 6.5q-8 9 0 18M5 6.5q8 9 0 18M0 5.5v20" fill="none" stroke="#1f1b3a" stroke-opacity=".28" stroke-width="1.4"/><ellipse cx="-4.5" cy="11.5" rx="3" ry="4" fill="#fff" opacity=".45"/><path d="M-5 24.5h10v3.5h-10z" fill="${WOOD}"/><path d="M0 28v8" stroke="#ffd166" stroke-width="2" stroke-linecap="round"/></g>
<g id="T"><circle cy="19" r="30" fill="url(#gw)"/><path d="M0 0v4" stroke="#3b2a26" stroke-width="1.6"/><path d="M-6 2h12v4h-12z" fill="${WOOD}"/><path d="M-6 6q-5 13 0 26h12q5-13 0-26z"/><path d="M-8 12h16M-8 19h16M-8 26h16" stroke="#1f1b3a" stroke-opacity=".25" stroke-width="1.3"/><path d="M-3 9v19" stroke="#fff" stroke-opacity=".45" stroke-width="2.5" stroke-linecap="round"/><path d="M-6 32h12v4h-12z" fill="${WOOD}"/><path d="M0 36v9" stroke="#ffd166" stroke-width="2" stroke-linecap="round"/></g>
<g id="F"><ellipse cy="4" rx="36" ry="10" fill="url(#gw)"/><path d="M-24 0q24 13 48 0l-5 6q-19 8-38 0z" fill="#3f8f5e"/><path d="M-21 0q-9-12 1-21q6 9 5 21zM21 0q9-12-1-21q-6 9-5 21z"/><circle cy="-28" r="18" fill="url(#gw)"/><path d="M-2.5-22h5v8h-5z" fill="#fff8ef"/><path d="M0-40q7 8 0 16q-7-8 0-16z" fill="#fff6c8"/><path d="M0-33q2.5 3 0 7q-2.5-4 0-7z" fill="#f2a541"/><path d="M-13 1q-6-15 5-25q8 10 5 25zM13 1q6-15-5-25q-8 10-5 25z" stroke="#1f1b3a" stroke-opacity=".3" stroke-width="1.4"/><path d="M-6 2q-2-17 6-24q8 7 6 24z" stroke="#1f1b3a" stroke-opacity=".3" stroke-width="1.4"/><path d="M-13 2q13 6 26 0" fill="none" stroke="#fff" stroke-opacity=".5" stroke-width="1.6"/></g>
</defs>`;

// ---------- Trời đêm ----------

function sky(): string {
  const o: string[] = [path(rect(-20, -20, W + 40, 560), 'fill="url(#sky)"')];
  o.push(path(ell(430, 560, 680, 380), 'fill="url(#warm)"'));
  o.push(path(ell(MOON_X, MOON_Y, 220), 'fill="url(#moon)"'));

  // Sao: dày ở trên, thưa dần xuống; chừa quanh trăng. Sao nhỏ là chấm nét tròn (gọn chuỗi).
  const dots: Record<string, string> = {};
  let sparkles = "";
  for (let i = 0; i < 160; i++) {
    const x = rr(-10, W + 10);
    const y = 340 * rand() ** 1.25;
    const big = rand() < 0.16;
    const size = pick([3, 4, 5, 4]);
    const c = pick(["#fff6d8", "#cfe3ff", "#ffd6e6", "#fff6d8"]);
    if (Math.hypot(x - MOON_X, y - MOON_Y) < 95) continue;
    if (big) sparkles += sparkle(x, y, rr(5, 9));
    else dots[`${c} ${size}`] = `${dots[`${c} ${size}`] ?? ""}M${f(x)} ${f(y)}h0`;
  }
  for (const [k, d] of Object.entries(dots)) {
    const [c, size] = k.split(" ");
    o.push(path(d, line(c!, Number(size))));
  }
  o.push(path(sparkles, fill("#fff6d8")));

  // Mây phấn mỏng
  const wisps: readonly [number, number, number, number][] = [
    [110, 420, 96, 16],
    [170, 330, 122, 10],
    [540, 800, 214, 14],
    [620, 740, 236, 8],
    [905, 1130, 196, 12],
    [960, 1190, 300, 14],
    [300, 470, 300, 10],
  ];
  let d = "";
  for (const [x0, x1, y, w] of wisps) {
    d += `M${x0} ${y}q${f((x1 - x0) / 2)} ${f(-w * 0.6)} ${x1 - x0} 0`;
  }
  o.push(path(d, line("#c3b3ea", 13, 0.32)));
  o.push(path(d, line("#efe6ff", 3, 0.35)));

  // Trăng rằm: vết lõm, viền sáng, bóng nghiêng
  const mx = MOON_X;
  const my = MOON_Y;
  o.push(path(ell(mx, my, 58), fill("#fff0b5")));
  o.push(
    path(`M${mx + 30} ${my - 48}a58 58 0 0 1-15 104a50 58 0 0 0 15-104z`, fill("#e9cf80", 0.55)),
  );
  o.push(
    path(
      ell(mx - 20, my - 18, 12, 9) +
        ell(mx + 12, my + 20, 15, 10) +
        ell(mx - 25, my + 28, 7) +
        ell(mx + 20, my - 26, 6),
      fill("#ecd58c"),
    ),
  );
  o.push(path(`M${mx - 42} ${my - 30}q14-24 44-28`, line("#fffbe6", 4, 0.8)));

  // Sao băng vắt qua khoảng trời giữa
  o.push(path("M772 128L900 190", line("#cfe3ff", 5, 0.3)));
  o.push(path("M820 151L900 190", line("#fff6d8", 2.5, 0.8)));
  o.push(path(sparkle(902, 191, 9), fill("#fff6d8")));

  // Đèn trời bay xa
  for (const [x, y, s] of [
    [650, 92, 1],
    [726, 150, 0.8],
    [792, 62, 0.7],
    [470, 170, 0.6],
    [884, 236, 0.75],
  ] as const) {
    o.push(path(ell(x, y, 22 * s), 'fill="url(#gw)"'));
    o.push(
      path(
        `M${f(x - 7 * s)} ${f(y - 9 * s)}h${f(14 * s)}l${f(3 * s)} ${f(18 * s)}h${f(-20 * s)}z`,
        fill("#ffb347"),
      ),
    );
    o.push(path(ell(x, y + 8 * s, 4 * s, 2.5 * s), fill("#fff3b0")));
  }
  return o.join("");
}

// ---------- Bờ bên kia sông + cây đa ----------

function farBank(): string {
  const o: string[] = [];
  // dải nước xa (phía sau cầu)
  o.push(path(rect(850, 470, 380, 260), 'fill="url(#water)"'));
  let roofs = "";
  let roofs2 = "";
  let wins = "";
  let x = 868;
  let k = 0;
  while (x < 1110) {
    const w = rr(34, 52);
    const h = rr(38, 96);
    const y = 476 - h;
    const d = `M${f(x)} 478V${f(y + 10)}l${f(w / 2)} -14l${f(w / 2)} 14V478z`;
    if (k++ % 2) roofs += d;
    else roofs2 += d;
    for (let j = 0; j < 3; j++) {
      if (rand() < 0.55) wins += rect(x + rr(5, w - 12), y + rr(16, h - 14), 6, 8);
    }
    x += w - 4;
  }
  o.push(path(roofs, fill("#45376f")));
  o.push(path(roofs2, fill("#3a2e63")));
  o.push(path(wins, fill("#ffcf6b")));
  // phản chiếu ánh cửa sổ xa trên dải nước
  let refl = "";
  for (let i = 0; i < 40; i++) {
    const rx = rr(870, 1100);
    const ry = rr(486, 540);
    refl += `M${f(rx)} ${f(ry)}h${f(rr(6, 16))}`;
  }
  o.push(path(refl, line("#ffcf6b", 2.5, 0.5)));

  // Cây đa: thân, tán nhiều lớp, đèn nhỏ chăng trong tán
  o.push(path("M1150 478c4-40-6-70 2-104l22 2c-6 36 4 64 8 102z", fill("#4a3326")));
  o.push(path("M1158 400q-30-20-46-46M1170 392q20-26 38-34", line("#4a3326", 7)));
  let dark = "";
  let mid = "";
  let light = "";
  for (let i = 0; i < 16; i++) {
    const cx = rr(1080, 1225);
    const cy = rr(240, 400);
    const r = rr(30, 52);
    if (i < 6) dark += ell(cx, cy, r);
    else if (i < 12) mid += ell(cx, cy - 6, r * 0.8);
    else light += ell(cx - 6, cy - 14, r * 0.55);
  }
  o.push(path(dark, fill("#244a43")));
  o.push(path(mid, fill("#2f6352")));
  o.push(path(light, fill("#3f7c62")));
  let leaf = "";
  for (let i = 0; i < 46; i++) {
    const lx = rr(1080, 1220);
    const ly = rr(220, 420);
    leaf += `M${f(lx)} ${f(ly)}q6-6 12 0q-6 6-12 0z`;
  }
  o.push(path(leaf, fill("#5d9c74", 0.8)));
  let bulbs = "";
  for (let i = 0; i < 30; i++) bulbs += dot(rr(1084, 1215), rr(250, 420));
  o.push(path(bulbs, line("#ffe58a", 6)));
  o.push(use("L", 1112, 360, 0.8, "#e85d75"));
  o.push(use("L", 1196, 318, 0.75, "#ffd166"));
  return o.join("");
}

// ---------- Sông ----------

function river(): string {
  const o: string[] = [path(rect(-20, 690, W + 40, 230), 'fill="url(#water)"')];
  // Vệt sáng phản chiếu dưới từng nhà (đèn, cửa hàng) và dưới trăng
  const streaks: readonly [number, string, number][] = [
    [40, "#ffd166", 1],
    [90, "#ffcf6e", 1.3],
    [150, "#e85d75", 1],
    [215, "#4d9de0", 0.9],
    [266, "#ffcf6e", 1.2],
    [320, "#7fd1ae", 0.9],
    [392, "#ff9ec4", 1],
    [460, "#ffcf6e", 1.3],
    [530, "#f2a541", 1],
    [600, "#b07cd8", 0.9],
    [650, "#ffcf6e", 1.2],
    [712, "#e85d75", 1],
    [770, "#ffd166", 1],
    [812, "#ffcf6e", 1.1],
    [860, "#7fd1ae", 0.9],
    [MOON_X, "#fff0b5", 1.8],
  ];
  for (const [x, c, s] of streaks) {
    let d = "";
    // vệt trăng bắt đầu cao hơn: lộ ra trong lòng vòm cầu
    for (let y = c === "#fff0b5" ? 590 : 704; y < 905; y += rr(7, 12)) {
      const len = rr(8, 26) * s * (1.2 - Math.max(0, y - 700) / 400);
      d += `M${f(x + rr(-10, 10) * s - len / 2)} ${f(y)}h${f(len)}`;
    }
    o.push(path(d, line(c, 3, 0.62)));
  }
  // Gợn nước khắp mặt sông
  let rip = "";
  let rip2 = "";
  for (let i = 0; i < 190; i++) {
    // 20 gợn đầu nằm trong lòng vòm cầu, còn lại rải khắp sông
    const x = i < 20 ? rr(990, 1150) : rr(-10, W);
    const y = i < 20 ? rr(600, 700) : rr(700, 900);
    const l = rr(14, 40);
    const d = `M${f(x)} ${f(y)}q${f(l / 2)} -4 ${f(l)} 0`;
    if (i % 3) rip += d;
    else rip2 += d;
  }
  o.push(path(rip, line("#8fb0ff", 2, 0.4)));
  o.push(path(rip2, line("#d7e3ff", 1.6, 0.35)));
  return o.join("");
}

// ---------- Dãy nhà phố cổ ----------

interface House {
  x: number;
  w: number;
  roof: number;
  awn: number;
  wall: string;
  trim: string;
  goods: readonly string[];
  lamps: readonly string[];
  icon: number;
  lanternShop?: boolean;
}

const HOUSES: readonly House[] = [
  {
    x: -16,
    w: 196,
    roof: 236,
    awn: 450,
    wall: "#f2c14e",
    trim: "#2f7d6d",
    goods: ["#c0623d", "#3f6fb0", "#e8e0d0", "#2f7d6d"],
    lamps: ["#e85d75", "#ffd166"],
    icon: 0,
  },
  {
    x: 180,
    w: 172,
    roof: 326,
    awn: 462,
    wall: "#8ec5d6",
    trim: "#2f5d8a",
    goods: ["#6b3b1e", "#f2e3c0", "#7fd1ae", "#c0623d"],
    lamps: ["#4d9de0", "#ff9ec4"],
    icon: 1,
  },
  {
    x: 352,
    w: 214,
    roof: 214,
    awn: 444,
    wall: "#f4a38f",
    trim: "#3c8c5a",
    goods: ["#e85d75", "#ffd166", "#4d9de0", "#7768ae", "#3bb273"],
    lamps: ["#ff9ec4", "#f2a541"],
    icon: 2,
  },
  {
    x: 566,
    w: 170,
    roof: 268,
    awn: 456,
    wall: "#a7d8b8",
    trim: "#a0522d",
    goods: [],
    lamps: ["#b07cd8", "#e85d75"],
    icon: 3,
    lanternShop: true,
  },
  {
    x: 736,
    w: 152,
    roof: 300,
    awn: 466,
    wall: "#f7c873",
    trim: "#6a4c93",
    goods: ["#3bb273", "#f2a541", "#e85d75", "#ffd166"],
    lamps: ["#7fd1ae", "#ff7f50"],
    icon: 4,
  },
];

/** Mái ngói: hình thang (đỉnh x0..x1 ở y0, chân tràn ra `over` ở y1), hàng ngói dọc, mép ngói tròn. */
function tiles(x0: number, x1: number, y0: number, y1: number, over: number): string {
  const bl = x0 - over;
  const br = x1 + over;
  const n = Math.round((br - bl) / 12);
  let rows = "";
  for (let i = 1; i < n; i++) {
    const t = i / n;
    rows += `M${f(x0 + (x1 - x0) * t)} ${f(y0 + 2)}L${f(bl + (br - bl) * t)} ${f(y1)}`;
  }
  return (
    path(`M${f(bl)} ${f(y1)}L${f(x0)} ${f(y0)}H${f(x1)}L${f(br)} ${f(y1)}z`, fill("#a9503c")) +
    path(rows, line("#7a2f24", 2.2)) +
    // mép ngói tròn: dải tô mẫu `cap`, dời gốc toạ độ để hàng bán nguyệt bám đúng chân mái
    `<path d="${rect(0, 0, br - bl, 7)}" transform="translate(${f(bl)} ${f(y1 - 2)})" fill="url(#cap)"/>` +
    path(`M${f(x0)} ${f(y0 + 3)}H${f(x1)}`, line("#d98a6c", 2.5, 0.7))
  );
}

/** Biểu tượng trên biển hiệu (không chữ): ấm trà, cá, quạt, đèn lồng, bát. */
function icon(kind: number, x: number, y: number): string {
  const a = line("#ffd166", 2.2);
  switch (kind) {
    case 0:
      return path(
        `${ell(x, y + 1, 7, 5)}M${x + 7} ${y}l6-4M${x - 7} ${y - 1}q-6 0-4 5M${x - 3} ${y - 5}h6`,
        a,
      );
    case 1:
      return path(`${ell(x - 2, y, 7, 4)}M${x + 5} ${y}l6-4v8z`, a);
    case 2:
      return path(`M${x - 9} ${y + 4}a9 9 0 0 1 18 0zM${x} ${y + 4}l-5-8M${x} ${y + 4}l5-8`, a);
    case 3:
      return path(`${ell(x, y + 1, 6, 5)}M${x} ${y - 7}v3M${x} ${y + 6}v4`, a);
    default:
      return path(
        `M${x - 8} ${y - 1}a8 7 0 0 0 16 0zM${x - 4} ${y - 4}l9-6M${x - 1} ${y - 4}l9-6`,
        a,
      );
  }
}

function house(h: House): string {
  const o: string[] = [];
  const top = h.roof + 40;
  const right = h.x + h.w;
  o.push(path(rect(h.x, top, h.w, G - top), fill(h.wall)));

  // Vết ố + nét phấn trên tường (mảnh nào của tường cũng có nét riêng)
  let stains = "";
  let hatch = "";
  for (let i = 0; i < 5; i++) {
    stains += ell(rr(h.x + 14, right - 14), rr(top + 14, G - 24), rr(10, 26), rr(6, 15));
  }
  for (let i = 0; i < 18; i++) {
    const x = rr(h.x + 6, right - 14);
    const y = rr(top + 6, G - 10);
    hatch += `M${f(x)} ${f(y)}l${f(rr(6, 13))} ${f(-rr(3, 8))}`;
  }
  o.push(path(stains, fill("#3b1d10", 0.08)));
  o.push(path(hatch, line("#fff", 2, 0.25)));
  o.push(path(rect(h.x, G - 16, h.w, 16), fill("#3b1d10", 0.13)));

  // Tầng trên: cửa sổ sáng đèn, cánh chớp hai bên
  const n = Math.max(1, Math.floor(h.w / 68));
  const winH = Math.min(50, h.awn - top - 44);
  let shutters = "";
  let wins = "";
  let frames = "";
  for (let i = 0; i < n; i++) {
    const cx = h.x + (h.w * (i + 0.5)) / n;
    const wx = cx - 17;
    const wy = top + 14;
    shutters += rect(wx - 14, wy, 13, winH) + rect(wx + 35, wy, 13, winH);
    wins += rect(wx, wy, 34, winH);
    frames += `${rect(wx, wy, 34, winH)}M${f(cx)} ${f(wy)}v${f(winH)}M${f(wx)} ${f(wy + winH / 2)}h34`;
  }
  o.push(path(shutters, fill(h.trim)));
  o.push(path(shutters, 'fill="url(#lv)"'));
  o.push(path(wins, 'fill="url(#in)"'));
  o.push(path(frames, line(WOOD, 3)));

  // Ban công gỗ: song chắn là dải tô mẫu `bal`
  o.push(path(rect(h.x + 5, h.awn - 21, h.w - 10, 18), 'fill="url(#bal)"'));
  o.push(
    path(rect(h.x + 3, h.awn - 26, h.w - 6, 6) + rect(h.x + 3, h.awn - 4, h.w - 6, 4), fill(WOOD)),
  );

  // Mái chính + bờ nóc cong hai đầu
  o.push(tiles(h.x + 8, right - 8, h.roof + 2, top + 2, 12));
  o.push(path(rect(h.x + 2, h.roof - 6, h.w - 4, 10), fill("#e3d6bf")));
  o.push(
    path(
      `M${f(h.x + 4)} ${h.roof - 1}q-10 0-15-13M${f(right - 4)} ${h.roof - 1}q10 0 15-13`,
      line("#e3d6bf", 6),
    ),
  );

  // Tầng trệt: cửa gỗ gấp hai bên, gian hàng sáng đèn, quầy
  const fy = h.awn + 34;
  const ox = h.x + h.w * 0.17;
  const ow = h.w * 0.66;
  const oy = fy + 30;
  const pw = h.w * 0.1;
  let planks = "";
  for (const px of [h.x + h.w * 0.06, right - h.w * 0.06 - pw]) {
    o.push(path(rect(px, fy + 16, pw, G - fy - 16), fill("#7a4422")));
    for (let k = 1; k < 3; k++) planks += `M${f(px + (pw * k) / 3)} ${fy + 18}V${G - 2}`;
  }
  o.push(path(planks, line("#4a2412", 1.6, 0.7)));
  o.push(path(rect(ox, oy, ow, G - oy), 'fill="url(#in)"'));

  if (h.lanternShop) {
    // Gian bán đèn lồng: ba hàng đèn đủ màu
    for (let r = 0; r < 3; r++) {
      for (let x = ox + 12 + (r % 2) * 9; x < ox + ow - 8; x += 19) {
        o.push(use(r === 1 ? "T" : "L", x, oy + 4 + r * 34, 0.55, pick(LAMPS)));
      }
    }
  } else {
    let shelves = "";
    const items: Record<string, string> = {};
    for (const sy of [oy + 30, oy + 62]) {
      shelves += `M${f(ox)} ${sy}h${f(ow)}`;
      for (let x = ox + 4; x < ox + ow - 8; x += rr(8, 12)) {
        const c = pick(h.goods);
        const round = rand() < 0.45;
        const ih = rr(9, 17);
        items[c] = (items[c] ?? "") + (round ? ell(x + 4, sy - 6, 5, 6) : rect(x, sy - ih, 7, ih));
      }
    }
    for (const [c, d] of Object.entries(items)) o.push(path(d, fill(c)));
    o.push(path(shelves, line("#7a4422", 4)));
  }
  o.push(path(rect(ox - 2, G - 28, ow + 4, 28), fill("#8a5a2b")));
  o.push(path(`M${f(ox - 2)} ${G - 27}h${f(ow + 4)}`, line("#c08a4b", 3)));
  o.push(path(`M${f(ox + 8)} ${G - 16}h${f(ow * 0.4)}`, line("#5b2f1c", 2, 0.5)));

  // Mái hiên + biển hiệu + đèn lồng treo hiên
  o.push(tiles(h.x + 2, right - 2, h.awn, h.awn + 32, 10));
  const sx = h.x + h.w / 2;
  o.push(path(rect(sx - 24, fy + 2, 48, 23), `fill="${WOOD}" stroke="#ffd166" stroke-width="2"`));
  o.push(icon(h.icon, sx, fy + 13));
  o.push(use("L", h.x + h.w * 0.13, fy - 2, 1.35, h.lamps[0]!));
  o.push(use("T", right - h.w * 0.13, fy - 2, 1.2, h.lamps[1]!));
  return o.join("");
}

/** Hoa giấy tím hồng rủ từ mái nhà hồng xuống ban công. */
function bougainvillea(): string {
  let leaves = "";
  let pink = "";
  let deep = "";
  for (let i = 0; i < 70; i++) {
    const t = rand();
    const x = 560 - t * 60 + rr(-22, 22);
    const y = 250 + t * 190 + rr(-14, 14);
    if (i % 3 === 0) leaves += `M${f(x)} ${f(y)}q7-7 14 0q-7 7-14 0z`;
    else if (i % 3 === 1) pink += dot(x, y);
    else deep += dot(x, y);
  }
  return (
    path(leaves, fill("#3c8c5a")) + path(pink, line("#ff6fae", 11)) + path(deep, line("#c7307a", 9))
  );
}

/** Dây đèn chăng ngang trời: đường cong võng + đèn đều nhau. */
function lanternString(x0: number, y0: number, x1: number, y1: number, s: number): string {
  const cx = (x0 + x1) / 2;
  const cy = (y0 + y1) / 2 + 2 * s;
  const o = [path(`M${x0} ${y0}Q${f(cx)} ${f(cy)} ${x1} ${y1}`, line("#3b2a26", 2))];
  const n = Math.max(2, Math.round((x1 - x0) / 46));
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n;
    const u = 1 - t;
    const x = u * u * x0 + 2 * t * u * cx + t * t * x1;
    const y = u * u * y0 + 2 * t * u * cy + t * t * y1;
    o.push(use(i % 3 === 2 ? "T" : "L", x, y - 1, rr(0.8, 1), pick(LAMPS)));
  }
  return o.join("");
}

// ---------- Phố, bờ kè, cầu đá ----------

function street(): string {
  const o: string[] = [];
  o.push(path(rect(-20, G, 900, 28), fill("#9a7c86")));
  let bricks = `M-20 ${G + 14}H880`;
  for (let x = -10; x < 880; x += 26) bricks += `M${x} ${G}v14M${x + 13} ${G + 14}v14`;
  o.push(path(bricks, line("#6e5560", 1.6, 0.8)));
  o.push(path(`M-20 ${G + 1}H880`, line("#ffcf8a", 2.5, 0.5)));
  // bờ kè đá
  o.push(path(rect(-20, G + 28, 900, 52), fill("#5a5578")));
  let blocks = `M-20 ${G + 45}H880M-20 ${G + 62}H880`;
  for (let r = 0; r < 3; r++) {
    for (let x = -20 + r * 22; x < 880; x += 48) blocks += `M${x} ${G + 28 + r * 17}v17`;
  }
  o.push(path(blocks, line("#3f3b5c", 2)));
  let moss = "";
  for (let i = 0; i < 16; i++) moss += ell(rr(0, 860), G + rr(30, 76), rr(8, 18), rr(3, 6));
  o.push(path(moss, fill("#4f8a5f", 0.6)));
  // bậc xuống bến nước
  let steps = "";
  for (let k = 0; k < 4; k++) steps += rect(700 + k * 10, G + 28 + k * 13, 80 - k * 10, 13);
  o.push(path(steps, `fill="#8f8aa8" stroke="#3f3b5c" stroke-width="2"`));
  o.push(path(`M-20 ${G + 79}H880`, line("#1a2550", 4, 0.6)));

  // Chậu cây trước cửa
  let pots = "";
  let green = "";
  let flowers = "";
  for (const [x, c] of [
    [16, "#ff6fae"],
    [352, "#ffd166"],
    [548, "#e85d75"],
    [742, "#ffffff"],
  ] as const) {
    pots += `M${x - 11} ${G - 18}h22l-4 18h-14z`;
    for (let k = 0; k < 6; k++) green += ell(x + rr(-12, 12), G - rr(22, 40), rr(5, 8));
    for (let k = 0; k < 4; k++) {
      flowers += path(dot(x + rr(-10, 10), G - rr(26, 42)), line(c, 6.5));
    }
  }
  o.push(path(pots, fill("#c0623d")));
  o.push(path(green, fill("#3f8f5e")));
  o.push(flowers);

  // Mèo vàng ngồi trên bờ kè, ngắm sông
  o.push(
    path(
      "M300 652c-12 0-16-20-10-34c4-9 2-18 6-22l4 8h10l4-8c5 4 3 14 6 22c6 14 2 34-10 34z",
      fill("#f2a541"),
    ),
  );
  o.push(path("M318 650c14 2 22-8 18-18", line("#f2a541", 6)));
  o.push(path("M296 607q4-4 8 0M310 607q4-4 8 0M303 614q2 3 4 0q2 3 4 0", line("#6b3510", 2.2)));
  o.push(path("M294 600l2-8 5 6zM320 600l-2-8-5 6z", fill("#ff9ec4")));
  return o.join("");
}

function bridge(): string {
  const o: string[] = [];
  const body = "M858 644Q1050 470 1220 545V706H1176A95 118 0 0 0 986 706H858z";
  o.push(path(body, fill("#9d8fa6")));
  // các lớp đá: hàng ngang + đá vòm xoè quanh lỗ vòm
  let courses = "";
  for (let y = 560; y < 706; y += 18) courses += `M860 ${y}H1220`;
  o.push(`<g clip-path="url(#bc)">${path(courses, line("#6e5f78", 2, 0.7))}</g>`);
  let vous = "";
  for (let i = 0; i <= 12; i++) {
    const a = Math.PI * (i / 12);
    const c = Math.cos(a);
    const s = Math.sin(a);
    vous += `M${f(1081 + 95 * c)} ${f(706 - 118 * s)}L${f(1081 + 120 * c)} ${f(706 - 143 * s)}`;
  }
  o.push(path(vous, line("#6e5f78", 2.4)));
  o.push(path("M1176 706A95 118 0 0 0 986 706", line("#5e5272", 10)));
  // gờ mặt cầu, lan can, cột có đèn
  o.push(path("M858 644Q1050 470 1220 545", line("#7f7090", 12)));
  o.push(path("M858 616Q1050 442 1220 517", line("#6e5f78", 5)));
  let posts = "";
  for (let i = 0; i <= 10; i++) {
    const t = i / 10;
    const u = 1 - t;
    const x = u * u * 858 + 2 * t * u * 1050 + t * t * 1220;
    const y = u * u * 644 + 2 * t * u * 470 + t * t * 545;
    posts += `M${f(x)} ${f(y - 4)}v-30`;
    if (i === 2 || i === 5 || i === 8) {
      o.push(use("L", x, y - 33, 0.8, i === 5 ? "#e85d75" : "#ffd166"));
    }
  }
  o.push(path(posts, line("#6e5f78", 6)));
  let ivy = "";
  for (let i = 0; i < 18; i++) ivy += ell(rr(870, 990), rr(640, 704), rr(4, 9));
  o.push(path(ivy, fill("#4f8a5f", 0.85)));
  // bóng cầu dưới nước
  o.push(
    path("M858 712H986A95 118 0 0 0 1176 712H1220V800Q1060 860 858 776z", fill("#9d8fa6", 0.22)),
  );
  return o.join("");
}

// ---------- Thuyền, hoa đăng, lá sen ----------

function boat(): string {
  const o: string[] = [];
  // bóng thuyền
  o.push(path("M470 846Q600 880 790 846Q700 900 600 900Q520 896 470 846z", fill("#0d1838", 0.55)));
  o.push(path("M590 852h20M594 866h14M598 880h8", line("#ffd166", 3, 0.4)));
  // thân thuyền + sọc mạn + mắt thuyền
  o.push(
    path(
      "M462 772Q520 812 600 816Q700 818 798 780L788 808Q700 846 600 846Q512 844 462 772z",
      fill("#6b3b1e"),
    ),
  );
  o.push(path("M462 772Q520 812 600 816Q700 818 798 780", line("#e85d75", 5)));
  o.push(path("M474 790Q530 824 600 827Q700 829 792 795", line("#4d9de0", 3.5)));
  o.push(path("M540 836Q620 842 700 834", line("#3b1d10", 2, 0.6)));
  o.push(path(ell(502, 804, 10, 6), fill("#fff8ef")));
  o.push(path(ell(504, 804, 4), fill("#1f1b3a")));
  o.push(path("M490 796q12-8 24-2", line("#e85d75", 3)));
  // mui thuyền tre đan
  o.push(path("M556 816Q556 750 624 748Q692 750 692 816z", fill("#c9a15a")));
  let weave = "";
  for (let x = 566; x < 690; x += 11) weave += `M${x} 814Q${x - 2} 770 ${x + 8} 754`;
  o.push(path(weave, line("#8a6a3a", 2)));
  o.push(path(ell(566, 792, 9, 20), fill("#2a180f")));
  // cột đèn mũi thuyền
  o.push(path("M486 790L478 716", line(WOOD, 4)));
  o.push(use("L", 478, 716, 1.2, "#e85d75"));
  // người chèo đội nón lá
  o.push(path("M734 782l4-40h18l4 40z", fill("#4d9de0")));
  o.push(path("M736 782l-2 22h10l2-22M750 782l2 22h10l-2-22", fill("#2a2540")));
  o.push(path(ell(747, 732, 8), fill("#f1c27d")));
  o.push(path("M716 730L747 706L778 730Q747 738 716 730z", fill("#f3e2b0")));
  o.push(path("M730 724l17-14M747 732v-22M764 724l-17-14", line("#c9a15a", 1.6)));
  o.push(path("M740 752l26 8M756 748l16 14", line("#f1c27d", 5)));
  o.push(path("M772 744L826 862", line("#8a5a2b", 5)));
  o.push(path(ell(828, 866, 6, 12), fill("#8a5a2b")));
  o.push(path(`${ell(828, 872, 22, 6)}${ell(828, 872, 36, 10)}`, line("#cfe0ff", 2, 0.45)));
  return o.join("");
}

/** Lá sen tròn có khía, gân toả từ cuống. */
function lotusPads(list: readonly [number, number, number, string][]): string {
  let veins = "";
  const o: string[] = [];
  for (const [x, y, r, c] of list) {
    const a = rr(0, Math.PI * 2);
    const ax = x + r * Math.cos(a);
    const ay = y + r * 0.45 * Math.sin(a);
    const bx = x + r * Math.cos(a + 0.35);
    const by = y + r * 0.45 * Math.sin(a + 0.35);
    o.push(
      path(
        `M${f(x)} ${f(y)}L${f(ax)} ${f(ay)}A${f(r)} ${f(r * 0.45)} 0 1 0 ${f(bx)} ${f(by)}z`,
        fill(c),
      ),
    );
    for (let k = 1; k < 8; k++) {
      const b = a + 0.35 + (k * (Math.PI * 2 - 0.35)) / 8;
      veins += `M${f(x)} ${f(y)}L${f(x + r * 0.9 * Math.cos(b))} ${f(y + r * 0.4 * Math.sin(b))}`;
    }
  }
  o.push(path(veins, line("#a6dfaa", 1.8, 0.55)));
  return o.join("");
}

function lotusFlower(x: number, y: number): string {
  return (
    path(`M${x} ${y + 30}q-6-20 0-30`, line("#3f8f5e", 4)) +
    path(
      `M${x} ${y}q-18-6-16-24q10 4 16 24zM${x} ${y}q18-6 16-24q-10 4-16 24zM${x} ${y}q-8-18 0-32q8 14 0 32z`,
      `fill="#ff9ec4" stroke="#c7307a" stroke-width="1.6"`,
    )
  );
}

function floating(list: readonly [number, number, number, string][]): string {
  return list.map(([x, y, s, c]) => use("F", x, y, s, c)).join("");
}

const LOTUS_LANTERNS_BACK: readonly [number, number, number, string][] = [
  [930, 512, 0.35, "#ff9ec4"],
  [1010, 524, 0.3, "#ffd166"],
  [1150, 508, 0.35, "#ff9ec4"],
  [200, 732, 0.7, "#ffd166"],
  [560, 724, 0.62, "#ff9ec4"],
  [1000, 728, 0.7, "#ff9ec4"],
  [64, 760, 0.85, "#ff9ec4"],
  [420, 764, 0.8, "#fff6e6"],
  [884, 744, 0.8, "#e85d75"],
  [1130, 762, 0.9, "#ffd166"],
];
const LOTUS_LANTERNS_FRONT: readonly [number, number, number, string][] = [
  [262, 820, 1.1, "#e85d75"],
  [950, 850, 1.25, "#fff6e6"],
  [390, 880, 1.3, "#ffd166"],
  [700, 884, 1.1, "#ff9ec4"],
];

function picture(): string {
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">`,
    DEFS,
    `<clipPath id="bc"><path d="M858 644Q1050 470 1220 545V706H1176A95 118 0 0 0 986 706H858z"/></clipPath>`,
    `<rect width="${W}" height="${H}" fill="#1b1838"/>`,
    '<g filter="url(#ch)" fill="none" stroke-linecap="round" stroke-linejoin="round">',
    sky(),
    farBank(),
    river(),
    ...HOUSES.map(house),
    bougainvillea(),
    path(
      HOUSES.slice(1)
        .map((h, i) => `M${h.x} ${Math.max(h.roof, HOUSES[i]!.roof) + 40}V${G}`)
        .join(""),
      line("#4a2a1a", 5),
    ),
    lanternString(-20, 40, 520, 22, 55),
    lanternString(600, -14, 1215, 14, 42),
    lanternString(-20, 128, 178, 236, 22),
    lanternString(178, 236, 562, 214, 46),
    lanternString(562, 214, 886, 298, 40),
    street(),
    bridge(),
    floating(LOTUS_LANTERNS_BACK),
    boat(),
    floating(LOTUS_LANTERNS_FRONT),
    lotusPads([
      [60, 870, 62, "#3f8f5e"],
      [150, 906, 52, "#2f7a4e"],
      [-10, 812, 40, "#5aa86f"],
      [1150, 880, 70, "#3f8f5e"],
      [1060, 916, 46, "#5aa86f"],
    ]),
    lotusFlower(118, 832),
    "</g></svg>",
  ].join("");
}

export default picture();
