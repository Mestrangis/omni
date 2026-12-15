// Tipos y estilos de dado (sin three.js): paletas, letras, simbolos y los dibujos 2D del diseno
// que se usan en la rejilla, en el resultado y cuando no hay WebGL.

export const TIPOS = [
  { id: 'd4', caras: 4 }, { id: 'd6', caras: 6 }, { id: 'd8', caras: 8 },
  { id: 'd10', caras: 10 }, { id: 'd12', caras: 12 }, { id: 'd20', caras: 20 },
];
export const caras = (tipo) => TIPOS.find((t) => t.id === tipo)?.caras ?? 6;

const DSP = "'Big Shoulders Display', 'Arial Narrow', sans-serif";
const SERIF = "Cinzel, Georgia, serif";

// claro/sombra/cara: las tres caras del dibujo; filo: aristas; tinta: numeros y puntos.
export const ESTILOS = [
  { id: 'marfil', nombre: 'Marfil clásico', corto: 'Marfil', claro: '#FFFBF2', sombra: '#D9CDB6', cara: '#F4ECDC', filo: '#B9AB90', tinta: '#14231E', brillo: 0.25, letra: `800 ${DSP}`, d6: 'puntos' },
  { id: 'cristal', nombre: 'Cristal', corto: 'Cristal', claro: 'rgba(235,252,255,.75)', sombra: 'rgba(110,170,180,.55)', cara: 'rgba(190,232,236,.55)', filo: 'rgba(255,255,255,.85)', tinta: '#FFFFFF', perfil: 'rgba(0,0,0,.45)', brillo: 0.6, letra: `800 ${DSP}`, d6: 'puntos' },
  { id: 'rojo', nombre: 'Rojo casino', corto: 'Rojo', claro: '#E45A4E', sombra: '#8E1E1B', cara: '#C7302B', filo: '#6E1513', tinta: '#FFF6EA', brillo: 0.6, letra: `800 ${DSP}`, d6: 'puntos' },
  { id: 'marmol', nombre: 'Mármol', corto: 'Mármol', claro: '#FAF9F6', sombra: '#C9C5BC', cara: '#EDEBE6', filo: '#A9A396', tinta: '#B08C45', vetas: '#9E988C', brillo: 0.55, letra: `700 ${SERIF}`, d6: 'puntos' },
  { id: 'fantasia', nombre: 'Fantasía', corto: 'Fantasía', claro: '#F4DC9A', sombra: '#8F6E2E', cara: '#D6B262', filo: '#6E521F', tinta: '#3B2A0E', runas: true, brillo: 0.6, letra: `700 ${SERIF}`, d6: 'numeros' },
  { id: 'simbolos', nombre: 'Símbolos', corto: 'Símbolos', claro: '#2C6B5C', sombra: '#123A31', cara: '#1E5246', filo: '#0B261F', tinta: '#E8CF94', brillo: 0.25, letra: `800 ${DSP}`, d6: 'simbolos' },
];
export const estilo = (id) => ESTILOS.find((e) => e.id === id) ?? ESTILOS[0];

// Simbolos del d6 (caja de 100): 1 luna, 2 rayo, 3 copa, 4 estrella, 5 corona, 6 sol.
export const SIMBOLOS = {
  1: 'M58 30a20 20 0 1 0 12 30 16 16 0 1 1-12-30z',
  2: 'M54 24 36 54h12l-6 22 22-32H52z',
  3: 'M34 28h32l-4 16a12 12 0 0 1-24 0zM48 56h4v12h8v4H40v-4h8z',
  4: 'M50 24l7 15 16 2-12 11 3 16-14-8-14 8 3-16-12-11 16-2z',
  5: 'M30 66h40l3-28-12 10-11-16-11 16-12-10z',
  6: 'M50 39a11 11 0 1 0 0 22 11 11 0 1 0 0-22zM48 24h4v8h-4zM48 68h4v8h-4zM24 48h8v4h-8zM68 48h8v4h-8zM31 33l3-3 6 6-3 3zM60 64l3-3 6 6-3 3zM60 36l6-6 3 3-6 6zM31 67l6-6 3 3-6 6z',
};
export const NOMBRE_SIMBOLO = { 1: 'luna', 2: 'rayo', 3: 'copa', 4: 'estrella', 5: 'corona', 6: 'sol' };
// Puntos del d6 en una cara de 0..1.
export const PUNTOS = {
  1: [[0.5, 0.5]], 2: [[0.3, 0.3], [0.7, 0.7]], 3: [[0.3, 0.3], [0.5, 0.5], [0.7, 0.7]],
  4: [[0.3, 0.3], [0.7, 0.3], [0.3, 0.7], [0.7, 0.7]], 5: [[0.3, 0.3], [0.7, 0.3], [0.5, 0.5], [0.3, 0.7], [0.7, 0.7]],
  6: [[0.3, 0.3], [0.7, 0.3], [0.3, 0.5], [0.7, 0.5], [0.3, 0.7], [0.7, 0.7]],
};
// Lo que se lee en cada cara: el d10 va del 0 al 9 (el 0 vale 10); el 6 y el 9 llevan punto.
export const etiqueta = (tipo, valor) => {
  const t = tipo === 'd10' ? String(valor % 10) : String(valor);
  return (t === '6' || t === '9') && tipo !== 'd6' ? `${t}.` : t;
};
// Runas de los dados de Fantasia: trazos cortos grabados.
export const RUNAS = ['M0 8l4-8 4 8', 'M0 0l3 6 3-6', 'M0 0v8M0 4l4-4M0 4l4 4', 'M0 0l4 8M4 0l-4 8', 'M0 0v8h5', 'M2 0v8M0 2l4 4'];

