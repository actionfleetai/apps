// The thirteen animals of the sea deck, one for each rank. Most of them have
// what they stand for: two shells, three stripes, four flippers, five arms, six
// bands, seven tentacles, eight arms, nine spines, ten legs. All are drawn in
// the pixels of a card, 240 × 336; the corner top left is kept for the index.
const eye = (x, y, r = 7, look = 1) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#fff"/><circle cx="${x + look * r * 0.22}" cy="${y + r * 0.08}" r="${r * 0.62}" fill="#1d2433"/><circle cx="${x + look * r * 0.22 - r * 0.2}" cy="${y - r * 0.2}" r="${r * 0.2}" fill="#fff"/>`;
const cheek = (x, y, r = 7, color = '#ff7d6e') => `<ellipse cx="${x}" cy="${y}" rx="${r}" ry="${r * 0.62}" fill="${color}" opacity=".55"/>`;
const smile = (x, y, w = 8, color = '#1d2433') => `<path d="M${x - w} ${y}Q${x} ${y + w * 1.1} ${x + w} ${y}" fill="none" stroke="${color}" stroke-width="3" stroke-linecap="round"/>`;
/** The same on both sides of a line down the middle. */
const both = (x, drawing) => `${drawing}<g transform="translate(${2 * x} 0) scale(-1 1)">${drawing}</g>`;
const stroke = (d, color, width) => `<path d="${d}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/>`;
const fill = (d, color, more = '') => `<path d="${d}" fill="${color}" ${more}/>`;
/** Drawn only inside a shape. */
const within = (id, d, inside) => `<clipPath id="${id}"><path d="${d}"/></clipPath><g clip-path="url(#${id})">${inside}</g>`;
const dots = (list, color, r) => list.map(([x, y, by = 1]) => `<circle cx="${x}" cy="${y}" r="${r * by}" fill="${color}"/>`).join('');

