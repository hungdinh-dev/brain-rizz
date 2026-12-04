/**
 * Tranh ghép "Vườn mèo" (CR-031, game Ghép Tranh): khu vườn ngày nắng với tám chú mèo khác màu,
 * khác tư thế — mèo xám nằm trên cành, mèo mướp đi trên hàng rào, mèo mun ngồi cột rào, mèo trắng
 * trong nhà kính, mèo đen con ló khỏi chậu, mèo xám ngủ trong giỏ, mèo Xiêm vờn cuộn len, mèo tam
 * thể ngồi bãi cỏ. Tác phẩm gốc của Brain Rizz, vẽ kiểu phấn màu trên giấy.
 *
 * Bố cục để cắt tới 12×9 mảnh (~100 px) mảnh nào cũng nhận ra chỗ: trên trái tán cây + nhà chim,
 * trên giữa dây cờ + mây + bướm, trên phải mặt trời + mái nhà kính; giữa là hàng rào nhiều màu sơn
 * (mỗi đoạn một màu), hoa leo, hoa hướng dương, nhà kính có kệ cây; dưới là luống hoa, lối đá, chậu
 * cây, bình tưới và các chú mèo.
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

const rand = lcg(0xca7);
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
const at = (x: number, y: number, s: number, body: string, flip = false) =>
  `<g transform="translate(${f(x)} ${f(y)}) scale(${flip ? -s : s} ${s})">${body}</g>`;

const INK = "#3a2f4a";
const PINK = "#f48fa8";
const LEAF = "#4f9a5a";

const DEFS = `<defs>
<filter id="ch" x="-20" y="-20" width="${W + 40}" height="${H + 40}" filterUnits="userSpaceOnUse" color-interpolation-filters="sRGB">
<feTurbulence type="fractalNoise" baseFrequency="0.04" numOctaves="2" seed="17" result="w"/>
<feDisplacementMap in="SourceGraphic" in2="w" scale="6" xChannelSelector="R" yChannelSelector="G" result="d"/>
<feTurbulence type="fractalNoise" baseFrequency="0.8" numOctaves="1" seed="9" result="g"/>
<feColorMatrix in="g" values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 -3 2.6" result="m"/>
<feComposite in="d" in2="m" operator="in"/>
</filter>
<linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
<stop offset="0" stop-color="#8fd0f2"/><stop offset=".6" stop-color="#cdeef3"/><stop offset="1" stop-color="#f3f7dc"/>
</linearGradient>
<linearGradient id="lawn" x1="0" y1="0" x2="0" y2="1">
<stop offset="0" stop-color="#9fd27c"/><stop offset="1" stop-color="#5faa5a"/>
</linearGradient>
<radialGradient id="sun"><stop offset=".3" stop-color="#fff4c2" stop-opacity=".9"/><stop offset="1" stop-color="#fff4c2" stop-opacity="0"/></radialGradient>
<pattern id="brick" width="24" height="12" patternUnits="userSpaceOnUse"><path d="M0 0h24v12H0z" fill="#c8664a"/><path d="M0 6h24M6 0v6M18 6v6" stroke="#8f4030" stroke-width="1.5"/></pattern>
<g id="tl"><path d="M0 0v-46" stroke="#4f9a5a" stroke-width="3.5"/><path d="M0-22q-14-6-12-20q8 4 12 20zM0-14q14-6 12-20q-8 4-12 20z" fill="#5fae5a"/><path d="M-9-62q-1 14 9 16q10-2 9-16l-5 5-4-7-4 7z"/></g>
<g id="ds"><path d="M0 0v-24" stroke="#4f9a5a" stroke-width="3"/><path d="M0-34l3-9 3 9 9-3-6 7 9 3-9 3 6 7-9-3-3 9-3-9-9 3 6-7-9-3 9-3-6-7z" fill="#fffaf0"/><circle cy="-30" r="5" fill="#ffc93c"/></g>
<g id="pot"><path d="M-22-34h44l-6 34h-32z" fill="#c8664a"/><path d="M-25-40h50v8h-50z" fill="#d97a58"/><path d="M-12-26l-3 20" stroke="#fff" stroke-opacity=".35" stroke-width="3" stroke-linecap="round"/></g>
<g id="bf"><path d="M0 0c-10-14-24-10-20 2c-8 4-6 16 6 10c2-4 8-8 14-12zM0 0c10-14 24-10 20 2c8 4 6 16-6 10c-2-4-8-8-14-12z"/><path d="M-8-4c-4-2-6 2-4 4M8-4c4-2 6 2 4 4" fill="none" stroke="#fff" stroke-opacity=".7" stroke-width="2"/><path d="M0-8v18M0-8l-4-8M0-8l4-8" stroke="${INK}" stroke-width="2.5" stroke-linecap="round"/></g>
</defs>`;

// ---------- Mèo: một hàm vẽ nhiều tư thế, nhiều bộ lông ----------

interface Coat {
  base: string;
  /** sọc mướp / mảng đậm / mặt nạ Xiêm */
  dark: string;
  /** ngực, mõm, bàn chân */
  light: string;
  pattern: "tabby" | "tux" | "calico" | "point" | "solid";
  eye: string;
}

