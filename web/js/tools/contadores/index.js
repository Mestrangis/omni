// Entrada de la herramienta: lo que usan el enrutador y el inicio (ver tools/manifiesto.js).
import * as datos from './datos.js';
import { diferido } from '../../core/diferido.js';
import { dias } from '../../core/ui.js';
import { mostrarBarra } from '../../app.js';

// Cada herramienta trae su propia hoja de estilos.
await new Promise((ok) => {
  const l = document.createElement('link');
  l.rel = 'stylesheet';
  l.href = new URL('./contadores.css', import.meta.url);
  l.onload = l.onerror = ok;
  document.head.append(l);
});

export function montar(raiz, [a, b]) {
  const enLista = !a || a === 'archivados';
  mostrarBarra(enLista); // detalle y edicion tienen sus mandos anclados abajo
  if (enLista) return diferido(raiz, () => import('./lista.js'), (m) => m.montar(raiz, a === 'archivados'));
  if (a === 'nuevo') return diferido(raiz, () => import('./editar.js'), (m) => m.montar(raiz, null));
  if (b === 'editar') return diferido(raiz, () => import('./editar.js'), (m) => m.montar(raiz, a));
  // Las competiciones tienen su propio detalle (ranking, periodos y ganadores).
  return diferido(raiz, async () => {
    await datos.cargarCache();
    if (!datos.uno(a)) await datos.refrescar().catch(() => {});
    return datos.uno(a)?.tipo === 'competicion' ? import('./competicion.js') : import('./detalle.js');
  }, (m) => m.montar(raiz, a));
}

let hoy = 0, ultima = null;
// El inicio pide el resumen y la actividad a la vez: una sola peticion para los dos.
const traer = () => {
  if (!ultima || Date.now() - ultima.t > 3000) ultima = { t: Date.now(), p: datos.actividad(60).catch((e) => { ultima = null; throw e; }) };
  return ultima.p;
};
export async function actividad() {
  const l = await traer();
  const medianoche = new Date().setHours(0, 0, 0, 0);
  hoy = l.filter((e) => e.tipo === 'suma' && new Date(e.creado_en) >= medianoche).length;
  return l.map((e) => ({
    id: e.id, autor: e.autor, fecha: e.creado_en, enlace: `#/contadores/${e.contador_id}`,
    texto: e.tipo === 'suma' ? `+1 en «${e.titulo}»`
      : e.tipo === 'gana' ? `gana ${e.periodo_tipo === 'dia' ? 'el día' : 'la noche'} en «${e.titulo}» (${e.valor})`
      : e.tipo === 'nuevo' ? `creó «${e.titulo}»`
        : `reinició «${e.titulo}» tras ${dias(Math.floor(e.racha_segundos / 86400))}${e.es_record ? ', récord' : ''}`,
  }));
}
export async function resumen() {
  await datos.refrescar();
  await actividad();
  const n = datos.todos().filter((c) => !c.archivado).length;
  return { texto: n === 1 ? '1 marcador' : `${n} marcadores`, novedad: hoy ? `+${hoy}${hoy >= 60 ? ' o más' : ''} hoy` : null };
}
export const escucharCambios = (f) => datos.enDirecto(f);
