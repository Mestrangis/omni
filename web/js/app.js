// Arranque y enrutador (#/ruta/...). No hay barra de navegacion: se vuelve con el boton de arriba a la izquierda.
import { pintar } from './core/html.js';
import { comoMucho, esqueleto, fallo, LIMITE } from './core/espera.js';
import { sb, miId, olvidarSesion } from './core/nube.js';
import * as gente from './core/gente.js';
import * as copia from './core/copia.js';
import { AppNativa, nativa, cerrarUltima, cerrarCapas } from './core/ui.js';
import { enPrimerPlano } from './core/vida.js';
import * as tema from './core/tema.js';
import * as actualizar from './core/actualizar.js';
import * as avisos from './core/avisos.js';
import * as push from './core/push.js';
import * as novedades from './core/novedades.js';
import * as carga from './core/carga.js';
import * as calma from './core/calma.js';
import { alReintentar } from './core/rueda.js';
import { pila, anotar, reemplazar, volver } from './core/rutas.js';

tema.aplicar(null); // antes de pintar nada, para que no destelle en claro
import { contar } from './core/orden.js';
import { HERRAMIENTAS } from './tools/manifiesto.js';

const $pantalla = document.getElementById('pantalla');
const PAGINAS = {
  '': () => import('./pages/inicio.js'),
  perfil: () => import('./pages/perfil.js'),
  admin: () => import('./pages/admin.js'),
  avisos: () => import('./pages/avisos.js'),
  instalar: () => import('./pages/instalar.js'),
  acceso: () => import('./pages/acceso.js'),
  registro: () => import('./pages/registro.js'),
};
const PUBLICAS = new Set(['instalar', 'acceso', 'registro']);
let limpiar = null, rutaActual = '', turno = 0, hayVersionNueva = false;

export { volver };

