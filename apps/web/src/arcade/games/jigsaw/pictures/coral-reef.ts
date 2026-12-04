/*
 * Tranh Ghép Tranh "Rạn san hô" (CR-031) — tranh gốc vẽ phấn màu, 1200×900 (4:3).
 *
 * Bố cục: hậu cảnh là mặt nước sáng + tia nắng chéo từ góc trên trái, nước chuyển xanh lá (trái) →
 * tím (phải) và sáng (trên) → sẫm (dưới) để mảnh nào cũng đoán được vị trí. Trung cảnh: đàn cá nhỏ,
 * rùa biển, sứa hồng góc phải, cá nhiều loài. Tiền cảnh: rong hai mép, san hô (cành hồng, não cam,
 * ống vàng, hải quỳ + cá hề, quạt tím), đáy cát có vỏ ốc, sao biển, cua. Bong bóng và phù du rải
 * theo lưới 12×9 để ô 100×100 nào cũng có chi tiết.
 *
 * Chuỗi SVG tự chứa (không ảnh, chữ, font hay biến CSS): web vẽ ra bitmap qua Image + Blob. Mọi chỗ
 * "ngẫu nhiên" dùng LCG seed cố định nên tranh luôn y hệt. Lớp vật thể đi qua bộ lọc phấn (viền
 * rung + hạt phấn), nền nước không lọc để vẽ nhanh.
 */

/** LCG seed cố định: tranh sinh ra luôn giống hệt nhau (không dùng Math.random). */
function makeRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

const rand = makeRng(31120401);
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

const INK = "#1b2440";

/* ---------- Cá ---------- */

type FishLook = {
  body: string;
  fin: string;
  /** Sọc ngang thân (vị trí x theo hệ toạ độ cá). */
  stripes?: readonly number[];
  stripe?: string;
  tall?: boolean;
  /** Quay đầu sang phải. */
  right?: boolean;
  spots?: string;
};

/** Một con cá đặt tại (x, y), cỡ s. */
function fish(x: number, y: number, s: number, o: FishLook): string {
  const sx = o.right ? -s : s;
  return `<g transform="translate(${r(x)} ${r(y)}) scale(${r(sx * 100) / 100} ${r(s * 100) / 100})">${fishShape(s, o)}</g>`;
}

/** Hình cá ở gốc toạ độ: đầu bên trái ở x = −50, đuôi bên phải; nét mực tính theo cỡ s. */
function fishShape(s: number, o: FishLook): string {
  const sw = r(3.4 / s);
  const h = o.tall ? 40 : 25;
  const body = `M-50 0C-40 ${-h * 1.3} 22 ${-h * 1.3} 34 0C22 ${h * 1.3} -40 ${h * 1.3} -50 0Z`;
  const fins = o.tall
    ? `<path d="M-22 ${-h * 0.8}Q4 ${-h * 2} 36 -8Z" fill="${o.fin}"/><path d="M-22 ${h * 0.8}Q4 ${h * 2} 36 8Z" fill="${o.fin}"/>`
    : `<path d="M-22 -20Q-4 -44 22 -18Z" fill="${o.fin}"/>`;
  let stripes = "";
  for (const sxPos of o.stripes ?? []) {
    // Nửa chiều cao thân tại sxPos (xấp xỉ elip) để sọc không lòi ra ngoài.
    const t = (sxPos + 8) / 42;
    const half = r(h * 0.96 * Math.sqrt(Math.max(0, 1 - t * t)));
    stripes += `<path d="M${sxPos} ${-half}Q${sxPos + 7} 0 ${sxPos} ${half}" fill="none" stroke="${o.stripe ?? "#fff"}" stroke-width="${o.tall ? 9 : 7}"/>`;
  }
  let spots = "";
  if (o.spots) {
    spots = `<path d="M-14 -8h0M0 -12h0M8 2h0M-6 8h0M16 -6h0" stroke="${o.spots}" stroke-width="5" stroke-linecap="round"/>`;
  }
  return (
    `<g stroke="${INK}" stroke-width="${sw}" stroke-linejoin="round">` +
    `<path d="M30 0L60 -26Q50 0 60 26Z" fill="${o.fin}"/>${fins}<path d="${body}" fill="${o.body}"/>${stripes}${spots}` +
    `<path d="M-14 6Q-2 4 6 16Q-8 18 -14 6Z" fill="${o.fin}" stroke-width="${r(sw * 0.7)}"/>` +
    `<path d="M-26 ${-h * 0.5}Q-20 0 -26 ${h * 0.5}" fill="none" stroke-opacity=".5"/>` +
    `<path d="M-40 -8Q-20 ${-h} 14 ${-h * 0.75}" fill="none" stroke="#fff" stroke-opacity=".55" stroke-linecap="round"/>` +
    `<circle cx="-35" cy="-6" r="6.5" fill="#fff"/><circle cx="-36.5" cy="-6" r="3" fill="${INK}" stroke="none"/></g>`
  );
}

