// Selector de personas, igual en toda la app: todo el grupo, nadie y contador.
// Uso: const s = selector({ personas: () => ids, si: Set, cambia: redibujar, fijo: (id) => bool, cara: (id) => html });
// s.pintar() da el HTML y s.pulsar(evento) devuelve true si el toque era suyo. "si" (un Set o una funcion que lo da) se
// modifica en el sitio y despues se llama a cambia(). Con "fijo", esa persona no se puede quitar ("motivo" dice por que).
// todos: lo que pone el boton que los marca a todos. fila: caras en una sola linea; soloBarra: sin caras, cuando la pantalla ya tiene su propia lista.
import { html } from './html.js';
import { miId } from './nube.js';
import { avatar, nombreDe } from './gente.js';
import { aviso } from './ui.js';

let serie = 0;
export function selector({ personas, si: elegidas, cambia = () => {}, fijo = () => false, cara = (u) => avatar(u, 48, true), fila = false, soloBarra = false, todos = 'Todo el grupo', conNombre = false,
  motivo = (u) => (u === miId() ? 'Tú participas siempre.' : `A ${nombreDe(u)} no se le puede quitar.`) }) {
  const n = ++serie, lista = () => (typeof elegidas === 'function' ? elegidas() : elegidas);
  const caras = () => document.querySelector(`[data-sg-caja="${n}"] .sel-gente.fila`);
  const poner = (marcar) => {
    const si = lista();
    for (const u of personas()) if (marcar || (si.has(u) && fijo(u))) si.add(u); else si.delete(u);
    cambia();
  };
  return {
    pintar: () => {
      const l = personas(), si = lista();
      return html`<div class="sel" data-sg-caja="${n}"><div class="sel-barra"><button type="button" data-sg="todos">${todos}</button><button type="button" data-sg="nadie">Nadie</button>
          <span role="status">${l.filter((u) => si.has(u)).length} de ${l.length} seleccionados</span></div>
        ${!soloBarra && html`<div class="sel-gente${fila ? ' fila' : ''}">${l.map((u) => html`<button type="button" data-sg-quien="${u}" aria-pressed="${String(si.has(u))}">${cara(u)}<b>${u === miId() && !conNombre ? 'Tú' : nombreDe(u)}</b></button>`)}</div>`}</div>`;
    },
    pulsar: (e) => {
      const b = e.target.closest('[data-sg], [data-sg-quien]');
      if (!b || b.closest('[data-sg-caja]')?.dataset.sgCaja !== String(n)) return false; // puede haber dos en una pantalla
      const { sg, sgQuien: u } = b.dataset, si = lista();
      if (sg) poner(sg === 'todos');
      else if (si.has(u) && fijo(u)) aviso(motivo(u));
      else {
        const x = caras()?.scrollLeft;
        if (!si.delete(u)) si.add(u);
        cambia();
        if (x && caras()) caras().scrollLeft = x;
      }
      return true;
    },
  };
}
