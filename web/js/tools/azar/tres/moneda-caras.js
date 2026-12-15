// La moneda de la casa: laton de 26 mm, cara con el monograma y cruz con "1 ronda" entre laureles.
// Se dibuja igual en SVG (sin 3D) y en canvas (texturas del 3D), en una caja de 200 x 200.
import { MONOGRAMA } from '../piezas.js';

const DSP = "'Big Shoulders Display', 'Arial Narrow', sans-serif";
const LEYENDA = { cara: 'PUTEDEX · POR HONOR · MMXXVI ·', cruz: 'EL QUE PIERDE PAGA · EL QUE PIERDE PAGA ·' };
const ESTRELLA = 'M100 44 103 52 111 52 105 57 107 65 100 60 93 65 95 57 89 52 97 52z';
// Laureles: [cx, cy, giro]; mismos tamanos para todos.
const HOJAS = [[70.2, 146.6, 240], [129.8, 146.6, 120], [60.2, 137.4, 255], [139.8, 137.4, 105], [52.9, 126, 270], [147.1, 126, 90], [48.8, 113, 285], [151.2, 113, 75],
  [48.2, 99.5, 300], [151.8, 99.5, 60], [51.1, 86.2, 315], [148.9, 86.2, 45], [57.4, 74.2, 330], [142.6, 74.2, 30], [66.6, 64.2, 345], [133.4, 64.2, 15]];
const PERLAS = Array.from({ length: 60 }, (_, i) => [100 + 84 * Math.cos(i * Math.PI / 30), 100 + 84 * Math.sin(i * Math.PI / 30)]);
// Estriado del canto: oscuro, claro y medio, 1,5 px cada uno.
export const CANTO = ['#7E5F27', '#E9CC86', '#B08C45'];

let n = 0;
export function svg(cara, lado = 220) {
  const id = `mo${++n}`;
  const comun = `<defs><radialGradient id="${id}f" cx=".38" cy=".32" r=".8"><stop offset="0" stop-color="#F7E6B4"/><stop offset=".55" stop-color="#D4B064"/><stop offset="1" stop-color="#9C7A36"/></radialGradient>
    <radialGradient id="${id}i" cx=".6" cy=".7" r=".75"><stop offset="0" stop-color="#E3C27A"/><stop offset=".7" stop-color="#C9A55C"/><stop offset="1" stop-color="#A9883F"/></radialGradient>
    <linearGradient id="${id}r" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#FFF1C6"/><stop offset=".5" stop-color="#C9A55C"/><stop offset="1" stop-color="#7E5F27"/></linearGradient></defs>
    <circle cx="100" cy="100" r="98" fill="url(#${id}r)"/><circle cx="100" cy="100" r="92" fill="url(#${id}f)"/>
    <circle cx="100" cy="100" r="88" fill="none" stroke="#7E5F27" stroke-width="1.2" opacity=".6"/>
    ${PERLAS.map(([x, y]) => `<circle cx="${x.toFixed(2)}" cy="${y.toFixed(2)}" r="1.6" fill="#8F7136" opacity=".75"/>`).join('')}
    <circle cx="100" cy="100" r="80" fill="url(#${id}i)"/><circle cx="100" cy="100" r="80" fill="none" stroke="#FFF1C6" stroke-width="1" opacity=".5"/>
    <path id="${id}p" d="M100 100 m-68 0 a68 68 0 1 1 136 0 a68 68 0 1 1 -136 0" fill="none"/>
    <text style="font-family:${DSP};font-weight:800;font-size:13px;letter-spacing:3px" fill="#7E5F27"><textPath href="#${id}p" startOffset="${cara === 'cara' ? 2 : 0}%">${LEYENDA[cara]}</textPath></text>`;
  const dentro = cara === 'cara'
    ? `<g transform="translate(62 58) scale(.76)"><path d="${MONOGRAMA}" fill="none" stroke="#6E521F" stroke-width="11" transform="translate(1.6 2)"/><path d="${MONOGRAMA}" fill="none" stroke="#FFF4CF" stroke-width="11" transform="translate(-1 -1.2)"/><path d="${MONOGRAMA}" fill="none" stroke="#D2AE62" stroke-width="10"/></g>`
    : `${HOJAS.map(([x, y, g]) => `<ellipse cx="${x}" cy="${y}" rx="4" ry="8.5" transform="rotate(${g} ${x} ${y})" fill="#D2AE62" stroke="#7E5F27" stroke-width=".9"/>`).join('')}
      <path d="${ESTRELLA}" fill="#D2AE62" stroke="#7E5F27" stroke-width=".8"/>
      <text x="100" y="124" text-anchor="middle" style="font-family:${DSP};font-weight:900;font-size:66px" fill="#6E521F" transform="translate(1.4 1.8)">1</text>
      <text x="100" y="124" text-anchor="middle" style="font-family:${DSP};font-weight:900;font-size:66px" fill="#E9CC86">1</text>
      <text x="100" y="142" text-anchor="middle" style="font-family:${DSP};font-weight:800;font-size:13px;letter-spacing:3px" fill="#7E5F27">RONDA</text>`;
  return `<svg width="${lado}" height="${lado}" viewBox="0 0 200 200" role="img" aria-label="${cara === 'cara' ? 'Cara' : 'Cruz'} de la moneda">${comun}${dentro}</svg>`;
}

