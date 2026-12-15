// Lo comun de Azar: iconos, sorteo justo, cabeceras, eleccion de quien juega y publicar en el grupo.
import { html } from '../../core/html.js';
import { dibujo, icono as comun } from '../../core/iconos.js';
import { gente, persona, nombreDe, miniatura, colorDe, coloresDe, tintaSobre, iniciales, PALETA_PERSONAS } from '../../core/gente.js';
import { aviso } from '../../core/ui.js';
import { mensaje } from '../../core/nube.js';
import * as datos from './datos.js';

export const ACENTO = '#C9A55C';
// Trazos para fill-rule nonzero y evenodd: los huecos van en sentido contrario.
export const TRAZOS = {
  dado: 'M6 3h12a3 3 0 0 1 3 3v12a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3V6a3 3 0 0 1 3-3zm2 3.4a1.6 1.6 0 1 0 0 3.2 1.6 1.6 0 1 0 0-3.2zm8 0a1.6 1.6 0 1 0 0 3.2 1.6 1.6 0 1 0 0-3.2zm-4 4a1.6 1.6 0 1 0 0 3.2 1.6 1.6 0 1 0 0-3.2zm-4 4a1.6 1.6 0 1 0 0 3.2 1.6 1.6 0 1 0 0-3.2zm8 0a1.6 1.6 0 1 0 0 3.2 1.6 1.6 0 1 0 0-3.2z',
  ruleta: 'M12 2a10 10 0 1 1 0 20 10 10 0 0 1 0-20zm-1.2 2.6a7.5 7.5 0 0 0-6.2 6.2h6.2zm2.4 0v6.2h6.2a7.5 7.5 0 0 0-6.2-6.2zm6.2 8.6h-6.2v6.2a7.5 7.5 0 0 0 6.2-6.2zm-8.6 6.2v-6.2H4.6a7.5 7.5 0 0 0 6.2 6.2z',
  moneda: 'M12 2a10 10 0 1 1 0 20 10 10 0 0 1 0-20zm0 2.6a7.4 7.4 0 1 0 0 14.8 7.4 7.4 0 1 0 0-14.8zm0 2.4a5 5 0 1 1 0 10 5 5 0 0 1 0-10z',
  paga: 'M3 7.5A2.5 2.5 0 0 1 5.5 5h13A2.5 2.5 0 0 1 21 7.5v9a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 16.5zm2.5 1.5v1.8h13V9zm9.5 4.4v2.4h3.5v-2.4z',
  copiar: 'M8 2h12v14h-3V5H8zM4 7h11v15H4z',
  lista: 'M3 5h3v3H3zm5 0h13v3H8zm-5 5.5h3v3H3zm5 0h13v3H8zM3 16h3v3H3zm5 0h13v3H8z',
  // Los del diseno de Azar
  atras: 'M15.5 3.5 7 12l8.5 8.5 2.1-2.1L11.2 12l6.4-6.4z',
  sigue: 'M8.5 3.5 17 12l-8.5 8.5-2.1-2.1 6.4-6.4-6.4-6.4z',
  mas: 'M10.5 4h3v6.5H20v3h-6.5V20h-3v-6.5H4v-3h6.5z',
  lapiz: 'M15.5 3.5l1.6-1.6a1.4 1.4 0 0 1 2 0l3 3a1.4 1.4 0 0 1 0 2L20.5 8.5zM14.4 4.6l5 5L9 20H4v-5z',
  otra: 'M12 4a8 8 0 1 0 7.7 10h-3.2A5 5 0 1 1 12 7a4.9 4.9 0 0 1 3.5 1.5L13 11h7V4l-2.4 2.4A8 8 0 0 0 12 4z',
  copia: 'M5 3h10a2 2 0 0 1 2 2v1.5H8A2.5 2.5 0 0 0 5.5 9v8H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zm3.5 5h10A2.5 2.5 0 0 1 21 10.5v8a2.5 2.5 0 0 1-2.5 2.5h-8A2.5 2.5 0 0 1 8 18.5v-8A2.5 2.5 0 0 1 10.5 8z',
  comparte: 'M10.5 3.5h3v9h-3zM12 1 6.8 6.2h10.4zM4 9h4.5v2.5h-2v8h11v-8h-2V9H20v13H4z',
  puntos: 'M5 9.8a2.2 2.2 0 1 1 0 4.4 2.2 2.2 0 0 1 0-4.4zm7 0a2.2 2.2 0 1 1 0 4.4 2.2 2.2 0 0 1 0-4.4zm7 0a2.2 2.2 0 1 1 0 4.4 2.2 2.2 0 0 1 0-4.4z',
  jugadores: 'M3 5h18v2.6H3zm0 11.4h18V19H3zM8 3.1a3.2 3.2 0 1 1 0 6.4 3.2 3.2 0 0 1 0-6.4zm8 11.4a3.2 3.2 0 1 1 0 6.4 3.2 3.2 0 0 1 0-6.4z',
};
// El monograma de la moneda (trazo, no relleno).
export const MONOGRAMA = 'M50 84 V18 H36 A16 16 0 0 0 36 50 H50 M50 18 H64 A16 16 0 0 1 64 50 H50';
const LLENOS = new Set(['jugadores', 'copia', 'comparte']);
export const icono = (n, t = 20) => (TRAZOS[n] ? dibujo(TRAZOS[n], t, LLENOS.has(n)) : comun(n, t));

