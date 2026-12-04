/**
 * Tranh ghép "Dã ngoại cùng Não Rizz" (CR-031, game Ghép Tranh): các bạn linh vật Brain Rizz đi
 * dã ngoại trên đồi — Não Rizz đứng giữa khăn kẻ ô, Khói, Bắp ngồi quanh khăn, Mochi ôm cà rốt,
 * Bơ và Cam thả diều, Tròn ngồi xích đu, Thông đậu cành, Ộp trên lá sen, Lửa bay cạnh cầu vồng.
 * Tác phẩm gốc của Brain Rizz, vẽ kiểu phấn màu trên giấy.
 *
 * Nhân vật giữ đúng dáng, màu của `components/characters` và `BrainMascot`: markup trong
 * `MASCOTS` là bản tĩnh của các component đó (renderToStaticMarkup, animated = false), đã gọn bớt
 * (thân chung dùng `<use href="#bd">`). Đổi hình nhân vật thì sinh lại các chuỗi này.
 *
 * Bố cục để cắt tới 12×9 mảnh (~100 px) mảnh nào cũng nhận ra chỗ: trên trái cầu vồng + Lửa, trên
 * giữa diều cá + mây, trên phải mặt trời + diều thoi; giữa là đồi nhiều lớp (nhà nhỏ, lối mòn,
 * chùm bóng bay), trái là ao sen có Ộp, phải là cây lớn có xích đu; dưới là khăn dã ngoại kẻ ô,
 * giỏ, đồ ăn và các bạn linh vật, mép dưới là cỏ hoa.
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

const rand = lcg(0xb7a1);
const rr = (a: number, b: number) => a + (b - a) * rand();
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

const INK = "#1f1b3a";
const OUTLINE = `stroke="${INK}" stroke-width="3"`;
/** Thân tròn chung của mọi nhân vật (`BODY_PATH` trong components/characters/specs.tsx). */
const BODY =
  "M100 34C144 34 168 62 168 100C168 128 162 150 150 166C142 178 124 184 100 184C76 184 58 178 50 166C38 150 32 128 32 100C32 62 56 34 100 34Z";

/**
 * Markup tĩnh của nhân vật, khung 200×200 (Não Rizz 220×220): khoá `id:mood` = `<Character id mood
 * animated={false} />` hoặc `<BrainMascot mood />`. `#bd` / `#bo` là thân chung (tô / viền).
 */
