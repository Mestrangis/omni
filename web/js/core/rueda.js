// Que siempre se note cuando la app esta cargando. Una sola pieza para todas las herramientas; lo que hay en marcha lo dice actividad.js.
// - Lo que se toca se ve pulsado al instante.
// - Si lo que ha hecho un boton pasa de 3 decimas, sale la rueda dentro de el. Mientras dura no se puede volver a pulsar.
// - Si ya hay algo en la pantalla y se esta poniendo al dia, una rueda pequena arriba, que no tapa ni bloquea nada.
// - Si aun no hay nada que ensenar, la rueda del centro (esperar(), en espera.js).
// - A los 8 segundos se dice, con "Reintentar"; y si no hay conexion, tambien.
import { crear, html, alPintar } from './html.js';
import { rueda } from './espera.js';
import { sinRed } from './red.js';
import * as actividad from './actividad.js';

const TARDA = 300, MUCHO = 8000, SEGUIDA = 90, PULSA = 120;
const BOTON = 'button, [role=button]', TOCABLE = `${BOTON}, a[href], summary`;

// Pulsado ------------------------------------------------------------------------------------------------------------------
let tocado = null;
function soltar(ya) {
  if (!tocado) return;
  const { el, t } = tocado;
  tocado = null;
  setTimeout(() => el.classList.remove('rueda-pulsa'), ya ? 0 : Math.max(0, PULSA - (Date.now() - t)));
}
addEventListener('pointerdown', (e) => {
  soltar(true);
  const el = e.target.closest?.(TOCABLE);
  if (!e.target.closest?.(BOTON)) clic = null; // lo que venga ya no es del boton de antes
  if (!el || el.disabled || el.ariaDisabled === 'true') return;
  tocado = { el, t: Date.now() };
  el.classList.add('rueda-pulsa');
}, true);
addEventListener('pointerup', () => soltar(false), true);
addEventListener('pointercancel', () => soltar(true), true);

// Botones ------------------------------------------------------------------------------------------------------------------
// Al repintarse una pantalla sus botones son otros: cada uno se reconoce por lo que es (sus data-*, su nombre, su clase).
const datosDe = (b) => [...b.attributes].filter((a) => a.name.startsWith('data-') || a.name === 'name' || a.name === 'value').map((a) => `${a.name}=${a.value}`).sort().join('|');
const claseDe = (b) => [...b.classList].filter((c) => !['con-rueda', 'rueda-ancha', 'rueda-pulsa'].includes(c)).join(' ');
const claveDe = (b) => { const d = datosDe(b); return d ? `${b.tagName}|${d}` : `${b.tagName}|${b.type}|${claseDe(b)}|${b.getAttribute('aria-label') ?? ''}`; };
const iguales = (clave, donde) => [...donde.querySelectorAll(BOTON)].filter((b) => claveDe(b) === clave);
function ficha(b) {
  const capa = !b.closest('#pantalla'), donde = capa ? [...document.body.children].find((x) => x.contains(b)) : document.getElementById('pantalla');
  const clave = claveDe(b);
  return { el: b, clave, donde, capa, puesto: iguales(clave, donde).indexOf(b), ruta: location.hash };
}
// El de ahora en la pantalla, o null si ya no esta.
function actual(f) {
  if (f.el.isConnected) return f.el;
  if (!f.donde.isConnected || f.ruta !== location.hash) return null;
  const l = iguales(f.clave, f.donde);
  return l[f.puesto] ?? l[0] ?? null;
}

// El ultimo toque: { toques: [ficha...], t }. Al confirmar algo en una hoja, la hoja se cierra y la rueda va al boton que la abrio.
let clic = null;
const acciones = new Set(); // { toques, t, van, fin, el }
const suyo = (a) => { for (const f of a.toques) { const el = actual(f); if (el) return el; } return null; };
const ocupada = (b) => { for (const a of acciones) if (suyo(a) === b) return a; return null; };
addEventListener('click', (e) => {
  const b = e.target.closest?.(BOTON);
  if (!b) return;
  if (ocupada(b)) { e.preventDefault(); e.stopImmediatePropagation(); return; }
  const f = ficha(b), antes = clic?.toques ?? [];
  // Un boton de una hoja cuelga del que la abrio; uno de la pantalla empieza de nuevo.
  clic = { toques: f.capa ? [f, ...antes.filter((x) => x.el !== b && x.donde !== f.donde)].slice(0, 4) : [f], t: Date.now() };
}, true);
// Con Intro en un campo, el navegador pulsa el boton del formulario: si esta ocupado, el envio tampoco sale.
addEventListener('submit', (e) => {
  const b = e.submitter ?? e.target.querySelector('button:not([type=button])');
  if (b && ocupada(b)) { e.preventDefault(); e.stopImmediatePropagation(); }
}, true);

