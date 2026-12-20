import { temaDe } from './temas.js';

// Lo que puede elegir quien crea un marcador, tal como lo fija el sistema de estilos de la seccion.
export const FONDOS = [['Granate', '#8E1B2C'], ['Teja', '#A3401F'], ['Mostaza', '#6E5514'], ['Pino', '#1F5B4A'],
  ['Petróleo', '#18506B'], ['Añil', '#2B3A80'], ['Ciruela', '#5B2A6E'], ['Grafito', '#2A2A2E']];
export const TINTAS = [['Hueso', '#F5F2EA'], ['Amarillo', '#FFD84D'], ['Coral', '#FF7A59'], ['Menta', '#7DE3C0'],
  ['Cielo', '#8EC5FF'], ['Rosa', '#FF8FB8']];
// num/titulo: en la franja. gran/granTitulo: en el detalle. inter: interlineado del titulo.
export const LETRAS = {
  cartel: { nombre: 'Cartel', cara: 'Anton', tono: 'condensada, de póster', css: 'Anton, Impact, sans-serif', peso: 400, num: 96, titulo: 25, gran: 232, granTitulo: 44, mayus: true, inter: 1.02 },
  estadio: { nombre: 'Estadio', cara: 'Bebas Neue', tono: 'marcador de grada', css: "'Bebas Neue', Impact, sans-serif", peso: 400, num: 112, titulo: 31, gran: 270, granTitulo: 54, mayus: false, inter: 0.95 },
  grada: { nombre: 'Grada', cara: 'Big Shoulders', tono: 'industrial, americana', css: "'Big Shoulders Display', Impact, sans-serif", peso: 900, num: 108, titulo: 28, gran: 260, granTitulo: 49, mayus: true, inter: 0.95 },
  titular: { nombre: 'Titular', cara: 'DM Serif Display', tono: 'portada de periódico', css: "'DM Serif Display', Georgia, serif", peso: 400, num: 92, titulo: 27, gran: 222, granTitulo: 46, mayus: false, inter: 1 },
  marcador: { nombre: 'Marcador', cara: 'Space Mono', tono: 'cronómetro, tablero', css: "'Space Mono', monospace", peso: 700, num: 62, titulo: 16, gran: 168, granTitulo: 26, mayus: true, inter: 1.15 },
  bloque: { nombre: 'Bloque', cara: 'Unbounded', tono: 'ancha y pesada', css: 'Unbounded, sans-serif', peso: 800, num: 66, titulo: 15, gran: 160, granTitulo: 27, mayus: false, inter: 1.18 },
};
export const TIPOS = { contador: 'Contador', tiempo: 'Tiempo desde', cuenta: 'Cuenta atrás', competicion: 'Competición' };

// Con tema, el numero va en la letra del tema (si no se ha pedido la propia) y con sus colores; el titulo, siempre en la elegida.
const delTema = (c) => c.tema_letra !== false && temaDe(c)?.letra;
export const tinta = (c) => temaDe(c)?.numero ?? c.color_numero;
export const acento = (c) => temaDe(c)?.acento ?? c.color_numero;
export const medidas = (c) => delTema(c) || LETRAS[c.tipografia]; // num y gran
export const fuente = (c) => {
  const l = LETRAS[c.tipografia], n = delTema(c);
  const junto = { marcador: 'letter-spacing:-.04em;', bloque: 'letter-spacing:-.03em;' }[c.tipografia] ?? '';
  return {
    titulo: `font-family:${l.css};font-weight:${l.peso};line-height:${l.inter};${l.mayus ? 'text-transform:uppercase;' : ''}`,
    numero: `font-family:${(n || l).css};font-weight:${(n || l).peso};color:${tinta(c)};${n ? `letter-spacing:${n.junto};` : junto}`,
  };
};
const dos = (n) => String(n).padStart(2, '0');
export function tiempoDe(c, ahora = Date.now()) {
  const atras = c.tipo === 'cuenta';
  const s = Math.max(0, Math.floor((atras ? new Date(c.hasta) - ahora : ahora - new Date(c.desde)) / 1000));
  const d = Math.floor(s / 86400), r = s % 86400;
  const h = Math.floor(r / 3600), m = Math.floor((r % 3600) / 60), x = r % 60;
  return { s, d, reloj: !atras ? `${dos(h)}:${dos(m)}:${dos(x)}` : s ? `${h} h ${dos(m)} min ${dos(x)} s` : 'Ha llegado' };
}
// Reduce el numero si no cabe en el ancho disponible.
export function ajustar(el, base, ancho) {
  el.style.fontSize = `${base}px`;
  const w = el.getBoundingClientRect().width;
  if (w > ancho) el.style.fontSize = `${Math.max(12, Math.floor((base * ancho) / w))}px`;
}