const OUTLINE = `stroke="${INK}" stroke-width="2.5"`;

/** Mặt mèo nhìn thẳng, tâm đầu (0, 0). `asleep` = mắt nhắm cong. */
function catFace(c: Coat, asleep: boolean): string {
  const o: string[] = [];
  if (c.pattern === "point") o.push(path(ell(0, 4, 13, 11), fill(c.dark)));
  if (c.pattern === "tux" || c.pattern === "calico") o.push(path(ell(0, 7, 11, 8), fill(c.light)));
  if (c.pattern === "tabby") o.push(path("M-6-16l2 8M0-18v9M6-16l-2 8", line(c.dark, 2.5)));
  if (c.pattern === "calico") o.push(path("M-20-6q4-12 14-12q-2 8-14 12z", fill(c.dark)));
  if (asleep) o.push(path("M-12 0q4 4 8 0M4 0q4 4 8 0", line(INK, 2.2)));
  else {
    o.push(path(ell(-8, -1, 4.2, 5.2) + ell(8, -1, 4.2, 5.2), fill(c.eye)));
    o.push(path(ell(-8, -1, 1.6, 4.2) + ell(8, -1, 1.6, 4.2), fill(INK)));
    o.push(path(dot(-9, -3) + dot(7, -3), line("#fff", 1.6)));
  }
  o.push(path("M-3 6h6l-3 3z", fill(PINK)));
  o.push(path("M-4 11q2 2 4 0q2 2 4 0", line(INK, 1.6)));
  o.push(
    path(
      "M-11 7h-13M-11 10l-12 4M11 7h13M11 10l12 4",
      line(c.pattern === "solid" && c.base === "#2f2a3a" ? "#d8d2e8" : INK, 1.3, 0.55),
    ),
  );
  return o.join("");
}

/** Hai tai nhọn quanh đầu tâm (0, 0), bán kính ngang `rx`. */
function catEars(c: Coat, rx: number): string {
  const earColor = c.pattern === "point" ? c.dark : c.pattern === "calico" ? c.dark : c.base;
  return (
    path(
      `M${-rx + 2} -8L${-rx + 4} -30L-4 -16zM${rx - 2} -8L${rx - 4} -30L4 -16z`,
      `fill="${earColor}" ${OUTLINE}`,
    ) +
    path(`M${-rx + 6} -12L${-rx + 7} -24L-6 -16zM${rx - 6} -12L${rx - 7} -24L6 -16z`, fill(PINK))
  );
}

/** Mèo ngồi nhìn thẳng, gốc toạ độ ở giữa chân. Cao ~96. */
function catSit(c: Coat): string {
  const o: string[] = [];
  o.push(path("M18-6C46-6 50-32 38-48", line(c.pattern === "point" ? c.dark : c.base, 11)));
  o.push(path("M-24 0C-30-34-16-58 0-58C16-58 30-34 24 0z", `fill="${c.base}" ${OUTLINE}`));
  if (c.pattern === "tux" || c.pattern === "calico") {
    o.push(path("M-10-4C-12-26-6-44 0-46C6-44 12-26 10-4z", fill(c.light)));
  }
  if (c.pattern === "calico") {
    o.push(path(ell(-13, -30, 8, 12), fill(c.dark)) + path(ell(14, -14, 7, 8), fill("#f2a541")));
  }
  if (c.pattern === "tabby") {
    o.push(
      path("M-24-18q7-3 11 2M-25-30q7-3 11 2M24-18q-7-3-11 2M25-30q-7-3-11 2", line(c.dark, 3)),
    );
  }
  const paw =
    c.pattern === "point"
      ? c.dark
      : c.pattern === "tabby" || c.pattern === "solid"
        ? c.base
        : c.light;
  o.push(path(ell(-10, -3, 9, 5.5) + ell(10, -3, 9, 5.5), `fill="${paw}" ${OUTLINE}`));
  o.push(
    `<g transform="translate(0 -70)">${catEars(c, 23)}${path(ell(0, 0, 23, 19), `fill="${c.base}" ${OUTLINE}`)}${catFace(c, false)}</g>`,
  );
  return o.join("");
}

/** Mèo nằm cuộn bánh mì (nhìn ngang, đầu bên phải), gốc ở giữa bụng dưới. */
function catLoaf(c: Coat, asleep: boolean): string {
  const o: string[] = [];
  o.push(path("M-38-4q-12 8 2 10h36", line(c.base, 9)));
  o.push(path(ell(0, -20, 42, 21), `fill="${c.base}" ${OUTLINE}`));
  if (c.pattern === "tabby")
    o.push(path("M-22-38q5 8 1 15M-8-41q5 8 1 15M6-40q5 8 1 15", line(c.dark, 3)));
  o.push(path(ell(26, -3, 9, 4.5), `fill="${c.light}" ${OUTLINE}`));
  o.push(
    `<g transform="translate(32 -38) scale(.85)">${catEars(c, 22)}${path(ell(0, 0, 22, 18), `fill="${c.base}" ${OUTLINE}`)}${catFace(c, asleep)}</g>`,
  );
  return o.join("");
}

