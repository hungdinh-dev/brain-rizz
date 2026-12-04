/*
 * Tranh Ghép Tranh "Du hành vũ trụ" (CR-031) — tranh gốc vẽ phấn màu, 1200×900 (4:3).
 *
 * Bố cục: nền vũ trụ tối nhưng mỗi góc một màu tinh vân (trên trái hồng, trên phải cam vàng, dưới
 * trái xanh tím, dưới phải xanh ngọc, giữa tím) để mảnh nào cũng đoán được vị trí. Hậu cảnh: sao
 * rải theo lưới 12×9, dải tinh vân phấn, thiên hà xoắn. Trung cảnh: trạm không gian, sao chổi,
 * hành tinh xanh có mặt trăng, hành tinh khí tím ở mép phải. Tiền cảnh: tên lửa phụt lửa, phi hành
 * gia nối dây với trạm, hành tinh vành cam góc dưới trái, hành tinh đỏ, đĩa bay, thiên thạch.
 *
 * Chuỗi SVG tự chứa (không ảnh, chữ, font hay biến CSS): web vẽ ra bitmap qua Image + Blob. Mọi chỗ
 * "ngẫu nhiên" dùng LCG seed cố định nên tranh luôn y hệt. Lớp vật thể đi qua bộ lọc phấn (viền
 * rung + hạt phấn), nền không lọc để vẽ nhanh.
 */

/** LCG seed cố định: tranh sinh ra luôn giống hệt nhau (không dùng Math.random). */
function makeRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

const rand = makeRng(31120403);
/** Số trong khoảng [a, b). */
const between = (a: number, b: number) => a + (b - a) * rand();
/** Làm tròn một chữ số thập phân cho chuỗi gọn. */
const r = (v: number) => Math.round(v * 10) / 10;

const INK = "#120f2e";

/** Sao lấp lánh 4 cánh. */
function sparkle(x: number, y: number, k: number): string {
  const a = r(k);
  const b = r(k * 0.25);
  return `M${r(x)} ${r(y - a)}Q${r(x + b)} ${r(y - b)} ${r(x + a)} ${r(y)}Q${r(x + b)} ${r(y + b)} ${r(x)} ${r(y + a)}Q${r(x - b)} ${r(y + b)} ${r(x - a)} ${r(y)}Q${r(x - b)} ${r(y - b)} ${r(x)} ${r(y - a)}Z`;
}

/** Thiên thạch: khối đá méo có hố. */
function asteroid(x: number, y: number, rad: number): string {
  let d = "";
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2;
    const rr = rad * between(0.78, 1.08);
    d += `${i === 0 ? "M" : "L"}${r(x + Math.cos(a) * rr)} ${r(y + Math.sin(a) * rr)}`;
  }
  return (
    `<path d="${d}Z" fill="#8a7a6e" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>` +
    `<circle cx="${r(x - rad * 0.3)}" cy="${r(y - rad * 0.2)}" r="${r(rad * 0.24)}" fill="#6a5a52"/><circle cx="${r(x + rad * 0.32)}" cy="${r(y + rad * 0.28)}" r="${r(rad * 0.18)}" fill="#6a5a52"/>` +
    `<path d="M${r(x - rad * 0.6)} ${r(y - rad * 0.5)}q${r(rad * 0.4)} ${r(-rad * 0.35)} ${r(rad * 0.9)} ${r(-rad * 0.2)}" fill="none" stroke="#d9c9b8" stroke-width="3" stroke-linecap="round"/>`
  );
}

/** Dải màu ngang cho hành tinh (cắt theo clipPath). */
function bands(
  cx: number,
  cy: number,
  rad: number,
  colors: readonly string[],
  clip: string,
  amp: number,
): string {
  let s = "";
  const h = (rad * 2) / colors.length;
  colors.forEach((c, i) => {
    const y = cy - rad + i * h;
    const step = rad / 3;
    let d = `M${r(cx - rad - step)} ${r(y)}`;
    for (let x = cx - rad - step; x < cx + rad + step; x += step) {
      d += `Q${r(x + step / 2)} ${r(y + (i % 2 === 0 ? amp : -amp))} ${r(x + step)} ${r(y)}`;
    }
    d += `V${r(y + h + amp + 2)}H${r(cx - rad - step)}Z`;
    s += `<path d="${d}" fill="${c}"/>`;
  });
  return `<g clip-path="url(#${clip})">${s}</g>`;
}

