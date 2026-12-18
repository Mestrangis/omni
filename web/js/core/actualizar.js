// Actualizaciones de la app de Android (la parte nativa, en ActualizadorPlugin.java).
// - Web en caliente: si la release nueva sirve para este APK (apkMin), se descarga el paquete web en segundo plano.
//   Se aplica en la siguiente apertura o al tocar "Recargar" en el aviso. Si no arranca, se vuelve atras sola.
// - APK: si la release necesita un APK mas nuevo, el aviso lo descarga dentro de la app con progreso y abre el
//   instalador; sin permiso para instalar, lleva a esa pantalla de ajustes.
// - APK antiguo sin el actualizador: el aviso lleva a la pagina Instalar.
// Un solo aviso abajo, en cualquier pantalla, que se puede cerrar (vuelve en la siguiente apertura).
// Ningun fallo se queda en silencio: se ensena con "Reintentar" y "Descargar desde la web".
import { VERSION, REPO } from '../config.js';
import { nativa } from './ui.js';
import { alCambiarPlano } from './vida.js';

const cap = window.Capacitor;
const conPlugin = nativa && !!cap?.isPluginAvailable?.('Actualizador');
const A = conPlugin ? cap.registerPlugin('Actualizador') : null;
const BASE = `https://github.com/${REPO}/releases/latest/download/`;
export const APK_WEB = `${BASE}putedex.apk`;
const numero = (v) => String(v).replace(/^v/, '').split('.').reduce((s, n) => s * 1000 + (+n || 0), 0);
const texto = (x, otro) => (x && (x.message || x.errorMessage)) || otro;

// tipo: 'web' (paquete listo), 'apk' (hace falta APK nuevo) o 'pagina' (APK sin actualizador).
// progreso: 0..1 mientras baja el APK (null si no se sabe el total); falta: 'permiso'; error: texto a ensenar.
export const estado = { tipo: null, version: null, bajando: false, progreso: null, falta: null, error: null, aplicando: false, cerrado: false };
const oyentes = new Set();
const emitir = () => oyentes.forEach((f) => { try { f(); } catch (x) { console.warn(x); } });
export const alCambiar = (f) => { oyentes.add(f); return () => oyentes.delete(f); };

async function leerManifiesto() {
  const url = `${BASE}actualizacion.json?t=${Date.now()}`;
  if (A) {
    const r = await A.leer({ url });
    return r.estado === 200 ? JSON.parse(r.texto) : null;
  }
  // Sin el actualizador: el lector HTTP de Capacitor (los archivos de las releases no dan permiso CORS).
  const r = await cap.Plugins.CapacitorHttp.get({ url });
  return r.status === 200 ? (typeof r.data === 'string' ? JSON.parse(r.data) : r.data) : null;
}

let ultima = 0, mirando = null, manifiesto = null, esperandoPermiso = false;
export function comprobar(forzar = false) {
  if (!nativa || VERSION === 'desarrollo') return Promise.resolve();
  if (mirando) return mirando;
  if (!forzar && Date.now() - ultima < 10 * 60e3) return Promise.resolve();
  ultima = Date.now();
  mirando = (async () => {
    try {
      const m = await leerManifiesto();
      if (!m || numero(m.version) <= numero(VERSION)) return;
      manifiesto = m;
      if (!A) return poner({ tipo: 'pagina', version: m.version });
      const e = await A.estado();
      if (e.apk < m.apkMin) return poner({ tipo: 'apk', version: m.version });
      if (e.fallidas?.includes(m.version)) return;
      if (e.lista !== m.version) await A.descargarWeb({ url: m.web.url, version: m.version, sha256: m.web.sha256 });
      poner({ tipo: 'web', version: m.version, error: null });
    } catch (x) { console.warn('actualizar', x); } finally { mirando = null; }
  })();
  return mirando;
}
function poner(cambios) {
  if (estado.tipo !== cambios.tipo || estado.version !== cambios.version) Object.assign(estado, { error: null, falta: null });
  Object.assign(estado, cambios);
  emitir();
}

// Recarga ya con la version web descargada. Si el paquete ha desaparecido, lo vuelve a bajar y recarga.
export async function recargar() {
  if (!A || estado.aplicando) return;
  Object.assign(estado, { aplicando: true, error: null });
  emitir();
  try {
    try { await A.aplicar(); }
    catch (x) {
      if (x?.code !== 'SIN_VERSION' && !/no está descargada|ninguna versión/i.test(texto(x, ''))) throw x;
      ultima = 0;
      await comprobar(true);
      if (estado.tipo !== 'web') throw new Error('No se ha podido preparar la versión nueva.');
      await A.aplicar();
    }
    // La web se recarga sola; si a los 6 s seguimos aqui, algo ha fallado.
    setTimeout(() => {
      Object.assign(estado, { aplicando: false, error: 'La app no se ha recargado. Ciérrala y vuelve a abrirla para estrenar la versión nueva.' });
      emitir();
    }, 6000);
  } catch (x) {
    Object.assign(estado, { aplicando: false, error: texto(x, 'No se ha podido aplicar la versión nueva.') });
    emitir();
  }
}

