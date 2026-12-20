// Entrada de la herramienta Piques (ver tools/manifiesto.js): juegos con su ranking ELO. Con estilo propio, claro u oscuro segun la app.
import { diferido } from '../../core/diferido.js';
import { reemplazar } from '../../core/rutas.js';

await new Promise((ok) => {
  const l = document.createElement('link');
  l.rel = 'stylesheet';
  l.href = new URL('./piques.css', import.meta.url);
  l.onload = l.onerror = ok;
  document.head.append(l);
});

const ID = /^[0-9a-f-]{36}$/;
// #/piques · /nuevo · /apuntar[/<juego>] · /duelo/<duelo> · /cara[/<persona>/<persona>] · /<juego>[/duelos|reglas|editar|<persona>]
export function montar(raiz, [a = '', b = '', c = '']) {
  const abrir = (cargar, ...mas) => diferido(raiz, cargar, (m) => m.montar(raiz, ...mas));
  if (a === '') return abrir(() => import('./portada.js'));
  if (a === 'nuevo') return abrir(() => import('./editar.js'));
  if (a === 'apuntar') return abrir(() => import('./apuntar.js'), { juego: ID.test(b) ? b : null });
  if (a === 'duelo' && ID.test(b)) return abrir(() => import('./apuntar.js'), { duelo: b });
  if (a === 'cara') return abrir(() => import('./cara.js'), ID.test(b) ? b : null, ID.test(c) ? c : null);
  if (ID.test(a)) {
    if (b === 'editar') return abrir(() => import('./editar.js'), a);
    if (ID.test(b)) return abrir(() => import('./perfil.js'), a, b);
    return abrir(() => import('./juego.js'), a, ['duelos', 'reglas'].includes(b) ? b : 'ranking');
  }
  reemplazar('#/piques');
  return () => {};
}
