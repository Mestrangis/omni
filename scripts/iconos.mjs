// Genera las variantes del icono de la app desde una sola definicion (la del diseno, en una baldosa de 120):
// - Android: fondo y primer plano de cada adaptive icon (res/drawable/icono_*.xml) y su mipmap.
// - Web: web/js/core/iconos-app.js con la vista previa SVG de cada una (para Perfil > Icono de la app).
// Los "Especiales" son imagenes (scripts/iconos-especiales.py): aqui solo su nombre y su icono adaptable.
// Uso: node scripts/iconos.mjs
import fs from 'node:fs';

const MONO = 'M50 84V18H36a16 16 0 0 0 0 32H50M50 18H64a16 16 0 0 1 0 32H50';
const MONO_A = 'M50,84V18H36a16,16 0,0 0,0 32H50M50,18H64a16,16 0,0 1,0 32H50';

// Gradiente lineal con angulo CSS en una caja de 120.
function lineal(grados, paradas) {
  const a = (grados * Math.PI) / 180, dx = Math.sin(a), dy = -Math.cos(a), l = (Math.abs(120 * dx) + Math.abs(120 * dy)) / 2;
  return { tipo: 'lineal', x1: 60 - dx * l, y1: 60 - dy * l, x2: 60 + dx * l, y2: 60 + dy * l, paradas };
}
const BRILLO = lineal(165, [[0, '#FFFFFF', 0.28], [0.42, '#FFFFFF', 0]]);
// Cada variante: fondo (capas en la caja de 120) y monograma (trazo o relieve en tres capas).
const VARIANTES = [
  { id: 'oscuro', nombre: 'Oscuro', alias: 'MainActivity', fondo: [{ r: lineal(160, [[0, '#34363B'], [1, '#17181B']]) }], trazo: '#F4F4F2' },
  { id: 'claro', nombre: 'Claro', alias: 'IconoClaro', fondo: [{ r: lineal(160, [[0, '#FFFFFF'], [1, '#ECECEA']]) }], trazo: '#1E1F22' },
  { id: 'tapete', nombre: 'Tapete', alias: 'IconoTapete', fondo: [
    { r: { tipo: 'radial', cx: 36, cy: 18, r: 132, paradas: [[0, '#23604F'], [0.65, '#0F2E27'], [1, '#0A211C']] } },
    { borde: { x: 8, y: 8, w: 104, h: 104, rx: 20, color: '#E8CF94', op: 0.55, ancho: 1.5 } }],
    relieve: ['#6E521F', '#FFF1C6', '#D9B86C'] },
  { id: 'boleto', nombre: 'Boleto', alias: 'IconoBoleto', fondo: [{ r: '#FBF6EA' },
    { circulo: { cx: 0, cy: 60, r: 7, color: '#E5D9C2' } }, { circulo: { cx: 120, cy: 60, r: 7, color: '#E5D9C2' } },
    { aro: { cx: 90, cy: 90, r: 16.8, color: '#C2362B', op: 0.7, ancho: 2.4 } }], trazo: '#1F2A44' },
  { id: 'cartel', nombre: 'Cartel', alias: 'IconoCartel', fondo: [{ r: '#141416' },
    { banda: { x: -24, y: 79.2, w: 168, h: 26.4, giro: -14, color: '#FF6B3D' } }], trazo: '#FFFFFF' },
  { id: 'nacar', nombre: 'Nácar', alias: 'IconoNacar', fondo: [
    { r: lineal(135, [[0, '#FFFFFF'], [0.28, '#EEE6F2'], [0.55, '#DFF0EE'], [0.8, '#F6EDE2'], [1, '#FFFFFF']]) },
    { r: lineal(115, [[0.2, '#FFFFFF', 0], [0.45, '#FFFFFF', 0.55], [0.6, '#FFFFFF', 0]]) }],
    relieve: ['#B9BCC4', '#FFFFFF', '#5E626B'] },
  { id: 'dorado', nombre: 'Dorado', alias: 'IconoDorado', fondo: [
    { r: lineal(150, [[0, '#FBEBB8'], [0.45, '#D9B25A'], [1, '#A57F30']]) },
    { rayas: { color: '#FFFFFF', op: 0.08 } }],
    relieve: ['#3E2C0B', '#FFF3CC', '#5A4214'] },
  { id: 'atardecer', nombre: 'Atardecer', alias: 'IconoAtardecer', fondo: [{ r: lineal(160, [[0, '#FFC49A'], [0.55, '#F2685A'], [1, '#C23A5A']]) }], trazo: '#FFFFFF' },
  { id: 'noche', nombre: 'Noche', alias: 'IconoNoche', fondo: [{ r: lineal(170, [[0, '#22365C'], [1, '#0E1626']]) },
    ...[[18, 20, 2.4], [78, 16, 3.2], [86, 62, 2], [14, 74, 2.8], [64, 86, 2], [30, 44, 1.6]].map(([x, y, d]) => ({ circulo: { cx: x * 1.2, cy: y * 1.2, r: d / 2, color: '#F3EBDD', op: 0.7 } }))],
    trazo: '#F3EBDD' },
  { id: 'cobalto', nombre: 'Cobalto', alias: 'IconoCobalto', fondo: [{ r: lineal(160, [[0, '#4A86F5'], [1, '#1F4FC4']]) }], trazo: '#FFFFFF' },
];
const ESPECIALES = [
  { id: 'trofeo', nombre: 'Trofeo', alias: 'IconoTrofeo' },
  { id: 'cadena', nombre: 'Cadena', alias: 'IconoCadena' },
  { id: 'fuego', nombre: 'En llamas', alias: 'IconoFuego' },
  { id: 'cristal', nombre: 'Cristal', alias: 'IconoCristal' },
  { id: 'aero', nombre: 'Aero', alias: 'IconoAero' },
  { id: 'cromo', nombre: 'Cromo', alias: 'IconoCromo' },
  { id: 'neon', nombre: 'Neón', alias: 'IconoNeon' },
  { id: 'cubata', nombre: 'Cubata', alias: 'IconoCubata' },
];