/** Mèo đi (nhìn ngang, đầu bên trái), gốc ở giữa chân. */
function catWalk(c: Coat, pounce: boolean): string {
  const o: string[] = [];
  const legC = c.pattern === "point" ? c.dark : c.base;
  const tail = pounce ? "M30-24q24 4 30-12" : "M30-30q22-10 14-42";
  o.push(path(tail, line(legC, 9)));
  o.push(
    path(
      pounce
        ? "M-22 0l-14-12M-12 0v-16M18 0v-18M28 0v-18"
        : "M-24 0v-18M-12 0l4-18M18 0l-4-18M28 0v-18",
      line(legC, 8),
    ),
  );
  o.push(path(ell(0, pounce ? -22 : -28, 36, 15), `fill="${c.base}" ${OUTLINE}`));
  if (c.pattern === "tabby")
    o.push(path("M-14-40q3 8 0 14M-2-42q3 8 0 15M10-41q3 8 0 14M22-38q3 7 0 12", line(c.dark, 3)));
  o.push(
    `<g transform="translate(-38 ${pounce ? -30 : -42}) scale(.8)">${catEars(c, 22)}${path(ell(0, 0, 22, 18), `fill="${c.base}" ${OUTLINE}`)}${catFace(c, false)}</g>`,
  );
  return o.join("");
}

/** Mèo ngủ cuộn tròn (nhìn từ trên), tâm ở giữa. */
function catCurl(c: Coat): string {
  return (
    path(ell(0, 0, 34, 26), `fill="${c.base}" ${OUTLINE}`) +
    path("M-20 18q10 10 30 6", line(c.dark, 3)) +
    path("M-26-4a24 18 0 0 1 40-14M-18 4a16 12 0 0 1 26-10", line(c.dark, 3)) +
    path("M30 6q6 18-22 22q-22 2-36-10", line(c.base, 10)) +
    path("M30 6q6 18-22 22q-22 2-36-10", line(c.dark, 3, 0.6)) +
    `<g transform="translate(16 -4) rotate(-20) scale(.7)">${catEars(c, 22)}${path(ell(0, 0, 22, 18), `fill="${c.base}" ${OUTLINE}`)}${catFace(c, true)}</g>`
  );
}

/** Mèo con ló đầu khỏi miệng chậu: đầu + hai bàn chân bám mép. */
function catPeek(c: Coat): string {
  return (
    `<g transform="translate(0 -14)">${catEars(c, 22)}${path(ell(0, 0, 22, 18), `fill="${c.base}" ${OUTLINE}`)}${catFace(c, false)}</g>` +
    path(ell(-14, 2, 8, 5) + ell(14, 2, 8, 5), `fill="${c.base}" ${OUTLINE}`)
  );
}

const GRAY: Coat = {
  base: "#9aa0b4",
  dark: "#6c7088",
  light: "#e9e7f0",
  pattern: "tabby",
  eye: "#9fd36a",
};
const ORANGE: Coat = {
  base: "#f2a541",
  dark: "#c66a1c",
  light: "#fff1dc",
  pattern: "tabby",
  eye: "#7fc24a",
};
const TUX: Coat = {
  base: "#2f2a3a",
  dark: "#2f2a3a",
  light: "#fffaf0",
  pattern: "tux",
  eye: "#ffd166",
};
const WHITE: Coat = {
  base: "#fffaf0",
  dark: "#d9d2c4",
  light: "#fffaf0",
  pattern: "solid",
  eye: "#4d9de0",
};
const BLACK: Coat = {
  base: "#2f2a3a",
  dark: "#2f2a3a",
  light: "#4a4458",
  pattern: "solid",
  eye: "#ffd166",
};
const SIAMESE: Coat = {
  base: "#f3e3c3",
  dark: "#6b4a3a",
  light: "#f3e3c3",
  pattern: "point",
  eye: "#4d9de0",
};
const CALICO: Coat = {
  base: "#fffaf0",
  dark: "#3a3240",
  light: "#fffaf0",
  pattern: "calico",
  eye: "#7fc24a",
};
const SILVER: Coat = {
  base: "#c9ccd8",
  dark: "#8a8ea4",
  light: "#f0eef4",
  pattern: "tabby",
  eye: "#9fd36a",
};

// ---------- Trời, cây lớn, dây cờ ----------