// Entero al azar en [0, n), sin sesgo.
export function alAzar(n) {
  const a = new Uint32Array(1), tope = Math.floor(2 ** 32 / n) * n;
  do crypto.getRandomValues(a); while (a[0] >= tope);
  return a[0] % n;
}
export function barajar(l) {
  const r = [...l];
  for (let i = r.length - 1; i > 0; i--) { const j = alAzar(i + 1); [r[i], r[j]] = [r[j], r[i]]; }
  return r;
}

// Colores para opciones sin color propio: la paleta de personas del diseno.
export const PALETA = PALETA_PERSONAS.slice(0, 10);
// Colores para los sectores: el suyo o uno de la paleta, sin repetir el de al lado.
export function colores(items) {
  return items.map((it, i) => {
    if (it.color) return it.color;
    let c = PALETA[i % PALETA.length];
    if (i === items.length - 1 && i > 0 && c === (items[0].color ?? PALETA[0])) c = PALETA[(i + 1) % PALETA.length];
    return c;
  });
}
export const tinta = tintaSobre;

export const cabecera = (titulo, extra = '') => html`<header class="az-cab"><button class="az-cuadro" data-volver aria-label="Volver">${icono('atras', 18)}</button><h1><span data-ajusta="18">${titulo}</span></h1>${extra}</header>`;

// Una persona del grupo o alguien de fuera, como opcion de un sorteo.
export const dePersona = (id) => ({ id, texto: nombreDe(id), imagen: miniatura(persona(id)?.foto_url, 240) ?? null, color: colorDe(id), persona: id });
export const deFuera = (nombre, i) => ({ id: `fuera:${nombre}`, texto: nombre, imagen: null, color: PALETA[(i + 3) % PALETA.length] });
// Si dos personas presentes tienen el mismo color, la segunda usa su variante.
export function sinRepetir(items) {
  const ids = items.filter((o) => o.persona).map((o) => o.persona), c = coloresDe(ids);
  return items.map((o) => (o.persona ? { ...o, color: c[ids.indexOf(o.persona)] } : o));
}

// Cara de una persona u opcion: foto con anillo de su color; sin foto, iniciales sobre su color.
export function cara(o, t = 40, { p = t >= 60 ? 3 : 2, fuera = false, foto = true, anillo = null } = {}) {
  const c = o.color ?? PALETA[0], img = foto && (o.imagen ?? (o.persona ? miniatura(persona(o.persona)?.foto_url, t * 3) : null));
  return html`<span class="az-cara${fuera ? ' fuera' : ''}" aria-hidden="true" style="--t:${t}px;--p:${p}px;--c:${c};--i:${tintaSobre(c)}${anillo ? `;--a:${anillo}` : ''}"><span>${img ? html`<img src="${img}" alt="" loading="lazy">` : iniciales(o.texto ?? '?')}</span></span>`;
}
export const caraDe = (id, t, op) => cara({ ...dePersona(id) }, t, op);