const f = (n) => +n.toFixed(2);
const alfa = (op = 1) => Math.round(op * 255).toString(16).padStart(2, '0').toUpperCase();
const argb = (c, op = 1) => `#${alfa(op)}${c.slice(1)}`;

// ---------- SVG (web)
function svg(v, lado = 72, radio = 16) {
  let defs = '', capas = '', n = 0;
  const pintura = (r) => {
    if (typeof r === 'string') return r;
    const id = `g${v.id}${n++}`;
    const stops = r.paradas.map(([o, c, op = 1]) => `<stop offset="${o}" stop-color="${c}"${op < 1 ? ` stop-opacity="${op}"` : ''}/>`).join('');
    defs += r.tipo === 'radial'
      ? `<radialGradient id="${id}" gradientUnits="userSpaceOnUse" cx="${r.cx}" cy="${r.cy}" r="${r.r}">${stops}</radialGradient>`
      : `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="${f(r.x1)}" y1="${f(r.y1)}" x2="${f(r.x2)}" y2="${f(r.y2)}">${stops}</linearGradient>`;
    return `url(#${id})`;
  };
  for (const c of [...v.fondo, { r: BRILLO }]) {
    if (c.r) capas += `<rect width="120" height="120" fill="${pintura(c.r)}"/>`;
    if (c.borde) { const b = c.borde; capas += `<rect x="${b.x}" y="${b.y}" width="${b.w}" height="${b.h}" rx="${b.rx}" fill="none" stroke="${b.color}" stroke-opacity="${b.op}" stroke-width="${b.ancho}"/>`; }
    if (c.circulo) { const b = c.circulo; capas += `<circle cx="${f(b.cx)}" cy="${f(b.cy)}" r="${b.r}" fill="${b.color}"${b.op ? ` fill-opacity="${b.op}"` : ''}/>`; }
    if (c.aro) { const b = c.aro; capas += `<circle cx="${b.cx}" cy="${b.cy}" r="${b.r}" fill="none" stroke="${b.color}" stroke-opacity="${b.op}" stroke-width="${b.ancho}"/>`; }
    if (c.banda) { const b = c.banda; capas += `<rect x="${b.x}" y="${b.y}" width="${b.w}" height="${b.h}" fill="${b.color}" transform="rotate(${b.giro} ${b.x + b.w / 2} ${b.y + b.h / 2})"/>`; }
    if (c.rayas) { for (let x = -120; x < 120; x += 10) capas += `<path d="M${x} 120 ${x + 120} 0" stroke="${c.rayas.color}" stroke-opacity="${c.rayas.op}" stroke-width="3"/>`; }
  }
  const mono = (color, ancho, dx = 0, dy = 0) => `<path d="${MONO}" transform="translate(${f(20.5 + dx)} ${f(20.5 + dy)}) scale(.79)" fill="none" stroke="${color}" stroke-width="${ancho}"/>`;
  capas += v.relieve ? mono(v.relieve[0], 10.5, 1.4, 1.8) + mono(v.relieve[1], 10.5, -0.9, -1) + mono(v.relieve[2], 9.5) : mono(v.trazo, 9.5);
  const clip = `c${v.id}`;
  return `<svg width="${lado}" height="${lado}" viewBox="0 0 120 120" aria-hidden="true"><defs><clipPath id="${clip}"><rect width="120" height="120" rx="${radio * 120 / lado}"/></clipPath>${defs}</defs><g clip-path="url(#${clip})">${capas}</g></svg>`;
}