function sky(): string {
  const o: string[] = [path(rect(-20, -20, W + 40, 480), 'fill="url(#sky)"')];
  o.push(path(ell(1110, 76, 220), 'fill="url(#sun)"'));
  let rays = "";
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2;
    rays += `M${f(1110 + 56 * Math.cos(a))} ${f(76 + 56 * Math.sin(a))}l${f(26 * Math.cos(a))} ${f(26 * Math.sin(a))}`;
  }
  o.push(path(rays, line("#ffc04d", 6, 0.8)));
  o.push(path(ell(1110, 76, 42), fill("#ffd166")));
  o.push(path("M1090 60q10-12 26-12", line("#fff8dc", 5)));
  for (const [cx, cy, s] of [
    [560, 70, 0.9],
    [820, 44, 0.7],
    [690, 250, 0.55],
    [470, 290, 0.45],
    [960, 110, 0.4],
  ] as const) {
    let puff = "";
    for (const [dx, dy, r] of [
      [-50, 8, 24],
      [-20, -8, 32],
      [16, -16, 36],
      [50, 2, 28],
      [0, 10, 28],
    ] as const) {
      puff += ell(cx + dx * s, cy + dy * s, r * s);
    }
    o.push(path(ell(cx, cy + 24 * s, 70 * s, 11 * s), fill("#cfd6f0", 0.8)));
    o.push(path(puff, fill("#fffdf6")));
  }
  return o.join("");
}

function hedgeAndFence(): string {
  const o: string[] = [];
  // hàng rào cây xanh phía sau, lốm đốm hoa
  let d = "M-20 470V350";
  for (let x = -20; x < 860; x += 44) d += `a22 ${f(rr(16, 26))} 0 0 1 44 0`;
  o.push(path(`${d}V470z`, fill("#5c9e5e")));
  let tufts = "";
  let blooms = "";
  for (let i = 0; i < 70; i++) {
    const x = rr(-10, 850);
    const y = rr(345, 420);
    if (i % 3) tufts += dot(x, y);
    else blooms += dot(x, y);
  }
  o.push(path(tufts, line("#7fbf6f", 10, 0.8)));
  o.push(path(blooms, line("#fffaf0", 6)));

  // hàng rào gỗ: mỗi đoạn sáu cọc một màu sơn
  o.push(path(rect(-20, 418, 880, 12) + rect(-20, 494, 880, 12), fill("#d8c9a8")));
  const paints = ["#c8ecd9", "#fff3d6", "#ffd6e0", "#d6e6ff", "#fff1b3", "#e6d6ff"];
  for (let i = 0, x = -14; x < 850; i++, x += 26) {
    const c = paints[Math.floor(i / 6) % paints.length]!;
    o.push(path(`M${x} 530V398l9-12 9 12V530z`, `fill="${c}" ${OUTLINE}`));
  }
  // dây hoa bìm bìm leo đoạn trái, hoa hồng leo đoạn phải
  let vine = "";
  for (let x = 250; x < 520; x += 40) vine += `M${x} 520q14-30-4-60q-14-30 10-56`;
  o.push(path(vine, line("#3f8f4e", 3)));
  let vl = "";
  let mg = "";
  for (let i = 0; i < 24; i++) {
    const x = rr(250, 530);
    const y = rr(400, 520);
    if (i % 2) vl += `M${f(x)} ${f(y)}q6-8 12 0q-6 6-12 0z`;
    else mg += `M${f(x)} ${f(y)}l-7-9h14z`;
  }
  o.push(path(vl, fill(LEAF)));
  o.push(path(mg, fill("#7768ae")));
  let roseLeaf = "";
  let roses = "";
  for (let i = 0; i < 26; i++) {
    const x = rr(660, 840);
    const y = rr(400, 520);
    if (i % 2) roseLeaf += `M${f(x)} ${f(y)}q6-8 12 0q-6 6-12 0z`;
    else roses += dot(x, y);
  }
  o.push(path(roseLeaf, fill("#3f8f4e")));
  o.push(path(roses, line("#e85d75", 12)));
  o.push(path(roses, line("#ff9eb5", 4)));
  return o.join("");
}

/** Cây lớn bên trái: thân, cành, tán nhiều lớp, quả đỏ, nhà chim treo. */
function tree(): string {
  const o: string[] = [];
  o.push(path("M92 660q24-20 30-80q8-120-6-200l46-6q-6 90 2 200q6 60 34 86z", fill("#8a6248")));
  o.push(path("M122 640q2-90 2-210M150 600q-2-80 6-190", line("#6b4630", 3, 0.7)));
  o.push(
    path("M138 360q60-40 120-60M128 330q-40-30-80-80M150 330q30-80 20-140", line("#8a6248", 16)),
  );
  o.push(path("M260 300q40-6 70 10", line("#8a6248", 10)));
  let dark = "";
  let mid = "";
  let light = "";
  for (let i = 0; i < 26; i++) {
    const cx = rr(-30, 400);
    const cy = rr(-20, 300);
    if (cx > 220 && cy > 250) continue;
    const r = rr(40, 70);
    if (i < 9) dark += ell(cx, cy, r);
    else if (i < 18) mid += ell(cx + 4, cy - 6, r * 0.8);
    else light += ell(cx - 6, cy - 12, r * 0.55);
  }
  o.push(path(dark, fill("#3f8a4e")));
  o.push(path(mid, fill("#5aa85c")));
  o.push(path(light, fill("#86c46e")));
  let leaves = "";
  let fruit = "";
  for (let i = 0; i < 90; i++) {
    const x = rr(-10, 400);
    const y = rr(-10, 300);
    if (x > 230 && y > 240) continue;
    if (i % 5 === 0) fruit += dot(x, y);
    else leaves += `M${f(x)} ${f(y)}q7-7 14 0q-7 7-14 0z`;
  }
  o.push(path(leaves, fill("#2f7a40", 0.8)));
  o.push(path(fruit, line("#e8504a", 11)));
  o.push(path(fruit, line("#ffb3a8", 3)));
  // nhà chim treo cành
  o.push(path("M300 306v34", line("#5b3a22", 2)));
  o.push(path("M282 360l18-20 18 20v36h-36z", `fill="#4d9de0" ${OUTLINE}`));
  o.push(path("M276 362l24-26 24 26", line("#e85d75", 6)));
  o.push(path(ell(300, 374, 7), fill(INK)));
  o.push(path("M300 390h10", line("#8a6248", 3)));
  // chim nhỏ đậu mái nhà chim
  o.push(path("M300 336q8-14 22-6q6 4 14 2q-6 8-16 8q-14 2-20-4z", fill("#ffd166")));
  o.push(path("M318 330l6-2", line(INK, 2)) + path(dot(314, 330), line(INK, 3)));
  // mèo xám nằm trên cành
  o.push(at(196, 336, 0.95, catLoaf(GRAY, true)));
  return o.join("");
}

