// Entrada de la herramienta Azar (ver tools/manifiesto.js).
import * as datos from './datos.js';
import * as portada from './portada.js';
import * as listas from './listas.js';
import * as ruleta from './ruleta.js';
import * as sorteo from './sorteo.js';
import * as equipos from './equipos.js';
import * as dados from './dados.js';
import { mostrarBarra } from '../../app.js';

await new Promise((ok) => {
  const l = document.createElement('link');
  l.rel = 'stylesheet';
  l.href = new URL('./azar.css', import.meta.url);
  l.onload = l.onerror = ok;
  document.head.append(l);
});

export function montar(raiz, [a = '', b]) {
  mostrarBarra(a === '');
  if (a === '') return portada.montar(raiz);
  if (a === 'hoy') return portada.montarHoy(raiz);
  if (a === 'listas') return listas.montar(raiz, b ?? null);
  if (a === 'ruleta') return ruleta.montar(raiz, b ?? null);
  if (a === 'paga' || a === 'va') return sorteo.montar(raiz, a);
  if (a === 'equipos') return equipos.montar(raiz);
  if (a === 'dados' || a === 'moneda') return dados.montar(raiz, a);
  location.replace('#/azar');
  return () => {};
}

export async function actividad() {
  return (await datos.actividad(60)).map((r) => ({ id: `azar:${r.id}`, autor: r.autor, fecha: r.creado_en, enlace: '#/azar', texto: r.texto }));
}
export async function resumen() {
  await datos.refrescar().catch(() => {});
  const n = datos.presentes().length;
  return { texto: n === 1 ? '1 presente hoy' : `${n} presentes hoy`, novedad: null };
}
export const escucharCambios = (f) => datos.enDirecto(f);