// ---------- Android: la baldosa de 120 ocupa los 72 dp centrales del icono adaptable (108 dp).
const ESCALA = 0.6, DESPLAZA = 18;
function xmlGradiente(r) {
  const items = r.paradas.map(([o, c, op = 1]) => `                <item android:offset="${o}" android:color="${argb(c, op)}" />`).join('\n');
  const tipo = r.tipo === 'radial'
    ? `android:type="radial" android:centerX="${r.cx}" android:centerY="${r.cy}" android:gradientRadius="${r.r}"`
    : `android:type="linear" android:startX="${f(r.x1)}" android:startY="${f(r.y1)}" android:endX="${f(r.x2)}" android:endY="${f(r.y2)}"`;
  return `\n        <aapt:attr name="android:fillColor">\n            <gradient ${tipo}>\n${items}\n            </gradient>\n        </aapt:attr>\n    `;
}
const circulo = (cx, cy, r) => `M${f(cx - r)},${f(cy)}a${r},${r} 0,1 0,${f(2 * r)},0a${r},${r} 0,1 0,${f(-2 * r)},0z`;
function fondoXml(v) {
  const p = [];
  // Rectangulo que cubre los 108 dp enteros, en coordenadas de la baldosa.
  const todo = `M-30,-30h180v180h-180z`;
  for (const c of [...v.fondo, { r: BRILLO }]) {
    if (c.r) p.push(typeof c.r === 'string' ? `<path android:pathData="${todo}" android:fillColor="${c.r}" />` : `<path android:pathData="${todo}">${xmlGradiente(c.r)}</path>`);
    if (c.borde) { const b = c.borde; p.push(`<path android:pathData="M${b.x + b.rx},${b.y}h${b.w - 2 * b.rx}a${b.rx},${b.rx} 0,0 1,${b.rx},${b.rx}v${b.h - 2 * b.rx}a${b.rx},${b.rx} 0,0 1,${-b.rx},${b.rx}h${-(b.w - 2 * b.rx)}a${b.rx},${b.rx} 0,0 1,${-b.rx},${-b.rx}v${-(b.h - 2 * b.rx)}a${b.rx},${b.rx} 0,0 1,${b.rx},${-b.rx}z" android:strokeColor="${argb(b.color, b.op)}" android:strokeWidth="${b.ancho}" />`); }
    if (c.circulo) { const b = c.circulo; p.push(`<path android:pathData="${circulo(b.cx, b.cy, b.r)}" android:fillColor="${argb(b.color, b.op ?? 1)}" />`); }
    if (c.aro) { const b = c.aro; p.push(`<path android:pathData="${circulo(b.cx, b.cy, b.r)}" android:strokeColor="${argb(b.color, b.op)}" android:strokeWidth="${b.ancho}" />`); }
    if (c.banda) { const b = c.banda; p.push(`<group android:rotation="${b.giro}" android:pivotX="${b.x + b.w / 2}" android:pivotY="${f(b.y + b.h / 2)}"><path android:pathData="M${b.x},${b.y}h${b.w}v${b.h}h${-b.w}z" android:fillColor="${b.color}" /></group>`); }
    if (c.rayas) { const d = []; for (let x = -150; x < 150; x += 10) d.push(`M${x},150L${x + 150},0`); p.push(`<path android:pathData="${d.join('')}" android:strokeColor="${argb(c.rayas.color, c.rayas.op)}" android:strokeWidth="3" />`); }
  }
  return `<?xml version="1.0" encoding="utf-8"?>
<!-- Generado por scripts/iconos.mjs: no editar a mano. -->
<vector xmlns:android="http://schemas.android.com/apk/res/android" xmlns:aapt="http://schemas.android.com/aapt" android:width="108dp" android:height="108dp" android:viewportWidth="108" android:viewportHeight="108">
    <group android:translateX="${DESPLAZA}" android:translateY="${DESPLAZA}" android:scaleX="${ESCALA}" android:scaleY="${ESCALA}">
    ${p.join('\n    ')}
    </group>
</vector>
`;
}
function frenteXml(v) {
  const mono = (color, ancho, dx = 0, dy = 0) => `<group android:translateX="${f(20.5 + dx)}" android:translateY="${f(20.5 + dy)}" android:scaleX="0.79" android:scaleY="0.79"><path android:pathData="${MONO_A}" android:strokeColor="${color}" android:strokeWidth="${ancho}" /></group>`;
  const capas = v.relieve ? [mono(v.relieve[0], 10.5, 1.4, 1.8), mono(v.relieve[1], 10.5, -0.9, -1), mono(v.relieve[2], 9.5)] : [mono(v.trazo, 9.5)];
  return `<?xml version="1.0" encoding="utf-8"?>
<!-- Generado por scripts/iconos.mjs: no editar a mano. -->
<vector xmlns:android="http://schemas.android.com/apk/res/android" android:width="108dp" android:height="108dp" android:viewportWidth="108" android:viewportHeight="108">
    <group android:translateX="${DESPLAZA}" android:translateY="${DESPLAZA}" android:scaleX="${ESCALA}" android:scaleY="${ESCALA}">
        ${capas.join('\n        ')}
    </group>
</vector>
`;
}
const RES = 'android/app/src/main/res/';
for (const v of VARIANTES) {
  fs.writeFileSync(`${RES}drawable/icono_${v.id}_fondo.xml`, fondoXml(v));
  fs.writeFileSync(`${RES}drawable/icono_${v.id}.xml`, frenteXml(v));
  fs.writeFileSync(`${RES}mipmap-anydpi/icono_${v.id}.xml`, `<?xml version="1.0" encoding="utf-8"?>
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@drawable/icono_${v.id}_fondo" />
    <foreground android:drawable="@drawable/icono_${v.id}" />
    <monochrome android:drawable="@drawable/logo_oscuro" />
</adaptive-icon>
`);
}
// La imagen ocupa los 108 dp enteros, en la capa del fondo; delante no va nada.
for (const v of ESPECIALES) {
  fs.writeFileSync(`${RES}mipmap-anydpi/icono_${v.id}.xml`, `<?xml version="1.0" encoding="utf-8"?>
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@mipmap/icono_${v.id}_fondo" />
    <foreground android:drawable="@android:color/transparent" />
    <monochrome android:drawable="@drawable/logo_oscuro" />
</adaptive-icon>
`);
}
fs.writeFileSync('web/js/core/iconos-app.js', `// Generado por scripts/iconos.mjs: no editar a mano.
// Variantes del icono de la app: las de siempre (la primera, la de por defecto) y las especiales, que son imagenes.
export const CLASICOS = ${JSON.stringify(VARIANTES.map((v) => ({ id: v.id, nombre: v.nombre })))};
export const ESPECIALES = ${JSON.stringify(ESPECIALES.map((v) => ({ id: v.id, nombre: v.nombre })))};
export const ICONOS_APP = [...ESPECIALES, ...CLASICOS];
const SVG = ${JSON.stringify(Object.fromEntries(VARIANTES.map((v) => [v.id, svg(v)])))};
// Vista previa: el SVG viene en 72 px; se cambia el tamano con lado.
export const iconoApp = (id, lado = 72) => ESPECIALES.some((v) => v.id === id)
  ? \`<img class="icono-foto" src="icons/app/\${id}.webp" width="\${lado}" height="\${lado}" alt="">\`
  : (SVG[id] ?? SVG.oscuro).replace('width="72" height="72"', \`width="\${lado}" height="\${lado}"\`);
`);
console.log(`${VARIANTES.length + ESPECIALES.length} variantes`);
console.log([...VARIANTES, ...ESPECIALES].map((v) => `alias ${v.alias} -> @mipmap/icono_${v.id}`).join('\n'));