export async function actualizarApk() {
  if (!A || estado.bajando) return;
  Object.assign(estado, { bajando: true, progreso: 0, error: null, falta: null });
  emitir();
  let oido = null, ok = false;
  try {
    oido = await A.addListener('progresoApk', ({ hecho, total }) => { estado.progreso = total > 0 ? hecho / total : null; emitir(); });
    await A.descargarApk({ url: manifiesto?.apk ?? APK_WEB });
    ok = true;
  } catch (x) {
    const m = texto(x, '');
    estado.error = /\b404\b/.test(m) ? 'La versión nueva todavía no está subida. Prueba en un rato.'
      : `No se ha podido descargar la app${m ? ` (${m})` : ''}. Mira que tengas conexión.`;
  }
  finally { oido?.remove(); estado.bajando = false; emitir(); }
  if (ok) await instalar();
}
async function instalar() {
  try {
    const r = await A.instalarApk();
    estado.falta = r.permiso ? null : 'permiso';
  } catch (x) { estado.error = texto(x, 'No se ha podido abrir el instalador.'); }
  emitir();
}
// Lleva a "Instalar apps desconocidas" de Putedex; al volver con el permiso dado, se abre el instalador.
export async function darPermiso() {
  esperandoPermiso = true;
  try { await A.abrirPermiso(); }
  catch (x) { esperandoPermiso = false; estado.error = texto(x, 'No se ha podido abrir el ajuste.'); emitir(); }
}

// El aviso: abajo (lejos de la barra de estado y de los gestos), por encima de todo, con su boton de cerrar.
function aviso() {
  const s = estado, pct = s.progreso === null ? null : Math.round(s.progreso * 100);
  const nueva = s.version ? `la ${s.version}` : 'la versión nueva';
  if (s.error) return { titulo: 'No ha salido bien', texto: s.error, boton: ['reintentar', 'Reintentar'], web: true };
  if (s.tipo === 'web') return s.aplicando ? { titulo: 'Recargando…', texto: `Estrenando ${nueva}`, espera: true }
    : { titulo: 'Nueva versión lista', texto: `Toca Recargar para estrenar ${nueva}.`, boton: ['recargar', 'Recargar'] };
  if (s.tipo === 'pagina') return { titulo: 'Hay una versión nueva de la app', texto: 'Esta app es antigua y no se actualiza sola: instala la nueva encima.', boton: ['pagina', 'Cómo instalarla'], web: true };
  if (s.bajando) return { titulo: `Descargando ${nueva}`, texto: pct === null ? 'Un momento…' : `${pct} %`, barra: pct ?? 30, espera: true };
  if (s.falta === 'permiso') return { titulo: 'Falta un permiso', texto: 'Android pide permitir que Putedex instale actualizaciones. En la pantalla que se abre, activa «Permitir de esta fuente» y vuelve.', boton: ['permiso', 'Abrir el ajuste'], web: true };
  return { titulo: 'Hay una versión nueva de la app', texto: `Se descarga aquí y se instala encima (${nueva}).`, boton: ['apk', 'Actualizar'] };
}
function pintar() {
  let caja = document.querySelector('.act');
  if (!estado.tipo || estado.cerrado) return caja?.remove();
  if (!caja) {
    caja = Object.assign(document.createElement('div'), { className: 'act' });
    caja.setAttribute('role', 'status');
    caja.addEventListener('click', pulsar);
    document.body.append(caja);
  }
  const a = aviso(), esc = (t) => String(t).replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
  caja.innerHTML = `<div class="act-txt"><b>${esc(a.titulo)}</b><small>${esc(a.texto)}</small>
      ${a.barra != null ? `<span class="act-barra"><i style="width:${a.barra}%"></i></span>` : ''}
      ${a.web ? `<a class="act-web" href="${APK_WEB}" target="_blank" rel="noopener">Descargar desde la web</a>` : ''}</div>
    ${a.boton ? `<button type="button" class="act-boton" data-act="${a.boton[0]}">${esc(a.boton[1])}</button>` : ''}
    ${a.espera ? '' : '<button type="button" class="act-cerrar" data-act="cerrar" aria-label="Cerrar el aviso"><svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg></button>'}`;
}
function pulsar(ev) {
  const b = ev.target.closest('[data-act]');
  if (!b) return;
  const que = b.dataset.act;
  if (que === 'cerrar') { estado.cerrado = true; return emitir(); }
  if (que === 'recargar') return recargar();
  if (que === 'apk') return actualizarApk();
  if (que === 'permiso') return darPermiso();
  if (que === 'pagina') { location.hash = '#/instalar'; return; }
  if (que === 'reintentar') {
    estado.error = null; emitir();
    if (estado.tipo === 'web') return recargar();
    if (estado.tipo === 'apk') return estado.falta === 'permiso' ? darPermiso() : actualizarApk();
    if (estado.tipo === 'pagina') location.hash = '#/instalar';
  }
}

export function arrancar() {
  if (!nativa) return;
  alCambiar(pintar);
  // Primero se mira si hay version nueva y, despues, se avisa de que esta arranca bien (y se limpia lo viejo).
  // Asi la limpieza nunca pisa una descarga en curso (los APK 1.15.0 lo hacian).
  const listo = () => A?.listo().catch(() => {});
  const t = setTimeout(listo, 15000);
  comprobar(true).finally(() => { clearTimeout(t); setTimeout(listo, 300); });
  alCambiarPlano(async (v) => {
    if (!v) return;
    if (esperandoPermiso && A) {
      esperandoPermiso = false;
      const e = await A.estado().catch(() => null);
      if (e?.permisoInstalar) { estado.falta = null; emitir(); return instalar(); }
    }
    comprobar();
  });
}
