/**
 * Tranh ghép "Chợ nổi" (CR-031, game Ghép Tranh): buổi sáng trên sông miền Tây — mặt trời mọc bên
 * trái, nhà sàn và dừa bên kia sông, ghe chở dưa hấu, bí, xoài, khóm, thanh long, chôm chôm; người
 * đội nón lá chèo ghe, cây bẹo treo hàng mẫu, vịt bơi, lục bình trôi. Tác phẩm gốc của Brain Rizz,
 * vẽ kiểu phấn màu trên giấy.
 *
 * Bố cục để cắt tới 12×9 mảnh (~100 px) mảnh nào cũng nhận ra chỗ: trên trái mặt trời + tia nắng,
 * trên giữa mây + chim, trên phải tàu dừa; giữa là nhà sàn (mỗi nhà một kiểu mái, màu tường) và
 * hàng ghe nhỏ; dưới trái ghe dưa hấu, dưới phải ghe trái cây, dưới giữa xuồng bông + lục bình.
 *
 * Chuỗi SVG tự chứa (không font, ảnh, script, biến CSS) để web vẽ ra bitmap qua Image + Blob.
 * Sinh bằng code thuần với LCG seed cố định nên luôn giống hệt nhau. Chất phấn là một filter:
 * nhiễu thưa làm nét run như tay vẽ, nhiễu hạt mịn làm lộ nền giấy.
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

const rand = lcg(0xc40ae1);
const rr = (a: number, b: number) => a + (b - a) * rand();
const pick = <T>(list: readonly T[]): T => list[Math.floor(rand() * list.length)]!;
/** Số cho chuỗi gọn: toạ độ lớn làm tròn nguyên, số nhỏ giữ một chữ số thập phân. */
const f = (v: number) => `${Math.abs(v) >= 20 ? Math.round(v) : Math.round(v * 10) / 10}`;

const rect = (x: number, y: number, w: number, h: number) =>
  `M${f(x)} ${f(y)}h${f(w)}v${f(h)}h${f(-w)}z`;
const ell = (cx: number, cy: number, rx: number, ry = rx) =>
  `M${f(cx - rx)} ${f(cy)}a${f(rx)} ${f(ry)} 0 1 0 ${f(2 * rx)} 0a${f(rx)} ${f(ry)} 0 1 0 ${f(-2 * rx)} 0z`;
/** Chấm tròn = nét dài 0 với đầu tròn (độ to = stroke-width), gọn hơn ellipse. */
const dot = (x: number, y: number) => `M${f(x)} ${f(y)}h0`;
const path = (d: string, attrs: string) => `<path d="${d}" ${attrs}/>`;
const op = (o?: number) => (o === undefined ? "" : ` opacity="${`${o}`.replace(/^0\./, ".")}"`);
const fill = (c: string, o?: number) => `fill="${c}"${op(o)}`;
/** Nét phấn: nhóm gốc đã đặt fill=none + đầu/góc nét tròn nên chỉ cần màu, độ dày. */
const line = (c: string, w: number, o?: number) => `stroke="${c}" stroke-width="${w}"${op(o)}`;
/** Đặt một hình mẫu trong defs; `s` ≠ 1 thì phóng to, `color` cho hình tô theo người dùng (áo). */
const use = (id: string, x: number, y: number, s = 1, color?: string) =>
  `<use href="#${id}" ${s === 1 ? `x="${f(x)}" y="${f(y)}"` : `transform="matrix(${f(s)} 0 0 ${f(s)} ${f(x)} ${f(y)})"`}${color ? ` fill="${color}"` : ""}/>`;

const WOOD = "#7a4a2a";
const SKIN = "#f1c27d";