// Texto a lo largo de una circunferencia de radio r, en sentido horario desde la izquierda, con las letras hacia fuera.
function enCirculo(c, texto, r, desde) {
  c.save();
  c.textAlign = 'center';
  c.textBaseline = 'alphabetic';
  let x = desde;
  for (const letra of texto) {
    const w = c.measureText(letra).width;
    const a = Math.PI + (x + w / 2) / r;
    c.save();
    c.translate(100 + r * Math.cos(a), 100 + r * Math.sin(a));
    c.rotate(a + Math.PI / 2);
    c.fillText(letra, 0, 0);
    c.restore();
    x += w + 3;
  }
  c.restore();
}

// Pinta una cara en un canvas cuadrado de "lado" pixeles (con margen transparente fuera del circulo).
export function pintar(lienzo, cara) {
  const c = lienzo.getContext('2d'), k = lienzo.width / 200;
  c.setTransform(k, 0, 0, k, 0, 0);
  c.clearRect(0, 0, 200, 200);
  const radial = (x, y, r, paradas) => { const g = c.createRadialGradient(x, y, 0, x, y, r); paradas.forEach(([o, col]) => g.addColorStop(o, col)); return g; };
  const disco = (r, fondo) => { c.beginPath(); c.arc(100, 100, r, 0, Math.PI * 2); c.fillStyle = fondo; c.fill(); };
  // Fondo dorado tambien fuera del circulo: la tapa del cilindro solo usa el circulo.
  c.fillStyle = '#B08C45'; c.fillRect(0, 0, 200, 200);
  const anillo = c.createLinearGradient(2, 2, 198, 198);
  anillo.addColorStop(0, '#FFF1C6'); anillo.addColorStop(0.5, '#C9A55C'); anillo.addColorStop(1, '#7E5F27');
  disco(98, anillo);
  disco(92, radial(77.9, 66.9, 147, [[0, '#F7E6B4'], [0.55, '#D4B064'], [1, '#9C7A36']]));
  c.globalAlpha = 0.6; c.lineWidth = 1.2; c.strokeStyle = '#7E5F27'; c.beginPath(); c.arc(100, 100, 88, 0, Math.PI * 2); c.stroke();
  c.globalAlpha = 0.75; c.fillStyle = '#8F7136';
  for (const [x, y] of PERLAS) { c.beginPath(); c.arc(x, y, 1.6, 0, Math.PI * 2); c.fill(); }
  c.globalAlpha = 1;
  disco(80, radial(116, 132, 120, [[0, '#E3C27A'], [0.7, '#C9A55C'], [1, '#A9883F']]));
  c.globalAlpha = 0.5; c.lineWidth = 1; c.strokeStyle = '#FFF1C6'; c.beginPath(); c.arc(100, 100, 80, 0, Math.PI * 2); c.stroke();
  c.globalAlpha = 1;
  c.font = `800 13px ${DSP}`;
  c.fillStyle = '#7E5F27';
  enCirculo(c, LEYENDA[cara], 68, cara === 'cara' ? 2 * Math.PI * 68 * 0.02 : 0);
  if (cara === 'cara') {
    const p = new Path2D(MONOGRAMA);
    c.save(); c.translate(62, 58); c.scale(0.76, 0.76);
    c.lineJoin = 'miter';
    for (const [col, w, dx, dy] of [['#6E521F', 11, 1.6, 2], ['#FFF4CF', 11, -1, -1.2], ['#D2AE62', 10, 0, 0]]) {
      c.save(); c.translate(dx, dy); c.strokeStyle = col; c.lineWidth = w; c.stroke(p); c.restore();
    }
    c.restore();
  } else {
    c.lineWidth = 0.9; c.strokeStyle = '#7E5F27'; c.fillStyle = '#D2AE62';
    for (const [x, y, g] of HOJAS) { c.beginPath(); c.ellipse(x, y, 4, 8.5, g * Math.PI / 180, 0, Math.PI * 2); c.fill(); c.stroke(); }
    const e = new Path2D(ESTRELLA);
    c.lineWidth = 0.8; c.fill(e); c.stroke(e);
    c.textAlign = 'center';
    c.font = `900 66px ${DSP}`;
    c.fillStyle = '#6E521F'; c.fillText('1', 101.4, 125.8);
    c.fillStyle = '#E9CC86'; c.fillText('1', 100, 124);
    c.font = `800 13px ${DSP}`;
    c.fillStyle = '#7E5F27';
    // "RONDA" con 3 px entre letras, centrado.
    const letras = [...'RONDA'], anchos = letras.map((l) => c.measureText(l).width);
    let x = 100 - (anchos.reduce((a, b) => a + b, 0) + 3 * (letras.length - 1)) / 2;
    c.textAlign = 'left';
    letras.forEach((l, i) => { c.fillText(l, x, 142); x += anchos[i] + 3; });
  }
}

// Canto estriado para la textura del borde (se repite alrededor).
export function pintarCanto(lienzo) {
  const c = lienzo.getContext('2d'), w = lienzo.width, h = lienzo.height;
  for (let x = 0, i = 0; x < w; x += 2, i++) { c.fillStyle = CANTO[i % 3]; c.fillRect(x, 0, 2, h); }
  const g = c.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, 'rgba(255,241,198,.35)'); g.addColorStop(0.5, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(60,40,10,.35)');
  c.fillStyle = g; c.fillRect(0, 0, w, h);
}