/** Cá nóc tròn có gai. */
function puffer(x: number, y: number, rad: number): string {
  let spikes = "";
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    const c = Math.cos(a);
    const s = Math.sin(a);
    spikes += `M${r(x + c * rad * 0.92)} ${r(y + s * rad * 0.92)}L${r(x + c * rad * 1.22)} ${r(y + s * rad * 1.22)}`;
  }
  return (
    `<g stroke="${INK}" stroke-width="3.4" stroke-linejoin="round" stroke-linecap="round">` +
    `<path d="${spikes}"/>` +
    `<path d="M${x + rad * 0.85} ${y}l${rad * 0.6} ${-rad * 0.45}q${-rad * 0.15} ${rad * 0.45} 0 ${rad * 0.9}Z" fill="#9fd3c7"/>` +
    `<circle cx="${x}" cy="${y}" r="${rad}" fill="#f2e3b3"/>` +
    `<path d="M${x - rad * 0.95} ${y + rad * 0.15}Q${x} ${y + rad * 1.2} ${x + rad * 0.9} ${y + rad * 0.2}Q${x} ${y + rad * 0.55} ${x - rad * 0.95} ${y + rad * 0.15}Z" fill="#fffbe9"/>` +
    `<path d="M${x - 8} ${y - 18}h0M${x + 10} ${y - 24}h0M${x + 20} ${y - 6}h0M${x + 4} ${y - 6}h0M${x - 14} ${y - 2}h0" stroke="#b5874a" stroke-width="6"/>` +
    `<circle cx="${x - rad * 0.5}" cy="${y - rad * 0.3}" r="8" fill="#fff"/><circle cx="${x - rad * 0.55}" cy="${y - rad * 0.3}" r="4" fill="${INK}"/>` +
    `<path d="M${x - rad * 0.98} ${y + 4}q6 4 0 8" fill="#f7a8b8"/>` +
    `<path d="M${x + 2} ${y + 6}q10 -4 16 6q-10 2 -16 -6Z" fill="#9fd3c7" stroke-width="2.4"/></g>`
  );
}

/* ---------- Sinh vật khác ---------- */

/** Sứa: chuông + xúc tu lượn sóng. */
function jelly(x: number, y: number, s: number, bell: string, light: string): string {
  let tent = "";
  for (const tx of [-40, -22, 22, 40]) {
    tent += `M${tx} 6q-12 30 0 60t0 60t0 50`;
  }
  return (
    `<g transform="translate(${x} ${y}) scale(${s})" stroke-linecap="round" stroke-linejoin="round">` +
    `<path d="${tent}" fill="none" stroke="${bell}" stroke-width="3.5"/>` +
    `<path d="M-12 8q-18 40 4 80t-6 70M12 8q18 40 -4 80t6 70" fill="none" stroke="${light}" stroke-width="9"/>` +
    `<path d="M-12 8q-18 40 4 80t-6 70M12 8q18 40 -4 80t6 70" fill="none" stroke="${bell}" stroke-width="3" stroke-dasharray="6 8"/>` +
    `<path d="M-60 6C-64 -70 64 -70 60 6Q45 16 30 6Q15 16 0 6Q-15 16 -30 6Q-45 16 -60 6Z" fill="${bell}" fill-opacity=".88" stroke="${INK}" stroke-width="3.4"/>` +
    `<path d="M-36 -4C-38 -44 38 -44 36 -4" fill="none" stroke="${light}" stroke-width="4"/>` +
    `<path d="M-14 -22h0M0 -30h0M14 -22h0M-24 -12h0M24 -12h0" stroke="${light}" stroke-width="7"/>` +
    `<path d="M-44 -24Q-34 -50 -8 -54" fill="none" stroke="#fff" stroke-width="4" stroke-opacity=".7"/></g>`
  );
}