/** Phi hành gia trôi, tay trái vẫy. Gốc toạ độ ở giữa thân. */
function astronaut(x: number, y: number, rot: number): string {
  const limbs = "M-24 -6L-56 -42M24 -2L54 26M-14 34L-26 82M14 34L30 78";
  return (
    `<g transform="translate(${x} ${y}) rotate(${rot})" stroke-linecap="round" stroke-linejoin="round">` +
    `<rect x="-36" y="-30" width="72" height="66" rx="12" fill="#c7cde3" stroke="${INK}" stroke-width="3.4"/>` +
    `<path d="${limbs}" stroke="${INK}" stroke-width="28"/><path d="${limbs}" stroke="#f6f3ea" stroke-width="21"/>` +
    `<path d="M-50 -35L-58 -45M48 21L56 28M-24 76L-27 86M28 72L32 82" stroke="#ff8f70" stroke-width="20"/>` +
    `<rect x="-28" y="-22" width="56" height="62" rx="18" fill="#f6f3ea" stroke="${INK}" stroke-width="3.4"/>` +
    `<rect x="-14" y="-6" width="28" height="20" rx="4" fill="#c7cde3" stroke="${INK}" stroke-width="2.6"/>` +
    `<path d="M-7 4h0M0 4h0M7 4h0" stroke-width="5"/><path d="M-7 4h0" stroke="#ef5b5b" stroke-width="5"/><path d="M0 4h0" stroke="#5fcf7a" stroke-width="5"/><path d="M7 4h0" stroke="#4f9ae8" stroke-width="5"/>` +
    `<circle cx="0" cy="-50" r="31" fill="#f6f3ea" stroke="${INK}" stroke-width="3.4"/>` +
    `<ellipse cx="2" cy="-49" rx="22" ry="17" fill="#ffb347" stroke="${INK}" stroke-width="3"/>` +
    `<path d="M-10 -58Q-2 -64 8 -60" fill="none" stroke="#fff" stroke-width="4"/><path d="M12 -44h0" stroke="#fff" stroke-width="5"/>` +
    `<path d="M-20 -72Q-6 -82 12 -78" fill="none" stroke="#fff" stroke-opacity=".7" stroke-width="4"/></g>`
  );
}

/** Tên lửa chĩa lên (trước khi xoay), lửa phụt dưới đuôi. */
function rocket(x: number, y: number, rot: number): string {
  return (
    `<g transform="translate(${x} ${y}) rotate(${rot})" stroke="${INK}" stroke-width="3.6" stroke-linejoin="round" stroke-linecap="round">` +
    `<path d="M-22 70Q-30 120 0 176Q30 120 22 70Z" fill="#ff8a3d"/><path d="M-12 70Q-16 104 0 140Q16 104 12 70Z" fill="#ffe27a" stroke-width="2.4"/>` +
    `<path d="M-26 22L-56 78L-24 68ZM26 22L56 78L24 68Z" fill="#ef5b5b"/>` +
    `<path d="M0 -104C36 -72 38 -10 28 72H-28C-38 -10 -36 -72 0 -104Z" fill="#f6f3ea"/>` +
    `<path d="M0 -104C22 -84 30 -62 32 -50H-32C-30 -62 -22 -84 0 -104Z" fill="#ef5b5b"/>` +
    `<path d="M-30 46H30" stroke-width="3"/><path d="M-31 52H31" stroke="#4f9ae8" stroke-width="8"/>` +
    `<path d="M0 30V78" stroke-width="7"/><path d="M0 30V78" stroke="#ef5b5b" stroke-width="3"/>` +
    `<circle cx="0" cy="-16" r="17" fill="#4f9ae8"/><circle cx="0" cy="-16" r="11" fill="#bfe8ff"/>` +
    `<path d="M-6 -22q4 -4 10 -2" fill="none" stroke="#fff" stroke-width="3"/>` +
    `<path d="M-20 -40Q-26 0 -22 40" fill="none" stroke="#fff" stroke-width="4" stroke-opacity=".8"/></g>`
  );
}