/** Dây cờ đuôi nheo vắt từ cây sang nhà kính. */
function bunting(): string {
  const x0 = 330;
  const y0 = 150;
  const x1 = 1010;
  const y1 = 186;
  const cx = (x0 + x1) / 2;
  const cy = (y0 + y1) / 2 + 70;
  const o = [path(`M${x0} ${y0}Q${cx} ${cy} ${x1} ${y1}`, line("#7a5a3a", 2.5))];
  const colors = ["#e85d75", "#ffd166", "#4d9de0", "#7fd1ae", "#f2a541", "#b07cd8"];
  const n = 22;
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n;
    const u = 1 - t;
    const x = u * u * x0 + 2 * t * u * cx + t * t * x1;
    const y = u * u * y0 + 2 * t * u * cy + t * t * y1;
    o.push(path(`M${f(x - 12)} ${f(y)}h24l-12 26z`, fill(colors[i % colors.length]!)));
  }
  return o.join("");
}

// ---------- Nhà kính ----------

function greenhouse(): string {
  const o: string[] = [];
  const shape = "M846 640V340L1026 176L1210 340V640z";
  // bên trong: nền xanh nhạt, kệ, chậu cây, cây lá to, mèo trắng ngồi kệ
  o.push(path(shape, fill("#bfe3c8")));
  // cây chanh trong chậu lớn + giàn cà chua dựng cọc phía sau kệ
  o.push(path("M1166 640v-180", line("#8a6248", 7)));
  let lemonLeaf = "";
  let lemons = "";
  for (let i = 0; i < 30; i++) {
    const x = rr(1110, 1215);
    const y = rr(300, 470);
    if (i % 3) lemonLeaf += `M${f(x)} ${f(y)}q8-8 16 0q-8 8-16 0z`;
    else lemons += dot(x, y);
  }
  o.push(path(lemonLeaf, fill("#3f8f4e")));
  o.push(path(lemons, line("#ffe14d", 11)));
  let stakes = "";
  let vines = "";
  for (let x = 880; x < 1100; x += 44) {
    stakes += `M${x} 450V${f(rr(330, 370))}`;
    vines += `M${x} 446q-12-24 2-44q12-20-2-44`;
  }
  o.push(path(stakes, line("#a07850", 3)));
  o.push(path(vines, line("#4f9a5a", 5)));
  let ripe = "";
  for (let i = 0; i < 14; i++) ripe += dot(rr(870, 1100), rr(350, 430));
  o.push(path(ripe, line("#e8504a", 8)));
  o.push(path("M846 450H1210M846 548H1210", line("#a07850", 6)));
  let leaves = "";
  let tomato = "";
  for (let x = 870; x < 1200; x += 38) {
    for (const sy of [450, 548]) {
      if (sy === 548 && x > 860 && x < 940) continue;
      o.push(`<use href="#pot" transform="matrix(.5 0 0 .5 ${x} ${sy - 2})"/>`);
      for (let k = 0; k < 5; k++) leaves += dot(x + rr(-12, 12), sy - rr(24, 46));
      if (rand() < 0.5) tomato += dot(x + rr(-8, 8), sy - rr(26, 40));
    }
  }
  o.push(path(leaves, line("#4f9a5a", 11)));
  o.push(path(tomato, line("#e8504a", 7)));
  let mons = "";
  for (const [x, y, a] of [
    [1150, 620, -0.6],
    [1180, 600, -0.2],
    [1130, 590, -1],
  ] as const) {
    const ex = x + Math.cos(a - 1.2) * 70;
    const ey = y + Math.sin(a - 1.2) * 70;
    mons += `M${x} ${y}Q${f(ex - 30)} ${f(ey + 10)} ${f(ex)} ${f(ey)}Q${f(ex + 20)} ${f(ey + 40)} ${x} ${y}z`;
  }
  o.push(path(mons, fill("#2f8a4e")));
  // giỏ treo + dây leo rủ
  let hang = "";
  let hangF = "";
  for (const [hx, top, c] of [
    [1026, 200, "#ff9ec4"],
    [950, 270, "#ffd166"],
    [1104, 270, "#b07cd8"],
  ] as const) {
    o.push(path(`M${hx} ${top}v60`, line("#7a5a3a", 2)));
    o.push(path(`M${hx - 20} ${top + 60}h40l-6 18h-28z`, fill("#c8664a")));
    o.push(
      path(
        `M${hx - 16} ${top + 76}q-6 30 4 50M${hx} ${top + 78}q2 36-6 60M${hx + 16} ${top + 76}q8 30 0 50`,
        line("#3f8f4e", 3),
      ),
    );
    for (let i = 0; i < 10; i++) hang += dot(hx + rr(-22, 22), top + rr(70, 130));
    let fl = "";
    for (let i = 0; i < 5; i++) fl += dot(hx + rr(-18, 18), top + rr(66, 120));
    hangF += path(fl, line(c, 8));
  }
  o.push(path(hang, line("#5fae5a", 8)));
  o.push(hangF);
  o.push(at(902, 548, 0.85, catSit(WHITE)));
  // kính: ánh xanh + vệt phản chiếu chéo
  o.push(path(shape, fill("#e6f7ff", 0.2)));
  let glare = "";
  for (const [x, y] of [
    [880, 400],
    [960, 330],
    [1100, 380],
    [1150, 480],
    [900, 590],
    [1080, 250],
  ] as const) {
    glare += `M${x} ${y}l30-40M${x + 12} ${y + 6}l22-30`;
  }
  o.push(path(glare, line("#ffffff", 4, 0.7)));
  // khung trắng
  let frame = "M846 640V340L1026 176L1210 340V640M846 340H1210M846 450H1210M846 548H1210";
  for (let x = 906; x < 1210; x += 60) frame += `M${x} 340V640`;
  frame += "M926 340L1026 250L1126 340M1026 176V340";
  o.push(path(frame, line("#fffaf0", 7)));
  o.push(path(frame, line(INK, 1.5, 0.35)));
  // cửa mở hé + bậc
  o.push(path("M994 640V470h64v170", line("#fffaf0", 7)));
  o.push(path("M1058 470l24 14v150l-24 6z", `fill="#e6f7ff" ${OUTLINE}`));
  o.push(path(dot(1072, 560), line("#ffd166", 6)));
  o.push(path("M840 628h376v18H840z", 'fill="url(#brick)"'));
  return o.join("");
}

