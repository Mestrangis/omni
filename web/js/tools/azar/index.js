// Entrada de la herramienta Azar (ver tools/manifiesto.js).
import * as datos from './datos.js';
import { diferido } from '../../core/diferido.js';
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
  const abrir = (cargar, f) => diferido(raiz, cargar, f);
  if (a === '') return abrir(() => import('./portada.js'), (m) => m.montar(raiz));
  if (a === 'hoy') return abrir(() => import('./portada.js'), (m) => m.montarHoy(raiz));
  if (a === 'listas') return abrir(() => import('./listas.js'), (m) => m.montar(raiz, b ?? null));
  if (a === 'ruleta') return abrir(() => import('./ruleta.js'), (m) => m.montar(raiz, b ?? null));
  if (a === 'paga' || a === 'va') return abrir(() => import('./sorteo.js'), (m) => m.montar(raiz, a));
  if (a === 'equipos') return abrir(() => import('./equipos.js'), (m) => m.montar(raiz));
  if (a === 'dados' || a === 'moneda') return abrir(() => import('./dados.js'), (m) => m.montar(raiz, a));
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