/** Trạm không gian: thân trụ, giàn ngang, bốn tấm pin, ăng-ten chảo. */
function station(cx: number, cy: number): string {
  let panels = "";
  for (const [px, py] of [
    [cx - 172, cy - 62],
    [cx - 172, cy + 16],
    [cx + 100, cy - 62],
    [cx + 100, cy + 16],
  ] as const) {
    let grid = "";
    for (let gx = 18; gx < 72; gx += 18) grid += `M${px + gx} ${py}v46`;
    grid += `M${px} ${py + 15}h72M${px} ${py + 31}h72`;
    panels += `<rect x="${px}" y="${py}" width="72" height="46" fill="#3b5fc0"/><path d="${grid}" stroke="#8ec5ff" stroke-width="2"/>`;
  }
  let truss = `M${cx - 180} ${cy}`;
  for (let x = cx - 168; x <= cx + 180; x += 12) truss += `L${x} ${cy + (x % 24 === 0 ? 5 : -5)}`;
  return (
    `<g stroke="${INK}" stroke-width="3" stroke-linejoin="round" stroke-linecap="round">` +
    `<path d="M${cx - 180} ${cy}H${cx + 180}" stroke-width="12"/><path d="${truss}" fill="none" stroke="#d8dbe8" stroke-width="2.4"/>` +
    `<path d="M${cx - 136} ${cy - 16}V${cy + 16}M${cx + 136} ${cy - 16}V${cy + 16}" stroke-width="6"/>` +
    panels +
    `<path d="M${cx} ${cy - 22}V${cy - 44}" stroke-width="4"/><path d="M${cx - 18} ${cy - 50}Q${cx} ${cy - 30} ${cx + 18} ${cy - 50}Z" fill="#f6f3ea"/>` +
    `<rect x="${cx - 62}" y="${cy - 22}" width="124" height="44" rx="14" fill="#d8dbe8"/>` +
    `<path d="M${cx - 30} ${cy - 22}V${cy + 22}M${cx + 30} ${cy - 22}V${cy + 22}" stroke-opacity=".6"/>` +
    `<circle cx="${cx + 76}" cy="${cy}" r="18" fill="#f6f3ea"/>` +
    `<path d="M${cx - 46} ${cy}h0M${cx - 14} ${cy}h0M${cx + 14} ${cy}h0M${cx + 46} ${cy}h0" stroke="#ffd166" stroke-width="10"/>` +
    `<circle cx="${cx - 180}" cy="${cy}" r="5" fill="#ff5d73"/><circle cx="${cx + 180}" cy="${cy}" r="5" fill="#5fcf7a"/>` +
    `<path d="M${cx - 54} ${cy - 14}H${cx + 50}" stroke="#fff" stroke-width="4" stroke-opacity=".7"/></g>`
  );
}

/** Đĩa bay nhỏ có người ngoài hành tinh xanh, chùm sáng chiếu xuống. */
function ufo(x: number, y: number): string {
  let lights = "";
  const colors = ["#ffd166", "#ff8fb8", "#8ef0ff"] as const;
  for (let i = 0; i < 7; i++) {
    lights += `<circle cx="${x - 45 + i * 15}" cy="${y + 6}" r="4.5" fill="${colors[i % 3]}"/>`;
  }
  return (
    `<path d="M${x - 26} ${y + 14}L${x - 62} ${y + 120}H${x + 62}L${x + 26} ${y + 14}Z" fill="url(#beam)"/>` +
    `<g stroke="${INK}" stroke-width="3" stroke-linejoin="round" stroke-linecap="round">` +
    `<path d="M${x - 28} ${y - 6}A28 26 0 0 1 ${x + 28} ${y - 6}Z" fill="#bfe8ff"/>` +
    `<path d="M${x - 10} ${y - 6}V${y - 18}Q${x} ${y - 30} ${x + 10} ${y - 18}V${y - 6}Z" fill="#7fdc8e"/>` +
    `<circle cx="${x - 4}" cy="${y - 18}" r="2.5" fill="${INK}"/><circle cx="${x + 4}" cy="${y - 18}" r="2.5" fill="${INK}"/>` +
    `<path d="M${x - 6} ${y - 30}l-4 -8M${x + 6} ${y - 30}l4 -8" fill="none"/>` +
    `<ellipse cx="${x}" cy="${y + 2}" rx="62" ry="17" fill="#9fd3c7"/>${lights}</g>`
  );
}