const DEFS = `<defs>
<filter id="ch" x="-20" y="-20" width="${W + 40}" height="${H + 40}" filterUnits="userSpaceOnUse" color-interpolation-filters="sRGB">
<feTurbulence type="fractalNoise" baseFrequency="0.04" numOctaves="2" seed="11" result="w"/>
<feDisplacementMap in="SourceGraphic" in2="w" scale="6" xChannelSelector="R" yChannelSelector="G" result="d"/>
<feTurbulence type="fractalNoise" baseFrequency="0.8" numOctaves="1" seed="5" result="g"/>
<feColorMatrix in="g" values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 -3 2.6" result="m"/>
<feComposite in="d" in2="m" operator="in"/>
</filter>
<linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
<stop offset="0" stop-color="#7cc4ec"/><stop offset=".55" stop-color="#c6e5ee"/><stop offset=".85" stop-color="#ffe2b0"/><stop offset="1" stop-color="#ffd096"/>
</linearGradient>
<linearGradient id="water" x1="0" y1="0" x2="0" y2="1">
<stop offset="0" stop-color="#b9d3ad"/><stop offset=".35" stop-color="#93b99a"/><stop offset="1" stop-color="#5a8d7b"/>
</linearGradient>
<radialGradient id="warm"><stop offset="0" stop-color="#ffe6a8" stop-opacity=".5"/><stop offset="1" stop-color="#ffe6a8" stop-opacity="0"/></radialGradient>
<radialGradient id="sun"><stop offset=".2" stop-color="#fff3c0" stop-opacity=".9"/><stop offset="1" stop-color="#fff3c0" stop-opacity="0"/></radialGradient>
<pattern id="tin" width="7" height="10" patternUnits="userSpaceOnUse"><path d="M3.5 0v10" stroke="#6f8496" stroke-width="2"/></pattern>
<pattern id="weave" width="10" height="10" patternUnits="userSpaceOnUse"><path d="M0 0l10 10M10 0L0 10" stroke="#b08a52" stroke-width="1.5"/></pattern>
<g id="wm"><ellipse rx="24" ry="17" fill="#3f9142"/><path d="M-20-6q10 4 20-2t20 2M-22 3q11 4 22-2t22 2M-16 11q8 3 16-1t16 1" fill="none" stroke="#1f5f2a" stroke-width="3.5"/><ellipse cx="-8" cy="-9" rx="7" ry="3" fill="#8fd08a" opacity=".7"/></g>
<g id="pk"><ellipse rx="18" ry="13" fill="#f28c28"/><path d="M-6-12q-5 12 0 25M6-12q5 12 0 25M0-13v26" fill="none" stroke="#c4621a" stroke-width="2.2"/><path d="M0-12l2-6 4 1" fill="none" stroke="#4f7a23" stroke-width="3"/></g>
<g id="mg"><path d="M-11 2q-2-12 9-12q13 0 13 10q0 9-12 9q-9 0-10-7z" fill="#ffc145"/><path d="M2-8q8 1 8 8" fill="none" stroke="#ff8c42" stroke-width="4" opacity=".7"/><path d="M-3-10l-5-5" stroke="#4f7a23" stroke-width="2.5"/></g>
<g id="pa"><ellipse rx="10" ry="14" fill="#e3a33a"/><path d="M-9-7l16 14M-10 1l13 11M-5-12l14 12M9-7L-7 7M10 1L-3 12M5-12L-9 0" stroke="#a06a10" stroke-width="1.6"/><path d="M0-13l-8-14 6 6 2-10 2 10 6-6z" fill="#4f9a3a"/></g>
<g id="df"><ellipse rx="13" ry="10" fill="#e2407f"/><path d="M-9-4l-6-4M-2-9l-2-6M6-8l3-6M11 0l6-2M3 4l5 5M-7 5l-6 4" stroke="#8cc63f" stroke-width="2.5"/><ellipse cx="-4" cy="-4" rx="4" ry="2.5" fill="#ff8fb8" opacity=".8"/></g>
<g id="bn"><path d="M-14-6q4 16 26 12M-12-12q6 16 26 11M-10-18q8 16 26 10" fill="none" stroke="#ffd84d" stroke-width="7" stroke-linecap="round"/><path d="M-16-8l-2-12" stroke="#7a5a2a" stroke-width="4" stroke-linecap="round"/></g>
<g id="cn"><circle r="12" fill="#6aa84f"/><path d="M-6-6a8 8 0 0 1 10-3" fill="none" stroke="#b6e08c" stroke-width="3"/><circle cy="-10" r="3" fill="#7a5a2a"/></g>
<g id="cb"><circle r="12" fill="#a8d672"/><path d="M0 11q-9-9 0-20M0 11q9-9 0-20M-11 2q6-2 11 9M11 2q-6-2-11 9" fill="none" stroke="#6fa84a" stroke-width="2"/></g>
<g id="rb"><circle r="7" fill="#d9373c"/><path d="M-9 0h-2M9 0h2M0-9v-2M0 9v2M-6-6l-2-2M6-6l2-2M-6 6l-2 2M6 6l2 2" stroke="#8fbf4a" stroke-width="2" stroke-linecap="round"/></g>
<g id="fl"><circle r="7" fill="#ffa62b"/><circle r="3.5" fill="#ffd166"/></g>
<g id="hat"><path d="M-19-2L0-18L19-2Q0 4-19-2z" fill="#f3e2b0"/><path d="M-9-8L0-16L9-8M0-16v15" fill="none" stroke="#c9a15a" stroke-width="1.5"/></g>
<g id="ps"><use href="#hat" y="-46"/><circle cy="-42" r="7" fill="${SKIN}"/><path d="M-9-36h18l3 30h-24z"/><path d="M-11-6h22l-2 26h-7l-2-18-2 18h-7z" fill="#3a3550"/><path d="M-6-30l14 12M6-31l12 9" fill="none" stroke="${SKIN}" stroke-width="4.5" stroke-linecap="round"/></g>
<g id="pt"><use href="#hat" y="-34"/><circle cy="-30" r="7" fill="${SKIN}"/><path d="M-10-24h20l2 22h-24z"/><path d="M-14-4h30q4 0 4 6h-34z" fill="#3a3550"/><path d="M7-18l10 8" stroke="${SKIN}" stroke-width="4.5" stroke-linecap="round"/></g>
</defs>`;

