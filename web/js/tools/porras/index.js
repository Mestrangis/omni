// Entrada de la herramienta Porras (ver tools/manifiesto.js).
import * as datos from './datos.js';
import { diferido } from '../../core/diferido.js';
import { miId } from '../../core/nube.js';
import { nombreDe } from '../../core/gente.js';
import { mostrarBarra } from '../../app.js';
import { enumerar } from './piezas.js';
import * as tutorial from '../../core/tutorial.js';

tutorial.registrar('porras', () => import('./tutorial.js').then((m) => m.default));

await new Promise((ok) => {
  const l = document.createElement('link');
  l.rel = 'stylesheet';
  l.href = new URL('./porras.css', import.meta.url);
  l.onload = l.onerror = ok;
  document.head.append(l);
});

export function montar(raiz, [a = '']) {
  mostrarBarra(a === '');
  tutorial.primeraVez('porras');
  if (a === '') return diferido(raiz, () => import('./lista.js'), (m) => m.montar(raiz));
  if (a === 'clasificacion') return diferido(raiz, () => import('./lista.js'), (m) => m.montarClasificacion(raiz));
  if (a === 'nueva') return diferido(raiz, () => import('./nueva.js'), (m) => m.montar(raiz));
  return diferido(raiz, () => import('./ver.js'), (m) => m.montar(raiz, a));
}

export async function actividad() {
  return (await datos.actividad(60)).filter((a) => a.autor).map((a) => ({
    id: `porra:${a.id}`, autor: a.autor, fecha: a.fecha, enlace: `#/porras/${a.porra_id}`,
    texto: a.tipo === 'creada' ? `ha abierto la porra «${a.pregunta}»`
      : !a.ganadores.length ? `ha resuelto la porra «${a.pregunta}»: nadie acertó`
        : `ha resuelto la porra «${a.pregunta}»: ${a.ganadores.length === 1 ? 'gana' : 'ganan'} ${enumerar(a.ganadores.map(nombreDe))}`,
  }));
}
export async function resumen() {
  await datos.refrescar();
  const l = datos.todas() ?? [], abiertas = l.filter((p) => datos.estado(p) === 'abierta');
  const sin = abiertas.filter((p) => !datos.miApuesta(p.id)).length;
  const esperando = l.filter((p) => datos.estado(p) === 'cerrada' && p.creador === miId()).length;
  return {
    texto: abiertas.length ? (abiertas.length === 1 ? '1 abierta' : `${abiertas.length} abiertas`) : l.length ? 'Ninguna abierta' : 'Abre la primera',
    novedad: sin ? `${sin} sin apostar` : esperando ? 'Falta resultado' : null,
  };
}
export const escucharCambios = (f) => datos.enDirecto(f);