// ---------- Luống hoa, bãi cỏ, đồ vật ----------

function beds(): string {
  const o: string[] = [];
  // đất luống + viền gạch
  o.push(
    path(
      "M220 560h330v118H220zM640 650h200v70H640zM846 650h144v60H846zM1062 650h154v60H1062z",
      fill("#8a5a3a"),
    ),
  );
  let soil = "";
  for (let i = 0; i < 80; i++) {
    const x =
      i < 40 ? rr(225, 545) : i < 55 ? rr(645, 835) : i < 68 ? rr(850, 985) : rr(1066, 1210);
    const y = i < 40 ? rr(566, 674) : rr(656, 706);
    soil += `M${f(x)} ${f(y)}h${f(rr(4, 9))}`;
  }
  o.push(path(soil, line("#5e3a22", 2.5, 0.7)));
  o.push(
    `<path d="M214 676h342v14H214zM634 716h212v14H634zM840 706h156v14H840zM1056 706h160v14H1056z" fill="url(#brick)"/>`,
  );
  // tulip đủ màu, lá oải hương tím
  const tulips = ["#e85d75", "#ffd166", "#ff9ec4", "#f2a541", "#b07cd8"];
  for (let r = 0; r < 3; r++) {
    for (let x = 240 + r * 10; x < 540; x += 30) {
      o.push(
        `<use href="#tl" x="${f(x + rr(-4, 4))}" y="${600 + r * 34}" fill="${pick(tulips)}"/>`,
      );
    }
  }
  // cúc trắng luống giữa
  for (let x = 652; x < 836; x += 26)
    o.push(`<use href="#ds" x="${f(x)}" y="${f(rr(690, 708))}"/>`);
  for (let x = 666; x < 830; x += 34)
    o.push(`<use href="#ds" x="${f(x)}" y="${f(rr(664, 676))}"/>`);
  // oải hương + cúc vạn thọ trước nhà kính
  let lav = "";
  let lavStem = "";
  for (let x = 856; x < 1210; x += 14) {
    if (x > 980 && x < 1072) continue;
    const top = rr(600, 630);
    lavStem += `M${f(x)} 700V${f(top + 20)}`;
    for (let k = 0; k < 5; k++) lav += dot(x + rr(-2, 2), top + k * 5);
  }
  o.push(path(lavStem, line("#5f9a5a", 2.5)));
  o.push(path(lav, line("#9a7fd1", 7)));
  let mari = "";
  for (let x = 862; x < 1210; x += 24) {
    if (x > 970 && x < 1080) continue;
    mari += dot(x + rr(-4, 4), rr(680, 694));
  }
  o.push(path(mari, line("#ff9a2b", 13)));
  o.push(path(mari, line("#ffd166", 5)));
  return o.join("");
}