// ---------- Trời sáng ----------

function sky(): string {
  const o: string[] = [path(rect(-20, -20, W + 40, 460), 'fill="url(#sky)"')];
  o.push(path(ell(210, 250, 360), 'fill="url(#sun)"'));
  // tia nắng dài ngắn xen kẽ
  let rays = "";
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2 + 0.1;
    const r1 = 74;
    const r2 = i % 2 ? 104 : 136;
    rays += `M${f(210 + r1 * Math.cos(a))} ${f(240 + r1 * Math.sin(a))}L${f(210 + r2 * Math.cos(a))} ${f(240 + r2 * Math.sin(a))}`;
  }
  o.push(path(rays, line("#ffbf47", 7, 0.75)));
  o.push(path(ell(210, 240, 56), fill("#ffd166")));
  o.push(path(ell(200, 230, 36), fill("#ffe58f")));
  o.push(path("M180 212q12-14 32-14", line("#fff8dc", 5)));

  // mây phấn: cụm tròn trắng, đáy tím nhạt
  for (const [cx, cy, s] of [
    [640, 104, 1],
    [960, 66, 1.2],
    [430, 196, 0.7],
    [820, 210, 0.75],
    [1150, 170, 0.8],
    [40, 60, 0.75],
    [330, 64, 0.5],
    [770, 26, 0.45],
  ] as const) {
    let puff = "";
    for (const [dx, dy, r] of [
      [-52, 8, 26],
      [-22, -10, 34],
      [16, -18, 38],
      [52, 0, 30],
      [76, 12, 20],
      [0, 10, 30],
    ] as const) {
      puff += ell(cx + dx * s, cy + dy * s, r * s);
    }
    o.push(path(ell(cx + 4 * s, cy + 26 * s, 74 * s, 12 * s), fill("#c9c2ea", 0.8)));
    o.push(path(puff, fill("#fffaf0")));
    o.push(
      path(
        `M${f(cx - 40 * s)} ${f(cy - 14 * s)}q${f(20 * s)} ${f(-22 * s)} ${f(48 * s)} ${f(-16 * s)}`,
        line("#ffffff", 4),
      ),
    );
  }
  // chim bay
  let birds = "";
  for (let i = 0; i < 22; i++) {
    // 8 con đầu bay thành hình chữ V phía trên mặt trời, còn lại rải rác
    const x = i < 8 ? 250 + i * 26 : rr(300, 1100);
    const y = i < 8 ? 40 + Math.abs(i - 3.5) * 12 : rr(30, 250);
    const s = rr(6, 11);
    birds += `M${f(x - s)} ${f(y - s * 0.4)}q${f(s / 2)} ${f(-s * 0.3)} ${f(s)} ${f(s * 0.4)}q${f(s / 2)} ${f(-s * 0.7)} ${f(s)} ${f(-s * 0.4)}`;
  }
  o.push(path(birds, line("#55506e", 2.6)));
  return o.join("");
}

// ---------- Bờ xa: cây, nhà sàn, dừa ----------

/** Hàng cây xa: đường mấp mô tô kín tới mép nước. */
function treeline(y: number, amp: number, color: string, seedStep: number): string {
  let d = `M-20 430V${y}`;
  for (let x = -20; x < W + 20; x += seedStep) {
    const r = rr(amp * 0.6, amp);
    d += `a${f(seedStep / 2)} ${f(r)} 0 0 1 ${seedStep} 0`;
  }
  return path(`${d}V430z`, fill(color));
}

interface Stilt {
  x: number;
  w: number;
  top: number;
  wall: string;
  roof: "thatch" | "tin" | "red";
  shutter: string;
}

const STILTS: readonly Stilt[] = [
  { x: 330, w: 136, top: 300, wall: "#b07a4c", roof: "thatch", shutter: "#4d9de0" },
  { x: 500, w: 150, top: 290, wall: "#62a9d6", roof: "tin", shutter: "#f2a541" },
  { x: 690, w: 120, top: 306, wall: "#e9d6a8", roof: "thatch", shutter: "#3bb273" },
  { x: 846, w: 150, top: 296, wall: "#8fcf9a", roof: "red", shutter: "#e85d75" },
];

