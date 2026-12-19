// Valores de la fisica de los dados guardados en la base (los pone el admin en el laboratorio y los usan todos).
import { sb, pedir } from '../../core/nube.js';
import * as cache from '../../core/cache.js';

const CLAVE = 'dados-fisica';
export const guardados = async () => (await cache.leer(CLAVE)) ?? null;
export async function pedirlos() {
  const v = (await pedir(sb.rpc('ajustes_app')))?.dados ?? {};
  await cache.guardar(CLAVE, v);
  return v;
}
// Al abrir los dados: los de la cache al momento y los de la base en cuanto lleguen (alLlegar). Si en este dispositivo
// aun no hay cache, se espera un poco a la base para no empezar con otros.
export async function alAbrir(alLlegar) {
  const red = pedirlos().catch((e) => { console.warn(e); return null; }), v = await guardados();
  red.then((n) => { if (n) alLlegar(n); });
  return v ?? (await Promise.race([red, new Promise((ok) => setTimeout(ok, 4000))])) ?? {};
}
// null = los de la app.
export async function guardar(v) {
  await pedir(sb.from('ajustes').update({ dados: v }).eq('id', 1).select('id').single());
  await cache.guardar(CLAVE, v ?? {});
}
