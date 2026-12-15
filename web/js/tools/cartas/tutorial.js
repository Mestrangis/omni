// Ilustraciones de los tutoriales de Cartas (los textos vienen de la base de datos; ver core/tutorial.js).
// El ejemplo de principio a fin es la carta "Miguel en llamas".
import { html, crudo } from '../../core/html.js';
import { gema, icono } from './carta.js';

// Foto dibujada: una silueta con llamas (sin fotos reales en el tutorial).
const FOTO = crudo(`<svg viewBox="0 0 300 200" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
  <defs><linearGradient id="tutc-cielo" x2="0" y2="1"><stop stop-color="#2B1A3A"/><stop offset="1" stop-color="#6B2A2A"/></linearGradient>
  <linearGradient id="tutc-llama" x2="0" y2="1"><stop stop-color="#FFE08A"/><stop offset=".5" stop-color="#FF8A2A"/><stop offset="1" stop-color="#D2361E"/></linearGradient></defs>
  <rect width="300" height="200" fill="url(#tutc-cielo)"/>
  <g class="tutc-fuego"><path d="M150 18c22 30 52 44 48 92-2 30-22 50-48 50s-46-20-48-50c-3-30 16-38 20-62 8 18 14 22 22 26-4-24 0-40 6-56z" fill="url(#tutc-llama)"/></g>
  <circle cx="150" cy="104" r="22" fill="#1B1420"/><path d="M110 200c4-40 20-60 40-60s36 20 40 60z" fill="#1B1420"/>
  <g class="tutc-chispas" fill="#FFD27A"><circle cx="96" cy="60" r="3"/><circle cx="210" cy="44" r="2.5"/><circle cx="226" cy="96" r="2"/><circle cx="80" cy="120" r="2"/></g></svg>`);

export const carta = ({ clase = '', partes = false } = {}) => html`<div class="crt-caja tutc-carta ${clase}"><div class="crt r-epica"><div class="crt-int">
  <div class="crt-nombre ${partes ? 'tutc-p1' : ''}"><b>Miguel en llamas</b>${gema('epica')}</div>
  <div class="crt-foto ${partes ? 'tutc-p0' : ''}">${FOTO}</div>
  <div class="crt-linea ${partes ? 'tutc-p2' : ''}"><span class="crt-rareza">Épica</span><span>14 dic 2026</span></div>
  <p class="tutc-lore ${partes ? 'tutc-p3' : ''}">Dijo que el chupito no picaba.</p>
  <div class="crt-stats ${partes ? 'tutc-p4' : ''}"><span><small>Peligro</small><b>97</b></span><span><small>Calor</small><b>88</b></span><span><small>Arrepentimiento</small><b>12</b></span></div>
  <div class="crt-pie"><span>Nº 07 · Timate</span><span>PUTEDEX</span></div></div><i class="crt-brillo"></i></div></div>`;

const chip = (t, j = 0) => html`<span class="tutc-chip" style="--j:${j}">${t}</span>`;
const CLAVES = [['Quién', ['miguel', 'michael', 'mitchell']], ['Qué le pasaba', ['fuego', 'en llamas', 'on fire']], ['Dónde', ['timate', 'discoteca']]];
const clave = ([n, vs], k, extra = '') => html`<div class="tutc-clave ${extra}" style="--k:${k}"><small>Clave ${k + 1} · ${n}</small><div>${vs.map((v, j) => chip(v, j))}</div></div>`;
const busca = (texto, clase = '') => html`<div class="tutc-busca ${clase}">${icono('buscar', 15)}<span class="tutc-escribe" style="--n:${texto.length}">${texto}</span></div>`;

