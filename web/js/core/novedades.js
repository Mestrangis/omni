// Lo nuevo para mi. En el inicio, un punto en cada herramienta que tiene algo; dentro, una marca "Nuevo" en cada cosa hasta que
// la abro o salgo. Que cuenta como nuevo, y desde cuando, lo decide el servidor (novedades() en la base de datos).
import { html } from './html.js';
import { sb, pedir, miId, relevado } from './nube.js';
import { enPrimerPlano, alCambiarPlano } from './vida.js';

const CON = new Set(['contadores', 'cartas', 'porras', 'cuentas', 'tierlists', 'juegos', 'bingo', 'piques', 'capsulas', 'encuestas']);
let puntos = new Set(), items = [], dentro = null, abiertos = new Set(), cola = Promise.resolve(), pedido = null;
const oyentes = new Set();
const emitir = () => oyentes.forEach((f) => f());
export const alCambiar = (f) => { oyentes.add(f); return () => oyentes.delete(f); };

export const hay = (herramienta) => puntos.has(herramienta);
// Una cosa es nueva si lo es ella o algo que cuelga de ella (un gasto en su grupo). "por_descubrir" no dice de que carta es.
export const es = (id) => !abiertos.has(id) && items.some((x) => x.id === id || x.en === id);
export const marca = (id) => es(id) && html`<em class="marca-nuevo">Nuevo</em>`;
export function abrir(...ids) {
  const antes = abiertos.size;
  ids.forEach((id) => abiertos.add(id));
  if (abiertos.size !== antes && items.length) emitir();
}

// Una cosa detras de otra: si no, al salir de una herramienta el inicio preguntaria antes de apuntar la visita.
const seguida = (f) => (cola = cola.then(f, f));
export const enOrden = () => cola; // cuando la ultima visita ya esta apuntada
export function refrescar(dado) {
  if (!miId() || !enPrimerPlano()) return Promise.resolve();
  return (pedido ??= seguida(async () => {
    pedido = null;
    try {
      const l = new Set((await dado) ?? await pedir(sb.rpc('novedades')));
      if (dentro) l.delete(dentro);
      if ([...l].join() !== [...puntos].join()) { puntos = l; emitir(); }
    } catch (e) { console.warn(e); }
  }));
}
// Al entrar en una sala lo primero es la sala: esto espera unos segundos (o hasta que cambie de pantalla).
const enSala = () => /^#\/juegos\/sala\//.test(location.hash);
const espera = () => new Promise((ok) => { const f = () => { clearTimeout(t); removeEventListener('hashchange', f); ok(); }, t = setTimeout(f, 2000 + Math.random() * 4000); addEventListener('hashchange', f); });
const visitar = (h) => seguida(async () => {
  if (enSala()) await espera();
  try {
    const l = (await pedir(sb.rpc('novedades_entrar', { h }))).map((x) => ({ ...x, id: x.id ?? x.que }));
    if (dentro !== h || !l.length) return;
    items = [...items, ...l];
    l.forEach((x) => { abiertos.delete(x.id); abiertos.delete(x.en); });
    verRuta();
    emitir();
  } catch (e) { console.warn(e); }
});

const partes = () => location.hash.split('/').slice(1);
// Lo que se abre con su propia pantalla queda visto.
const verRuta = () => partes().slice(1).forEach((p) => abrir(p === 'descubrir' ? 'por_descubrir' : p));
function mirar() {
  const h = CON.has(partes()[0]) ? partes()[0] : null;
  if (h !== dentro) {
    const antes = dentro;
    dentro = h; items = []; abiertos = new Set();
    if (antes) visitar(antes); // lo que ha llegado estando dentro ya se ha visto
    if (h) { puntos.delete(h); visitar(h); }
    emitir();
  }
  verRuta();
}
let puesto = false;
export function arrancar(ya = false) {
  if (puesto) return;
  puesto = true;
  addEventListener('hashchange', mirar);
  alCambiarPlano((v) => { if (v && dentro) visitar(dentro); else if (v && !relevado()) refrescar(); });
  mirar();
  if (!ya) refrescar();
}