// Dibujo 2D (caja de 100) de un dado mostrando "valor", como en el diseno.
const FORMAS = {
  d4: { partes: [['M50 8 10 84 56 94z', 'cara'], ['M50 8 56 94 92 76z', 'sombra']], textos: [[42, 36, 20], [64, 40, 14]] },
  d6: { partes: [['M14 26 28 12h58L72 26z', 'claro'], ['M72 26 86 12v58L72 84z', 'sombra'], ['M14 26h58v58H14z', 'cara']], caja: [14, 26, 58] },
  d8: { partes: [['M50 5 90 50H10z', 'cara'], ['M10 50h80L50 95z', 'sombra']], textos: [[50, 34, 26]] },
  d10: { partes: [['M50 5 88 44 50 95 12 44z', 'sombra'], ['M50 5 72 46 50 60 28 46z', 'cara'], ['M50 5 88 44 72 46z', 'claro'], ['M28 46 50 60 50 95 12 44z', 'sombra', 0.9]], textos: [[50, 40, 22]] },
  d12: { partes: [['M50 4 94 36 77 90H23L6 36z', 'sombra'], ['M50 4 94 36 70 39 50 24z', 'claro', 1, true], ['M50 24 70 39 62 64H38L30 39z', 'cara']], lineas: 'M50 4 50 24M94 36 70 39M77 90 62 64M23 90 38 64M6 36 30 39', textos: [[50, 47, 22]] },
  d20: { partes: [['M50 3 91 26 91 74 50 97 9 74 9 26z', 'sombra'], ['M50 3 91 26 50 22 9 26z', 'claro', 1, true], ['M50 22 76 66H24z', 'cara']], lineas: 'M50 3 50 22M9 26 50 22M91 26 50 22M9 26 24 66M91 26 76 66M9 74 24 66M91 74 76 66M50 97 24 66M50 97 76 66', textos: [[50, 50, 21]] },
};
export function icono2D(tipo, idEstilo, valor, lado = 30, extra = '') {
  const e = estilo(idEstilo), f = FORMAS[tipo] ?? FORMAS.d6;
  const borde = `stroke="${e.filo}" stroke-width="1.4" stroke-linejoin="round"`;
  let s = f.partes.map(([d, c, op = 1, sinBorde]) => `<path d="${d}" fill="${e[c]}"${op !== 1 ? ` opacity="${op}"` : ''} ${sinBorde ? '' : borde}/>`).join('');
  if (f.lineas) s += `<path d="${f.lineas}" stroke="${e.filo}" stroke-width="1.4" fill="none"/>`;
  if (e.vetas) s += `<path d="M16 62c10-6 18 4 28-2s14-12 26-8M20 40c8 4 14-2 22 2" fill="none" stroke="${e.vetas}" stroke-width=".9" opacity=".55"/>`;
  const texto = (x, y, t) => `<text x="${x}" y="${y}" text-anchor="middle" dominant-baseline="central" fill="${e.tinta}"${e.perfil ? ` stroke="${e.perfil}" stroke-width=".8" paint-order="stroke"` : ''} style="font:${e.letra.replace(/ /, ` ${t}px `)}">${etiqueta(tipo, valor)}</text>`;
  if (tipo === 'd6') {
    const [x, y, l] = f.caja;
    if (e.d6 === 'simbolos') s += `<g transform="translate(${x} ${y}) scale(.58)" fill="${e.tinta}"><path d="${SIMBOLOS[valor] ?? SIMBOLOS[1]}"/></g>`;
    else if (e.d6 === 'numeros') s += texto(43, 55, 30);
    else s += (PUNTOS[valor] ?? PUNTOS[1]).map(([a, b]) => `<circle cx="${(x + a * l).toFixed(1)}" cy="${(y + b * l).toFixed(1)}" r="5" fill="${e.tinta}"/>`).join('');
  } else {
    s += f.textos.map(([x, y, t]) => texto(x, y, t)).join('');
  }
  if (e.runas) s += `<g fill="none" stroke="${e.tinta}" stroke-width="1.1" opacity=".7"><path d="M20 90l4-8 4 8M78 14l3 6 3-6"/></g>`;
  s += `<path d="M20 14 34 10" stroke="#FFFFFF" stroke-width="2" stroke-linecap="round" opacity="${e.brillo}"/>`;
  return `<svg width="${lado}" height="${lado}" viewBox="0 0 100 100" role="img" aria-label="${tipo} ${e.nombre} ${valor}" style="display:block;overflow:visible"${extra}>${s}</svg>`;
}
