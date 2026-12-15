// Tutoriales: pocas pantallas deslizables con una ilustracion animada y un texto corto, Siguiente / Saltar y puntos.
// Los textos vienen de la base de datos (los edita el admin); cada herramienta pone las ilustraciones y su estilo.
// Se abren solos la primera vez que alguien entra en un sitio (se guarda en su perfil) y luego con el boton "?".
import { html, crear, crudo } from './html.js';
import { sb, pedir } from './nube.js';
import * as cache from './cache.js';
import * as gente from './gente.js';
import { abrirCapa } from './ui.js';

// id del tutorial -> () => import(modulo con { clase, ilustraciones: { [pantalla]: () => html } })
const REGISTRO = new Map();
export const registrar = (id, cargar) => REGISTRO.set(id, cargar);

let textos = null, pidiendo = null;
async function cargarTextos() {
  textos ??= await cache.leer('tutoriales');
  pidiendo ??= pedir(sb.from('tutoriales').select('id, nombre, pantallas'))
    .then((l) => { textos = Object.fromEntries(l.map((t) => [t.id, t])); cache.guardar('tutoriales', textos); return textos; })
    .finally(() => { setTimeout(() => { pidiendo = null; }, 60000); });
  if (textos) { pidiendo.catch(() => {}); return textos; }
  return pidiendo;
}
export const todos = async () => Object.values(await cargarTextos());
export function cambiarTextos(id, t) { if (textos?.[id]) { textos[id] = t; cache.guardar('tutoriales', textos); } }

// Boton "?" para la cabecera. modo: variante del tutorial (p. ej. 'rapido').
export const boton = (id, modo = '', clase = '') =>
  html`<button type="button" class="tut-ayuda ${clase}" data-tutorial="${id}" data-tutorial-modo="${modo}" aria-label="Cómo funciona">?</button>`;
document.addEventListener('click', (e) => {
  const b = e.target.closest?.('[data-tutorial]');
  if (!b) return;
  e.preventDefault();
  e.stopPropagation();
  abrir(b.dataset.tutorial, { modo: b.dataset.tutorialModo || '' });
}, true);

const vistosLocal = new Set();
// La primera vez en ese sitio: se abre y se apunta en el perfil (en todos sus dispositivos).
export async function primeraVez(id, opciones = {}) {
  const clave = opciones.modo ? `${id}:${opciones.modo}` : id;
  if (vistosLocal.has(clave)) return;
  let yo = gente.yo();
  if (!yo) {
    // El perfil puede no haber llegado aun al abrir la app.
    await new Promise((ok) => { const baja = gente.alCambiar(() => { if (gente.yo()) { baja(); ok(); } }); setTimeout(() => { baja(); ok(); }, 4000); });
    yo = gente.yo();
  }
  if (!yo || (yo.tutoriales_vistos ?? []).includes(clave) || vistosLocal.has(clave)) return;
  vistosLocal.add(clave);
  const abierto = await abrir(id, opciones);
  if (!abierto) { vistosLocal.delete(clave); return; }
  yo.tutoriales_vistos = [...(yo.tutoriales_vistos ?? []), clave];
  sb.rpc('tutorial_visto', { t: clave }).then(() => {}, () => {});
}

let abierto = null;
// Devuelve si se ha podido abrir (sin textos todavia, por ejemplo sin red la primera vez, no se abre).
export async function abrir(id, { modo = '' } = {}) {
  if (abierto) return false;
  abierto = true;
  try {
    const [t, m] = await Promise.all([cargarTextos().then((x) => x?.[id]).catch(() => textos?.[id]), REGISTRO.get(id)?.()]);
    if (!t || !m) return false;
    const pantallas = t.pantallas.filter((p) => !p.solo || p.solo === modo);
    mostrar(pantallas, m);
    return true;
  } finally { abierto = false; }
}

