// Pantalla siempre encendida mientras haga falta. En Android, el plugin Pantalla (el WebView no tiene Wake Lock); en la web, Wake Lock.
// const soltar = mantener(); ... soltar();
import { alCambiarPlano, enPrimerPlano } from './vida.js';

const cap = window.Capacitor, P = cap?.isNativePlatform?.() && cap.isPluginAvailable?.('Pantalla') ? cap.registerPlugin('Pantalla') : null;
let cuantos = 0, cerrojo = null, pidiendo = false;

async function poner() {
  if (P) return P.encendida({ si: cuantos > 0 }).catch(() => {});
  if (!navigator.wakeLock || pidiendo) return;
  if (!cuantos) { cerrojo?.release().catch(() => {}); cerrojo = null; return; }
  if (cerrojo || !enPrimerPlano()) return;
  pidiendo = true;
  try {
    const c = cerrojo = await navigator.wakeLock.request('screen');
    c.addEventListener('release', () => { if (cerrojo === c) cerrojo = null; }); // el navegador lo suelta al esconder la pagina
  } catch { /* sin permiso o con poca bateria: la pantalla se apaga como siempre */ }
  pidiendo = false;
  if (!cuantos) poner();
}
alCambiarPlano((v) => { if (v && cuantos) poner(); });

export function mantener() {
  let mio = true;
  cuantos++;
  poner();
  return () => { if (!mio) return; mio = false; cuantos--; poner(); };
}