function stiltHouse(h: Stilt): string {
  const o: string[] = [];
  const floor = h.top + 74;
  const right = h.x + h.w;
  // cột sàn cắm xuống nước + bóng cột
  let posts = "";
  for (let x = h.x + 8; x < right; x += 22) posts += `M${f(x)} ${floor}V452`;
  o.push(path(posts, line("#5b3a22", 6)));
  o.push(path(rect(h.x - 6, floor - 2, h.w + 12, 8), fill("#6b4426")));
  // tường
  o.push(path(rect(h.x, h.top, h.w, floor - h.top), fill(h.wall)));
  if (h.wall === "#e9d6a8")
    o.push(path(rect(h.x, h.top, h.w, floor - h.top), 'fill="url(#weave)"'));
  else {
    let planks = "";
    for (let x = h.x + 12; x < right; x += 12) planks += `M${f(x)} ${h.top + 4}V${floor - 2}`;
    o.push(path(planks, line("#1f1b3a", 1.4, 0.18)));
  }
  // cửa sổ có chớp + cửa đi
  const wx = h.x + h.w * 0.22;
  o.push(
    path(rect(wx - 12, h.top + 18, 10, 28) + rect(wx + 26, h.top + 18, 10, 28), fill(h.shutter)),
  );
  o.push(path(rect(wx - 2, h.top + 18, 28, 28), fill("#3d2a1e")));
  o.push(path(`M${f(wx + 12)} ${h.top + 18}v28`, line("#8a5a2b", 2.5)));
  const dx = h.x + h.w * 0.66;
  o.push(path(rect(dx, h.top + 22, 26, floor - h.top - 22), fill("#5b3a22")));
  o.push(path(rect(dx + 3, h.top + 26, 20, floor - h.top - 30), fill(h.shutter, 0.85)));
  // mái
  const ry = h.top - 46;
  const roofD = `M${f(h.x - 16)} ${h.top + 4}L${f(h.x + 10)} ${ry}H${f(right - 10)}L${f(right + 16)} ${h.top + 4}z`;
  if (h.roof === "thatch") {
    o.push(path(roofD, fill("#d9b26f")));
    let straw = "";
    for (let x = h.x - 10; x < right + 10; x += 7) {
      straw += `M${f(x + 4)} ${ry + rr(2, 14)}l${f(rr(-3, 1))} ${f(rr(22, 40))}`;
    }
    o.push(path(straw, line("#a77d3a", 2)));
    o.push(path(`M${f(h.x - 16)} ${h.top + 4}h${f(h.w + 32)}`, line("#a77d3a", 4)));
  } else {
    o.push(path(roofD, fill(h.roof === "tin" ? "#b5c6d3" : "#d0553f")));
    o.push(path(roofD, h.roof === "tin" ? 'fill="url(#tin)"' : 'fill="url(#tin)" opacity=".5"'));
    let rust = "";
    for (let i = 0; i < 4; i++)
      rust += ell(rr(h.x, right), rr(ry + 8, h.top - 6), rr(6, 14), rr(4, 7));
    o.push(path(rust, fill("#b9653a", 0.45)));
  }
  // chậu cây trên sàn
  let pots = "";
  let leaves = "";
  for (const px of [h.x + 6, right - 8]) {
    pots += `M${f(px - 7)} ${floor - 12}h14l-3 10h-8z`;
    for (let k = 0; k < 4; k++) leaves += dot(px + rr(-8, 8), floor - rr(14, 26));
  }
  o.push(path(pots, fill("#c0623d")));
  o.push(path(leaves, line("#3f8f5e", 9)));
  return o.join("");
}

/** Dây phơi đồ giữa hai nhà sàn: áo, khăn nhiều màu. */
function laundry(x0: number, x1: number, y: number): string {
  const o = [path(`M${x0} ${y}Q${(x0 + x1) / 2} ${y + 14} ${x1} ${y}`, line("#5b3a22", 2))];
  const colors = ["#e85d75", "#ffd166", "#4d9de0", "#ffffff", "#7fd1ae", "#b07cd8"];
  let i = 0;
  for (let x = x0 + 10; x < x1 - 16; x += 22) {
    const t = (x - x0) / (x1 - x0);
    const yy = y + 14 * 4 * t * (1 - t) * 0.5;
    const c = colors[i++ % colors.length]!;
    const shirt = i % 2;
    o.push(
      path(
        shirt ? `M${f(x)} ${f(yy)}h16l5 7-4 3v14h-18v-14l-4-3z` : rect(x + 2, yy, 13, 22),
        fill(c),
      ),
    );
  }
  return o.join("");
}