/** Rùa biển nhìn từ trên, đầu hướng trái. */
function turtle(x: number, y: number, rot: number, s: number): string {
  let plates = "";
  const hex: Pt[] = [];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    hex.push([Math.cos(a) * 34, Math.sin(a) * 26]);
  }
  for (const [hx, hy] of hex) {
    plates += `M${r(hx)} ${r(hy)}L${r(hx * 2.3)} ${r(hy * 2.1)}`;
  }
  const hexPath = `M${hex.map(([hx, hy]) => `${r(hx)} ${r(hy)}`).join("L")}Z`;
  return (
    `<g transform="translate(${x} ${y}) rotate(${rot}) scale(${s})" stroke="${INK}" stroke-width="3.6" stroke-linejoin="round" stroke-linecap="round">` +
    // Chân sau, đuôi.
    `<path d="M62 30Q98 52 112 82Q80 82 52 50ZM62 -30Q98 -52 112 -82Q80 -82 52 -50ZM96 0l26 -6l-4 12Z" fill="#a9d68a"/>` +
    // Chân trước dài vuốt về sau.
    `<path d="M-48 -40C-58 -92 -8 -140 46 -150C14 -112 4 -74 -8 -46ZM-48 40C-54 84 -14 116 34 124C10 96 2 72 -8 46Z" fill="#a9d68a"/>` +
    `<path d="M-30 -84q10 -4 14 6M-6 -112q10 -4 14 6M-26 78q10 4 14 -6" fill="none" stroke="#5f8f4a" stroke-width="5"/>` +
    // Đầu.
    `<path d="M-88 -12C-100 -42 -152 -40 -162 -10C-164 14 -132 28 -94 16Z" fill="#b9dd94"/>` +
    `<path d="M-120 -24h0M-108 -6h0M-126 6h0M-104 8h0" stroke="#6b9a52" stroke-width="7"/>` +
    `<circle cx="-142" cy="-16" r="7" fill="#fff"/><circle cx="-144" cy="-16" r="3.5" fill="${INK}"/>` +
    `<path d="M-160 2q12 6 24 2" fill="none"/>` +
    // Mai.
    `<ellipse cx="0" cy="0" rx="102" ry="74" fill="#4e9a60"/>` +
    `<ellipse cx="0" cy="0" rx="82" ry="58" fill="#6fbf72" stroke-width="3"/>` +
    `<path d="${hexPath}" fill="#8fd18a"/><path d="${plates}" fill="none"/>` +
    `<path d="M-60 -28h0M-58 30h0M50 -34h0M54 26h0M0 -46h0M2 44h0" stroke="#d8f0a8" stroke-width="9"/>` +
    `<path d="M-70 -50Q-30 -76 30 -70" fill="none" stroke="#fff" stroke-opacity=".6" stroke-width="5"/></g>`
  );
}

/** Sao biển 5 cánh tròn đầu. */
function starfish(x: number, y: number, R: number, rot: number, fill: string): string {
  let d = "";
  for (let i = 0; i < 5; i++) {
    const a = rot + (i / 5) * Math.PI * 2;
    const b = a + Math.PI / 5;
    const tip: Pt = [x + Math.cos(a) * R, y + Math.sin(a) * R];
    const inner: Pt = [x + Math.cos(b) * R * 0.42, y + Math.sin(b) * R * 0.42];
    d += `${i === 0 ? "M" : "L"}${r(tip[0])} ${r(tip[1])}Q${r(x + Math.cos(b) * R * 0.3)} ${r(y + Math.sin(b) * R * 0.3)} ${r(inner[0])} ${r(inner[1])}`;
  }
  let dots = "";
  for (let i = 0; i < 5; i++) {
    const a = rot + (i / 5) * Math.PI * 2;
    dots += `M${r(x + Math.cos(a) * R * 0.55)} ${r(y + Math.sin(a) * R * 0.55)}h0`;
  }
  return `<path d="${d}Z" fill="${fill}" stroke="${INK}" stroke-width="3.4" stroke-linejoin="round"/><path d="${dots}M${x} ${y}h0" stroke="#fff3c4" stroke-width="6" stroke-linecap="round"/>`;
}

/** Vỏ ốc xoắn. */
function snail(x: number, y: number, s: number): string {
  return (
    `<g transform="translate(${x} ${y}) scale(${s})" stroke="${INK}" stroke-width="3.4" stroke-linejoin="round" stroke-linecap="round">` +
    `<path d="M-40 18Q-44 -6 -20 -20L30 -28Q46 -10 34 18Z" fill="#f6c6a8"/>` +
    `<circle cx="-4" cy="-4" r="24" fill="#f2a58e"/>` +
    `<path d="M-4 -4m-16 0a16 16 0 1 1 16 16a10 10 0 1 1 -10 -10a5 5 0 1 1 5 5" fill="none"/>` +
    `<path d="M-20 -14q8 -10 20 -8" fill="none" stroke="#fff" stroke-opacity=".7"/></g>`
  );
}

/** Vỏ sò quạt. */
function scallop(x: number, y: number, s: number, fill: string): string {
  return (
    `<g transform="translate(${x} ${y}) scale(${s})" stroke="${INK}" stroke-width="3.4" stroke-linejoin="round" stroke-linecap="round">` +
    `<path d="M-8 20H8L14 28H-14Z" fill="${fill}"/>` +
    `<path d="M0 22L-36 -6Q-30 -36 0 -40Q30 -36 36 -6Z" fill="${fill}"/>` +
    `<path d="M0 22L-24 -30M0 22L-10 -38M0 22L8 -38M0 22L22 -32" fill="none" stroke-opacity=".6"/></g>`
  );
}