/* ---------- Dựng tranh ---------- */

const defs =
  `<defs>` +
  `<linearGradient id="deep" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0e0b2c"/><stop offset=".5" stop-color="#1b1546"/><stop offset="1" stop-color="#0d1838"/></linearGradient>` +
  `<radialGradient id="nPink" cx="220" cy="190" r="420" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#e0559e" stop-opacity=".62"/><stop offset="1" stop-color="#e0559e" stop-opacity="0"/></radialGradient>` +
  `<radialGradient id="nGold" cx="1020" cy="110" r="380" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#f29a46" stop-opacity=".55"/><stop offset="1" stop-color="#f29a46" stop-opacity="0"/></radialGradient>` +
  `<radialGradient id="nTeal" cx="1000" cy="790" r="440" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#2fc0b0" stop-opacity=".55"/><stop offset="1" stop-color="#2fc0b0" stop-opacity="0"/></radialGradient>` +
  `<radialGradient id="nBlue" cx="180" cy="780" r="420" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#5a6ff0" stop-opacity=".55"/><stop offset="1" stop-color="#5a6ff0" stop-opacity="0"/></radialGradient>` +
  `<radialGradient id="nViolet" cx="620" cy="470" r="330" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#9a5ae0" stop-opacity=".42"/><stop offset="1" stop-color="#9a5ae0" stop-opacity="0"/></radialGradient>` +
  `<radialGradient id="glow"><stop offset="0" stop-color="#e6fbff" stop-opacity=".95"/><stop offset=".4" stop-color="#8ef0ff" stop-opacity=".4"/><stop offset="1" stop-color="#8ef0ff" stop-opacity="0"/></radialGradient>` +
  `<linearGradient id="beam" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff2a8" stop-opacity=".6"/><stop offset="1" stop-color="#fff2a8" stop-opacity="0"/></linearGradient>` +
  `<clipPath id="cRing"><circle cx="230" cy="740" r="112"/></clipPath>` +
  `<clipPath id="cGas"><circle cx="1210" cy="560" r="168"/></clipPath>` +
  `<clipPath id="cBlue"><circle cx="1050" cy="230" r="96"/></clipPath>` +
  `<filter id="chalk" x="0" y="0" width="1200" height="900" filterUnits="userSpaceOnUse">` +
  `<feTurbulence type="fractalNoise" baseFrequency=".022" numOctaves="2" seed="9" result="w"/>` +
  `<feDisplacementMap in="SourceGraphic" in2="w" scale="5" xChannelSelector="R" yChannelSelector="G" result="d"/>` +
  `<feTurbulence type="fractalNoise" baseFrequency=".75" seed="13" result="g"/>` +
  `<feColorMatrix in="g" values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 -2.6 2.05" result="m"/>` +
  `<feComposite in="d" in2="m" operator="in"/></filter>` +
  `</defs>`;

// Nền: vũ trụ sẫm + năm đám tinh vân mỗi vùng một màu.
const back =
  `<rect width="1200" height="900" fill="url(#deep)"/>` +
  ["nPink", "nGold", "nTeal", "nBlue", "nViolet"]
    .map((id) => `<rect width="1200" height="900" fill="url(#${id})"/>`)
    .join("");

const front: string[] = [];

// Dải tinh vân phấn: nét to mờ lượn theo màu từng vùng.
front.push(
  `<g fill="none" stroke-linecap="round">` +
    `<path d="M-20 120Q140 40 300 140T620 90" stroke="#ff8fd1" stroke-opacity=".18" stroke-width="70"/>` +
    `<path d="M20 300Q160 220 330 300" stroke="#ffb3e0" stroke-opacity=".16" stroke-width="40"/>` +
    `<path d="M760 40Q900 140 1060 60T1240 90" stroke="#ffc46b" stroke-opacity=".18" stroke-width="60"/>` +
    `<path d="M740 860Q900 700 1080 760T1240 640" stroke="#6ff0dc" stroke-opacity=".16" stroke-width="80"/>` +
    `<path d="M-20 640Q160 560 360 650T620 600" stroke="#8fa0ff" stroke-opacity=".16" stroke-width="60"/>` +
    `<path d="M420 420Q600 330 820 440" stroke="#c49aff" stroke-opacity=".14" stroke-width="70"/></g>`,
);

