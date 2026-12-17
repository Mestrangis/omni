// Entrada de la herramienta: lo que usan el enrutador y el inicio (ver tools/manifiesto.js).
import * as datos from './datos.js';
import { diferido } from '../../core/diferido.js';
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