/** Cây dừa: thân cong có đốt, tàu lá rũ, buồng dừa. */
function palm(x: number, base: number, lean: number, h: number, s: number): string {
  const tx = x + lean;
  const ty = base - h;
  const o: string[] = [];
  o.push(
    path(
      `M${x} ${base}Q${f(x + lean * 0.2)} ${f(base - h * 0.5)} ${f(tx)} ${f(ty)}`,
      line("#8a6a48", 14 * s),
    ),
  );
  let rings = "";
  for (let k = 1; k < 10; k++) {
    const t = k / 10;
    const px = (1 - t) * (1 - t) * x + 2 * t * (1 - t) * (x + lean * 0.2) + t * t * tx;
    const py = (1 - t) * (1 - t) * base + 2 * t * (1 - t) * (base - h * 0.5) + t * t * ty;
    rings += `M${f(px - 6 * s)} ${f(py)}h${f(12 * s)}`;
  }
  o.push(path(rings, line("#5e4630", 2.5)));
  let fronds = "";
  let leaflets = "";
  for (let k = 0; k < 8; k++) {
    const a = -Math.PI / 2 + (k - 3.5) * 0.42 + rr(-0.1, 0.1);
    const len = rr(80, 110) * s;
    const ex = tx + Math.cos(a) * len * 1.2;
    const ey = ty + Math.sin(a) * len * 0.5 + len * 0.45;
    const cx = tx + Math.cos(a) * len * 0.7;
    const cy = ty + Math.sin(a) * len * 0.9 - 10 * s;
    fronds += `M${f(tx)} ${f(ty)}Q${f(cx)} ${f(cy)} ${f(ex)} ${f(ey)}`;
    for (let j = 1; j < 7; j++) {
      const t = j / 7;
      const px = (1 - t) * (1 - t) * tx + 2 * t * (1 - t) * cx + t * t * ex;
      const py = (1 - t) * (1 - t) * ty + 2 * t * (1 - t) * cy + t * t * ey;
      const side = j % 2 ? 1 : -1;
      leaflets += `M${f(px)} ${f(py)}l${f(side * 6 * s)} ${f(16 * s * (1 - t * 0.4))}`;
    }
  }
  o.push(path(leaflets, line("#3f8f4e", 5 * s)));
  o.push(path(fronds, line("#2f7a40", 6 * s)));
  o.push(
    path(
      ell(tx - 7 * s, ty + 8 * s, 8 * s) +
        ell(tx + 7 * s, ty + 9 * s, 8 * s) +
        ell(tx, ty + 16 * s, 8 * s),
      fill("#6f8f3a"),
    ),
  );
  return o.join("");
}

/** Bụi chuối bên bờ trái: tàu lá to, gân giữa. */
function bananaTree(x: number, base: number): string {
  const o = [path(`M${x} ${base}l4-70`, line("#7f9a4a", 12))];
  let leaves = "";
  let ribs = "";
  for (const [a, l] of [
    [-2.6, 70],
    [-2.1, 80],
    [-1.4, 76],
    [-0.8, 82],
    [-0.4, 66],
  ] as const) {
    const sx = x + 4;
    const sy = base - 70;
    const ex = sx + Math.cos(a) * l;
    const ey = sy + Math.sin(a) * l * 0.7 + 20;
    const nx = -Math.sin(a) * 14;
    const ny = Math.cos(a) * 10;
    leaves += `M${f(sx)} ${f(sy)}Q${f((sx + ex) / 2 + nx)} ${f((sy + ey) / 2 + ny - 10)} ${f(ex)} ${f(ey)}Q${f((sx + ex) / 2 - nx)} ${f((sy + ey) / 2 - ny - 10)} ${f(sx)} ${f(sy)}z`;
    ribs += `M${f(sx)} ${f(sy)}L${f(ex)} ${f(ey)}`;
  }
  o.push(path(leaves, fill("#5fae5a")));
  o.push(path(ribs, line("#3f7a3a", 2.5)));
  return o.join("");
}

function farBank(): string {
  const o: string[] = [];
  o.push(treeline(318, 26, "#9cc39a", 54));
  o.push(treeline(350, 22, "#77ab80", 40));
  // tán cây xa lấm tấm đậm nhạt
  let crowns = "";
  let shines = "";
  for (let i = 0; i < 90; i++) {
    const d = dot(rr(-10, W + 10), rr(300, 420));
    if (i % 2) crowns += d;
    else shines += d;
  }
  o.push(path(crowns, line("#5f9a6a", 11, 0.8)));
  o.push(path(shines, line("#b6d9a8", 7, 0.7)));
  // ánh nắng sớm phủ lên hàng cây phía mặt trời
  o.push(path(ell(210, 330, 260, 70), fill("#ffe6a8", 0.35)));
  o.push(bananaTree(70, 420), bananaTree(140, 428), bananaTree(1010, 420));
  // bến gỗ bờ trái
  let pier = "";
  for (let x = 24; x < 300; x += 26) pier += `M${x} 404V448`;
  o.push(path(pier, line("#5b3a22", 5)));
  o.push(path(rect(10, 396, 300, 10), fill("#8a5a34")));
  let planks = "";
  for (let x = 30; x < 300; x += 18) planks += `M${x} 397v8`;
  o.push(path(planks, line("#5b3a22", 1.5)));
  o.push(...STILTS.map(stiltHouse));
  o.push(laundry(470, 498, 316), laundry(816, 844, 322));
  o.push(
    palm(1080, 440, -40, 300, 1.1),
    palm(1160, 444, 30, 250, 1),
    palm(1196, 440, 40, 330, 1.05),
  );
  o.push(palm(300, 420, -20, 150, 0.6), palm(820, 430, 16, 170, 0.6));
  return o.join("");
}

