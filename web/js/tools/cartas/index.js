// Entrada de la herramienta Cartas (ver tools/manifiesto.js).
import * as datos from './datos.js';
import * as coleccion from './coleccion.js';
import * as descubrir from './descubrir.js';
import * as pistas from './pistas.js';
import * as ver from './ver.js';
import * as editar from './editar.js';
import * as ajustes from './ajustes.js';
import { RAREZAS } from './carta.js';
import { miId } from '../../core/nube.js';
import { mostrarBarra } from '../../app.js';

await new Promise((ok) => {
  const l = document.createElement('link');
  l.rel = 'stylesheet';
  l.href = new URL('./cartas.css', import.meta.url);
  l.onload = l.onerror = ok;
  document.head.append(l);
});

const PANTALLAS = { '': coleccion.montar, descubrir: descubrir.montar, pistas: pistas.montar, casi: coleccion.montarCasi, creadas: coleccion.montarCreadas, ajustes: ajustes.montar };
export function montar(raiz, [a = '', b]) {
  const pantalla = PANTALLAS[a];
  mostrarBarra(!!pantalla);
  if (pantalla) return pantalla(raiz);
  if (a === 'nueva') return editar.montar(raiz, null);
  return b === 'editar' ? editar.montar(raiz, a) : ver.montar(raiz, a);
}
export const montarAdmin = ajustes.montarAdmin;

export async function actividad() {
  return (await datos.actividad(60)).map((a) => {
    const que = a.nombre ? `«${a.nombre}»` : `una carta ${RAREZAS[a.rareza].nombre.toLowerCase()}`;
    return { id: a.id, autor: a.autor, fecha: a.creado_en, enlace: a.carta_id ? `#/cartas/${a.carta_id}` : '#/cartas/descubrir',
      texto: a.tipo === 'creada' ? `ha creado ${que}` : a.tipo === 'descubierta' ? `ha descubierto ${que}` : `ha desbloqueado ${que} para todo el grupo` };
  });
}
export async function resumen() {
  const [, l] = await Promise.all([datos.refrescar(), datos.actividad(60)]);
  const e = datos.todo(), ayer = Date.now() - 864e5;
  const nuevas = l.filter((a) => a.tipo === 'creada' && a.autor !== miId() && new Date(a.creado_en) > ayer).length;
  return { texto: e.total ? `${e.cartas.length} de ${e.total} en tu colección` : 'Crea la primera', novedad: nuevas ? (nuevas === 1 ? '1 nueva' : `${nuevas} nuevas`) : null };
}
export const escucharCambios = (f) => datos.enDirecto(f);
