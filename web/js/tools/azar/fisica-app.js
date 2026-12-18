// Valores de la fisica de los dados guardados en la base (los pone el admin en el laboratorio y los usan todos).
import { sb, pedir } from '../../core/nube.js';
import * as cache from '../../core/cache.js';

const CLAVE = 'dados-fisica';
export const guardados = async () => (await cache.leer(CLAVE)) ?? {};
export async function pedirlos() {
  const v = (await pedir(sb.rpc('ajustes_app')))?.dados ?? {};
  await cache.guardar(CLAVE, v);
  return v;
}
// null = los de la app.
export async function guardar(v) {
  await pedir(sb.from('ajustes').update({ dados: v }).eq('id', 1).select('id').single());
  await cache.guardar(CLAVE, v ?? {});
}