function sunflowers(): string {
  const o: string[] = [];
  for (const [x, top, s] of [
    [574, 430, 1],
    [618, 380, 1.1],
    [656, 470, 0.85],
  ] as const) {
    o.push(path(`M${x} 700Q${x + 8} ${f((700 + top) / 2)} ${x} ${top}`, line("#4f8a3a", 7)));
    o.push(
      path(
        `M${x + 2} ${f(top + 120)}q30-20 46 6q-26 10-46-6zM${x} ${f(top + 180)}q-30-20-46 6q26 10 46-6z`,
        fill("#5fae5a"),
      ),
    );
    let petals = "";
    for (let k = 0; k < 14; k++) {
      const a = (k / 14) * Math.PI * 2;
      const px = x + Math.cos(a) * 30 * s;
      const py = top + Math.sin(a) * 30 * s;
      petals += `M${f(x + Math.cos(a) * 14 * s)} ${f(top + Math.sin(a) * 14 * s)}L${f(px)} ${f(py)}`;
    }
    o.push(path(petals, line("#ffc93c", 13 * s)));
    o.push(path(ell(x, top, 17 * s), fill("#7a4a24")));
    let seeds = "";
    for (let k = 0; k < 8; k++) seeds += dot(x + rr(-10, 10) * s, top + rr(-10, 10) * s);
    o.push(path(seeds, line("#4a2a14", 3)));
  }
  return o.join("");
}

function lawn(): string {
  const o: string[] = [path("M-20 520H1220V920H-20z", 'fill="url(#lawn)"')];
  // ngọn cỏ đậm nhạt + hoa li ti
  let blades = "";
  let blades2 = "";
  for (let i = 0; i < 420; i++) {
    const x = rr(-10, W + 10);
    const y = rr(530, 905);
    const h = rr(6, 14) * (0.7 + (y - 640) / 400);
    const d = `M${f(x)} ${f(y)}l${f(rr(-3, 3))} ${f(-h)}`;
    if (i % 2) blades += d;
    else blades2 += d;
  }
  o.push(path(blades, line("#3f8a40", 2.5)));
  o.push(path(blades2, line("#c4e89a", 2.2, 0.8)));
  let tiny = "";
  let tinyY = "";
  for (let i = 0; i < 60; i++) {
    const d = dot(rr(0, W), rr(700, 900));
    if (i % 2) tiny += d;
    else tinyY += d;
  }
  o.push(path(tiny, line("#fffaf0", 6)));
  o.push(path(tinyY, line("#ffd166", 5)));
  // lối đá bước tới cửa nhà kính
  let stones = "";
  let shades = "";
  // lối đá vòng từ dưới lên, lách giữa hai luống tới cửa nhà kính
  for (const [x, y, s] of [
    [560, 882, 1.3],
    [604, 846, 1.2],
    [656, 814, 1.1],
    [716, 786, 1.05],
    [784, 764, 1],
    [854, 748, 0.95],
    [922, 740, 0.9],
    [986, 734, 0.85],
    [1026, 694, 0.8],
    [1026, 662, 0.7],
  ] as const) {
    stones += ell(x, y, 38 * s, 14 * s);
    shades += `M${f(x - 20 * s)} ${f(y + 4 * s)}q${f(20 * s)} ${f(6 * s)} ${f(40 * s)} 0`;
  }
  o.push(path(stones, `fill="#cfc8d6" ${OUTLINE}`));
  o.push(path(shades, line("#9a92a8", 3)));
  return o.join("");
}

/** Bình tưới thiếc xanh. */
function wateringCan(x: number, y: number): string {
  return (
    path(`M${x - 30} ${y}v-44h52v44z`, `fill="#4d9de0" ${OUTLINE}`) +
    path(`M${x + 22} ${y - 16}l40-30`, line("#4d9de0", 8)) +
    path(`M${x + 54} ${y - 54}l12 10`, line(INK, 4)) +
    path(`M${x - 20} ${y - 44}q20-36 32 0`, line(INK, 4)) +
    path(`M${x - 22} ${y - 30}h36M${x - 22} ${y - 14}h36`, line("#9fd0ff", 3, 0.8))
  );
}

/** Giỏ mây có mèo ngủ cuộn tròn. */
function basket(x: number, y: number): string {
  return (
    path(ell(x, y, 62, 24), `fill="#c99a5a" ${OUTLINE}`) +
    at(x, y - 10, 0.95, catCurl(SILVER)) +
    path(`M${x - 62} ${y}q62 40 124 0v14q-62 40-124 0z`, `fill="#b07f42" ${OUTLINE}`) +
    path(`M${x - 50} ${y + 14}q50 30 100 0M${x - 56} ${y + 6}q56 34 112 0`, line("#7a5228", 2.5))
  );
}