/** Cua đỏ nhỏ. */
function crab(x: number, y: number): string {
  return (
    `<g transform="translate(${x} ${y})" stroke="${INK}" stroke-width="3.4" stroke-linejoin="round" stroke-linecap="round" fill="none">` +
    `<path d="M-22 4l-18 10l-6 14M-24 -2l-22 2l-10 12M22 4l18 10l6 14M24 -2l22 2l10 12"/>` +
    `<path d="M-18 -10l-14 -16M18 -10l14 -16"/>` +
    `<path d="M-32 -26q-16 -2 -16 -16q8 -10 20 -4l-6 8l10 2q2 8 -8 10ZM32 -26q16 -2 16 -16q-8 -10 -20 -4l6 8l-10 2q-2 8 8 10Z" fill="#ef6f5a"/>` +
    `<ellipse cx="0" cy="0" rx="30" ry="18" fill="#ef6f5a"/>` +
    `<path d="M-8 -16v-12M8 -16v-12"/><circle cx="-8" cy="-30" r="5" fill="#fff"/><circle cx="8" cy="-30" r="5" fill="#fff"/>` +
    `<path d="M-8 -30h0M8 -30h0" stroke-width="5"/><path d="M-8 6q8 6 16 0"/>` +
    `<path d="M-16 -6h0M14 -4h0M2 -8h0" stroke="#ffb3a0" stroke-width="6"/></g>`
  );
}

/* ---------- San hô, rong ---------- */

/** San hô cành: phân nhánh đệ quy, mỗi tầng một nét (viền mực vẽ trước). */
function branchCoral(
  x: number,
  y: number,
  len: number,
  width: number,
  color: string,
  tip: string,
): string {
  const levels: string[] = ["", "", "", "", ""];
  const tips: Pt[] = [];
  const grow = (px: number, py: number, angle: number, l: number, depth: number) => {
    const bend = between(-0.25, 0.25);
    const nx = px + Math.cos(angle) * l;
    const ny = py + Math.sin(angle) * l;
    const cx = px + Math.cos(angle + bend) * l * 0.6;
    const cy = py + Math.sin(angle + bend) * l * 0.6;
    levels[depth] += `M${r(px)} ${r(py)}Q${r(cx)} ${r(cy)} ${r(nx)} ${r(ny)}`;
    if (depth >= 4) {
      tips.push([nx, ny]);
      return;
    }
    const spread = between(0.32, 0.55);
    grow(nx, ny, angle - spread, l * between(0.68, 0.8), depth + 1);
    grow(nx, ny, angle + spread, l * between(0.68, 0.8), depth + 1);
  };
  grow(x, y, -Math.PI / 2 + between(-0.1, 0.1), len, 0);
  let outline = "";
  let fill = "";
  levels.forEach((d, depth) => {
    const w = width * 0.72 ** depth;
    outline += `<path d="${d}" stroke-width="${r(w + 6)}"/>`;
    fill += `<path d="${d}" stroke="${color}" stroke-width="${r(w)}"/>`;
  });
  const tipDots = tips.map(([tx, ty]) => `M${r(tx)} ${r(ty)}h0`).join("");
  return (
    `<g fill="none" stroke="${INK}" stroke-linecap="round">${outline}${fill}` +
    `<path d="${tipDots}" stroke="${tip}" stroke-width="${r(width * 0.4)}"/></g>`
  );
}

/** Rong biển: một dải uốn lượn + lá so le. */
function kelp(x: number, top: number, sway: number, color: string, dark: string): string {
  const pts: Pt[] = [];
  const leaves: string[] = [];
  const n = Math.ceil((900 - top) / 50);
  for (let i = 0; i <= n; i++) {
    const yy = 920 - (i * (920 - top)) / n;
    const xx = x + Math.sin(i * 0.7 + sway) * 18 * (i / n + 0.3);
    pts.push([xx, yy]);
    if (i > 0 && i < n) {
      const side = i % 2 === 0 ? 1 : -1;
      leaves.push(
        `M${r(xx)} ${r(yy)}q${side * 26} -6 ${side * 40} -34q${-side * 22} 2 ${-side * 40} 34Z`,
      );
    }
  }
  const stem = smooth(pts);
  return (
    `<g stroke-linecap="round" stroke-linejoin="round">` +
    `<path d="${leaves.join("")}" fill="${color}" stroke="${INK}" stroke-width="3"/>` +
    `<path d="${stem}" fill="none" stroke="${INK}" stroke-width="16"/>` +
    `<path d="${stem}" fill="none" stroke="${dark}" stroke-width="10"/>` +
    `<path d="${leaves.join("")}" fill="none" stroke="#fff" stroke-opacity=".25" stroke-width="2"/></g>`
  );
}

