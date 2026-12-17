// Actualizaciones de la app de Android (la parte nativa, en ActualizadorPlugin.java).
// - Web en caliente: si la release nueva sirve para este APK (apkMin), se descarga el paquete web en segundo plano.
//   Se aplica en la siguiente apertura o al tocar el aviso "Nueva versión lista". Si no arranca, se vuelve atras sola.
// - APK: si la release necesita un APK mas nuevo, el inicio ofrece actualizar. Se descarga dentro de la app con
//   progreso y se abre el instalador; sin permiso para instalar, se lleva a esa pantalla de ajustes.
// Se comprueba al abrir y al volver de segundo plano (como mucho cada 10 minutos).
import { VERSION, REPO } from '../config.js';
import { nativa } from './ui.js';
import { alCambiarPlano } from './vida.js';

const A = nativa ? window.Capacitor.registerPlugin('Actualizador') : null;
const BASE = `https://github.com/${REPO}/releases/latest/download/`;
const numero = (v) => String(v).replace(/^v/, '').split('.').reduce((s, n) => s * 1000 + (+n || 0), 0);

// apk: version que pide APK nuevo; progreso: 0..1 mientras se descarga (null si no se sabe el total);
// falta: 'permiso' si no deja instalar; lista: version web descargada y lista para recargar.
export const estado = { apk: null, bajando: false, progreso: null, falta: null, error: null, lista: null };
const oyentes = new Set();
const emitir = () => oyentes.forEach((f) => f());
export const alCambiar = (f) => { oyentes.add(f); return () => oyentes.delete(f); };

let ultima = 0, mirando = false, manifiesto = null, esperandoPermiso = false;
export async function comprobar(forzar = false) {
  if (!A || VERSION === 'desarrollo' || mirando || (!forzar && Date.now() - ultima < 10 * 60e3)) return;
  mirando = true; ultima = Date.now();
  try {
    const r = await A.leer({ url: `${BASE}actualizacion.json?t=${Date.now()}` });
    if (r.estado !== 200) return;
    const m = JSON.parse(r.texto), e = await A.estado();
    manifiesto = m;
    if (numero(m.version) <= numero(VERSION)) return;
    if (e.apk < m.apkMin) { estado.apk = m.version; return emitir(); }
    if (e.fallidas?.includes(m.version)) return;
    if (e.lista !== m.version) await A.descargarWeb({ url: m.web.url, version: m.version, sha256: m.web.sha256 });
    estado.lista = m.version;
    emitir();
  } catch (x) { console.warn('actualizar', x); } finally { mirando = false; }
}

// Recarga ya con la version web descargada.
export const recargar = () => A?.aplicar().catch((x) => console.warn(x));

export async function actualizarApk() {
  if (!A || estado.bajando) return;
  Object.assign(estado, { bajando: true, progreso: 0, error: null, falta: null });
  emitir();
  const oido = await A.addListener('progresoApk', ({ hecho, total }) => { estado.progreso = total > 0 ? hecho / total : null; emitir(); });
  let ok = false;
  try { await A.descargarApk({ url: manifiesto?.apk ?? `${BASE}putedex.apk` }); ok = true; }
  catch (x) { estado.error = x.message || 'No se ha podido descargar.'; }
  finally { oido.remove(); estado.bajando = false; emitir(); }
  if (ok) await instalar();
}
async function instalar() {
  try {
    const r = await A.instalarApk();
    estado.falta = r.permiso ? null : 'permiso';
  } catch (x) { estado.error = x.message; }
  emitir();
}
// Lleva a "Instalar apps desconocidas" de Putedex; al volver con el permiso dado, se abre el instalador.
export async function darPermiso() { esperandoPermiso = true; await A?.abrirPermiso(); }

export function arrancar() {
  if (!A) return;
  // Si la web ha llegado hasta aqui, esta version arranca bien: deja de estar a prueba.
  setTimeout(() => A.listo().catch(() => {}), 1500);
  comprobar(true);
  alCambiarPlano(async (v) => {
    if (!v) return;
    if (esperandoPermiso) {
      esperandoPermiso = false;
      const e = await A.estado().catch(() => null);
      if (e?.permisoInstalar) { estado.falta = null; emitir(); return instalar(); }
    }
    comprobar();
  });
  // Aviso discreto en cualquier pantalla cuando hay version web lista.
  const pinta = () => {
    let b = document.querySelector('.act-lista');
    if (!estado.lista) return b?.remove();
    if (b) return;
    b = Object.assign(document.createElement('button'), { className: 'act-lista', type: 'button', textContent: 'Nueva versión lista · Toca para recargar' });
    b.addEventListener('click', () => { b.disabled = true; recargar(); });
    document.body.append(b);
  };
  alCambiar(pinta);
}