const MASCOTS = {
  "brain:grin":
    '<path d="M92 168L88 198M128 168L132 198" stroke="#1f1b3a" stroke-width="7"/><ellipse cx="82" cy="202" rx="15" ry="7" fill="#1f1b3a"/><ellipse cx="138" cy="202" rx="15" ry="7" fill="#1f1b3a"/><path d="M32 116C18 108 12 92 16 78" fill="none" stroke="#1f1b3a" stroke-width="7"/><circle cx="16" cy="72" r="10" fill="#f7a8b8" stroke="#1f1b3a" stroke-width="5"/><path d="M190 120C202 120 208 110 206 98" fill="none" stroke="#1f1b3a" stroke-width="7"/><circle cx="205" cy="92" r="10" fill="#f7a8b8" stroke="#1f1b3a" stroke-width="5"/><path d="M60 150C30 150 18 125 28 105C12 92 18 62 42 58C44 34 70 22 92 32C104 14 136 14 146 32C170 24 196 42 192 66C212 78 210 110 192 120C198 142 178 160 156 154C146 170 118 172 106 158C94 168 70 166 60 150Z" fill="#f7a8b8" stroke="#1f1b3a" stroke-width="6"/><path d="M66 66C76 56 94 60 96 74M120 46C130 58 148 54 154 66M110 36C104 52 114 60 108 76M150 140C160 134 172 140 174 130M48 116C56 124 70 118 76 128M168 84C178 84 184 92 182 100" fill="none" stroke="#d9687f" stroke-width="4"/><path d="M62 92L42 86M160 92L180 86" stroke="#1f1b3a" stroke-width="5"/><rect x="60" y="84" width="46" height="30" rx="12" fill="#1f1b3a"/><rect x="114" y="84" width="46" height="30" rx="12" fill="#1f1b3a"/><path d="M106 93C110 88 110 88 114 93" fill="none" stroke="#1f1b3a" stroke-width="5"/><path d="M70 93L80 104M124 93L134 104" stroke="#fff" stroke-width="3.5" opacity="0.85"/><ellipse cx="74" cy="128" rx="10" ry="5.5" fill="#e85d75" opacity="0.5"/><ellipse cx="150" cy="126" rx="10" ry="5.5" fill="#e85d75" opacity="0.5"/><path d="M98 124L126 124C126 140 98 140 98 124Z" fill="#1f1b3a"/><path d="M186 30C189 44 192 47 206 50C192 53 189 56 186 70C183 56 180 53 166 50C180 47 183 44 186 30Z" fill="#ffd166" stroke="#1f1b3a" stroke-width="3"/>',
  "khoi:happy":
    '<path d="M146 168C182 170 198 140 186 112C180 98 166 100 168 114C176 138 166 154 140 156Z" fill="#8e94a7" stroke-width="6" stroke="#1f1b3a"/><use href="#bd" fill="#8e94a7"/><g fill="#fbfbfd"><path d="M100 120C122 120 140 136 142 156C144 174 126 184 100 184C74 184 56 174 58 156C60 136 78 120 100 120Z"/><path d="M100 112C95 96 95 78 100 62C105 78 105 96 100 112Z"/><path d="M100 108C112 108 124 114 125 124C126 134 114 138 100 136C86 138 74 134 75 124C76 114 88 108 100 108Z"/><path d="M84 124C88 119 97 120 99 127C95 132 87 131 84 124Z" fill="#8e94a7"/></g><use href="#bo"/><path d="M33 102L25 108L34 111L27 117L35 118M167 102L175 108L166 111L173 117L165 118" fill="none" stroke-width="4" stroke="#1f1b3a"/><path d="M52 62C46 44 60 32 80 38C74 48 66 56 52 62ZM148 62C154 44 140 32 120 38C126 48 134 56 148 62Z" fill="#7d8396" stroke-width="5" stroke="#1f1b3a"/><path d="M76 121L56 117M76 127L56 128M124 121L144 117M124 127L144 128" stroke-width="2.5" opacity="0.55" stroke="#1f1b3a"/><ellipse cx="62" cy="124" rx="9" ry="5" fill="#f4a3b4" opacity="0.85"/><ellipse cx="138" cy="124" rx="9" ry="5" fill="#f4a3b4" opacity="0.85"/><path d="M64 106C68 95 84 95 88 106M112 106C116 95 132 95 136 106" fill="none" stroke="#1f1b3a" stroke-width="5"/><path d="M95 115L105 115L100 121Z" fill="#4b4558" stroke-width="2.5" stroke="#1f1b3a"/><path d="M88 123C90 140 110 140 112 123C106 127 94 127 88 123Z" fill="#8a3a4a" stroke="#1f1b3a" stroke-width="3.5"/><path d="M94 132C97 138 103 138 106 132C103 129 97 129 94 132Z" fill="#f27d93"/><ellipse cx="40" cy="96" rx="13" ry="11" fill="#fbfbfd" stroke="#1f1b3a" stroke-width="5"/><ellipse cx="160" cy="96" rx="13" ry="11" fill="#fbfbfd" stroke="#1f1b3a" stroke-width="5"/><ellipse cx="72" cy="184" rx="16" ry="8" fill="#fbfbfd" stroke="#1f1b3a" stroke-width="5"/><ellipse cx="128" cy="184" rx="16" ry="8" fill="#fbfbfd" stroke="#1f1b3a" stroke-width="5"/><path d="M28 19C29.1 26.7 31.3 28.9 39 30C31.3 31.1 29.1 33.3 28 41C26.9 33.3 24.7 31.1 17 30C24.7 28.9 26.9 26.7 28 19Z" fill="#ffd166" stroke="#1f1b3a" stroke-width="2.5"/><path d="M172 14C173 21 175 23 182 24C175 25 173 27 172 34C171 27 169 25 162 24C169 23 171 21 172 14Z" fill="#ffd166" stroke="#1f1b3a" stroke-width="2.5"/><path d="M100 4C100.7 8.9 102.1 10.3 107 11C102.1 11.7 100.7 13.1 100 18C99.3 13.1 97.9 11.7 93 11C97.9 10.3 99.3 8.9 100 4Z" fill="#ffd166" stroke="#1f1b3a" stroke-width="2.5"/>',
  "bo:happy":
    '<path d="M146 162C176 160 194 134 186 106C182 94 168 96 170 108C174 128 164 144 142 148Z" fill="#fffaf3" stroke-width="6" stroke="#1f1b3a"/><use href="#bd" fill="#fffaf3"/><path d="M140 142C152 140 162 152 158 166C148 170 136 160 140 142Z" fill="#f2b277"/><path d="M62 60C68 46 84 40 94 44C90 56 80 66 64 72ZM138 60C132 46 116 40 106 44C110 56 120 66 136 72Z" fill="#f6cf9f"/><use href="#bo"/><path d="M62 48C42 46 26 64 28 90C29 104 36 114 46 116C50 116 52 112 50 106C48 96 52 84 58 74C64 64 68 54 62 48ZM138 48C158 46 174 64 172 90C171 104 164 114 154 116C150 116 148 112 150 106C152 96 148 84 142 74C136 64 132 54 138 48Z" fill="#f2b277" stroke-width="5" stroke="#1f1b3a"/><path d="M34 98L31 106M40 104L38 112M166 98L169 106M160 104L162 112" stroke-width="3" stroke="#1f1b3a"/><ellipse cx="64" cy="124" rx="9" ry="5" fill="#f7a8b8" opacity="0.85"/><ellipse cx="136" cy="124" rx="9" ry="5" fill="#f7a8b8" opacity="0.85"/><path d="M64 106C68 95 84 95 88 106M112 106C116 95 132 95 136 106" fill="none" stroke="#1f1b3a" stroke-width="5"/><path d="M92 113C92 108 108 108 108 113C108 118 103 121 100 121C97 121 92 118 92 113Z" fill="#c98676" stroke-width="3" stroke="#1f1b3a"/><ellipse cx="97" cy="111.5" rx="2.2" ry="1.3" fill="#fff"/><g transform="translate(0 -1)"><path d="M88 123C90 140 110 140 112 123C106 127 94 127 88 123Z" fill="#8a3a4a" stroke="#1f1b3a" stroke-width="3.5"/><path d="M94 132C97 138 103 138 106 132C103 129 97 129 94 132Z" fill="#f27d93"/></g><ellipse cx="40" cy="96" rx="13" ry="11" fill="#fffaf3" stroke="#1f1b3a" stroke-width="5"/><ellipse cx="160" cy="96" rx="13" ry="11" fill="#fffaf3" stroke="#1f1b3a" stroke-width="5"/><ellipse cx="72" cy="184" rx="16" ry="8" fill="#fffaf3" stroke="#1f1b3a" stroke-width="5"/><ellipse cx="128" cy="184" rx="16" ry="8" fill="#fffaf3" stroke="#1f1b3a" stroke-width="5"/><path d="M28 19C29.1 26.7 31.3 28.9 39 30C31.3 31.1 29.1 33.3 28 41C26.9 33.3 24.7 31.1 17 30C24.7 28.9 26.9 26.7 28 19Z" fill="#ffd166" stroke="#1f1b3a" stroke-width="2.5"/><path d="M172 14C173 21 175 23 182 24C175 25 173 27 172 34C171 27 169 25 162 24C169 23 171 21 172 14Z" fill="#ffd166" stroke="#1f1b3a" stroke-width="2.5"/><path d="M100 4C100.7 8.9 102.1 10.3 107 11C102.1 11.7 100.7 13.1 100 18C99.3 13.1 97.9 11.7 93 11C97.9 10.3 99.3 8.9 100 4Z" fill="#ffd166" stroke="#1f1b3a" stroke-width="2.5"/>',
  "mochi:idle":
    '<path d="M70 52C58 30 56 8 68 4C80 0 86 24 86 48ZM130 52C142 30 144 8 132 4C120 0 114 24 114 48Z" fill="#fdfaf6" stroke-width="5" stroke="#1f1b3a"/><path d="M72 44C65 30 64 14 69 10C75 9 79 26 79 44ZM128 44C135 30 136 14 131 10C125 9 121 26 121 44Z" fill="#f7a8b8"/><circle cx="160" cy="166" r="12" fill="#fdfaf6" stroke-width="5" stroke="#1f1b3a"/><use href="#bd" fill="#fdfaf6"/><use href="#bo"/><ellipse cx="62" cy="122" rx="9" ry="5" fill="#f7a8b8" opacity="0.85"/><ellipse cx="138" cy="122" rx="9" ry="5" fill="#f7a8b8" opacity="0.85"/><g><ellipse cx="78" cy="104" rx="6" ry="7.5" fill="#1f1b3a"/><circle cx="76" cy="101" r="2.2" fill="#fff"/><ellipse cx="122" cy="104" rx="6" ry="7.5" fill="#1f1b3a"/><circle cx="120" cy="101" r="2.2" fill="#fff"/></g><path d="M96 114L104 114L100 119Z" fill="#f27d93" stroke-width="2.5" stroke="#1f1b3a"/><g transform="translate(0 -2)"><path d="M91 125C93 130 98 130 100 126C102 130 107 130 109 125" fill="none" stroke="#1f1b3a" stroke-width="3.5"/></g><path d="M86 150C94 144 106 150 104 160L86 180C82 182 78 178 80 174Z" fill="#f2a541" stroke-width="4" stroke="#1f1b3a"/><path d="M96 148C92 138 98 134 101 142M100 150C106 140 112 142 108 150" fill="none" stroke="#3bb273" stroke-width="4.5"/><ellipse cx="88" cy="166" rx="12" ry="9" fill="#fdfaf6" stroke="#1f1b3a" stroke-width="4"/><ellipse cx="112" cy="166" rx="12" ry="9" fill="#fdfaf6" stroke="#1f1b3a" stroke-width="4"/><ellipse cx="72" cy="184" rx="16" ry="8" fill="#fdfaf6" stroke="#1f1b3a" stroke-width="5"/><ellipse cx="128" cy="184" rx="16" ry="8" fill="#fdfaf6" stroke="#1f1b3a" stroke-width="5"/>',
  "bap:happy":
    '<path d="M82 182L76 194M82 182L82 195M82 182L88 194M118 182L112 194M118 182L118 195M118 182L124 194" stroke="#f2a541" stroke-width="5"/><use href="#bd" fill="#ffd166"/><path d="M100 130C124 130 140 146 138 164C136 178 120 182 100 182C80 182 64 178 62 164C60 146 76 130 100 130Z" fill="#ffe29a"/><use href="#bo"/><path d="M38 112C26 120 24 140 36 148C42 142 46 128 38 112ZM162 112C174 120 176 140 164 148C158 142 154 128 162 112Z" fill="#f6c04f" stroke-width="5" stroke="#1f1b3a"/><path d="M94 38C88 24 96 18 100 32C102 18 112 20 106 38" fill="#ffd166" stroke-width="4.5" stroke="#1f1b3a"/><ellipse cx="64" cy="120" rx="9" ry="5" fill="#f7a8b8" opacity="0.85"/><ellipse cx="136" cy="120" rx="9" ry="5" fill="#f7a8b8" opacity="0.85"/><path d="M68 106C72 95 88 95 92 106M108 106C112 95 128 95 132 106" fill="none" stroke="#1f1b3a" stroke-width="5"/><path d="M90 116L100 106L110 116L100 128Z" fill="#f2a541" stroke="#1f1b3a" stroke-width="3.5"/><path d="M90 116L100 120L110 116" fill="#8a3a4a" stroke="#1f1b3a" stroke-width="2.5"/><path d="M28 19C29.1 26.7 31.3 28.9 39 30C31.3 31.1 29.1 33.3 28 41C26.9 33.3 24.7 31.1 17 30C24.7 28.9 26.9 26.7 28 19Z" fill="#ffd166" stroke="#1f1b3a" stroke-width="2.5"/><path d="M172 14C173 21 175 23 182 24C175 25 173 27 172 34C171 27 169 25 162 24C169 23 171 21 172 14Z" fill="#ffd166" stroke="#1f1b3a" stroke-width="2.5"/><path d="M100 4C100.7 8.9 102.1 10.3 107 11C102.1 11.7 100.7 13.1 100 18C99.3 13.1 97.9 11.7 93 11C97.9 10.3 99.3 8.9 100 4Z" fill="#ffd166" stroke="#1f1b3a" stroke-width="2.5"/>',
  "cam:happy":
    '<g><path d="M144 170C184 172 200 136 182 104C176 94 164 98 166 110C172 132 164 150 140 154Z" fill="#f08a3c" stroke-width="6" stroke="#1f1b3a"/><path d="M166 110C164 98 176 94 182 104C186 112 184 120 178 126C174 120 170 116 166 110Z" fill="#fffaf3" stroke-width="5" stroke="#1f1b3a"/></g><path d="M48 72L54 22L92 46ZM152 72L146 22L108 46Z" fill="#f08a3c" stroke-width="5" stroke="#1f1b3a"/><path d="M57 60L60 34L82 47ZM143 60L140 34L118 47Z" fill="#fff1e0"/><use href="#bd" fill="#f08a3c"/><path d="M36 108C58 112 82 112 100 126C118 112 142 112 164 108C162 148 134 166 100 166C66 166 38 148 36 108Z" fill="#fffaf3"/><use href="#bo"/><ellipse cx="62" cy="124" rx="9" ry="5" fill="#f7a8b8" opacity="0.85"/><ellipse cx="138" cy="124" rx="9" ry="5" fill="#f7a8b8" opacity="0.85"/><path d="M66 104C70 93 86 93 90 104M110 104C114 93 130 93 134 104" fill="none" stroke="#1f1b3a" stroke-width="5"/><ellipse cx="100" cy="122" rx="6" ry="4.5" fill="#1f1b3a"/><g transform="translate(0 5)"><path d="M88 123C90 140 110 140 112 123C106 127 94 127 88 123Z" fill="#8a3a4a" stroke="#1f1b3a" stroke-width="3.5"/><path d="M94 132C97 138 103 138 106 132C103 129 97 129 94 132Z" fill="#f27d93"/></g><ellipse cx="40" cy="96" rx="13" ry="11" fill="#5a3a2e" stroke="#1f1b3a" stroke-width="5"/><ellipse cx="160" cy="96" rx="13" ry="11" fill="#5a3a2e" stroke="#1f1b3a" stroke-width="5"/><ellipse cx="72" cy="184" rx="16" ry="8" fill="#5a3a2e" stroke="#1f1b3a" stroke-width="5"/><ellipse cx="128" cy="184" rx="16" ry="8" fill="#5a3a2e" stroke="#1f1b3a" stroke-width="5"/><path d="M28 19C29.1 26.7 31.3 28.9 39 30C31.3 31.1 29.1 33.3 28 41C26.9 33.3 24.7 31.1 17 30C24.7 28.9 26.9 26.7 28 19Z" fill="#ffd166" stroke="#1f1b3a" stroke-width="2.5"/><path d="M172 14C173 21 175 23 182 24C175 25 173 27 172 34C171 27 169 25 162 24C169 23 171 21 172 14Z" fill="#ffd166" stroke="#1f1b3a" stroke-width="2.5"/><path d="M100 4C100.7 8.9 102.1 10.3 107 11C102.1 11.7 100.7 13.1 100 18C99.3 13.1 97.9 11.7 93 11C97.9 10.3 99.3 8.9 100 4Z" fill="#ffd166" stroke="#1f1b3a" stroke-width="2.5"/>',
  "tron:idle":
    '<circle cx="58" cy="48" r="17" fill="#2e2a3a" stroke-width="5" stroke="#1f1b3a"/><circle cx="142" cy="48" r="17" fill="#2e2a3a" stroke-width="5" stroke="#1f1b3a"/><use href="#bd" fill="#fdfdfd"/><use href="#bo"/><ellipse cx="76" cy="104" rx="15" ry="11.5" transform="rotate(-28 76 104)" fill="#2e2a3a"/><ellipse cx="124" cy="104" rx="15" ry="11.5" transform="rotate(28 124 104)" fill="#2e2a3a"/><ellipse cx="58" cy="128" rx="9" ry="5" fill="#f7a8b8" opacity="0.85"/><ellipse cx="142" cy="128" rx="9" ry="5" fill="#f7a8b8" opacity="0.85"/><g><circle cx="78" cy="103" r="5" fill="#fff"/><circle cx="79" cy="103.5" r="3" fill="#1f1b3a"/><circle cx="122" cy="103" r="5" fill="#fff"/><circle cx="123" cy="103.5" r="3" fill="#1f1b3a"/></g><path d="M94 117C94 113 106 113 106 117C106 121 102 123 100 123C98 123 94 121 94 117Z" fill="#1f1b3a"/><g transform="translate(0 3)"><path d="M91 125C93 130 98 130 100 126C102 130 107 130 109 125" fill="none" stroke="#1f1b3a" stroke-width="3.5"/></g><ellipse cx="88" cy="166" rx="12" ry="9" fill="#2e2a3a" stroke="#1f1b3a" stroke-width="4"/><ellipse cx="112" cy="166" rx="12" ry="9" fill="#2e2a3a" stroke="#1f1b3a" stroke-width="4"/><ellipse cx="72" cy="184" rx="16" ry="8" fill="#2e2a3a" stroke="#1f1b3a" stroke-width="5"/><ellipse cx="128" cy="184" rx="16" ry="8" fill="#2e2a3a" stroke="#1f1b3a" stroke-width="5"/>',
  "op:idle":
    '<use href="#bd" fill="#45a356"/><path d="M100 126C126 126 144 144 142 162C140 178 122 184 100 184C78 184 60 178 58 162C56 144 74 126 100 126Z" fill="#d7efa8"/><g fill="#33874a"><circle cx="44" cy="126" r="6"/><circle cx="155" cy="116" r="7"/><circle cx="154" cy="140" r="4.5"/><circle cx="52" cy="146" r="4"/></g><use href="#bo"/><g fill="#45a356" stroke-width="5" stroke="#1f1b3a"><circle cx="68" cy="56" r="24"/><circle cx="132" cy="56" r="24"/></g><circle cx="68" cy="57" r="16" fill="#fff"/><circle cx="132" cy="57" r="16" fill="#fff"/><ellipse cx="54" cy="98" rx="9" ry="5" fill="#f7a8b8" opacity="0.85"/><ellipse cx="146" cy="98" rx="9" ry="5" fill="#f7a8b8" opacity="0.85"/><g><ellipse cx="68" cy="58" rx="6" ry="7.5" fill="#1f1b3a"/><circle cx="66" cy="55" r="2.2" fill="#fff"/><ellipse cx="132" cy="58" rx="6" ry="7.5" fill="#1f1b3a"/><circle cx="130" cy="55" r="2.2" fill="#fff"/></g><ellipse cx="93" cy="90" rx="2.6" ry="2" fill="#1f1b3a"/><ellipse cx="107" cy="90" rx="2.6" ry="2" fill="#1f1b3a"/><path d="M70 104C84 118 116 118 130 104" fill="none" stroke-width="4" stroke="#1f1b3a"/><ellipse cx="88" cy="166" rx="12" ry="9" fill="#45a356" stroke="#1f1b3a" stroke-width="4"/><ellipse cx="112" cy="166" rx="12" ry="9" fill="#45a356" stroke="#1f1b3a" stroke-width="4"/><ellipse cx="72" cy="184" rx="16" ry="8" fill="#45a356" stroke="#1f1b3a" stroke-width="5"/><ellipse cx="128" cy="184" rx="16" ry="8" fill="#45a356" stroke="#1f1b3a" stroke-width="5"/>',
  "thong:idle":
    '<path d="M80 182L74 193M80 182L80 195M80 182L86 193M120 182L114 193M120 182L120 195M120 182L126 193" stroke="#f2a541" stroke-width="5"/><use href="#bd" fill="#9a6a48"/><path d="M100 128C124 128 142 146 140 164C138 178 120 184 100 184C80 184 62 178 60 164C58 146 76 128 100 128Z" fill="#e8c9a0"/><circle cx="74" cy="98" r="26" fill="#f8e6c8"/><circle cx="126" cy="98" r="26" fill="#f8e6c8"/><use href="#bo"/><path d="M58 58C50 46 44 32 42 18C56 24 70 34 80 44ZM142 58C150 46 156 32 158 18C144 24 130 34 120 44Z" fill="#74492f" stroke-width="5" stroke="#1f1b3a"/><path d="M36 106C22 120 22 148 38 160C46 148 48 124 36 106ZM164 106C178 120 178 148 162 160C154 148 152 124 164 106Z" fill="#74492f" stroke-width="5" stroke="#1f1b3a"/><path d="M84 152C88 158 94 158 98 152M102 152C106 158 112 158 116 152M93 166C97 172 103 172 107 166" fill="none" stroke-width="3" opacity="0.45" stroke="#1f1b3a"/><ellipse cx="56" cy="126" rx="9" ry="5" fill="#f4a3b4" opacity="0.85"/><ellipse cx="144" cy="126" rx="9" ry="5" fill="#f4a3b4" opacity="0.85"/><g><circle cx="74" cy="98" r="12" fill="#f2a33a" stroke="#1f1b3a" stroke-width="4"/><circle cx="74" cy="99" r="6.5" fill="#1f1b3a"/><circle cx="71" cy="95" r="2.8" fill="#fff"/><circle cx="126" cy="98" r="12" fill="#f2a33a" stroke="#1f1b3a" stroke-width="4"/><circle cx="126" cy="99" r="6.5" fill="#1f1b3a"/><circle cx="123" cy="95" r="2.8" fill="#fff"/></g><path d="M90 116L100 108L110 116L100 125Z" fill="#f2a541" stroke="#1f1b3a" stroke-width="3.5"/><path d="M91 116L109 116" stroke="#1f1b3a" stroke-width="2.5"/>',
  "lua:happy":
    '<g><path d="M46 88C34 72 20 60 6 56C10 66 10 76 12 84C18 82 24 84 26 90C32 88 38 92 38 98C42 98 46 104 46 112Z" fill="#c9b6fb" stroke-width="5" stroke="#1f1b3a"/></g><g><path d="M154 88C166 72 180 60 194 56C190 66 190 76 188 84C182 82 176 84 174 90C168 88 162 92 162 98C158 98 154 104 154 112Z" fill="#c9b6fb" stroke-width="5" stroke="#1f1b3a"/></g><g><path d="M144 168C176 170 192 148 186 122C184 114 174 114 175 124C178 142 166 152 142 152Z" fill="#9566e2" stroke-width="6" stroke="#1f1b3a"/><g><path d="M181 120C169 117 168 102 177 91C178 99 183 100 184 93C195 101 195 117 181 120Z" fill="#ff8a3d" stroke-width="4" stroke="#1f1b3a"/><path d="M181 115C176 113 176 106 179 102C181 106 184 107 185 104C188 109 187 114 181 115Z" fill="#ffd166"/></g></g><use href="#bd" fill="#9566e2"/><path d="M100 142C120 142 136 151 138 164C139 178 122 184 100 184C78 184 61 178 62 164C64 151 80 142 100 142Z" fill="#ffe08a"/><path d="M100 108C118 108 130 116 130 126C130 137 116 142 100 142C84 142 70 137 70 126C70 116 82 108 100 108Z" fill="#bb9df3"/><use href="#bo"/><path d="M66 50C58 38 58 22 66 12C70 24 78 32 86 40ZM134 50C142 38 142 22 134 12C130 24 122 32 114 40Z" fill="#ffd166" stroke-width="5" stroke="#1f1b3a"/><path d="M72 156C90 161 110 161 128 156M74 169C90 174 110 174 126 169" fill="none" stroke="#e0a93a" stroke-width="3"/><ellipse cx="58" cy="120" rx="9" ry="5" fill="#ff9ec4" opacity="0.85"/><ellipse cx="142" cy="120" rx="9" ry="5" fill="#ff9ec4" opacity="0.85"/><path d="M64 104C68 93 84 93 88 104M112 104C116 93 132 93 136 104" fill="none" stroke="#1f1b3a" stroke-width="5"/><ellipse cx="93" cy="117" rx="2.6" ry="2" fill="#1f1b3a"/><ellipse cx="107" cy="117" rx="2.6" ry="2" fill="#1f1b3a"/><g transform="translate(0 4)"><path d="M88 123C90 140 110 140 112 123C106 127 94 127 88 123Z" fill="#8a3a4a" stroke="#1f1b3a" stroke-width="3.5"/><path d="M94 132C97 138 103 138 106 132C103 129 97 129 94 132Z" fill="#f27d93"/></g><ellipse cx="40" cy="96" rx="13" ry="11" fill="#9566e2" stroke="#1f1b3a" stroke-width="5"/><ellipse cx="160" cy="96" rx="13" ry="11" fill="#9566e2" stroke="#1f1b3a" stroke-width="5"/><ellipse cx="72" cy="184" rx="16" ry="8" fill="#9566e2" stroke="#1f1b3a" stroke-width="5"/><ellipse cx="128" cy="184" rx="16" ry="8" fill="#9566e2" stroke="#1f1b3a" stroke-width="5"/><path d="M28 19C29.1 26.7 31.3 28.9 39 30C31.3 31.1 29.1 33.3 28 41C26.9 33.3 24.7 31.1 17 30C24.7 28.9 26.9 26.7 28 19Z" fill="#ffd166" stroke="#1f1b3a" stroke-width="2.5"/><path d="M172 14C173 21 175 23 182 24C175 25 173 27 172 34C171 27 169 25 162 24C169 23 171 21 172 14Z" fill="#ffd166" stroke="#1f1b3a" stroke-width="2.5"/><path d="M100 4C100.7 8.9 102.1 10.3 107 11C102.1 11.7 100.7 13.1 100 18C99.3 13.1 97.9 11.7 93 11C97.9 10.3 99.3 8.9 100 4Z" fill="#ffd166" stroke="#1f1b3a" stroke-width="2.5"/>',
} as const;