/** Quạt san hô: thân ngắn + tán quạt tròn dựng đứng, lưới gân. */
function fanCoral(bx: number, by: number, R: number): string {
  const ox = bx;
  const oy = by - 40;
  const rim: Pt[] = [];
  for (let i = 0; i <= 14; i++) {
    const a = -Math.PI * (0.84 - (i / 14) * 0.68);
    const rr = R * between(0.9, 1);
    rim.push([ox + Math.cos(a) * rr, oy + Math.sin(a) * rr]);
  }
  const outline = `M${ox - 12} ${oy}L${smooth(rim).slice(1)}L${ox + 12} ${oy}Z`;
  let mesh = "";
  for (const p of rim.filter((_, i) => i % 2 === 0)) {
    mesh += `M${ox} ${oy}Q${r((ox + p[0]) / 2 + between(-12, 12))} ${r((oy + p[1]) / 2)} ${r(p[0])} ${r(p[1])}`;
  }
  for (const k of [0.4, 0.62, 0.82]) {
    const arc: Pt[] = rim.map(([px, py]) => [ox + (px - ox) * k, oy + (py - oy) * k]);
    mesh += smooth(arc);
  }
  return (
    `<g stroke-linejoin="round" stroke-linecap="round">` +
    `<path d="M${bx - 12} ${by}Q${bx - 4} ${by - 20} ${ox - 4} ${oy}H${ox + 4}Q${bx + 4} ${by - 20} ${bx + 12} ${by}Z" fill="#7b4fb8" stroke="${INK}" stroke-width="3.4"/>` +
    `<path d="${outline}" fill="#b07ee8" stroke="${INK}" stroke-width="3.6"/>` +
    `<path d="${mesh}" fill="none" stroke="#ead8ff" stroke-width="2.6"/></g>`
  );
}

/** Cá đuối nhìn từ trên, lượn chéo. */
function stingray(x: number, y: number, rot: number): string {
  return (
    `<g transform="translate(${x} ${y}) rotate(${rot})" stroke="${INK}" stroke-width="3.4" stroke-linejoin="round" stroke-linecap="round">` +
    `<path d="M0 30Q12 70 44 98" fill="none" stroke-width="5"/>` +
    `<path d="M0 -42C30 -42 70 -12 78 6C42 10 22 24 0 36C-22 24 -42 10 -78 6C-70 -12 -30 -42 0 -42Z" fill="#8fa8cc"/>` +
    `<path d="M-40 -4h0M-22 -20h0M0 -8h0M22 -20h0M40 -4h0M-10 14h0M12 14h0" stroke="#e2ecfa" stroke-width="8"/>` +
    `<circle cx="-12" cy="-30" r="4" fill="${INK}"/><circle cx="12" cy="-30" r="4" fill="${INK}"/>` +
    `<path d="M-50 -16Q-26 -36 0 -38" fill="none" stroke="#fff" stroke-opacity=".6" stroke-width="4"/></g>`
  );
}

/** San hô não: vòm cam với rãnh lượn. */
function brainCoral(cx: number, cy: number, rx: number, ry: number): string {
  let grooves = "";
  for (let dy = -ry + 14; dy < ry - 6; dy += 13) {
    const half = rx * Math.sqrt(1 - (dy / ry) ** 2) - 10;
    if (half < 14) continue;
    grooves += wave(cx - half, cx + half - 8, cy + dy, 5, 12);
  }
  return (
    `<path d="M${cx - rx} ${cy}A${rx} ${ry} 0 0 1 ${cx + rx} ${cy}Q${cx} ${cy + ry * 0.5} ${cx - rx} ${cy}Z" fill="#f2a65a" stroke="${INK}" stroke-width="3.6"/>` +
    `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="#f2a65a" stroke="${INK}" stroke-width="3.6"/>` +
    `<path d="${grooves}" fill="none" stroke="#b9652a" stroke-width="3.2" stroke-linecap="round"/>` +
    `<path d="M${cx - rx * 0.7} ${cy - ry * 0.55}Q${cx - rx * 0.2} ${cy - ry * 1.05} ${cx + rx * 0.3} ${cy - ry * 0.85}" fill="none" stroke="#ffe2b8" stroke-width="5" stroke-linecap="round"/>`
  );
}

/** Cụm san hô ống. */
function tubes(x: number, base: number): string {
  const spec: readonly (readonly [number, number, number, string])[] = [
    [0, 150, 22, "#ffd166"],
    [30, 110, 20, "#ffb347"],
    [-28, 92, 18, "#ffe08a"],
    [56, 70, 16, "#ffd166"],
    [-50, 56, 15, "#ffb347"],
  ];
  let s = "";
  for (const [dx, h, w, c] of spec) {
    const tx = x + dx;
    s +=
      `<path d="M${tx - w} ${base}V${base - h}A${w} 8 0 0 1 ${tx + w} ${base - h}V${base}Z" fill="${c}"/>` +
      `<ellipse cx="${tx}" cy="${base - h}" rx="${w - 4}" ry="6" fill="#8a4b2a"/>` +
      `<path d="M${tx - w + 6} ${base - 10}V${base - h + 14}" stroke="#fff3c4" stroke-width="4" stroke-opacity=".8"/>`;
  }
  return `<g stroke="${INK}" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round">${s}</g>`;
}