// Sao: mỗi ô 100×100 có 4 chấm + có thể thêm sao lấp lánh; bốn màu.
const starColors = ["#ffffff", "#fff2b8", "#bfe8ff", "#ffc2e0"] as const;
const dots: string[] = ["", "", "", ""];
let sparkles = "";
for (let row = 0; row < 9; row++) {
  for (let col = 0; col < 12; col++) {
    for (let k = 0; k < 4; k++) {
      const c = Math.floor(rand() * starColors.length);
      dots[c] += `M${r(col * 100 + between(5, 95))} ${r(row * 100 + between(5, 95))}h0`;
    }
    if (rand() < 0.6) {
      sparkles += sparkle(col * 100 + between(15, 85), row * 100 + between(15, 85), between(6, 12));
    }
  }
}
front.push(
  dots
    .map(
      (d, i) =>
        `<path d="${d}" stroke="${starColors[i]}" stroke-width="${i === 0 ? 4.4 : 3.6}" stroke-linecap="round"/>`,
    )
    .join(""),
);
front.push(`<path d="${sparkles}" fill="#fff6d8"/>`);

// Chòm sao phấn: sao nối bằng nét chấm (giữa trạm và tên lửa).
const constellation = [
  [560, 236],
  [604, 262],
  [652, 250],
  [690, 214],
  [744, 232],
  [652, 300],
] as const;
front.push(
  `<path d="M${constellation
    .slice(0, 5)
    .map(([x, y]) => `${x} ${y}`)
    .join(
      "L",
    )}M604 262L652 300" fill="none" stroke="#fff6d8" stroke-opacity=".7" stroke-width="2.6" stroke-dasharray="2 7" stroke-linecap="round"/>` +
    `<path d="${constellation.map(([x, y]) => sparkle(x, y, 9)).join("")}" fill="#fff6d8"/>`,
);

// Hành tinh nhỏ xanh ngọc có vành (dưới phi hành gia), sao băng nhỏ giữa phải.
front.push(
  `<g transform="rotate(18 372 592)" fill="none" stroke-linecap="round"><path d="M322 592A50 11 0 0 1 422 592" stroke="#ff8fd1" stroke-width="6"/></g>` +
    `<circle cx="372" cy="592" r="24" fill="#3fc3b0" stroke="${INK}" stroke-width="3"/><path d="M352 586Q372 576 392 588M354 602Q372 596 390 604" fill="none" stroke="#bff7ee" stroke-width="4" stroke-linecap="round"/>` +
    `<g transform="rotate(18 372 592)" fill="none" stroke-linecap="round"><path d="M322 592A50 11 0 0 0 422 592" stroke="${INK}" stroke-width="10"/><path d="M322 592A50 11 0 0 0 422 592" stroke="#ff8fd1" stroke-width="6"/></g>` +
    `<path d="M820 610L910 566" stroke="#ffc2e0" stroke-opacity=".5" stroke-width="7" stroke-linecap="round"/><path d="M866 588L910 566" stroke="#fff" stroke-width="3" stroke-linecap="round"/><path d="${sparkle(912, 565, 10)}" fill="#fff"/>`,
);

// Thiên hà xoắn góc dưới phải.
let galaxy = "";
for (let arm = 0; arm < 2; arm++) {
  for (let i = 0; i < 26; i++) {
    const t = i / 25;
    const a = arm * Math.PI + t * Math.PI * 2.2;
    const rr = 8 + t * 70;
    galaxy += `M${r(1040 + Math.cos(a) * rr * 1.4)} ${r(820 + Math.sin(a) * rr * 0.6)}h0`;
  }
}
front.push(
  `<ellipse cx="1040" cy="820" rx="40" ry="18" fill="#bff7ee" fill-opacity=".35"/><path d="${galaxy}" stroke="#d9fff8" stroke-width="5" stroke-linecap="round"/><circle cx="1040" cy="820" r="9" fill="#fff6d8"/>`,
);

