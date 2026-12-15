// Entrada de la herramienta Cartas (ver tools/manifiesto.js).
import * as datos from './datos.js';
import { diferido } from '../../core/diferido.js';
import { RAREZAS } from './carta.js';
import { miId } from '../../core/nube.js';
import { mostrarBarra } from '../../app.js';
import * as tutorial from '../../core/tutorial.js';

tutorial.registrar('cartas', () => import('./tutorial.js').then((m) => m.tutorialDescubrir));
tutorial.registrar('cartas-crear', () => import('./tutorial.js').then((m) => m.tutorialCrear));

await new Promise((ok) => {
  const l = document.createElement('link');
  l.rel = 'stylesheet';
  l.href = new URL('./cartas.css', import.meta.url);
  l.onload = l.onerror = ok;
  document.head.append(l);
});

const coleccion = () => import('./coleccion.js'), editar = () => import('./editar.js'), ajustes = () => import('./ajustes.js');
const PANTALLAS = {
  '': [coleccion, 'montar'], casi: [coleccion, 'montarCasi'], creadas: [coleccion, 'montarCreadas'],
  descubrir: [() => import('./descubrir.js'), 'montar'], pistas: [() => import('./pistas.js'), 'montar'], ajustes: [ajustes, 'montar'],
};
export function montar(raiz, [a = '', b]) {
  const pantalla = PANTALLAS[a];
  mostrarBarra(!!pantalla);
  if (pantalla && a !== 'ajustes') tutorial.primeraVez('cartas');
  if (a === 'nueva' || (b === 'editar' && a)) tutorial.primeraVez('cartas-crear');
  if (a === 'rapido') tutorial.primeraVez('cartas-crear', { modo: 'rapido' });
  if (pantalla) return diferido(raiz, pantalla[0], (m) => m[pantalla[1]](raiz));
  if (a === 'nueva') return diferido(raiz, editar, (m) => m.montar(raiz, null));
  if (a === 'rapido') return diferido(raiz, () => import('./rapido.js'), (m) => m.montar(raiz));
  if (b === 'editar') return diferido(raiz, editar, (m) => m.montar(raiz, a));
  return diferido(raiz, () => import('./ver.js'), (m) => m.montar(raiz, a));
}
export const montarAdmin = (el) => diferido(el, ajustes, (m) => m.montarAdmin(el));

let ultima = null;
// El inicio pide el resumen y la actividad a la vez: una sola peticion para los dos.
const traer = () => {
  if (!ultima || Date.now() - ultima.t > 3000) ultima = { t: Date.now(), p: datos.actividad(60).catch((e) => { ultima = null; throw e; }) };
  return ultima.p;
};
// El servidor solo manda el nombre y el id de una carta a quien ya la tiene; a los demas, el tipo y la rareza.
const PLURALES = { comun: 'comunes', rara: 'raras', epica: 'épicas', legendaria: 'legendarias', mitica: 'míticas' };
const rarezaDe = (r) => RAREZAS[r]?.nombre.toLowerCase() ?? '';
export async function actividad() {
  return (await traer()).map((a) => {
    const n = a.cuantas ?? 1, una = `una carta ${rarezaDe(a.rareza)}`;
    const texto = a.tipo === 'creada'
      ? (n > 1 ? `ha creado ${n} cartas nuevas` : `ha creado ${a.nombre ? `«${a.nombre}»` : una}`)
      : a.tipo === 'descubierta' ? `ha descubierto ${a.nombre ? `«${a.nombre}»` : una}`
        : `ha desbloqueado ${a.nombre ? `«${a.nombre}»` : 'una carta comunitaria'} para todos`;
    const detalle = n > 1 ? Object.keys(RAREZAS).filter((r) => a.rarezas?.[r]).map((r) => `${a.rarezas[r]} ${a.rarezas[r] === 1 ? rarezaDe(r) : PLURALES[r]}`).join(', ') : '';
    return { id: a.id, autor: a.autor, fecha: a.creado_en, enlace: a.carta_id ? `#/cartas/${a.carta_id}` : '#/cartas/descubrir', texto, detalle };
  });
}
export async function resumen() {
  const [, l] = await Promise.all([datos.refrescar(), traer()]);
  const e = datos.todo(), ayer = Date.now() - 864e5;
  const nuevas = l.filter((a) => a.tipo === 'creada' && a.autor !== miId() && new Date(a.creado_en) > ayer).reduce((s, a) => s + (a.cuantas ?? 1), 0);
  return { texto: e.total ? `${e.cartas.length} de ${e.total} en tu colección` : 'Crea la primera', novedad: nuevas ? (nuevas === 1 ? '1 nueva' : `${nuevas} nuevas`) : null };
}
export const escucharCambios = (f) => datos.enDirecto(f);