/** Hải quỳ: chân trụ + xúc tu toả lên. */
function anemone(x: number, base: number): string {
  let tent = "";
  let tips = "";
  for (let i = 0; i < 15; i++) {
    const a = -Math.PI * (0.92 - (i / 14) * 0.84);
    const len = between(58, 80);
    const sx = x + Math.cos(a) * 26;
    const tx = x + Math.cos(a) * len * 1.2;
    const ty = base - 40 + Math.sin(a) * len;
    tent += `M${r(sx)} ${base - 40}Q${r(tx + between(-14, 14))} ${r(ty + 20)} ${r(tx)} ${r(ty)}`;
    tips += `M${r(tx)} ${r(ty)}h0`;
  }
  return (
    `<g stroke-linecap="round" stroke-linejoin="round">` +
    `<path d="${tent}" fill="none" stroke="${INK}" stroke-width="15"/>` +
    `<path d="${tent}" fill="none" stroke="#e86fb0" stroke-width="9"/>` +
    `<path d="${tips}" stroke="#ffd1ea" stroke-width="10"/>` +
    `<path d="M${x - 30} ${base}Q${x - 34} ${base - 30} ${x - 26} ${base - 44}H${x + 26}Q${x + 34} ${base - 30} ${x + 30} ${base}Z" fill="#9b4fa0" stroke="${INK}" stroke-width="3.4"/>` +
    `<path d="M${x - 18} ${base - 8}V${base - 34}M${x} ${base - 6}V${base - 36}M${x + 18} ${base - 8}V${base - 34}" stroke="#c98ad0" stroke-width="4"/></g>`
  );
}

/* ---------- Dựng tranh ---------- */

const defs =
  `<defs>` +
  `<linearGradient id="water" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#aeeeea"/><stop offset=".1" stop-color="#62cdd8"/><stop offset=".5" stop-color="#2b8dbd"/><stop offset=".85" stop-color="#1d5c93"/><stop offset="1" stop-color="#174b7a"/></linearGradient>` +
  `<linearGradient id="side" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#36d39a" stop-opacity=".45"/><stop offset=".42" stop-color="#36d39a" stop-opacity="0"/><stop offset=".6" stop-color="#7d5ad8" stop-opacity="0"/><stop offset="1" stop-color="#7d5ad8" stop-opacity=".5"/></linearGradient>` +
  `<radialGradient id="sun" cx="150" cy="-10" r="330" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#fffbe0" stop-opacity=".85"/><stop offset="1" stop-color="#fffbe0" stop-opacity="0"/></radialGradient>` +
  `<linearGradient id="ray" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".34"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>` +
  `<linearGradient id="sand" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f6dca4"/><stop offset="1" stop-color="#d49a5c"/></linearGradient>` +
  `<linearGradient id="sandSide" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#ff9e8a" stop-opacity=".35"/><stop offset=".5" stop-color="#ff9e8a" stop-opacity="0"/><stop offset="1" stop-color="#ffe066" stop-opacity=".3"/></linearGradient>` +
  `<filter id="chalk" x="0" y="0" width="1200" height="900" filterUnits="userSpaceOnUse">` +
  `<feTurbulence type="fractalNoise" baseFrequency=".022" numOctaves="2" seed="7" result="w"/>` +
  `<feDisplacementMap in="SourceGraphic" in2="w" scale="6" xChannelSelector="R" yChannelSelector="G" result="d"/>` +
  `<feTurbulence type="fractalNoise" baseFrequency=".75" seed="3" result="g"/>` +
  `<feColorMatrix in="g" values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 -2.6 2.05" result="m"/>` +
  `<feComposite in="d" in2="m" operator="in"/></filter>` +
  `</defs>`;