// Ajusta el tamano de letra de [data-ajusta] para que quepa en una linea (el valor es el minimo en px).
export function ajustar(raiz) {
  raiz.querySelectorAll('[data-ajusta]').forEach((el) => {
    el.style.fontSize = '';
    const min = +el.dataset.ajusta || 12;
    let f = parseFloat(getComputedStyle(el).fontSize);
    for (let n = 0; n < 30 && f > min && el.scrollWidth > el.clientWidth + 1; n++) { f = Math.max(min, f * 0.93); el.style.fontSize = `${f}px`; }
  });
}
// Ajusta ahora, cuando lleguen las fuentes y al cambiar el tamano de la ventana. Devuelve la limpieza.
export function ajustarSiempre(raiz) {
  const f = () => ajustar(raiz);
  document.fonts?.ready.then(f);
  addEventListener('resize', f);
  return () => removeEventListener('resize', f);
}

// Eleccion de quien juega: los presentes de hoy marcados y se puede anadir a alguien de fuera.
export function jugadores() {
  const st = { si: new Set(datos.presentes()), fuera: [] };
  st.lista = () => sinRepetir([...gente().filter((p) => p.activo && st.si.has(p.id)).map((p) => dePersona(p.id)), ...st.fuera.map(deFuera)]);
  st.pintar = (titulo = '¿Quién juega?') => html`<section class="az-sec"><div class="az-tit"><h2 class="az-etq">${titulo}</h2><button type="button" data-hoy>Solo los de hoy</button></div>
    <div class="az-gente">${gente().filter((p) => p.activo).map((p) => html`<button type="button" data-quien="${p.id}" aria-pressed="${String(st.si.has(p.id))}"><i>${caraDe(p.id, 66)}</i><b>${p.nombre}</b></button>`)}
    ${st.fuera.map((n, i) => html`<button type="button" data-fuera="${n}" aria-pressed="true" aria-label="Quitar a ${n}"><i>${cara(deFuera(n, i), 66)}</i><b>${n}</b></button>`)}</div>
    <form class="az-anade" data-anade><input name="n" maxlength="30" placeholder="Añadir a alguien de fuera" autocomplete="off" aria-label="Nombre de alguien de fuera"><button class="az-cuadro" aria-label="Añadir">${icono('mas', 18)}</button></form>
    <p class="az-texto">${st.lista().length === 1 ? '1 jugador' : `${st.lista().length} jugadores`}</p></section>`;
  // Devuelve true si ha cambiado algo.
  st.pulsar = (e) => {
    const q = e.target.closest('[data-quien]'), f = e.target.closest('[data-fuera]');
    if (q) { if (!st.si.delete(q.dataset.quien)) st.si.add(q.dataset.quien); return true; }
    if (f) { st.fuera = st.fuera.filter((n) => n !== f.dataset.fuera); return true; }
    if (e.target.closest('[data-hoy]')) { st.si = new Set(datos.presentes()); return true; }
    return false;
  };
  st.anadir = (form) => {
    const n = form.n.value.trim().replace(/\s+/g, ' ');
    if (!n) return false;
    if (st.fuera.includes(n) || st.lista().some((x) => x.texto.toLocaleLowerCase('es') === n.toLocaleLowerCase('es'))) { aviso('Ya está en la lista.'); return false; }
    st.fuera.push(n);
    return true;
  };
  return st;
}

// Boton de publicar: no es automatico, solo si quien tira quiere.
export const botonPublicar = (hecho, clase = 'linea') => html`<button class="az-btn ${clase}" data-publicar ${hecho ? 'disabled' : ''}><span>${hecho ? 'Publicado' : 'Publicar en la actividad'}</span></button>`;
export async function publicar(boton, tipo, texto) {
  boton.disabled = true;
  try { await datos.publicar(tipo, texto); boton.innerHTML = '<span>Publicado</span>'; return true; }
  catch (e) { aviso(mensaje(e)); boton.disabled = false; return false; }
}
export const enumerar = (l) => (l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} y ${l.at(-1)}`);
