// Lo que necesita el inicio, en una sola peticion (inicio_todo) que se reparte entre las herramientas. Lo guardado ya esta pintado.
// - Si se acaba de hacer, espera: entrar y salir del inicio no la repite.
// - Al salir de una sala de Juegos, cada movil espera un rato al azar para no preguntar todos a la vez.
// - Si a la respuesta le falta una parte, cada herramienta pide la suya como siempre.
// - Si falla entera, no la pide nadie mas: se repite sola, cada vez mas tarde (calma.js).
import { sb, pedir, relevar, repartir } from './nube.js';
import { enPrimerPlano, alCambiarPlano } from './vida.js';
import * as calma from './calma.js';
import * as copia from './copia.js';
import * as gente from './gente.js';
import * as orden from './orden.js';
import * as enlaces from './enlaces.js';
import * as avisos from './avisos.js';
import * as novedades from './novedades.js';
import * as push from './push.js';

const CANALES = 5e3, DESCANSO = 30e3, AL_VOLVER = 10e3, REPARTO = 8e3;
// Los datos de las herramientas se piden a la vez que esta pagina, sin esperar a pintarla.
export const modulos = Promise.all([import('../tools/contadores/datos.js'), import('../tools/porras/datos.js'), import('../tools/cartas/datos.js'), import('../tools/encuestas/datos.js')]);
modulos.catch(() => {});

let delante = /^#?\/?$/.test(location.hash) ? 1 : 0, deArranque = delante, repaso = false;
relevar(() => delante > 0);
if (delante) repartir(CANALES);
alCambiarPlano((si) => { if (si && delante > 0) repartir(CANALES / 2); }); // aqui, para que vaya antes que los canales
let ultima = 0, enCurso = null, abre = true, salida = 0, fallos = 0, llegada;
// La primera que llega bien, aunque antes haya fallado alguna.
export const primera = new Promise((ok) => { llegada = ok; });
// Al abrir por el inicio cuenta como delante desde el principio, antes de pintarlo.
addEventListener('hashchange', () => { delante -= deArranque; deArranque = 0; }, { once: true });
addEventListener('hashchange', (e) => { if (/#\/juegos\/sala\/./.test(e.oldURL) && !/#\/juegos\/sala\/./.test(e.newURL)) salida = Date.now(); });
// Al terminar una partida salen todos a la vez: lo que no corre prisa se reparte en unos segundos.
export const respiro = () => (Date.now() - salida < 15e3 ? 300 + Math.random() * REPARTO : 0);
export const enMarcha = () => !!enCurso;
// Al arrancar por otra pantalla, la gente y los avisos ya se han pedido alli.
export const yaAbierta = () => { abre = false; };

// Devuelve { gente, tablon }: gente, solo al abrir la app; tablon, lo de la pista de hoy.
export function cargar() {
  enCurso ??= traer().finally(() => { enCurso = null; });
  return enCurso;
}
async function traer() {
  const [contadores, porras, cartas, encuestas] = await modulos;
  await Promise.all([contadores.cargarCache(), porras.cargarCache(), cartas.cargarCache(), encuestas.cargarCache(), novedades.enOrden()]);
  const al = abre, usos = orden.sinMandar(), desde = cartas.marca(), pedida = Date.now();
  abre = false;
  if (al) repaso = true;
  // De lo que ya hay en el movil se mandan las huellas: solo baja lo que ha cambiado.
  const tengo = Object.fromEntries(['contadores', 'porras', 'encuestas', 'gente'].map((k) => [k, copia.tengo(k)]));
  const todo = pedir(sb.rpc('inicio_todo', { desde, usos, abre: al, tengo })).then((r) => ({ ...r, ...(r.encuestas && { encuestas: { ...r.encuestas, pedida } }) })), de = (k) => todo.then((r) => r[k]);
  const personas = al ? gente.refrescar(de('gente')) : null;
  const partes = [personas, contadores.refrescar(de('contadores')), porras.refrescar(de('porras')), novedades.refrescar(de('novedades')), enlaces.refrescar(de('enlaces')),
    orden.sincronizar(usos, de('usos'), de('orden')), encuestas.refrescar(de('encuestas')), cartas.refrescar(de('cartas'), desde), al && avisos.refrescar(de('avisos')), al && de('push').then((x) => { if (x) push.saberApp(x.app); })];
  await Promise.allSettled(partes);
  try { const r = await todo, v = { gente: await personas, tablon: r.tablon }; ultima = Date.now(); fallos = 0; llegada(v); return v; }
  catch (e) { abre ||= al; fallos++; throw e; }
}

// Mientras el inicio esta delante: carga al entrar, al volver a la app y al recuperar la red. llega(r) con cada respuesta.
export function mirar(llega) {
  let t = 0, vivo = true;
  // Al abrir la app los canales se conectan unos segundos despues de la carga: un repaso mas tarde, por lo que cambie entre medias.
  const ya = () => { t = 0; cargar().then((r) => { if (vivo) llega(r); if (repaso && vivo && enPrimerPlano()) { repaso = false; luego(20e3 + Math.random() * 20e3); } }, (e) => { console.warn(e); if (!vivo) return; llega(null); if (enPrimerPlano()) luego(Math.max(calma.falta(), calma.retraso(fallos, 2500, 120e3))); }); };
  const luego = (ms) => { clearTimeout(t); t = setTimeout(ya, ms); };
  const falta = (descanso) => Math.max(0, ultima + descanso - Date.now());
  if (enCurso) ya(); else { const ms = Math.max(ultima ? falta(DESCANSO) : 0, respiro(), calma.falta()); if (ms) luego(ms); else ya(); }
  delante += 1 - deArranque; deArranque = 0;
  const baja = alCambiarPlano((si) => { if (si) { abre = true; luego(Math.max(falta(AL_VOLVER), calma.falta())); } else clearTimeout(t); });
  const red = () => { if (enPrimerPlano()) { abre = true; luego(Math.random() * 1500); } };
  addEventListener('online', red);
  return () => { vivo = false; delante--; clearTimeout(t); baja(); removeEventListener('online', red); };
}
