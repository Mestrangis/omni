// Quien ve algo, con la misma regla en toda la app:
//   'grupo': los de ahora y quien entre mas adelante, tambien lo anterior.
//   'personas': lista cerrada. Aunque esten todos marcados, se guarda como lista: nunca pasa a ser "todo el grupo".
//   'privado' (solo donde lo haya): solo quien lo creo.
import { html } from './html.js';
import { nombreDe } from './gente.js';
import { selector } from './selector.js';
import { confirmar } from './ui.js';

export const DESPUES = { grupo: 'También lo verá quien entre más adelante', personas: 'Quien entre más adelante no lo verá', privado: 'Solo tú lo ves' };
export const NOMBRES = { privado: 'Solo yo', grupo: 'Todo el grupo', personas: 'Personas concretas' };
export const TODOS_AHORA = 'Seleccionar a todos los de ahora';

// Uso: const q = quien({ tipo: () => vis, poner: (v) => { vis = v; }, personas, si, cambia, fijo, motivo, cara, tipos });
// q.pintar() y q.pulsar(evento), como el selector. cambia() se llama despues de cualquier cambio.
export function quien({ tipo, poner, cambia = () => {}, tipos = ['grupo', 'personas'], ...resto }) {
  const s = selector({ ...resto, cambia, todos: TODOS_AHORA });
  return {
    pintar: () => html`<div class="quien-ve"><div class="quien-ops" role="radiogroup" aria-label="Quién lo ve">${tipos.map((t) => html`<button type="button" role="radio" data-quien="${t}" aria-checked="${String(t === tipo())}"><i></i><span><b>${NOMBRES[t]}</b><small>${DESPUES[t]}</small></span></button>`)}</div>
      ${tipo() === 'personas' && s.pintar()}</div>`,
    pulsar: (e) => {
      const b = e.target.closest('[data-quien]');
      if (!b) return s.pulsar(e);
      if (b.dataset.quien !== tipo()) { poner(b.dataset.quien); cambia(); }
      return true;
    },
  };
}

const juntar = (l) => (l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} y ${l.at(-1)}`);
// Antes de guardar: si alguien va a verlo ahora, avisa de que vera tambien lo anterior. Devuelve si se sigue adelante.
// antes y ahora: { tipo, personas: [ids] } (en personas, tambien quien lo creo). extra: algo mas que convenga saber.
export async function confirmarAnterior(antes, ahora, { oscura = false, extra = '' } = {}) {
  if (!antes || antes.tipo === 'grupo' || ahora.tipo === 'privado') return true;
  const ya = new Set(antes.personas), nuevos = ahora.tipo === 'personas' ? ahora.personas.filter((u) => !ya.has(u)) : [];
  if (ahora.tipo === 'personas' && !nuevos.length) return true;
  const texto = ahora.tipo === 'grupo' ? 'Lo verán todos, también quien entre más adelante, con todo lo que haya de antes.'
    : `${juntar(nuevos.map(nombreDe))} ${nuevos.length === 1 ? 'verá' : 'verán'} también todo lo que haya de antes.`;
  return confirmar(ahora.tipo === 'grupo' ? 'Pasar a todo el grupo' : 'Verán también lo anterior', extra ? `${texto} ${extra}` : texto, 'Guardar', { peligro: false, oscura });
}