const back: string[] = [];
// Nền nước: dọc sáng → sẫm, ngang xanh lá → tím.
back.push(
  `<rect width="1200" height="900" fill="url(#water)"/><rect width="1200" height="900" fill="url(#side)"/>`,
);
back.push(`<rect width="1200" height="900" fill="url(#sun)"/>`);
// Tia nắng chéo.
let rays = "";
for (const [x0, w] of [
  [60, 60],
  [200, 44],
  [330, 80],
  [520, 50],
  [660, 70],
  [860, 40],
] as const) {
  rays += `M${x0} 0h${w}l${330 + w} 780h${-w * 2.6}Z`;
}
back.push(`<path d="${rays}" fill="url(#ray)"/>`);
// Mặt nước lăn tăn phía trên.
back.push(
  `<path d="${wave(0, 1200, 26, 10, 50)}V0H0Z" fill="#e9fffb" fill-opacity=".55"/>` +
    `<path d="${wave(-25, 1225, 52, 6, 50)}${wave(0, 1200, 78, 5, 60)}${wave(-30, 1200, 104, 4, 70)}" fill="none" stroke="#f2ffff" stroke-opacity=".5" stroke-width="3" stroke-linecap="round"/>`,
);
// Đá ngầm xa (trung cảnh) làm nền cho san hô.
back.push(
  `<path d="M0 660Q90 600 180 630Q260 560 360 610Q430 640 470 700L480 800H0Z" fill="#2c6f86" fill-opacity=".85"/>` +
    `<path d="M700 700Q760 600 860 620Q940 540 1040 590Q1120 560 1200 600V800H690Z" fill="#3b5a8e" fill-opacity=".85"/>` +
    `<path d="M60 650q30 -14 60 0M240 610q24 -12 50 2M800 640q30 -16 60 0M1000 600q30 -14 60 4" fill="none" stroke="#8fd3e0" stroke-opacity=".5" stroke-width="4" stroke-linecap="round"/>`,
);

const front: string[] = [];

// Phù du: chấm nhỏ rải đều mỗi ô 100×100 (3 chấm/ô).
let plankton = "";
for (let row = 0; row < 8; row++) {
  for (let col = 0; col < 12; col++) {
    for (let k = 0; k < 3; k++) {
      plankton += `M${r(col * 100 + between(6, 94))} ${r(row * 100 + between(6, 94))}h0`;
    }
  }
}
front.push(
  `<path d="${plankton}" stroke="#e6fff6" stroke-opacity=".55" stroke-width="4" stroke-linecap="round"/>`,
);

// Rong hai mép: trái xanh lá tươi, phải ô liu.
front.push(kelp(28, 250, 0, "#5fcf7a", "#3a9f58"));
front.push(kelp(92, 360, 1.7, "#7fdc8e", "#43a865"));
front.push(kelp(1110, 320, 0.8, "#b5c25a", "#7f9238"));
front.push(kelp(1168, 230, 2.4, "#a2b84c", "#6f8530"));

// Sứa: to hồng góc phải trên, nhỏ tím phải giữa, nhỏ xanh trái trên.
front.push(jelly(960, 150, 1, "#f58fb8", "#ffd3e4"));
front.push(jelly(1040, 420, 0.55, "#b99cf2", "#e8dcff"));
front.push(jelly(470, 92, 0.48, "#8fd8ff", "#e0f6ff"));

// Thuyền nhỏ nhìn từ dưới nước lên: thân thuyền tối, mái chèo cắm xuống, vòng sóng quanh.
front.push(
  `<g stroke="${INK}" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round">` +
    `<path d="M712 24L628 96" stroke="#c08a52" stroke-width="7"/><path d="M712 24L628 96" fill="none" stroke-width="2"/>` +
    `<ellipse cx="624" cy="102" rx="12" ry="22" transform="rotate(48 624 102)" fill="#d9a066"/>` +
    `<path d="M676 20Q770 70 866 20Z" fill="#36597e"/><path d="M700 28Q770 54 840 28" fill="none" stroke="#7fa6c9" stroke-width="3"/>` +
    `<path d="${wave(640, 900, 34, 4, 26)}" fill="none" stroke="#fff" stroke-opacity=".7" stroke-width="2.6"/></g>`,
);

// Đàn cá nhỏ bạc xanh bơi qua góc trái trên (một hình cá dùng lại bằng <use>).
const SCHOOL = 0.32;
for (const [fx, fy] of [
  [170, 160],
  [240, 135],
  [300, 180],
  [215, 215],
  [360, 150],
  [280, 250],
  [350, 225],
  [150, 260],
  [420, 205],
  [390, 290],
] as const) {
  front.push(`<use href="#sf" x="${fx}" y="${fy}"/>`);
}
const schoolFish = `<g id="sf" transform="scale(${SCHOOL})">${fishShape(SCHOOL, { body: "#c9e6f5", fin: "#7fb3d9", stripes: [-6], stripe: "#5f93c2" })}</g>`;

front.push(turtle(650, 340, -10, 1));
front.push(stingray(615, 540, -24));

// Cá các loài.
front.push(fish(210, 430, 0.85, { body: "#ffd84a", fin: "#ffb627", tall: true, right: true }));
front.push(
  fish(900, 400, 0.85, { body: "#4f86e8", fin: "#ffd84a", stripes: [-8], stripe: "#1f3f8a" }),
);
front.push(
  fish(470, 520, 0.75, {
    body: "#fff3c4",
    fin: "#ffcc4d",
    tall: true,
    right: true,
    stripes: [-24, 2],
    stripe: "#2b2f4a",
  }),
);
front.push(
  fish(780, 500, 0.7, {
    body: "#3fc3b0",
    fin: "#ff8fb8",
    spots: "#d6fff4",
    stripes: [12],
    stripe: "#ff8fb8",
  }),
);
front.push(fish(840, 230, 0.55, { body: "#ff8a5c", fin: "#ffd166", spots: "#ffd1b8" }));
front.push(puffer(1060, 600, 40));