// Sao chổi: đầu sáng, đuôi dài kéo về góc trái trên.
front.push(
  `<g fill="none" stroke-linecap="round">` +
    `<path d="M380 250Q200 170 30 30" stroke="#8ef0ff" stroke-opacity=".22" stroke-width="46"/>` +
    `<path d="M380 250Q230 150 70 40" stroke="#bfe8ff" stroke-opacity=".4" stroke-width="22"/>` +
    `<path d="M380 250Q260 190 120 120" stroke="#fff" stroke-opacity=".7" stroke-width="7"/>` +
    `<path d="M380 250Q300 140 200 60" stroke="#ffd1ea" stroke-opacity=".6" stroke-width="5"/></g>` +
    `<circle cx="380" cy="250" r="46" fill="url(#glow)"/><circle cx="380" cy="250" r="17" fill="#f2feff" stroke="#8ef0ff" stroke-width="3"/>`,
);

// Mặt trăng xám nhỏ + hành tinh xanh có lục địa, mây, quầng khí.
front.push(
  `<circle cx="870" cy="76" r="30" fill="#c9c6dc" stroke="${INK}" stroke-width="3"/><circle cx="860" cy="66" r="7" fill="#a29fbb"/><circle cx="882" cy="86" r="9" fill="#a29fbb"/><circle cx="856" cy="92" r="4" fill="#a29fbb"/>`,
);
front.push(
  `<circle cx="1050" cy="230" r="108" fill="none" stroke="#8ef0ff" stroke-opacity=".35" stroke-width="10"/>` +
    `<circle cx="1050" cy="230" r="96" fill="#3f8ee8"/>` +
    `<g clip-path="url(#cBlue)">` +
    `<path d="M970 170Q1000 140 1040 160Q1070 180 1050 210Q1010 230 990 210Q960 200 970 170ZM1060 250Q1100 230 1130 260Q1150 300 1110 320Q1080 300 1060 250ZM960 270Q990 260 1000 290Q990 320 960 310Z" fill="#5fcf7a" stroke="#2f7f52" stroke-width="3"/>` +
    `<path d="M960 236Q1010 222 1060 238M1000 150Q1050 136 1100 150M1040 290Q1090 280 1140 296" fill="none" stroke="#fff" stroke-opacity=".75" stroke-width="7" stroke-linecap="round"/>` +
    `<path d="M1100 140A96 96 0 0 1 1060 326A110 110 0 0 0 1100 140Z" fill="${INK}" fill-opacity=".35"/></g>` +
    `<circle cx="1050" cy="230" r="96" fill="none" stroke="${INK}" stroke-width="3.4"/>` +
    `<path d="M984 176Q1004 148 1036 142" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" stroke-opacity=".8"/>`,
);

// Hành tinh khí tím có vết bão, lấp ló mép phải.
front.push(
  bands(
    1210,
    560,
    168,
    ["#c3a6ff", "#9a7ae0", "#e0b8ff", "#8a64cc", "#d6a8f0", "#a07ce4"],
    "cGas",
    8,
  ) +
    `<g clip-path="url(#cGas)"><ellipse cx="1110" cy="600" rx="34" ry="18" fill="#ff8fb8" stroke="${INK}" stroke-width="3"/><ellipse cx="1110" cy="600" rx="16" ry="8" fill="#ffc2dc"/></g>` +
    `<circle cx="1210" cy="560" r="168" fill="none" stroke="${INK}" stroke-width="3.6"/>` +
    `<path d="M1070 470Q1092 430 1130 410" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" stroke-opacity=".7"/>`,
);

// Trạm không gian giữa trên.
front.push(station(620, 150));