function narwhal() {
  const body = 'M203 196C204 158 176 138 142 140C104 142 84 172 66 184C58 189 50 188 46 184C42 206 52 232 84 246C122 262 172 256 192 230C200 220 203 208 203 196Z';
  return `${fill('M58 186C44 184 30 172 26 156C42 152 56 158 62 168C68 158 84 152 98 158C92 176 76 188 58 190Z', '#4f6fa8')}
    ${fill('M182 150L216 42L198 146Z', '#f7e3b0')}${stroke('M189 138L200 143M194 121L205 125M199 104L209 107M205 86L212 88', '#d9ad5c', 4)}
    ${fill(body, '#7fa3d6')}
    ${within('n', body, `${fill('M40 240C90 220 150 236 204 204V270H40Z', '#eaf2fb')}${dots([[112, 164, 1.2], [130, 156, 0.8], [96, 180], [122, 180, 0.7], [84, 198, 0.8], [104, 200, 0.6], [146, 160, 0.6]], '#5c80b8', 5)}`)}
    ${fill('M126 226C120 244 124 262 138 270C150 258 152 240 146 226Z', '#4f6fa8')}
    ${eye(172, 188, 9)}${cheek(162, 208, 8)}${stroke('M184 207Q191 211 197 206', '#1d2433', 3)}`;
}
function clam() {
  const upper = 'M36 196C34 144 74 106 128 106C182 106 222 144 220 196C196 210 160 214 128 214C96 214 60 210 36 196Z';
  const lower = 'M42 214C52 268 90 292 128 292C166 292 204 268 214 214C184 226 156 228 128 228C100 228 72 226 42 214Z';
  const ribs = (from, to, y) => [-3, -2, -1, 0, 1, 2, 3].map((k) => `M${128 + k * from} ${y[0]}Q${128 + k * (from + to) * 0.56} ${(y[0] + y[1]) / 2} ${128 + k * to} ${y[1]}`).join('');
  return `${fill('M44 200C60 226 196 226 212 200L206 236C176 246 80 246 50 236Z', '#5a2740')}
    ${fill('M58 224C80 210 176 210 198 224C186 244 70 244 58 224Z', '#f7a7b4')}
    ${fill(lower, '#e8806f')}${within('c2', lower, stroke(ribs(6, 27, [298, 214]), '#cf5f55', 5))}
    <circle cx="128" cy="222" r="20" fill="#fff6e8"/><circle cx="121" cy="215" r="7" fill="#fff"/><path d="M112 233A20 20 0 0 0 147 228A24 24 0 0 1 112 233Z" fill="#e9cdbb"/>
    ${fill(upper, '#f59a83')}${within('c1', upper, `${stroke(ribs(7, 30, [100, 216]), '#dd7466', 5)}${fill('M36 190C80 210 176 210 220 190V220H36Z', '#ffc3ac')}`)}
    ${both(128, eye(106, 168, 10, 0))}${cheek(88, 184)}${cheek(168, 184)}${smile(128, 176, 8)}`;
}
function striped() {
  const body = 'M58 212C74 164 122 146 162 160C190 170 208 192 212 212C208 232 190 254 162 264C122 278 74 260 58 212Z';
  return `${fill('M72 212C56 196 40 174 24 170C20 190 26 204 30 212C26 220 20 234 24 254C40 250 56 228 72 212Z', '#f08a24')}
    ${fill('M96 170C104 138 140 122 172 134C166 142 164 152 166 164Z', '#f08a24')}${fill('M104 256C112 284 138 292 158 286C152 278 152 270 156 262Z', '#f08a24')}
    ${fill(body, '#ffc93c')}
    ${within('s', body, `${fill('M58 230C100 258 170 258 212 226V290H50Z', '#ffe07a')}${[84, 116, 148].map((x) => fill(`M${x} 130C${x + 16} 180 ${x + 16} 244 ${x} 290H${x + 15}C${x + 31} 244 ${x + 31} 180 ${x + 15} 130Z`, '#2a6fdb')).join('')}`)}
    ${fill('M128 214C116 206 104 212 98 226C108 238 122 238 132 230Z', '#f08a24')}
    ${eye(186, 200, 10)}${cheek(182, 220, 7)}${stroke('M203 222Q207 220 209 216', '#1d2433', 3)}`;
}
function turtle() {
  const shell = 'M128 134C172 134 196 168 196 204C196 246 166 276 128 276C90 276 60 246 60 204C60 168 84 134 128 134Z';
  return `${both(128, `${fill('M80 162C58 144 34 148 22 172C34 188 56 192 72 190Z', '#5fae62')}${dots([[40, 168], [52, 160, 0.7], [54, 176, 0.8]], '#418a4c', 5)}${fill('M84 256C64 262 54 280 60 298C80 300 98 288 104 270Z', '#5fae62')}`)}
    ${fill('M120 272L128 298L136 272Z', '#5fae62')}
    ${fill('M128 74C150 74 160 92 158 112C157 128 146 146 128 146C110 146 99 128 98 112C96 92 106 74 128 74Z', '#74c274')}
    ${fill(shell, '#8a5a34')}
    ${within('t', shell, `${fill('M128 146C166 146 184 174 184 204C184 238 160 264 128 264C96 264 72 238 72 204C72 174 90 146 128 146Z', '#b57a42')}
      ${stroke('M128 176L154 191V221L128 236L102 221V191ZM128 176V130M154 191L196 166M154 221L196 246M128 236V280M102 221L60 246M102 191L60 166', '#8a5a34', 6)}${fill('M128 176L154 191V221L128 236L102 221V191Z', '#d79a55')}`)}
    ${both(128, eye(114, 102, 8, 0))}${cheek(106, 118, 6)}${cheek(150, 118, 6)}${smile(128, 116, 6)}`;
}
function starfish() {
  const point = (k, r) => [128 + r * Math.sin((k * Math.PI) / 5), 206 - r * Math.cos((k * Math.PI) / 5)].map((n) => n.toFixed(1)).join(' ');
  const star = (size) => `M${Array.from({ length: 10 }, (_, k) => point(k, k % 2 ? 42 * size : 92 * size)).join('L')}Z`;
  const arms = Array.from({ length: 5 }, (_, k) => [0.42, 0.62, 0.8].map((t, n) => `<circle cx="${128 + 92 * t * Math.sin((k * 2 * Math.PI) / 5)}" cy="${206 - 92 * t * Math.cos((k * 2 * Math.PI) / 5)}" r="${[6, 5, 3.6][n]}" fill="#ffd9a0"/>`).slice(1).join('')).join('');
  return `<path d="${star(1)}" fill="#d9542b" stroke="#d9542b" stroke-width="30" stroke-linejoin="round"/>
    <path d="${star(1)}" transform="translate(-2 -4)" fill="#f7793e" stroke="#f7793e" stroke-width="22" stroke-linejoin="round"/>
    ${arms}${both(128, eye(113, 200, 10, 0))}${cheek(98, 216)}${cheek(158, 216)}${smile(128, 211, 8)}`;
}
function eel() {
  // A line through these points, thinner towards the tail: x, y, half the width.
  const spine = [[190, 134, 25], [150, 122, 26], [112, 132, 26], [104, 164, 26], [140, 186, 25], [182, 202, 24], [188, 240, 22], [146, 262, 19], [100, 252, 15], [66, 252, 10], [40, 276, 3]];
  const along = (t) => {
    const k = Math.min(spine.length - 2, Math.floor(t)), f = t - k;
    const [a, b, c, d] = [-1, 0, 1, 2].map((n) => spine[Math.max(0, Math.min(spine.length - 1, k + n))]);
    return [0, 1, 2].map((n) => 0.5 * (2 * b[n] + (c[n] - a[n]) * f + (2 * a[n] - 5 * b[n] + 4 * c[n] - d[n]) * f * f + (3 * b[n] - a[n] - 3 * c[n] + d[n]) * f ** 3));
  };
  const side = (t, way) => {
    const [x, y, w] = along(t), [x2, y2] = along(t + 0.01), long = Math.hypot(x2 - x, y2 - y);
    return `${(x - (way * w * (y2 - y)) / long).toFixed(1)} ${(y + (way * w * (x2 - x)) / long).toFixed(1)}`;
  };
  const strip = (from, to, a = 1, b = -1) => {
    const steps = Array.from({ length: 1 + Math.ceil((to - from) * 12) }, (_, n) => Math.min(9.98, from + n / 12));
    return `M${[...steps.map((t) => side(t, a)), ...steps.reverse().map((t) => side(t, b))].join('L')}Z`;
  };
  return `${fill(strip(0, 10), '#56b3a6')}${fill(strip(0, 10, 1, 0.5), '#3f8f86')}
    ${[1.75, 2.9, 4.05, 5.2, 6.35, 7.5].map((t) => fill(strip(t, t + 0.34), '#f4c542')).join('')}
    ${fill('M166 106C196 98 226 112 228 134C230 154 204 164 176 160C152 156 148 112 166 106Z', '#56b3a6')}${fill('M176 160C206 164 230 154 228 134C214 146 196 150 178 148Z', '#8fd6c8')}
    ${eye(198, 122, 9)}${cheek(184, 138, 7)}${stroke('M208 142Q218 141 223 135', '#1d2433', 3)}`;
}
function jellyfish() {
  const bell = 'M46 188C46 128 84 92 132 92C180 92 218 128 218 188C218 202 206 206 196 198C188 206 176 206 168 198C160 206 148 206 140 198C132 206 120 206 112 198C104 206 92 206 84 198C74 208 46 204 46 188Z';
  const tentacles = [0, 1, 2, 3, 4, 5, 6].map((k) => {
    const x = 66 + k * 22, long = [262, 288, 272, 306, 280, 254, 246][k], way = k % 2 ? 11 : -11;
    return stroke(`M${x} 194C${x + way} 214 ${x - way} 232 ${x} ${(194 + long) / 2 + 12}S${x + way} ${long - 14} ${x} ${long}`, k % 2 ? '#f7b7dc' : '#e77fbe', 9);
  }).join('');
  return `<g transform="translate(0 8)">${tentacles}${fill(bell, '#f294cc')}${within('j', bell, `${fill('M40 210V170C80 190 184 190 224 170V210Z', '#fac4e4')}<ellipse cx="98" cy="126" rx="22" ry="12" transform="rotate(-34 98 126)" fill="#fbd3ea"/>${dots([[150, 116], [172, 132, 0.8], [130, 108, 0.6]], '#fbd3ea', 6)}`)}
    ${both(132, eye(112, 158, 10, 0))}${cheek(94, 174, 8, '#ff5f8f')}${cheek(170, 174, 8, '#ff5f8f')}${smile(132, 168, 8)}</g>`;
}
function octopus() {
  const arm = (d) => `${stroke(d, '#7a4fc0', 24)}`;
  const cups = (list) => dots(list, '#d9c2ff', 4);
  return `<g transform="translate(9 10) scale(.93)">${both(128, `${arm('M106 208C84 206 62 196 48 176C42 164 32 166 30 176')}${arm('M100 222C78 232 58 236 42 226C32 220 26 228 30 238')}${arm('M106 234C94 256 76 272 58 272C48 272 46 282 54 288')}${arm('M118 238C118 264 112 284 96 298C90 304 96 312 104 310')}
      ${cups([[82, 204], [66, 194, 0.9], [80, 230], [62, 233, 0.9], [92, 253], [78, 265, 0.9], [117, 262], [112, 280, 0.9]])}`)}
    ${fill('M128 84C174 84 196 118 190 156C187 178 178 194 180 214C182 240 156 252 128 252C100 252 74 240 76 214C78 194 69 178 66 156C60 118 82 84 128 84Z', '#9668dc')}
    ${dots([[98, 118], [114, 106, 0.6], [88, 138, 0.6]], '#b591ee', 9)}
    ${both(128, eye(106, 182, 12, 0))}${cheek(88, 204, 8)}${cheek(168, 204, 8)}${smile(128, 200, 9)}</g>`;
}
function puffer() {
  const spine = (k) => {
    const a = ((-80 + k * 20) * Math.PI) / 180, at = (r, by) => `${(122 + r * Math.sin(a + by)).toFixed(1)} ${(212 - r * Math.cos(a + by)).toFixed(1)}`;
    return fill(`M${at(68, -0.13)}L${at(100, 0)}L${at(68, 0.13)}Z`, '#d98b2b');
  };
  const body = 'M122 138C166 138 198 170 198 210C198 252 164 284 122 284C80 284 48 252 48 210C48 170 80 138 122 138Z';
  return `${fill('M54 200C40 188 28 184 18 188C22 200 22 220 18 234C30 238 42 232 54 222Z', '#e8a23a')}
    ${Array.from({ length: 9 }, (_, k) => spine(k)).join('')}
    ${fill(body, '#f6bb4b')}${within('p', body, `${fill('M40 224C90 244 160 244 204 214V300H40Z', '#fff3d6')}${dots([[82, 172, 1.1], [104, 158, 0.8], [70, 194, 0.7], [126, 164, 0.6], [96, 190, 0.7]], '#d98b2b', 8)}`)}
    ${fill('M92 220C76 212 64 220 60 234C72 246 88 244 98 234Z', '#e8a23a')}
    ${eye(136, 196, 13)}${eye(178, 194, 11)}${cheek(126, 222, 9)}<ellipse cx="166" cy="222" rx="10" ry="8" fill="#c9503f"/><ellipse cx="166" cy="223" rx="5" ry="3.6" fill="#7a2620"/>`;
}
function crab() {
  const leg = (y, bend, end) => stroke(`M84 ${y}Q${52} ${y - 14 + bend} ${36} ${y + end}`, '#c8402f', 11);
  const shell = 'M128 158C176 158 204 184 200 218C196 250 166 268 128 268C90 268 60 250 56 218C52 184 80 158 128 158Z';
  return `<g transform="translate(13 40) scale(.9)">${both(128, `${leg(212, 0, 14)}${leg(226, 4, 24)}${leg(242, 8, 32)}${leg(254, 14, 40)}
      ${stroke('M80 186C62 176 56 168 58 158', '#c8402f', 13)}
      ${stroke('M112 166L108 138', '#e4553d', 7)}`)}
    <g transform="translate(0 4)">${both(128, fill('M62 160C40 152 32 128 44 108C50 100 58 98 62 100C58 112 60 120 66 124C70 116 80 108 90 112C98 130 86 158 62 160Z', '#f0634a'))}</g>
    ${fill(shell, '#f0634a')}${within('k', shell, `${fill('M50 236C90 254 166 254 206 236V280H50Z', '#f9927a')}${dots([[84, 184], [100, 176, 0.7], [172, 184], [156, 176, 0.7], [128, 172, 0.6]], '#ff9a80', 6)}`)}
    ${both(128, eye(107, 134, 12, 0))}${cheek(92, 216, 9, '#c8302a')}${cheek(164, 216, 9, '#c8302a')}${smile(128, 208, 11)}</g>`;
}
function dolphin() {
  const body = 'M222 178C206 176 200 166 190 154C160 118 98 118 66 168C50 192 44 224 40 256C60 236 74 226 92 220C128 212 168 216 194 200C206 194 216 188 222 178Z';
  return `${fill('M134 136C132 116 118 104 96 100C100 114 98 126 90 144Z', '#3a7fae')}
    ${fill(body, '#59a5d4')}${within('d', body, fill('M40 262C66 214 120 208 160 196C184 188 204 182 226 176V230L40 290Z', '#e6f4fb'))}
    ${fill('M50 238C34 240 20 252 16 268C30 270 42 268 48 262C50 274 60 286 74 290C78 272 70 250 50 238Z', '#3a7fae')}
    ${fill('M128 206C118 218 116 236 126 250C142 242 150 224 150 206Z', '#3a7fae')}
    ${eye(176, 164, 8)}${cheek(162, 180, 7)}${stroke('M190 180Q204 184 216 178', '#1d2433', 3)}
    ${stroke('M150 282Q170 268 190 280', '#ffffff', 5)}${stroke('M96 306Q118 292 140 304', '#ffffff', 5)}`;
}
function seahorse() {
  const body = 'M142 84C172 78 190 100 186 122C184 134 178 142 180 156C186 182 186 212 164 234C146 252 128 254 124 272C122 286 138 292 144 282C147 276 141 272 137 275';
  return `${fill('M176 158C200 146 214 160 216 178C212 194 198 206 180 206Z', '#ffb36b')}${stroke('M184 170L204 166M186 182L209 181M186 194L202 196', '#e2873f', 4)}
    ${stroke('M137 275C141 272 147 276 144 282C138 292 122 286 124 270C128 252 146 248 158 232', '#ff8f5a', 20)}
    ${fill('M126 98C142 78 176 78 188 102C196 120 182 136 182 152C190 184 184 220 158 246L134 254C120 240 100 214 106 180C110 158 128 152 128 142C118 138 98 138 88 134C78 132 78 116 90 116C104 116 116 110 126 98Z', '#ff8f5a')}
    ${fill('M128 142C128 152 110 158 106 180C100 214 120 240 134 254C146 246 138 230 134 212C130 190 142 170 144 156Z', '#ffc59a')}
    ${stroke('M110 178L136 184M108 198L132 202M114 218L136 219M122 234L140 234', '#f0a06e', 4)}
    ${fill('M132 88L124 58L142 70L152 46L164 68L184 58L178 90C164 80 146 80 132 88Z', '#ffd24a')}${dots([[124, 57], [152, 45], [184, 57]], '#e4434f', 5)}
    ${eye(148, 112, 10, -1)}${cheek(136, 128, 7)}`;
}
function whale() {
  const body = 'M216 214C216 164 176 146 136 148C92 150 72 178 60 196C52 208 42 206 34 198C30 236 52 274 104 282C166 292 216 266 216 214Z';
  return `${fill('M46 204C28 202 16 188 14 170C30 164 42 170 48 180C56 166 74 162 88 170C82 190 64 206 46 208Z', '#255c86')}
    ${fill(body, '#3581b8')}
    ${within('w', body, `${fill('M30 262C90 234 150 244 220 218V300H30Z', '#eef6fb')}${stroke('M70 262C110 250 160 256 212 238M80 276C120 264 160 270 204 256', '#bcd7e8', 4)}`)}
    ${fill('M112 244C98 256 94 274 102 290C122 288 136 270 138 250Z', '#255c86')}
    ${fill('M120 150L108 100L134 120L148 86L164 118L190 98L180 152C160 144 140 144 120 150Z', '#ffd24a')}${fill('M119 146C140 138 162 138 181 147L180 158C160 148 140 148 121 157Z', '#eaa82a')}${dots([[108, 98], [148, 84], [190, 96]], '#e4434f', 6)}
    ${eye(180, 204, 9)}${cheek(168, 222, 8)}${stroke('M190 226Q202 226 210 216', '#1d2433', 3)}`;
}

/** By rank, ace to king: the water around it, what lies on the sea floor, and the animal. */
export const CREATURES = [
  { name: 'narwhal', water: '#bfe3ea', draw: narwhal }, { name: 'clam with two shells', water: '#2f8f9d', draw: clam }, { name: 'fish with three stripes', water: '#a9e0dc', draw: striped }, { name: 'turtle with four flippers', water: '#d5efc9', draw: turtle },
  { name: 'starfish with five arms', water: '#8fd3d6', draw: starfish }, { name: 'eel with six bands', water: '#24526e', draw: eel }, { name: 'jellyfish with seven tentacles', water: '#323a7c', draw: jellyfish }, { name: 'octopus with eight arms', water: '#cfd9f6', draw: octopus },
  { name: 'pufferfish with nine spines', water: '#3f9fc0', draw: puffer }, { name: 'crab with ten legs', water: '#f5dfae', draw: crab }, { name: 'dolphin', water: '#a5d3f0', draw: dolphin }, { name: 'seahorse with a crown', water: '#1f6e74', draw: seahorse }, { name: 'whale with a crown', water: '#b9dcf2', draw: whale },
];