function poner(a) {
  const el = suyo(a);
  if (a.el && a.el !== el) quitar(a);
  if (!el || Date.now() - a.t < TARDA) return;
  if (a.el === el && a.rueda.isConnected) return;
  a.el = el;
  a.rueda ??= rueda();
  if (getComputedStyle(el).position === 'static') { el.style.position = 'relative'; a.suelto = true; }
  el.classList.add('con-rueda');
  el.classList.toggle('rueda-ancha', el.offsetHeight > 72 || (el.offsetWidth > 120 && el.textContent.trim().length > 40));
  el.setAttribute('aria-busy', 'true');
  el.append(a.rueda);
}
function quitar(a) {
  a.rueda?.remove();
  if (!a.el) return;
  a.el.classList.remove('con-rueda', 'rueda-ancha');
  a.el.removeAttribute('aria-busy');
  if (a.suelto) { a.el.style.position = ''; a.suelto = false; }
  a.el = null;
}

// De quien es una peticion que empieza: del boton que se acaba de pulsar, si es suya, o de nadie.
function deQuien(x) {
  if (x.tipo === 'callada') return null;
  // Lo que un boton pide despues de lo primero (guardar y volver a leer) sigue siendo suyo.
  for (const a of acciones) if (a.hizo && !a.van.size && Date.now() - a.acabo < SEGUIDA) return a;
  if (!clic || x.tipo === 'refresca') return null;
  const pasado = Date.now() - clic.t;
  // Guardar puede empezar un rato despues (preparar una foto); leer es enseguida.
  if (pasado > (x.tipo === 'hace' ? 10e3 : 400)) return null;
  let a = [...acciones].find((y) => y.clic === clic);
  if (!a) { a = { clic, toques: clic.toques, t: clic.t, van: new Set(), el: null, rueda: null, hizo: false }; if (!suyo(a)) return null; acciones.add(a); }
  a.hizo ||= x.tipo === 'hace';
  return a;
}
actividad.alCambiar((x, empieza) => {
  if (empieza) {
    const a = deQuien(x);
    if (a) { x.accion = a; a.van.add(x); clearTimeout(a.fin); }
  } else if (x.accion) {
    const a = x.accion;
    a.van.delete(x); a.acabo = Date.now();
    if (!a.van.size) { clearTimeout(a.fin); a.fin = setTimeout(() => { if (a.van.size) return; acciones.delete(a); quitar(a); if (clic === a.clic) clic = null; }, SEGUIDA); }
  }
  andar();
});

// Arriba, en el centro y a los 8 segundos ------------------------------------------------------------------------------------
const $arriba = crear(html`<div class="gira-arriba" role="status" aria-label="Actualizando" hidden></div>`);
$arriba.append(rueda());
const $nota = crear(html`<p class="sin-red tarda" role="status" hidden><span>Está tardando más de lo normal</span><button type="button">Reintentar</button></p>`);
document.body.append($arriba, $nota);
$nota.querySelector('button').addEventListener('click', () => { $nota.hidden = true; actividad.cortarLecturas(); setTimeout(() => dispatchEvent(new Event('online')), 50); }); // lo mismo que al volver la red: cada cual pide lo suyo

const enCentro = document.getElementsByClassName('cargando');
let centro = 0, reloj = 0, ociosa = 0, repetir = null;
// Lo que hace "Reintentar" cuando no hay nada en la pantalla: la abre otra vez (app.js).
export const alReintentar = (f) => { repetir = f; };
window.putedex.otraVez = () => { centro = 0; actividad.cortarLecturas(); setTimeout(() => (repetir ?? window.putedex.reintentar)(), 50); };

function mirar() {
  const ahora = Date.now(), hay = enCentro.length > 0;
  for (const a of acciones) poner(a);
  if (!hay) centro = 0; else centro ||= ahora;
  if (hay) {
    const sin = sinRed(), toca = sin || ahora - centro > MUCHO;
    [...enCentro].forEach((c, i) => {
      const p = c.querySelector('.cargando-dice');
      if (!p) return;
      p.hidden = !toca || i > 0;
      const t = p.querySelector('span'), dice = sin ? 'No hay conexión' : 'Está tardando más de lo normal';
      if (toca && t.textContent !== dice) t.textContent = dice;
    });
  }
  const detras = [...actividad.vivas].filter((x) => !x.accion && x.tipo !== 'callada'), botones = [...acciones].some((a) => a.el);
  const lleva = (l) => l.reduce((m, x) => Math.max(m, ahora - x.desde), 0);
  $arriba.hidden = hay || botones || lleva(detras) < TARDA;
  // Lo que cambia algo no se reintenta solo: podria hacerse dos veces. Si falla, el boton vuelve y se dice.
  const lee = lleva(detras.filter((x) => x.tipo !== 'hace')) > MUCHO, hace = lleva([...actividad.vivas].filter((x) => x.tipo !== 'callada')) > MUCHO;
  $nota.hidden = hay || sinRed() || !(lee || hace);
  $nota.lastElementChild.hidden = !lee;
  ociosa = hay || acciones.size || detras.length ? 0 : ociosa + 1;
  if (ociosa > 20) { clearInterval(reloj); reloj = 0; }
}
function andar() { ociosa = 0; if (!reloj) reloj = setInterval(mirar, 100); }
// Tras repintar, la rueda vuelve a su boton sin esperar.
alPintar(() => { if (acciones.size) for (const a of acciones) poner(a); if (enCentro.length) andar(); });
addEventListener('hashchange', andar);
andar();