// ---------- Sông ----------

function river(): string {
  const o: string[] = [path(rect(-20, 424, W + 40, 500), 'fill="url(#water)"')];
  // bóng nhà sàn rung rinh dưới nước
  for (const h of STILTS) {
    let d = "";
    for (let y = 456; y < 540; y += 9) {
      d += `M${f(h.x + rr(-6, 6))} ${y}h${f(h.w * rr(0.75, 1))}`;
    }
    o.push(path(d, line(h.wall, 6, 0.35)));
  }
  // vệt nắng vàng dưới mặt trời
  let glint = "";
  for (let y = 440; y < 900; y += rr(8, 14)) {
    const l = rr(16, 50) * (1.2 - (y - 440) / 700);
    glint += `M${f(210 + rr(-40, 40) - l / 2)} ${f(y)}h${f(l)}`;
  }
  o.push(path(glint, line("#fff1b0", 4, 0.8)));
  // gợn nước sáng / tối
  let light = "";
  let darkR = "";
  // ánh nắng ấm phía mặt trời phủ lên mặt nước
  o.push(path(ell(210, 560, 420, 240), 'fill="url(#warm)"'));
  for (let i = 0; i < 380; i++) {
    const x = rr(-10, W);
    const y = rr(440, 900);
    const l = rr(16, 46) * (0.6 + (y - 440) / 600);
    const d = `M${f(x)} ${f(y)}q${f(l / 2)} -5 ${f(l)} 0`;
    if (i % 2) light += d;
    else darkR += d;
  }
  o.push(path(light, line("#e8f4dc", 2.4, 0.6)));
  o.push(path(darkR, line("#3f6f62", 2.4, 0.45)));
  // lá rụng, cánh hoa trôi
  let leaves = "";
  let petals = "";
  for (let i = 0; i < 46; i++) {
    const x = rr(0, W);
    const y = rr(560, 900);
    const a = rr(-8, 8);
    if (i % 2) leaves += `M${f(x)} ${f(y)}q8-8 16 ${f(a / 2)}q-8 8-16 ${f(-a / 2)}z`;
    else petals += dot(x, y);
  }
  o.push(path(leaves, fill("#4f9a5a")));
  o.push(path(petals, line("#ff9ec4", 6)));
  return o.join("");
}

// ---------- Ghe, hàng hoá, người ----------

interface Boat {
  x: number;
  y: number;
  len: number;
  /** 1: mũi bên phải, -1: mũi bên trái */
  dir: 1 | -1;
  depth: number;
  stripe: readonly [string, string];
}