const quieto = matchMedia('(prefers-reduced-motion: reduce)');
function mostrar(pantallas, { clase = '', ilustraciones = {} }) {
  let i = 0;
  const n = pantallas.length;
  const el = crear(html`<div class="tut ${clase}" role="dialog" aria-modal="true" aria-roledescription="tutorial" aria-label="Cómo funciona">
    <div class="tut-caja">
      <header class="tut-cab"><span class="tut-num" aria-hidden="true"></span><button type="button" class="tut-saltar" data-saltar>Saltar</button></header>
      <div class="tut-ventana"><div class="tut-tira">${pantallas.map((p, k) => html`<section class="tut-pant" aria-roledescription="pantalla" aria-label="${k + 1} de ${n}: ${p.titulo}" ${k ? crudo('aria-hidden="true"') : ''}>
        <div class="tut-ilus" aria-hidden="true">${ilustraciones[p.id]?.() ?? ''}</div>
        <div class="tut-texto"><h2>${p.titulo}</h2><p>${p.texto}</p></div></section>`)}</div></div>
      <footer class="tut-pie"><div class="tut-puntos" role="tablist" aria-label="Pantallas">${pantallas.map((p, k) => html`<button type="button" role="tab" data-ir="${k}" aria-label="Pantalla ${k + 1}: ${p.titulo}"></button>`)}</div>
        <button type="button" class="tut-sig" data-siguiente></button></footer>
    </div></div>`);
  const tira = el.querySelector('.tut-tira'), pants = [...el.querySelectorAll('.tut-pant')];
  const capa = abrirCapa(el);
  function ir(k, arrastre = 0) {
    i = Math.max(0, Math.min(n - 1, k));
    tira.style.transition = arrastre || quieto.matches ? 'none' : '';
    tira.style.transform = `translateX(calc(${-i * 100}% + ${arrastre}px))`;
    if (arrastre) return;
    pants.forEach((p, k2) => { p.toggleAttribute('aria-hidden', k2 !== i); p.classList.toggle('activa', k2 === i); });
    el.querySelectorAll('[data-ir]').forEach((b, k2) => b.setAttribute('aria-selected', String(k2 === i)));
    el.querySelector('.tut-num').textContent = `${i + 1} / ${n}`;
    el.querySelector('[data-siguiente]').textContent = i === n - 1 ? 'Entendido' : 'Siguiente';
  }
  ir(0);
  el.querySelector('[data-siguiente]').focus();
  el.addEventListener('click', (e) => {
    if (e.target.closest('[data-saltar]')) return capa.cerrar();
    if (e.target.closest('[data-siguiente]')) return i === n - 1 ? capa.cerrar() : ir(i + 1);
    const p = e.target.closest('[data-ir]');
    if (p) ir(+p.dataset.ir);
  });
  el.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowRight') { e.preventDefault(); ir(i + 1); }
    if (e.key === 'ArrowLeft') { e.preventDefault(); ir(i - 1); }
  });
  // Deslizar con el dedo (o el raton).
  const ventana = el.querySelector('.tut-ventana');
  let x0 = null, y0 = 0, dx = 0, id = null;
  ventana.addEventListener('pointerdown', (e) => { if (e.isPrimary) { x0 = e.clientX; y0 = e.clientY; dx = 0; id = e.pointerId; } });
  ventana.addEventListener('pointermove', (e) => {
    if (x0 === null || e.pointerId !== id) return;
    dx = e.clientX - x0;
    if (Math.abs(dx) < 8 || Math.abs(dx) < Math.abs(e.clientY - y0)) return;
    ventana.setPointerCapture(e.pointerId);
    const borde = (i === 0 && dx > 0) || (i === n - 1 && dx < 0);
    ir(i, borde ? dx * 0.3 : dx);
  });
  const soltar = () => {
    if (x0 === null) return;
    const w = ventana.clientWidth;
    x0 = null;
    ir(Math.abs(dx) > w * 0.18 ? i + (dx < 0 ? 1 : -1) : i);
  };
  ventana.addEventListener('pointerup', soltar);
  ventana.addEventListener('pointercancel', soltar);
}
