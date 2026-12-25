// Cara a cara entre dos personas: balance, puntos de diferencia en cada juego y sus ultimos duelos (tambien los de parejas en contra).
import { html, pintar } from '../../core/html.js';
import { miId } from '../../core/nube.js';
import { gente } from '../../core/gente.js';
import { atras, reemplazar } from '../../core/rutas.js';
import * as datos from './datos.js';
import { volverA, cara, cambio, deJuego, quien, equipo, cuando, elegirPersona, pantalla } from './piezas.js';
import { esperar } from '../../core/espera.js';

export function montar(raiz, x, y) {
  x ??= miId();
  // Sin rival elegido, aquel contra quien mas se ha jugado.
  function rival() {
    const n = new Map();
    for (const d of datos.suyos(null, x)) for (const u of datos.mio(d, x).rivales) n.set(u, (n.get(u) ?? 0) + 1);
    return [...n].sort((p, q) => q[1] - p[1])[0]?.[0] ?? gente().find((p) => p.activo && p.id !== x)?.id ?? null;
  }
  let todo = false;
  function dibujar() {
    if (!datos.todos()) return pintar(raiz, html`<div class="pagina pq"><header class="pq-cab">${volverA()}</header><p class="pq-texto">${esperar()}</p></div>`);
    const r = y ?? rival();
    if (!r) return pintar(raiz, html`<div class="pagina pq"><header class="pq-cab">${volverA()}</header><p class="pq-texto">No hay nadie más con quien comparar.</p></div>`);
    const l = datos.suyos(null, x).filter((d) => datos.mio(d, x).rivales.includes(r)), c = datos.cuenta(l, x), hay = c.V + c.D;
    const juegos = datos.todos().map((j) => { const s = l.filter((d) => d.juego === j.id), p = (u) => j.ranking.find((k) => k.u === u)?.p; return { j, n: s.length, c: datos.cuenta(s, x), dif: p(x) - p(r) }; })
      .filter((k) => k.n || !Number.isNaN(k.dif)).sort((p, q) => q.n - p.n);
    const lado = (u, k) => html`<button type="button" data-cambia="${k}" aria-label="${quien(u)}. Cambiar de persona">${cara(u, 100, 'blanca')}<b>${quien(u)}</b></button>`;
    pintar(raiz, html`<div class="pagina pq pq-cc"><div class="pq-duo"><header class="pq-cab">${volverA()}</header><div>${lado(x, 'x')}<span class="pq-vs">VS</span>${lado(r, 'y')}</div></div>
      <div class="pq-balance"><b class="a">${c.V}</b><span>Balance total${c.E > 0 && ` · ${c.E} ${c.E === 1 ? 'empate' : 'empates'}`}</span><b class="b">${c.D}</b>${hay > 0 && html`<div><i style="flex:${c.V}"></i><i style="flex:${c.D}"></i></div>`}</div>
      ${!l.length && html`<p class="pq-texto">Todavía no se han enfrentado.</p>`}
      <div class="pq-porjuego">${juegos.map(({ j, n, c: k, dif }) => html`<a href="#/piques/${j.id}" style="--c:${j.color}"><b class="${k.V > k.D ? 'a' : ''}">${k.V}</b><span><em>${deJuego(j.icono, 18)}${j.nombre}</em>
        <small>${n > 0 && k.E > 0 && `${k.E} ${k.E === 1 ? 'empate' : 'empates'} · `}${Number.isNaN(dif) ? '' : dif ? `${quien(dif > 0 ? x : r)} +${Math.abs(dif)} puntos` : 'Iguales a puntos'}</small></span><b class="${k.D > k.V ? 'b' : ''}">${k.D}</b></a>`)}</div>
      ${l.length > 0 && html`<section class="pq-sec"><span>Últimos duelos</span>${l.slice(0, todo ? undefined : 8).map((d) => { const m = datos.mio(d, x), res = datos.resultado(d, x), j = datos.juego(d.juego);
        return html`<button type="button" class="pq-linea ${res}" data-duelo="${d.id}"><span class="crece"><b>${j?.nombre}</b><small>${cuando(d.fecha)}${m.pareja.length > 0 && ` · ${equipo([x, ...m.pareja])} vs ${equipo(m.rivales)}`}</small></span><strong>${m.favor} – ${m.contra}</strong>${cambio(m.cambio)}</button>`; })}
        ${!todo && l.length > 8 && html`<button type="button" class="pq-nada" data-todo>Ver los ${l.length}</button>`}</section>`}</div>`);
  }
  const pulsar = async (e) => {
    if (e.target.closest('[data-todo]')) { todo = true; return dibujar(); }
    const k = e.target.closest('[data-cambia]')?.dataset.cambia;
    if (!k) return;
    const r = y ?? rival(), otro = await elegirPersona('Cara a cara', [x, r]);
    if (otro) reemplazar(`#/piques/cara/${k === 'x' ? otro : x}/${k === 'x' ? r : otro}`);
  };
  return pantalla(raiz, dibujar, pulsar, () => atras('#/piques', '#/piques'));
}