// Cát đáy có hai lớp tông: trái hồng san hô, phải vàng.
const sandTop = `M0 790Q120 760 260 784T560 780T880 772T1200 778V900H0Z`;
front.push(
  `<path d="${sandTop}" fill="url(#sand)" stroke="${INK}" stroke-width="3.6"/><path d="${sandTop}" fill="url(#sandSide)"/>`,
);
front.push(
  `<path d="${wave(20, 520, 828, 6, 34)}${wave(600, 1180, 820, 6, 34)}${wave(-10, 400, 878, 6, 40)}${wave(700, 1200, 880, 6, 40)}" fill="none" stroke="#c18650" stroke-width="3.4" stroke-linecap="round"/>`,
);
let pebbles = "";
const pebbleColors = ["#c98b5e", "#e8c08c", "#a8bcd0", "#e0a0a0", "#b9a3d6"] as const;
for (let i = 0; i < 26; i++) {
  const px = 20 + i * 45 + between(-10, 10);
  const py = between(806, 892);
  const color = pebbleColors[i % pebbleColors.length]!;
  pebbles += `<ellipse cx="${r(px)}" cy="${r(py)}" rx="${r(between(6, 12))}" ry="${r(between(4, 7))}" fill="${color}"/>`;
}
front.push(`<g stroke="${INK}" stroke-width="2.4">${pebbles}</g>`);

// San hô tiền cảnh.
front.push(branchCoral(220, 790, 92, 22, "#ff8fa3", "#ffe0e6"));
front.push(brainCoral(420, 760, 82, 52));
front.push(tubes(590, 790));
front.push(anemone(740, 790));
front.push(
  fish(700, 652, 0.5, { body: "#ff8a2a", fin: "#ff6a1a", stripes: [-24, 8], stripe: "#fff" }),
);
front.push(
  fish(800, 610, 0.42, {
    body: "#ff8a2a",
    fin: "#ff6a1a",
    stripes: [-24, 8],
    stripe: "#fff",
    right: true,
  }),
);
front.push(fanCoral(930, 790, 175));
front.push(branchCoral(1120, 800, 58, 14, "#ef5b5b", "#ffc2b8"));

// Đồ trên cát.
front.push(snail(140, 846, 0.9));
front.push(crab(330, 842));
front.push(scallop(520, 856, 1, "#ffc9a8"));
front.push(starfish(760, 846, 34, -0.3, "#ff9f43"));
front.push(scallop(1010, 862, 0.8, "#f3b4d4"));
front.push(starfish(1140, 870, 22, 0.4, "#ff7f7f"));
front.push(
  `<g stroke="${INK}" stroke-width="3" stroke-linecap="round" fill="none"><path d="M430 880q-6 -24 4 -40M440 880q4 -22 16 -30M880 880q-4 -26 8 -42M892 880q8 -20 22 -24" stroke="#3a9f58" stroke-width="6"/></g>`,
);

// Bong bóng: lưới so le, mỗi ô một bóng, cộng hai chuỗi bóng từ rùa và hải quỳ.
let bubbles = "";
const bubble = (x: number, y: number, rad: number) => {
  bubbles += `<circle cx="${r(x)}" cy="${r(y)}" r="${r(rad)}"/><path d="M${r(x - rad * 0.55)} ${r(y - rad * 0.05)}q${r(rad * 0.1)} ${r(-rad * 0.45)} ${r(rad * 0.5)} ${r(-rad * 0.45)}"/>`;
};
for (let row = 0; row < 8; row++) {
  for (let col = 0; col < 12; col++) {
    if (rand() < 0.2) continue;
    bubble(col * 100 + between(14, 86), row * 100 + between(14, 86), between(5, 11));
  }
}
for (let i = 0; i < 6; i++) bubble(492 - i * 6 + Math.sin(i) * 8, 300 - i * 34, 6 + i * 1.6);
for (let i = 0; i < 5; i++) bubble(744 + Math.sin(i * 1.3) * 10, 690 - i * 40, 5 + i * 1.5);
front.push(
  `<g fill="#e6fbff" fill-opacity=".2" stroke="#f2feff" stroke-width="2.6" stroke-linecap="round">${bubbles}</g>`,
);

const svg =
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 900" width="1200" height="900">` +
  `${defs}<defs>${schoolFish}</defs>${back.join("")}<g filter="url(#chalk)">${front.join("")}</g></svg>`;

export default svg;