async function navegar(otra) {
  if (hayVersionNueva) return location.reload();
  const mio = ++turno;
  const [primera = '', ...partes] = location.hash.replace(/^#\/?/, '').split('/').map(decodeURIComponent);
  const dentro = !!miId();
  if (!dentro && !PUBLICAS.has(primera)) return location.replace('#/acceso');
  if (dentro && (primera === 'acceso' || primera === 'registro')) return location.replace('#/');

  const hash = location.hash || '#/';
  if (otra !== true && !anotar(hash)) return;

  const herramienta = HERRAMIENTAS.find((h) => h.ruta === primera);
  const cargar = herramienta?.cargar ?? PAGINAS[primera];
  if (!cargar) return reemplazar('#/');
  // Quita la pantalla anterior. Si la nueva tarda en descargarse, se hace ya y queda la rueda.
  let quitada = false;
  const quitar = () => {
    if (quitada || mio !== turno) return;
    quitada = true;
    try { limpiar?.(); } catch (e) { console.error(e); }
    limpiar = null;
    cerrarCapas();
    tema.aplicar(herramienta ?? null);
    $pantalla.replaceChildren(esqueleto());
    scrollTo(0, 0);
  };
  const atascada = (e) => {
    console.error(e);
    if (mio !== turno) return;
    quitar();
    if (!window.putedex.rescatar()) pintar($pantalla, fallo());
  };
  const pronto = setTimeout(quitar, 250), tarde = setTimeout(() => atascada(new Error(`No llega ${hash}`)), LIMITE);
  let modulo;
  try { modulo = await cargar(); } catch (e) { return atascada(e); } finally { clearTimeout(pronto); clearTimeout(tarde); }
  if (mio !== turno) return;
  if (herramienta && herramienta.ruta !== rutaActual) contar(herramienta.id); // para ordenar el inicio por uso
  quitar();
  rutaActual = primera;
  $pantalla.replaceChildren();
  try { limpiar = modulo.montar($pantalla, partes) ?? null; } catch (e) { console.error(e); pintar($pantalla, fallo()); }
  window.putedex.listo();
}

// Sesion -------------------------------------------------------------------
let pararGente = null;
async function entrar() {
  if (!miId() || pararGente) return;
  pararGente = gente.directo();
  // Si se abre por el inicio, todo viene en su peticion.
  const porInicio = !location.hash.replace(/^#\/?/, '');
  if (!porInicio) carga.yaAbierta();
  try {
    let l;
    try { l = porInicio ? (await carga.cargar()).gente ?? gente.gente() : await gente.refrescar(); } catch (e) {
      // La base no contesta: lo demas arranca con lo guardado, sin pedir nada, y esto se repite cada vez mas tarde.
      console.warn(e);
      acompanar(true);
      if (porInicio) l = (await carga.primera).gente ?? gente.gente(); // la repite el inicio
      else for (let n = 1; !l; n++) { await calma.duerme(Math.max(calma.falta(), calma.retraso(n, 2500, 120e3))); if (enPrimerPlano()) l = await gente.refrescar().catch(() => null); }
    }
    if (!l.length) { await salir(); return; } // cuenta desactivada o borrada
    tema.sincronizar(gente.yo()?.apariencia); // el tema de la base, el mismo en todos sus dispositivos
    gente.alCambiar(() => tema.sincronizar(gente.yo()?.apariencia));
    if (!porInicio) sb.rpc('latido').then(() => {});
    acompanar(porInicio);
  } catch (e) { console.warn(e); }
}
let acompanada = false;
function acompanar(ya) {
  if (acompanada) return;
  acompanada = true;
  avisos.arrancar(ya);
  import('./tools/contadores/cola.js').then((m) => m.arrancar()).catch(console.warn); // los +1 que se quedaron sin enviar
  novedades.arrancar(ya);
  push.arrancar();
}
let aposta = false; // si la sesion se acaba sola, lo que aun no se ha mandado espera a que vuelva a entrar
export async function salir() {
  aposta = true;
  await push.alSalir();
  await comoMucho(3000, sb.auth.signOut({ scope: 'local' }).catch(() => {}));
  if (miId()) { await olvidarSesion(); await fuera(); }
}
async function fuera() {
  pararGente?.(); pararGente = null;
  await copia.borrarTodo(aposta);
  location.replace('#/acceso');
  location.reload();
}
sb.auth.onAuthStateChange((evento) => {
  // Fuera del aviso: supabase-js no permite llamarse a si mismo aqui dentro.
  setTimeout(async () => {
    if (evento === 'SIGNED_IN') { entrar(); if (/^#\/(acceso|registro)/.test(location.hash)) reemplazar('#/'); }
    if (evento === 'SIGNED_OUT') await fuera();
  });
});

// Arranque -----------------------------------------------------------------
if (nativa) {
  document.documentElement.classList.add('nativa');
  AppNativa.addListener('backButton', () => {
    if (cerrarUltima()) return;
    if (!location.hash.replace(/^#\/?/, '')) return AppNativa.minimizeApp(); // desde el inicio se sale
    // Lo mismo que el boton de volver (o de cancelar) de la pantalla.
    const boton = $pantalla.querySelector('.volver, header [data-volver], header [data-cancelar]');
    if (boton) return boton.click();
    if (pila.length > 1) history.back();
    else if (miId()) reemplazar('#/');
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

// Enlaces desde los widgets: app.omni.grupo://abrir/ y inicio, una herramienta, contadores/<id>, cartas/<id> o cartas/descubrir. Las notificaciones van por core/push.js.
const deEnlace = (url) => {
  const m = /^app\.omni\.grupo:\/\/abrir\/(([a-z]+)(?:\/(?:[0-9a-f-]{36}|descubrir))?)$/.exec(url ?? '');
  if (!m) return null;
  return m[1] === 'inicio' ? '#/' : HERRAMIENTAS.some((h) => h.ruta === m[2]) ? `#/${m[1]}` : null;
};
if (nativa) {
  AppNativa.addListener('appUrlOpen', ({ url }) => { const h = deEnlace(url); if (h && miId()) location.hash = h; });
  const h = deEnlace((await comoMucho(2000, AppNativa.getLaunchUrl().catch(() => null)))?.url);
  if (h && miId()) history.replaceState(null, '', h);
}

addEventListener('hashchange', navegar);
alReintentar(() => navegar(true));
// La primera pantalla se va cargando mientras se lee quien es quien.
if (miId() && !location.hash.replace(/^#\/?/, '')) PAGINAS['']().catch(() => {});
await gente.cargarCache();
if (miId()) push.arrancar(); // cuanto antes, por si se ha abierto tocando un aviso
navegar();
entrar();
actualizar.arrancar();
