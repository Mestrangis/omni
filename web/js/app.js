// Arranque y enrutador (#/ruta/...).
import { html, pintar } from './core/html.js';
import { icono } from './core/iconos.js';
import { sb, miId } from './core/nube.js';
import * as gente from './core/gente.js';
import * as cache from './core/cache.js';
import { AppNativa, nativa, cerrarUltima, cerrarCapas } from './core/ui.js';
import * as tema from './core/tema.js';
import * as actualizar from './core/actualizar.js';
import { pila, anotar, reemplazar, volver } from './core/rutas.js';

tema.aplicar(null); // antes de pintar nada, para que no destelle en claro
import { hueco } from './core/lista.js';
import { contar } from './core/orden.js';
import { HERRAMIENTAS } from './tools/manifiesto.js';
import { baldosa } from './tools/baldosas.js';

const $pantalla = document.getElementById('pantalla'), $barra = document.getElementById('barra');
const PAGINAS = {
  '': () => import('./pages/inicio.js'),
  perfil: () => import('./pages/perfil.js'),
  admin: () => import('./pages/admin.js'),
  instalar: () => import('./pages/instalar.js'),
  acceso: () => import('./pages/acceso.js'),
  registro: () => import('./pages/registro.js'),
};
const PUBLICAS = new Set(['instalar', 'acceso', 'registro']);
let limpiar = null, turno = 0, hayVersionNueva = false;

export { volver };

// Barra: Inicio y Perfil siempre; en medio, las herramientas que cada uno fija en Perfil (hasta 3).
export const BARRA_DEFECTO = ['contadores', 'cartas', 'azar'];
export const fijadas = () => {
  const ids = gente.yo()?.barra ?? BARRA_DEFECTO;
  return ids.map((id) => HERRAMIENTAS.find((h) => h.id === id)).filter(Boolean).slice(0, 3);
};
let rutaActual = '';
const ponerBarra = hueco($barra);
function barra(primera = rutaActual) {
  rutaActual = primera;
  const items = [
    { ruta: '', nombre: 'Inicio', dib: icono('inicio', 22) },
    ...fijadas().map((h) => ({ ruta: h.ruta, nombre: h.nombre, dib: baldosa(h, 22) })),
    { ruta: 'perfil', nombre: 'Perfil', dib: miId() ? gente.avatar(miId(), 22) : icono('persona', 22) },
  ];
  ponerBarra(html`${items.map((i) => html`<a href="#/${i.ruta}" ${primera ? html`data-pestana="#/${primera}"` : ''} ${i.ruta === primera ? html`aria-current="page"` : ''}>${i.dib}${i.nombre}</a>`)}`);
}

async function navegar() {
  if (hayVersionNueva) return location.reload();
  const mio = ++turno;
  const [primera = '', ...partes] = location.hash.replace(/^#\/?/, '').split('/').map(decodeURIComponent);
  const dentro = !!miId();
  if (!dentro && !PUBLICAS.has(primera)) return location.replace('#/acceso');
  if (dentro && (primera === 'acceso' || primera === 'registro')) return location.replace('#/');

  const hash = location.hash || '#/';
  if (!anotar(hash)) return;

  const herramienta = HERRAMIENTAS.find((h) => h.ruta === primera);
  const cargar = herramienta?.cargar ?? PAGINAS[primera];
  if (!cargar) return reemplazar('#/');
  let modulo;
  try { modulo = await cargar(); } catch (e) {
    console.error(e);
    if (mio === turno) pintar($pantalla, html`<div class="pagina centrada"><h1>No se ha podido abrir</h1><p class="suave">Comprueba la conexión y vuelve a intentarlo.</p><button class="boton principal" onclick="location.reload()">Reintentar</button></div>`);
    return;
  }
  if (mio !== turno) return;
  if (herramienta && herramienta.ruta !== rutaActual) contar(herramienta.id); // para ordenar el inicio por uso
  limpiar?.();
  limpiar = null;
  cerrarCapas();
  tema.aplicar(herramienta ?? null);
  barra(primera);
  $barra.hidden = !dentro || PUBLICAS.has(primera);
  $pantalla.replaceChildren();
  scrollTo(0, 0);
  limpiar = modulo.montar($pantalla, partes) ?? null;
}
export const mostrarBarra = (si) => { $barra.hidden = !si; };

// Sesion -------------------------------------------------------------------
let pararGente = null;
gente.alCambiar(() => barra());
async function entrar() {
  if (!miId() || pararGente) return;
  pararGente = gente.directo();
  try {
    const l = await gente.refrescar();
    if (!l.length) { await salir(); return; } // cuenta desactivada o borrada
    sb.rpc('latido').then(() => {});
  } catch (e) { console.warn(e); }
}
export async function salir() {
  await sb.auth.signOut({ scope: 'local' }).catch(() => {});
}
sb.auth.onAuthStateChange((evento) => {
  // Fuera del aviso: supabase-js no permite llamarse a si mismo aqui dentro.
  setTimeout(async () => {
    if (evento === 'SIGNED_IN') { entrar(); if (/^#\/(acceso|registro)/.test(location.hash)) reemplazar('#/'); }
    if (evento === 'SIGNED_OUT') {
      pararGente?.(); pararGente = null;
      await cache.vaciar();
      location.replace('#/acceso');
      location.reload();
    }
  });
});

// Arranque -----------------------------------------------------------------
if (nativa) {
  document.documentElement.classList.add('nativa');
  AppNativa.addListener('backButton', () => {
    if (cerrarUltima()) return;
    if (pila.length > 1) history.back();
    else if (location.hash.replace(/^#\/?/, '')) reemplazar('#/');
    else AppNativa.minimizeApp();
  });
} else if ('serviceWorker' in navigator) {
  const habia = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.register('sw.js').catch(console.warn);
  navigator.serviceWorker.addEventListener('controllerchange', () => { hayVersionNueva = habia; });
}
navigator.storage?.persist?.().catch(() => {});

// Nada de menu del sistema ni de arrastrar enlaces o imagenes, salvo en los campos de texto.
for (const t of ['contextmenu', 'dragstart', 'selectstart']) {
  document.addEventListener(t, (e) => { if (!(e.target.closest ? e.target : e.target.parentElement)?.closest('input, textarea')) e.preventDefault(); });
}

// Enlaces desde el widget de Contadores (app.omni.grupo://abrir/contadores/<id>).
const deEnlace = (url) => {
  const m = /^app\.omni\.grupo:\/\/abrir\/(contadores\/[0-9a-f-]{36})$/.exec(url ?? '');
  return m ? `#/${m[1]}` : null;
};
if (nativa) {
  AppNativa.addListener('appUrlOpen', ({ url }) => { const h = deEnlace(url); if (h && miId()) location.hash = h; });
  const h = deEnlace((await AppNativa.getLaunchUrl().catch(() => null))?.url);
  if (h && miId()) history.replaceState(null, '', h);
}

addEventListener('hashchange', navegar);
// La primera pantalla se va cargando mientras se lee quien es quien.
if (miId() && !location.hash.replace(/^#\/?/, '')) PAGINAS['']().catch(() => {});
await gente.cargarCache();
navegar();
entrar();
actualizar.arrancar();