/** Thân ghe (nhìn ngang): mạn cong hai đầu vểnh, sọc sơn, mắt ghe ở mũi; kèm bóng dưới nước. */
function hull(b: Boat): string {
  const { x, y, len, depth } = b;
  const bowLift = 22;
  // vẽ mũi bên phải rồi lật nếu dir = -1
  const top = `M0 ${-bowLift * 0.4}C${f(len * 0.2)} 8 ${f(len * 0.75)} 8 ${len} ${-bowLift}`;
  const body = `${top}L${f(len - 14)} ${f(depth * 0.55)}C${f(len * 0.7)} ${f(depth)} ${f(len * 0.25)} ${f(depth)} 10 ${f(depth * 0.5)}z`;
  const tf =
    b.dir === 1 ? `translate(${f(x)} ${f(y)})` : `translate(${f(x + len)} ${f(y)}) scale(-1 1)`;
  return [
    `<g transform="${tf}">`,
    path(
      `M0 ${f(depth * 0.6)}C${f(len * 0.3)} ${f(depth * 1.5)} ${f(len * 0.7)} ${f(depth * 1.5)} ${len} ${f(depth * 0.6)}`,
      `fill="#2f5a50" opacity=".35"`,
    ),
    reflection(b),
    path(body, fill(WOOD)),
    // ván ghép: ba đường cong song song + vài nét phấn sáng
    path(
      [0.3, 0.48, 0.66]
        .map(
          (k) =>
            `M${f(len * 0.06)} ${f(depth * k)}C${f(len * 0.35)} ${f(depth * (k + 0.3))} ${f(len * 0.65)} ${f(depth * (k + 0.3))} ${f(len * 0.94)} ${f(depth * (k - 0.02))}`,
        )
        .join(""),
      line("#4a2a18", 2, 0.5),
    ),
    path(
      Array.from(
        { length: Math.round(len / 40) },
        () =>
          `M${f(rr(len * 0.1, len * 0.85))} ${f(rr(depth * 0.3, depth * 0.8))}l${f(rr(8, 16))} -3`,
      ).join(""),
      line("#c08a5b", 2.5, 0.6),
    ),
    path(top, line(b.stripe[0], 6)),
    path(
      `M4 ${f(-bowLift * 0.4 + 9)}C${f(len * 0.2)} 17 ${f(len * 0.75)} 17 ${f(len - 4)} ${f(-bowLift + 10)}`,
      line(b.stripe[1], 4),
    ),
    path(ell(len - 34, 4, 9, 6), fill("#fff8ef")),
    path(ell(len - 32, 4, 4), fill("#1f1b3a")),
    path(`M${f(len - 46)} -3q12-8 24-1`, line("#e85d75", 3)),
    "</g>",
  ].join("");
}

/** Bóng sọc sơn của ghe vỡ thành vệt ngang dưới nước. */
function reflection(b: Boat): string {
  const o: string[] = [];
  for (const [k, c] of [b.stripe[0], b.stripe[1], WOOD, b.stripe[0]].entries()) {
    let d = "";
    for (let i = 0; i < 4; i++) {
      const y = b.depth * 0.95 + k * 7 + rr(-2, 2);
      const x = rr(b.len * 0.1, b.len * 0.8);
      d += `M${f(x)} ${f(y)}h${f(rr(14, b.len * 0.18))}`;
    }
    o.push(path(d, line(c, 4, 0.5)));
  }
  return o.join("");
}

/** Đống hàng trên ghe: xếp hình mẫu thành gò, hàng dưới rộng hơn hàng trên. */
function cargo(
  x: number,
  y: number,
  width: number,
  rows: number,
  kinds: readonly string[],
  step: number,
): string {
  const o: string[] = [];
  for (let r = 0; r < rows; r++) {
    const inset = r * step * 0.6;
    for (let cx = x + inset; cx <= x + width - inset; cx += step * rr(0.85, 1.05)) {
      o.push(use(pick(kinds), cx + rr(-3, 3), y - r * step * 0.62 + rr(-2, 2)));
    }
  }
  return o.join("");
}

/** Cây bẹo: sào tre dựng đứng, treo hàng mẫu bằng dây. */
function beo(x: number, y0: number, y1: number, items: readonly string[]): string {
  const o = [path(`M${x} ${y0}V${y1}`, line("#a77d3a", 5))];
  o.push(path(`M${x - 22} ${y1 + 8}h44`, line("#a77d3a", 3)));
  items.forEach((id, i) => {
    const hx = x + (i - (items.length - 1) / 2) * 22;
    o.push(path(`M${hx} ${y1 + 8}v10`, line("#5b3a22", 1.5)));
    o.push(use(id, hx, y1 + 28));
  });
  return o.join("");
}

function duck(x: number, y: number, s: number): string {
  return (
    path(
      `M${f(x - 16 * s)} ${f(y)}q${f(4 * s)} ${f(10 * s)} ${f(26 * s)} ${f(4 * s)}q${f(4 * s)} ${f(-10 * s)} ${f(-2 * s)} ${f(-12 * s)}q${f(-12 * s)} 0 ${f(-24 * s)} ${f(8 * s)}z`,
      fill("#fffaf0"),
    ) +
    path(ell(x + 8 * s, y - 14 * s, 7 * s), fill("#fffaf0")) +
    path(
      `M${f(x + 14 * s)} ${f(y - 15 * s)}l${f(8 * s)} ${f(2 * s)}-${f(7 * s)} ${f(3 * s)}z`,
      fill("#f2a541"),
    ) +
    path(dot(x + 9 * s, y - 16 * s), line("#1f1b3a", 3 * s)) +
    path(
      `M${f(x - 18 * s)} ${f(y + 6 * s)}q${f(20 * s)} ${f(6 * s)} ${f(40 * s)} 0`,
      line("#e8f4dc", 2, 0.7),
    )
  );
}