/** Đặt nhân vật: khung gốc 200×200 (Não Rizz 220×220), (x, y) là góc trên trái, `s` là tỉ lệ. */
function mascot(id: keyof typeof MASCOTS, x: number, y: number, s: number, flip = false): string {
  const m = flip
    ? `matrix(${-s} 0 0 ${s} ${f(x + 200 * s)} ${f(y)})`
    : `matrix(${s} 0 0 ${s} ${f(x)} ${f(y)})`;
  return `<g transform="${m}">${MASCOTS[id]}</g>`;
}

const DEFS = `<defs>
<filter id="ch" x="-20" y="-20" width="${W + 40}" height="${H + 40}" filterUnits="userSpaceOnUse" color-interpolation-filters="sRGB">
<feTurbulence type="fractalNoise" baseFrequency="0.04" numOctaves="2" seed="23" result="w"/>
<feDisplacementMap in="SourceGraphic" in2="w" scale="5" xChannelSelector="R" yChannelSelector="G" result="d"/>
<feTurbulence type="fractalNoise" baseFrequency="0.8" numOctaves="1" seed="13" result="g"/>
<feColorMatrix in="g" values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 -3 2.6" result="m"/>
<feComposite in="d" in2="m" operator="in"/>
</filter>
<linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
<stop offset="0" stop-color="#84cbef"/><stop offset=".7" stop-color="#cdeef4"/><stop offset="1" stop-color="#f1f7dc"/>
</linearGradient>
<linearGradient id="meadow" x1="0" y1="0" x2="0" y2="1">
<stop offset="0" stop-color="#9fd27c"/><stop offset="1" stop-color="#62ad5a"/>
</linearGradient>
<radialGradient id="sun"><stop offset=".3" stop-color="#fff4c2" stop-opacity=".9"/><stop offset="1" stop-color="#fff4c2" stop-opacity="0"/></radialGradient>
<pattern id="gingham" width="44" height="44" patternUnits="userSpaceOnUse" patternTransform="rotate(-6)"><path d="M0 0h44v44H0z" fill="#fff6f0"/><path d="M0 0h22v44H0zM0 0h44v22H0z" fill="#e85d75" opacity=".5"/></pattern>
<pattern id="wicker" width="12" height="10" patternUnits="userSpaceOnUse"><path d="M0 0h12v10H0z" fill="#d9a35a"/><path d="M0 5q3-4 6 0t6 0M6 0v10" fill="none" stroke="#a8722f" stroke-width="2"/></pattern>
<path id="bd" d="${BODY}"/>
<path id="bo" d="${BODY}" fill="none" stroke="${INK}" stroke-width="6"/>
<g id="cup"><path d="M-12-20h24l-3 20h-18z" fill="#fffaf0" stroke="${INK}" stroke-width="2.5"/><path d="M-10-14h20" stroke-width="5"/></g>
<g id="cake"><path d="M-14-10h28l-4 14h-20z" fill="#f2a541" stroke="${INK}" stroke-width="2.5"/><path d="M-16-10q0-16 16-16t16 16z" stroke="${INK}" stroke-width="2.5"/><circle cy="-28" r="5" fill="#e8404a"/><path d="M-6-14h0M2-18h0M8-13h0" stroke="#fffaf0" stroke-width="3" stroke-linecap="round"/></g>
<g id="fl"><path d="M0 0v18" stroke="#3f8a40" stroke-width="2.5"/><path d="M-7-3a5 5 0 1 1 7-5a5 5 0 1 1 7 5a5 5 0 1 1-4 8h-6a5 5 0 1 1-4-8z"/><circle r="3.5" fill="#ffd166"/></g>
</defs>`;