const descubrir = {
  que: () => html`<div class="tutc-flota">${carta()}</div>`,
  conseguir: () => html`<div class="tutc-conseguir">${busca('miguel fuego timate')}
    <span class="tutc-revelar">${icono('destello', 14)}Revelar</span>
    <div class="tutc-aparece">${carta()}</div></div>`,
  claves: () => html`<div class="tutc-formas">
    <div class="tutc-entradas">${['FUEGO', 'en llamas', 'on fire', 'fuejo'].map((t, k) => html`<span style="--k:${k}">${t}</span>`)}</div>
    <svg class="tutc-flecha" viewBox="0 0 40 20" aria-hidden="true"><path d="M2 10h32M28 4l6 6-6 6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>
    <div class="tutc-clave sola"><small>Clave 2</small><b>fuego</b><span class="tutc-ok">${icono('hecho', 14)}</span></div></div>`,
  camino: () => html`<div class="tutc-camino"><div class="tutc-velada"><div class="crt-caja"><div class="crt r-epica"><div class="crt-int crt-velada">
    <div class="crt-nombre"><i style="width:50%"></i>${gema('epica')}</div><div class="crt-borron"></div><i></i><i style="width:86%"></i>
    <div class="crt-fraccion"><b>2/3</b><small>Épica</small></div></div></div></div></div>
    <div class="tutc-casi">${busca('miguel fuego')}<span class="tutc-guarda">${icono('hecho', 13)}Casi encontradas</span></div></div>`,
  pistas: () => html`<div class="tutc-tablon"><small>Pistas del lunes</small>${['timate', 'chupito', 'disfraz', 'mitchell'].map((t, k) => html`<span style="--k:${k}">${t}</span>`)}
    <div class="tutc-grupo">${[0, 1, 2, 3, 4].map((k) => html`<i style="--k:${k}"></i>`)}</div></div>`,
};

const crear = {
  basico: () => html`<div class="tutc-monta">${carta({ partes: true })}</div>`,
  claves: () => html`<div class="tutc-claves">${CLAVES.map((c, k) => clave(c, k))}</div>`,
  variantes: () => html`<div class="tutc-claves una">${clave(CLAVES[1], 1, 'crece')}<p class="tutc-nota">Misma idea, distinta forma</p></div>`,
  necesarias: () => html`<div class="tutc-necesarias">
    <div class="tutc-fila"><span class="tutc-reg">2 de 3</span>${busca('miguel fuego')}<span class="tutc-res si">${icono('hecho', 14)}</span></div>
    <div class="tutc-fila"><span class="tutc-reg">3 de 3</span>${busca('miguel fuego')}<span class="tutc-res no">1 más</span></div>
    <div class="tutc-fila"><span class="tutc-reg">3 de 3</span>${busca('miguel fuego timate')}<span class="tutc-res si">${icono('hecho', 14)}</span></div></div>`,
  consejo: () => html`<div class="tutc-consejo"><div class="tutc-bocadillo bien">«miguel ardiendo en el timate»<span>${icono('hecho', 13)}</span></div>
    <div class="tutc-bocadillo mal">«combustión espontánea del sujeto M.»<span>${icono('cerrar', 11)}</span></div></div>`,
  comunitaria: () => html`<div class="tutc-comun"><div class="tutc-uno"><i></i></div><div class="tutc-ondas"><i></i><i></i></div>
    <div class="tutc-todos">${[0, 1, 2, 3, 4, 5].map((k) => html`<i style="--k:${k}"></i>`)}</div></div>`,
  atajos: () => html`<div class="tutc-atajos">
    <div><kbd>Enter</kbd><span>siguiente campo</span></div>
    <div><kbd>Enter</kbd><span>otra variante</span></div>
    <div><kbd>Enter</kbd><small>en vacío</small><span>clave nueva</span></div>
    <div><kbd>1</kbd>…<kbd>5</kbd><span>rareza</span></div>
    <div><kbd>Ctrl</kbd>+<kbd>Enter</kbd><span>guardar y siguiente</span></div></div>`,
};

export const tutorialDescubrir = { clase: 'tut-cartas', ilustraciones: descubrir };
export const tutorialCrear = { clase: 'tut-cartas', ilustraciones: crear };