/** Lục bình: lá tròn bóng xếp hoa thị, chùm hoa tím. */
function hyacinth(x: number, y: number, s: number): string {
  let dark = "";
  let lightL = "";
  for (let k = 0; k < 7; k++) {
    const a = (k / 7) * Math.PI * 2;
    const d = ell(x + Math.cos(a) * 18 * s, y + Math.sin(a) * 7 * s - 6 * s, 13 * s, 9 * s);
    if (k % 2) dark += d;
    else lightL += d;
  }
  let flowers = "";
  for (let k = 0; k < 7; k++) flowers += dot(x + rr(-6, 6) * s, y - (18 + k * 5) * s);
  return (
    path(ell(x, y + 4 * s, 40 * s, 8 * s), fill("#3f6f62", 0.35)) +
    path(dark, fill("#3f8f4e")) +
    path(lightL, fill("#6fbf6f")) +
    path(`M${f(x)} ${f(y - 8 * s)}V${f(y - 50 * s)}`, line("#3f8f4e", 3)) +
    path(flowers, line("#b9a3e3", 9 * s)) +
    path(flowers, line("#ffe066", 2.5 * s))
  );
}

function boats(): string {
  const o: string[] = [];
  // hàng ghe nhỏ giữa sông
  o.push(beo(96, 506, 372, ["pa", "cb"]));
  o.push(cargo(40, 506, 170, 2, ["pa", "cb", "pa"], 22));
  o.push(use("pt", 214, 506, 1, "#ff9ec4"));
  o.push(hull({ x: 20, y: 512, len: 240, dir: 1, depth: 40, stripe: ["#4d9de0", "#ffd166"] }));

  o.push(beo(480, 474, 352, ["bn", "mg"]));
  o.push(cargo(440, 474, 150, 2, ["mg", "bn", "mg"], 22));
  o.push(use("ps", 618, 470, 1, "#4d9de0"));
  o.push(path("M626 448L660 520", line("#a77d3a", 4)));
  o.push(hull({ x: 410, y: 480, len: 230, dir: -1, depth: 38, stripe: ["#e85d75", "#7fd1ae"] }));

  o.push(beo(820, 520, 390, ["df", "cn"]));
  o.push(cargo(800, 520, 170, 2, ["df", "rb", "df", "rb"], 20));
  o.push(use("pt", 990, 520, 1, "#7fd1ae"));
  o.push(hull({ x: 760, y: 526, len: 260, dir: 1, depth: 42, stripe: ["#f2a541", "#4d9de0"] }));

  o.push(cargo(1070, 476, 130, 2, ["cn", "cb", "cn"], 24));
  o.push(beo(1110, 476, 360, ["cn"]));
  o.push(hull({ x: 1040, y: 482, len: 200, dir: -1, depth: 36, stripe: ["#3bb273", "#ffd166"] }));

  o.push(duck(600, 640, 1), duck(650, 662, 0.9), duck(556, 676, 0.85));
  o.push(hyacinth(330, 640, 1), hyacinth(740, 610, 0.8));

  // ghe dưa hấu tiền cảnh trái
  o.push(cargo(10, 690, 440, 3, ["wm", "wm", "pk", "wm"], 40));
  o.push(use("ps", 488, 686, 1.5, "#b07cd8"));
  o.push(path("M500 640L560 800", line("#a77d3a", 6)));
  o.push(path(`${ell(562, 806, 22, 6)}${ell(562, 806, 40, 11)}`, line("#e8f4dc", 2.5, 0.6)));
  o.push(hull({ x: -40, y: 700, len: 580, dir: -1, depth: 92, stripe: ["#4d9de0", "#e85d75"] }));

  // xuồng bông giữa dưới
  o.push(cargo(470, 862, 190, 2, ["fl", "fl", "rb"], 16));
  o.push(hull({ x: 440, y: 868, len: 250, dir: 1, depth: 46, stripe: ["#ffd166", "#3bb273"] }));

  // ghe trái cây tiền cảnh phải
  o.push(cargo(700, 760, 440, 3, ["mg", "pa", "df", "bn", "rb", "cn", "mg"], 28));
  o.push(use("pt", 1150, 762, 1.4, "#e85d75"));
  o.push(hull({ x: 650, y: 770, len: 590, dir: -1, depth: 90, stripe: ["#7fd1ae", "#f2a541"] }));

  o.push(
    hyacinth(80, 860, 1.2),
    hyacinth(250, 880, 0.9),
    hyacinth(1150, 880, 0.9),
    hyacinth(1000, 620, 0.9),
  );
  return o.join("");
}

function picture(): string {
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">`,
    DEFS,
    `<rect width="${W}" height="${H}" fill="#f6ecd9"/>`,
    `<g filter="url(#ch)" fill="none" stroke-linecap="round" stroke-linejoin="round">`,
    sky(),
    farBank(),
    river(),
    boats(),
    "</g></svg>",
  ].join("");
}

export default picture();
