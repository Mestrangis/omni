// Lo comun de Azar: iconos, sorteo justo, cabeceras, eleccion de quien juega y publicar en el grupo.
import { html } from '../../core/html.js';
import { dibujo, icono as comun } from '../../core/iconos.js';
import { gente, persona, nombreDe, colorVivo, avatar, miniatura } from '../../core/gente.js';
import { aviso } from '../../core/ui.js';
import { mensaje } from '../../core/nube.js';
import * as datos from './datos.js';

export const ACENTO = '#2D6A5A';
// Trazos para fill-rule nonzero y evenodd: los huecos van en sentido contrario.
export const TRAZOS = {
  dado: 'M6 3h12a3 3 0 0 1 3 3v12a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3V6a3 3 0 0 1 3-3zm2 3.4a1.6 1.6 0 1 0 0 3.2 1.6 1.6 0 1 0 0-3.2zm8 0a1.6 1.6 0 1 0 0 3.2 1.6 1.6 0 1 0 0-3.2zm-4 4a1.6 1.6 0 1 0 0 3.2 1.6 1.6 0 1 0 0-3.2zm-4 4a1.6 1.6 0 1 0 0 3.2 1.6 1.6 0 1 0 0-3.2zm8 0a1.6 1.6 0 1 0 0 3.2 1.6 1.6 0 1 0 0-3.2z',
  ruleta: 'M12 2a10 10 0 1 1 0 20 10 10 0 0 1 0-20zm-1.2 2.6a7.5 7.5 0 0 0-6.2 6.2h6.2zm2.4 0v6.2h6.2a7.5 7.5 0 0 0-6.2-6.2zm6.2 8.6h-6.2v6.2a7.5 7.5 0 0 0 6.2-6.2zm-8.6 6.2v-6.2H4.6a7.5 7.5 0 0 0 6.2 6.2z',
  moneda: 'M12 2a10 10 0 1 1 0 20 10 10 0 0 1 0-20zm0 2.6a7.4 7.4 0 1 0 0 14.8 7.4 7.4 0 1 0 0-14.8zm0 2.4a5 5 0 1 1 0 10 5 5 0 0 1 0-10z',
  paga: 'M3 7.5A2.5 2.5 0 0 1 5.5 5h13A2.5 2.5 0 0 1 21 7.5v9a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 16.5zm2.5 1.5v1.8h13V9zm9.5 4.4v2.4h3.5v-2.4z',
  copiar: 'M8 2h12v14h-3V5H8zM4 7h11v15H4z',
  lista: 'M3 5h3v3H3zm5 0h13v3H8zm-5 5.5h3v3H3zm5 0h13v3H8zM3 16h3v3H3zm5 0h13v3H8z',
};
export const icono = (n, t = 20) => (TRAZOS[n] ? dibujo(TRAZOS[n], t) : comun(n, t));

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

export const PALETA = ['#2D6A5A', '#C9A24F', '#8E1B2C', '#4F7FA8', '#3C4048', '#7A5C9E', '#A3401F', '#1F5B4A', '#B9A5CF', '#E2BE63'];
// Colores para los sectores: el suyo o uno de la paleta, sin repetir el de al lado.
export function colores(items) {
  return items.map((it, i) => {
    if (it.color) return it.color;
    let c = PALETA[i % PALETA.length];
    if (i === items.length - 1 && i > 0 && c === (items[0].color ?? PALETA[0])) c = PALETA[(i + 1) % PALETA.length];
    return c;
  });
}
export function tinta(hex) {
  const n = parseInt(hex.slice(1), 16), [r, g, b] = [n >> 16, (n >> 8) & 255, n & 255];
  return 0.299 * r + 0.587 * g + 0.114 * b > 150 ? '#1E1F22' : '#FFFFFF';
}

export const cabecera = (titulo, extra = '') => html`<header class="cabecera"><button class="cuadrado" data-volver aria-label="Volver">${comun('atras', 20)}</button><h1 style="font-size:22px">${titulo}</h1>${extra}</header>`;

// Una persona del grupo o alguien de fuera, como opcion de un sorteo.
export const dePersona = (id) => ({ id, texto: nombreDe(id), imagen: miniatura(persona(id)?.foto_url, 240) ?? null, color: colorVivo(id), persona: id });
export const deFuera = (nombre, i) => ({ id: `fuera:${nombre}`, texto: nombre, imagen: null, color: PALETA[(i + 3) % PALETA.length] });

// Eleccion de quien juega: los presentes de hoy marcados y se puede anadir a alguien de fuera.
export function jugadores() {
  const st = { si: new Set(datos.presentes()), fuera: [] };
  st.lista = () => [...gente().filter((p) => p.activo && st.si.has(p.id)).map((p) => dePersona(p.id)), ...st.fuera.map(deFuera)];
  st.pintar = () => html`<div class="az-gente">${gente().filter((p) => p.activo).map((p) => html`<button type="button" data-quien="${p.id}" aria-pressed="${String(st.si.has(p.id))}">${avatar(p.id, 44, true)}<span>${p.nombre}</span></button>`)}
    ${st.fuera.map((n) => html`<button type="button" data-fuera="${n}" aria-pressed="true" aria-label="Quitar a ${n}"><span class="az-inicial">${[...n][0]?.toLocaleUpperCase('es')}</span><span>${n}</span></button>`)}</div>
    <form class="az-anade" data-anade><input name="n" maxlength="30" placeholder="Añadir a alguien de fuera" autocomplete="off" aria-label="Nombre de alguien de fuera"><button class="boton secundario" aria-label="Añadir">${comun('mas', 18)}</button></form>`;
  // Devuelve true si ha cambiado algo.
  st.pulsar = (e) => {
    const q = e.target.closest('[data-quien]'), f = e.target.closest('[data-fuera]');
    if (q) { if (!st.si.delete(q.dataset.quien)) st.si.add(q.dataset.quien); return true; }
    if (f) { st.fuera = st.fuera.filter((n) => n !== f.dataset.fuera); return true; }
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
export const botonPublicar = (hecho) => html`<button class="boton fantasma" data-publicar ${hecho ? 'disabled' : ''}>${comun(hecho ? 'hecho' : 'grupo', 18)}${hecho ? 'Publicado en la actividad' : 'Publicar en la actividad del grupo'}</button>`;
export async function publicar(boton, tipo, texto) {
  boton.disabled = true;
  try { await datos.publicar(tipo, texto); boton.innerHTML = String(html`${comun('hecho', 18)}Publicado en la actividad`); return true; }
  catch (e) { aviso(mensaje(e)); boton.disabled = false; return false; }
}
export const enumerar = (l) => (l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} y ${l.at(-1)}`);