// ---------- Trời: cầu vồng, mặt trời, mây, diều ----------

function sky(): string {
  const o: string[] = [path(rect(-20, -20, W + 40, 560), 'fill="url(#sky)"')];
  o.push(path(ell(1090, 92, 240), 'fill="url(#sun)"'));
  // tia nắng gợn sóng
  let rays = "";
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2 + 0.2;
    const c = Math.cos(a);
    const s = Math.sin(a);
    rays += `M${f(1090 + 60 * c)} ${f(92 + 60 * s)}q${f(14 * c - 8 * s)} ${f(14 * s + 8 * c)} ${f(30 * c)} ${f(30 * s)}`;
  }
  o.push(path(rays, line("#ffbf47", 7, 0.85)));
  o.push(path(ell(1090, 92, 46), fill("#ffd166")));
  o.push(path("M1068 76q10-14 28-14", line("#fff8dc", 5)));

  // cầu vồng bảy dải
  const bands = ["#e85d75", "#f2a541", "#ffd166", "#7fd1ae", "#4d9de0", "#7768ae", "#b07cd8"];
  bands.forEach((c, i) => {
    const r = 380 - i * 13;
    o.push(path(`M${430 - r} 560A${r} ${r} 0 0 1 ${430 + r} 560`, line(c, 14, 0.85)));
  });
  o.push(path("M64 520A366 366 0 0 1 300 190", line("#ffffff", 3, 0.6)));

  for (const [cx, cy, s] of [
    [190, 70, 0.8],
    [640, 64, 1],
    [880, 196, 0.7],
    [70, 420, 0.9],
    [800, 430, 0.8],
    [400, 300, 0.45],
    [470, 40, 0.45],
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
  let birds = "";
  for (let i = 0; i < 16; i++) {
    // nửa đầu bay dải trên cùng, nửa sau rải giữa trời
    const x = i < 8 ? 300 + i * 70 + rr(-15, 15) : rr(480, 1000);
    const y = i < 8 ? rr(24, 110) : rr(110, 330);
    const s = rr(6, 10);
    birds += `M${f(x - s)} ${f(y)}q${f(s / 2)} ${f(-s * 0.5)} ${f(s)} 0q${f(s / 2)} ${f(-s * 0.5)} ${f(s)} 0`;
  }
  o.push(path(birds, line("#55506e", 2.6)));

  // khinh khí cầu sọc góc trên trái
  o.push(path("M44 116l10 26M96 116l-10 26", line("#6b5a7a", 2)));
  o.push(path(ell(70, 80, 40, 46), fill("#ffd166")));
  o.push(path("M70 34q-22 46 0 92q22-46 0-92z", fill("#e85d75")));
  o.push(path("M36 60q-10 20 0 40M104 60q10 20 0 40", line("#4d9de0", 8)));
  o.push(path("M52 142h36l-4 18h-28z", `fill="#c08a4b" ${OUTLINE}`));
  return o.join("");
}

/** Diều thoi bốn màu, đuôi nơ; dây thả xuống (x1, y1). */
function diamondKite(x: number, y: number, x1: number, y1: number): string {
  const o = [
    path(
      `M${x} ${y + 56}Q${f((x + x1) / 2 + 60)} ${f((y + y1) / 2)} ${x1} ${y1}`,
      line("#6b5a7a", 2),
    ),
  ];
  o.push(path(`M${x} ${y - 50}L${x - 38} ${y}L${x} ${y}z`, fill("#e85d75")));
  o.push(path(`M${x} ${y - 50}L${x + 38} ${y}L${x} ${y}z`, fill("#ffd166")));
  o.push(path(`M${x} ${y + 56}L${x - 38} ${y}L${x} ${y}z`, fill("#4d9de0")));
  o.push(path(`M${x} ${y + 56}L${x + 38} ${y}L${x} ${y}z`, fill("#7fd1ae")));
  o.push(path(`M${x} ${y - 50}V${y + 56}M${x - 38} ${y}H${x + 38}`, line("#5b3a22", 3)));
  o.push(path(`M${x} ${y + 56}q-30 30-6 60q20 30-10 60`, line("#6b5a7a", 2)));
  let bows = "";
  for (const [bx, by] of [
    [x - 14, y + 86],
    [x - 4, y + 118],
    [x - 14, y + 150],
  ] as const) {
    bows += `M${bx} ${by}l-10-7v14zM${bx} ${by}l10-7v14z`;
  }
  o.push(path(bows, fill("#f2a541")));
  return o.join("");
}

/** Diều cá chép: thân dài sọc màu, mắt tròn, đuôi tua. */
function fishKite(x: number, y: number, x1: number, y1: number): string {
  const o = [
    path(
      `M${x - 50} ${y}Q${f((x + x1) / 2 - 40)} ${f((y + y1) / 2 + 40)} ${x1} ${y1}`,
      line("#6b5a7a", 2),
    ),
  ];
  o.push(
    path(`M${x - 56} ${y}q46-40 112-12l26-20-4 32 4 32-26-20q-66 28-112-12z`, fill("#ff9ec4")),
  );
  o.push(
    path(
      `M${x - 20} ${y - 22}q8 22 0 44M${x + 10} ${y - 24}q8 24 0 48M${x + 38} ${y - 18}q6 18 0 36`,
      line("#e85d75", 5),
    ),
  );
  o.push(path(`M${x + 82} ${y - 20}l18-8M${x + 82} ${y + 20}l18 8`, line("#ffd166", 5)));
  o.push(path(ell(x - 34, y - 4, 9), `fill="#fffaf0" ${OUTLINE}`));
  o.push(path(ell(x - 32, y - 4, 4), fill(INK)));
  return o.join("");
}

// ---------- Đồi, nhà nhỏ, cây, ao ----------

function hills(): string {
  const o: string[] = [];
  o.push(path("M-20 470Q140 380 320 440T700 420T1000 400T1220 420V700H-20z", fill("#a9d6a2")));
  let far = "";
  for (let i = 0; i < 40; i++) far += dot(rr(-10, 1210), rr(440, 470));
  o.push(path(far, line("#7fb787", 12)));
  o.push(path("M-20 540Q200 450 460 500T900 470T1220 500V720H-20z", fill("#86c46e")));
  // nhà nhỏ mái đỏ trên đồi xa
  o.push(path("M880 470v-40h56v40z", `fill="#fff1d6" ${OUTLINE}`));
  o.push(path("M872 434l36-30 36 30z", `fill="#e85d75" ${OUTLINE}`));
  o.push(path(rect(902, 446, 12, 24), fill("#8a5a34")));
  o.push(path(rect(884, 440, 12, 12), fill("#8fd0f2")));
  // lối mòn ngoằn ngoèo từ nhà xuống
  o.push(path("M908 472Q860 500 760 520T560 580T420 650", line("#f3e2b0", 26)));
  o.push(path("M908 472Q860 500 760 520T560 580T420 650", line("#e3c98e", 3, 0.7)));
  // cụm cây tròn, luống hoa trên đồi
  let crowns = "";
  let trunks = "";
  for (const [x, y, r] of [
    [140, 500, 26],
    [176, 508, 20],
    [560, 470, 22],
    [700, 470, 18],
    [1000, 452, 22],
    [330, 470, 16],
  ] as const) {
    trunks += `M${x} ${y + r}v${f(r * 0.9)}`;
    crowns += ell(x, y, r, r * 1.1);
  }
  o.push(path(trunks, line("#8a6248", 6)));
  o.push(path(crowns, fill("#4f9a5a")));
  let patch = "";
  let patch2 = "";
  for (let i = 0; i < 60; i++) {
    const x = rr(-10, 1210);
    const y = rr(500, 600);
    if (i % 2) patch += dot(x, y);
    else patch2 += dot(x, y);
  }
  o.push(path(patch, line("#ffd166", 7)));
  o.push(path(patch2, line("#f7a8b8", 7)));
  return o.join("");
}

/** Ao sen góc trái: mặt nước, lá sen, bông súng, cỏ nến; Ộp ngồi trên lá. */
function pond(): string {
  const o: string[] = [];
  o.push(path("M-30 610Q120 580 250 640Q300 700 220 760Q100 800-30 770z", fill("#6fb6d8")));
  let rip = "";
  for (let i = 0; i < 14; i++) {
    const x = rr(0, 220);
    const y = rr(620, 760);
    rip += `M${f(x)} ${f(y)}q10-4 20 0`;
  }
  o.push(path(rip, line("#d6f0ff", 2.5, 0.8)));
  let pads = "";
  for (const [x, y, r] of [
    [60, 690, 30],
    [170, 650, 22],
    [190, 730, 26],
    [20, 640, 18],
  ] as const) {
    pads += `M${x} ${y}l${f(r)} -4A${r} ${f(r * 0.5)} 0 1 0 ${x + r} ${y + 4}z`;
  }
  o.push(path(pads, fill("#4f9a5a")));
  o.push(
    path("M150 648l-8-12 8 4 8-4z", fill("#ff9ec4")) + path(dot(150, 644), line("#ffd166", 5)),
  );
  // cỏ nến ven ao
  o.push(path("M240 760V610M256 770V630M226 768V640", line("#5f8a3a", 4)));
  o.push(path("M240 612v28M256 632v26M226 642v24", line("#8a5a34", 9)));
  o.push(mascot("op:idle", 14, 594, 0.46));
  return o.join("");
}

/** Cây lớn bên phải: tán, cành có Thông đậu, xích đu dây thừng có Tròn ngồi. */
function bigTree(): string {
  const o: string[] = [];
  o.push(
    path("M1110 700q16-60 8-170q-6-90 10-170l40 4q-14 80-4 170q8 110 30 166z", fill("#8a6248")),
  );
  o.push(path("M1126 380q-80-20-150-14", line("#8a6248", 16)));
  o.push(path("M1140 420q40-30 80-30", line("#8a6248", 12)));
  let dark = "";
  let mid = "";
  let light = "";
  for (let i = 0; i < 18; i++) {
    const cx = rr(960, 1230);
    const cy = rr(190, 360);
    const r = rr(40, 64);
    if (i < 6) dark += ell(cx, cy, r);
    else if (i < 12) mid += ell(cx + 4, cy - 8, r * 0.8);
    else light += ell(cx - 6, cy - 14, r * 0.55);
  }
  o.push(path(dark, fill("#3f8a4e")));
  o.push(path(mid, fill("#5aa85c")));
  o.push(path(light, fill("#86c46e")));
  let leaves = "";
  let fruit = "";
  for (let i = 0; i < 50; i++) {
    const x = rr(950, 1220);
    const y = rr(170, 380);
    if (i % 4 === 0) fruit += dot(x, y);
    else leaves += `M${f(x)} ${f(y)}q7-7 14 0q-7 7-14 0z`;
  }
  o.push(path(leaves, fill("#2f7a40", 0.8)));
  o.push(path(fruit, line("#ffd166", 10)));
  o.push(mascot("thong:idle", 1104, 292, 0.42));
  // xích đu
  o.push(path("M1000 372V520M1076 370V520", line("#c99a5a", 4)));
  o.push(mascot("tron:idle", 980, 424, 0.5));
  o.push(path(rect(988, 514, 100, 12), `fill="#a8722f" ${OUTLINE}`));
  return o.join("");
}

// ---------- Bãi cỏ, khăn, giỏ, đồ ăn ----------

function meadow(): string {
  const o: string[] = [path("M-20 600Q300 560 600 590T1220 580V920H-20z", 'fill="url(#meadow)"')];
  let blades = "";
  let blades2 = "";
  for (let i = 0; i < 380; i++) {
    const x = rr(-10, W + 10);
    const y = rr(600, 905);
    const h = rr(6, 14) * (0.7 + (y - 600) / 400);
    const d = `M${f(x)} ${f(y)}l${f(rr(-3, 3))} ${f(-h)}`;
    if (i % 2) blades += d;
    else blades2 += d;
  }
  o.push(path(blades, line("#3f8a40", 2.5)));
  o.push(path(blades2, line("#c4e89a", 2.2, 0.8)));
  return o.join("");
}

function flowers(): string {
  const colors = ["#ff9ec4", "#ffd166", "#fffaf0", "#b07cd8", "#e85d75"];
  const spots: readonly [number, number][] = [
    [30, 830],
    [80, 870],
    [140, 820],
    [200, 880],
    [1050, 860],
    [1110, 800],
    [1160, 870],
    [1020, 790],
    [470, 890],
    [820, 892],
    [300, 610],
    [560, 600],
  ];
  return spots
    .map(([x, y], i) => `<use href="#fl" x="${x}" y="${y}" fill="${colors[i % colors.length]}"/>`)
    .join("");
}

function blanket(): string {
  const o: string[] = [];
  const shape = "M330 650L900 640L1010 880L240 890z";
  o.push(path("M326 662L906 652L1018 896L234 904z", fill("#3f8a40", 0.35)));
  o.push(path(shape, 'fill="url(#gingham)"'));
  o.push(path(shape, line("#c7405a", 4)));
  let fringe = "";
  for (let x = 250; x < 1004; x += 14) fringe += `M${x} ${f(885 + ((x - 240) / 770) * -10)}v12`;
  o.push(path(fringe, line("#e85d75", 3)));
  return o.join("");
}

function basket(x: number, y: number): string {
  const o: string[] = [];
  // dây bóng bay buộc vào quai giỏ
  const balloons: readonly [number, number, string][] = [
    [x - 70, y - 300, "#e85d75"],
    [x - 20, y - 340, "#ffd166"],
    [x + 34, y - 310, "#4d9de0"],
    [x + 6, y - 260, "#7fd1ae"],
    [x - 48, y - 236, "#b07cd8"],
  ];
  let strings = "";
  for (const [bx, by] of balloons)
    strings += `M${x} ${y - 60}Q${f((bx + x) / 2 + 10)} ${f((by + y) / 2)} ${bx} ${by + 34}`;
  o.push(path(strings, line("#6b5a7a", 1.8)));
  for (const [bx, by, c] of balloons) {
    o.push(path(`${ell(bx, by, 26, 32)}M${bx - 5} ${by + 36}h10l-5-6z`, fill(c)));
    o.push(path(`M${bx - 12} ${by - 14}q4-10 12-12`, line("#ffffff", 4, 0.7)));
  }
  o.push(path(`M${x - 46} ${y - 30}Q${x} ${y - 100} ${x + 46} ${y - 30}`, line("#a8722f", 8)));
  o.push(path(`M${x - 60} ${y - 34}h120l-12 64h-96z`, 'fill="url(#wicker)"'));
  o.push(path(`M${x - 60} ${y - 34}h120l-12 64h-96z`, `fill="none" ${OUTLINE}`));
  o.push(path(`M${x - 64} ${y - 40}h128v10h-128z`, `fill="#c08a4b" ${OUTLINE}`));
  // khăn đỏ + bánh mì thò ra khỏi giỏ
  o.push(path(`M${x + 10} ${y - 40}l50-46 12 10-44 44z`, `fill="#e9b36a" ${OUTLINE}`));
  o.push(path(`M${x + 34} ${y - 62}l6 6M${x + 46} ${y - 72}l6 6`, line("#a8722f", 2.5)));
  o.push(path(`M${x - 50} ${y - 40}q20-20 50 0z`, fill("#e85d75")));
  return o.join("");
}

function food(): string {
  const o: string[] = [];
  // đĩa dưa hấu
  o.push(path(ell(700, 760, 56, 20), `fill="#fffaf0" ${OUTLINE}`));
  let rind = "";
  let flesh = "";
  let seeds = "";
  for (const [x, y] of [
    [670, 756],
    [702, 750],
    [732, 760],
  ] as const) {
    flesh += `M${x - 18} ${y}L${x} ${y - 30}L${x + 18} ${y}z`;
    rind += `M${x - 19} ${y + 1}h38`;
    seeds += dot(x - 4, y - 8) + dot(x + 4, y - 14) + dot(x, y - 4);
  }
  o.push(path(flesh, fill("#ff6b6b")));
  o.push(path(rind, line("#3f9142", 6)));
  o.push(path(seeds, line(INK, 3)));
  // bánh sandwich tam giác
  o.push(path(ell(560, 820, 50, 18), `fill="#d6efff" ${OUTLINE}`));
  o.push(path("M524 818l30-34 6 36zM566 822l10-40 26 34z", `fill="#ffe9b0" ${OUTLINE}`));
  o.push(path("M530 812l26-28M570 816l8-32", line("#7fc24a", 4)));
  // bánh cupcake, cốc nước cam, bình nước
  o.push(`<use href="#cake" x="820" y="700" fill="#ff9ec4"/>`);
  o.push(`<use href="#cake" x="856" y="716" fill="#fffaf0"/>`);
  o.push(`<use href="#cake" x="806" y="736" fill="#b07cd8"/>`);
  o.push(`<use href="#cup" x="620" y="700" stroke="#f2a541"/>`);
  o.push(`<use href="#cup" x="884" y="790" stroke="#e85d75"/>`);
  o.push(path("M440 830v-50q0-10 10-14v-10h20v10q10 4 10 14v50z", `fill="#ffbf47" ${OUTLINE}`));
  o.push(path("M446 800h28", line("#fff8dc", 5, 0.8)));
  // vài mảnh ghép rơi trên khăn, hộp bánh quy
  const pieces: readonly [number, number, string, number][] = [
    [650, 856, "#4d9de0", -12],
    [706, 838, "#ffd166", 20],
    [748, 866, "#7fd1ae", 5],
    [300, 864, "#b07cd8", -20],
  ];
  for (const [x, y, c, a] of pieces) {
    o.push(
      `<path d="M-14-14h8a6 6 0 1 1 12 0h8v8a6 6 0 1 1 0 12v8h-28z" transform="translate(${x} ${y}) rotate(${a})" fill="${c}" ${OUTLINE}/>`,
    );
  }
  o.push(path("M790 846l64-6 4 34-64 6z", `fill="#4d9de0" ${OUTLINE}`));
  o.push(path(dot(806, 856) + dot(826, 852) + dot(818, 868) + dot(840, 862), line("#c98a4b", 13)));
  o.push(path(dot(806, 856) + dot(826, 852) + dot(818, 868) + dot(840, 862), line("#5b3a22", 3)));
  // bát trái cây
  o.push(path("M340 790q36 40 72 0z", `fill="#4d9de0" ${OUTLINE}`));
  o.push(path(dot(356, 784) + dot(374, 780) + dot(392, 785), line("#e8404a", 16)));
  o.push(path(dot(366, 772) + dot(384, 770), line("#8e5bb8", 12)));
  o.push(path("M376 772q14-14 30-6", line("#ffd84d", 8)));
  return o.join("");
}

function picture(): string {
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">`,
    DEFS,
    `<rect width="${W}" height="${H}" fill="#f6ecd9"/>`,
    `<g filter="url(#ch)" fill="none" stroke-linecap="round" stroke-linejoin="round">`,
    sky(),
    mascot("lua:happy", 150, 150, 0.6),
    path("M120 230h-40M126 256h-30M124 284h-36", line("#ffffff", 4, 0.8)),
    fishKite(600, 240, 545, 606),
    diamondKite(910, 130, 1071, 662),
    hills(),
    bigTree(),
    meadow(),
    pond(),
    blanket(),
    basket(470, 712),
    mascot("khoi:happy", 520, 548, 0.62),
    mascot("brain:grin", 600, 446, 0.92),
    mascot("bap:happy", 770, 556, 0.6),
    food(),
    mascot("mochi:idle", 250, 700, 0.72),
    mascot("bo:happy", 860, 716, 0.7, true),
    mascot("cam:happy", 1046, 606, 0.62),
    flowers(),
    "</g></svg>",
  ].join("");
}

export default picture();