function yarn(x: number, y: number): string {
  return (
    path(`M${x + 16} ${y + 6}q40 20 70-6q30-20 60 6`, line("#ff6fae", 3)) +
    path(ell(x, y, 20), fill("#ff6fae")) +
    path(
      `M${x - 16} ${y - 6}q16-10 32 4M${x - 18} ${y + 4}q18-12 36 2M${x - 10} ${y + 14}q12-8 26-6`,
      line("#c7307a", 2.5),
    )
  );
}

function pots(): string {
  const o: string[] = [];
  // cụm chậu góc trái dưới: phong lữ đỏ, sen đá, mèo đen con ló khỏi chậu lớn
  o.push(`<use href="#pot" transform="matrix(1.2 0 0 1.2 70 880)"/>`);
  let ger = "";
  let gerF = "";
  for (let k = 0; k < 10; k++) ger += dot(70 + rr(-26, 26), 820 - rr(0, 40));
  for (let k = 0; k < 7; k++) gerF += dot(70 + rr(-22, 22), 806 - rr(0, 44));
  o.push(path(ger, line("#3f8f4e", 16)));
  o.push(path(gerF, line("#e8404a", 11)));
  o.push(`<use href="#pot" transform="matrix(.8 0 0 .8 150 896)"/>`);
  o.push(
    path(
      "M150 862q-14-14-4-26q8 10 4 26zM150 862q14-14 4-26q-8 10-4 26zM150 862q-22-4-24-16q14 0 24 16zM150 862q22-4 24-16q-14 0-24 16z",
      fill("#7fc2a0"),
    ),
  );
  o.push(`<use href="#pot" transform="matrix(1.5 0 0 1.5 236 888)"/>`);
  o.push(at(236, 836, 1, catPeek(BLACK)));
  o.push(path("M198 832h76", line("#d97a58", 12)));
  return o.join("");
}

function butterflies(): string {
  const list: readonly [number, number, number, string][] = [
    [470, 210, 1, "#f2a541"],
    [720, 300, 0.9, "#4d9de0"],
    [420, 470, 0.8, "#ffd166"],
    [770, 600, 0.9, "#ff9ec4"],
    [960, 740, 1, "#b07cd8"],
    [600, 790, 0.8, "#f2a541"],
    [1150, 560, 0.75, "#7fd1ae"],
    [330, 740, 0.8, "#e85d75"],
    [880, 120, 0.8, "#ff9ec4"],
  ];
  return list
    .map(
      ([x, y, s, c]) =>
        `<use href="#bf" transform="matrix(${s} 0 0 ${s} ${x} ${y}) rotate(${f(rr(-25, 25))})" fill="${c}"/>`,
    )
    .join("");
}

/** Bát ăn của mèo, hạt hình cá. */
function bowl(x: number, y: number): string {
  return (
    path(`M${x - 30} ${y - 12}h60l-8 18h-44z`, `fill="#4d9de0" ${OUTLINE}`) +
    path(`M${x - 30} ${y - 12}q30-12 60 0`, fill("#c98a4b")) +
    path(
      `M${x - 14} ${y + 1}q4-5 8 0q-4 5-8 0zM${x + 6} ${y + 1}q4-5 8 0q-4 5-8 0z`,
      fill("#fffaf0"),
    ) +
    path(`M${x - 34} ${y + 10}h68`, line("#3f8a40", 4, 0.4))
  );
}

/** Chậu nước cho chim ở góc trái. */
function birdbath(x: number): string {
  return (
    path(`M${x - 10} 640l4-60h12l4 60z`, `fill="#cfc8d6" ${OUTLINE}`) +
    path(`M${x - 40} 576q40 26 80 0z`, `fill="#cfc8d6" ${OUTLINE}`) +
    path(`M${x - 32} 578h64`, line("#8fd0f2", 5)) +
    path(`M${x + 6} 570q4-18 18-14q8 2 12 0q-4 10-14 12q-10 4-16 2z`, fill("#e85d75")) +
    path(dot(x + 24, 558), line(INK, 3)) +
    path(`M${x + 32} 557l6 1`, line("#f2a541", 3))
  );
}

function picture(): string {
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">`,
    DEFS,
    `<rect width="${W}" height="${H}" fill="#f6ecd9"/>`,
    `<g filter="url(#ch)" fill="none" stroke-linecap="round" stroke-linejoin="round">`,
    sky(),
    bunting(),
    lawn(),
    hedgeAndFence(),
    at(500, 392, 0.9, catWalk(ORANGE, false)),
    at(742, 390, 0.8, catSit(TUX)),
    greenhouse(),
    beds(),
    tree(),
    birdbath(48),
    sunflowers(),
    pots(),
    wateringCan(372, 862),
    basket(486, 790),
    yarn(712, 846),
    bowl(960, 868),
    at(850, 856, 1.1, catWalk(SIAMESE, true)),
    at(1100, 880, 1.25, catSit(CALICO)),
    butterflies(),
    "</g></svg>",
  ].join("");
}

export default picture();