// Vệ tinh nhỏ mép trái.
front.push(
  `<g transform="translate(86 420) rotate(-20)" stroke="${INK}" stroke-width="3" stroke-linejoin="round">` +
    `<path d="M-60 -12H-22V12H-60ZM22 -12H60V12H22Z" fill="#3b5fc0"/><path d="M-48 -12V12M-35 -12V12M35 -12V12M48 -12V12" stroke="#8ec5ff" stroke-width="2"/>` +
    `<path d="M-22 0H22" stroke-width="4"/><rect x="-14" y="-16" width="28" height="32" rx="4" fill="#ffd166"/>` +
    `<path d="M0 -16V-30" stroke-width="3"/><circle cx="0" cy="-32" r="5" fill="#ff5d73"/></g>`,
);

// Thiên thạch rải rác.
for (const [ax, ay, ar] of [
  [470, 330, 22],
  [850, 390, 16],
  [60, 610, 18],
  [530, 880, 20],
  [1150, 870, 16],
  [790, 560, 12],
  [960, 470, 14],
  [700, 300, 10],
] as const) {
  front.push(asteroid(ax, ay, ar));
}

// Hành tinh vành cam góc dưới trái: nửa vành sau → thân sọc → nửa vành trước.
const ringBack = `M10 740A220 46 0 0 1 450 740`;
const ringFront = `M10 740A220 46 0 0 0 450 740`;
front.push(
  `<g transform="rotate(-12 230 740)" fill="none" stroke-linecap="round">` +
    `<path d="${ringBack}" stroke="${INK}" stroke-width="24"/><path d="${ringBack}" stroke="#ffe0a3" stroke-width="18"/><path d="${ringBack}" stroke="#d99a5a" stroke-width="5"/></g>` +
    bands(
      230,
      740,
      112,
      ["#ffd166", "#f4a259", "#ffe0a3", "#e8873e", "#ffc27a", "#d9733a"],
      "cRing",
      6,
    ) +
    `<circle cx="230" cy="740" r="112" fill="none" stroke="${INK}" stroke-width="3.6"/>` +
    `<path d="M150 680Q170 650 210 638" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" stroke-opacity=".8"/>` +
    `<g transform="rotate(-12 230 740)" fill="none" stroke-linecap="round">` +
    `<path d="${ringFront}" stroke="${INK}" stroke-width="24"/><path d="${ringFront}" stroke="#ffe0a3" stroke-width="18"/><path d="${ringFront}" stroke="#d99a5a" stroke-width="5"/></g>`,
);

// Hành tinh đỏ nhỏ có hố.
front.push(
  `<circle cx="640" cy="800" r="54" fill="#e0674f" stroke="${INK}" stroke-width="3.4"/>` +
    `<circle cx="620" cy="782" r="12" fill="#b84a3a"/><circle cx="662" cy="818" r="15" fill="#b84a3a"/><circle cx="654" cy="772" r="6" fill="#b84a3a"/><circle cx="616" cy="826" r="7" fill="#b84a3a"/>` +
    `<path d="M598 772Q610 752 632 746" fill="none" stroke="#ffc2b0" stroke-width="5" stroke-linecap="round"/>`,
);

front.push(ufo(880, 690));

// Khói tên lửa (sau tên lửa), tên lửa, dây an toàn, phi hành gia.
let puffs = "";
for (let i = 0; i < 6; i++) {
  const d = 186 + i * 30;
  const px = 720 - 0.64 * d + between(-8, 8);
  const py = 430 + 0.77 * d + between(-8, 8);
  puffs += `<circle cx="${r(px)}" cy="${r(py)}" r="${r(26 - i * 3)}"/>`;
}
front.push(`<g fill="#e9e4f7" fill-opacity=".75" stroke="#f6f3ea" stroke-width="3">${puffs}</g>`);
front.push(rocket(720, 430, 40));
front.push(
  `<path d="M272 476C380 560 470 380 470 290S520 180 556 160" fill="none" stroke="${INK}" stroke-width="7" stroke-linecap="round"/>` +
    `<path d="M272 476C380 560 470 380 470 290S520 180 556 160" fill="none" stroke="#ffd166" stroke-width="3.4" stroke-linecap="round"/>`,
);
front.push(astronaut(250, 460, -16));

const svg =
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 900" width="1200" height="900">` +
  `${defs}${back}<g filter="url(#chalk)">${front.join("")}</g></svg>`;

export default svg;
