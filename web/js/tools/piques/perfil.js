// Una persona en un juego: puntos y su evolucion, balance, rivales y ultimos duelos.
import { html, crudo, pintar } from '../../core/html.js';
import { miId } from '../../core/nube.js';
import { atras } from '../../core/rutas.js';
import * as datos from './datos.js';
import { INICIO } from './elo.js';
import { volverA, cara, caras, cambio, deJuego, forma, ultimos, quien, equipo, contra, cuando, pantalla } from './piezas.js';
import { esperar } from '../../core/espera.js';

// La linea de puntos, de su primer duelo al ultimo, con el maximo marcado.
function grafica(l, u) {
  let p = INICIO;
  const v = [p, ...[...l].reverse().map((d) => (p += datos.mio(d, u).cambio))], max = Math.max(...v), min = Math.min(...v), W = 326, H = 120;
  const x = (i) => ((i / (v.length - 1)) * W).toFixed(1), y = (k) => (H - ((k - min) / (max - min || 1)) * H).toFixed(1), i = v.indexOf(max);
  const linea = v.map((k, n) => `${x(n)} ${y(k)}`).join('L');
  return crudo(`<svg class="pq-grafica" viewBox="-12 -26 350 160" role="img" aria-label="De ${INICIO} a ${v.at(-1)} puntos, con un máximo de ${max}"><defs><linearGradient id="pq-g" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="var(--c)" stop-opacity=".4"/><stop offset="1" stop-color="var(--c)" stop-opacity="0"/></linearGradient></defs>
    <path d="M0 ${y(INICIO)}H${W}" stroke="currentColor" stroke-opacity=".25" stroke-dasharray="3 5"/><path d="M${linea}L${W} ${H}L0 ${H}Z" fill="url(#pq-g)"/><path d="M${linea}" fill="none" stroke="var(--c)" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/>
    <circle cx="${x(i)}" cy="${y(max)}" r="5" fill="var(--pq-oro)"/><text x="${Math.max(14, Math.min(W - 14, +x(i)))}" y="${+y(max) - 11}" text-anchor="middle" fill="var(--pq-oro)">${max}</text><circle cx="${W}" cy="${y(v.at(-1))}" r="5" fill="currentColor"/></svg>`);
}
function mejorRacha(l, u) { let m = 0, n = 0; for (const d of [...l].reverse()) { n = datos.resultado(d, u) === 'V' ? n + 1 : 0; m = Math.max(m, n); } return m; }
// Contra quien mejor y peor le va, con 3 duelos o mas.
function rivales(l, u) {
  const m = new Map();
  for (const d of l) for (const r of datos.mio(d, u).rivales) { const c = m.get(r) ?? { r, V: 0, D: 0, E: 0 }; c[datos.resultado(d, u)]++; m.set(r, c); }
  const t = [...m.values()].filter((c) => c.V + c.D + c.E >= 3).sort((a, b) => b.V - b.D - (a.V - a.D));
  return [t[0]?.V > t[0]?.D ? t[0] : null, t.at(-1)?.D > t.at(-1)?.V ? t.at(-1) : null];
}

export function montar(raiz, id, u) {
  let todo = false;
  function dibujar() {
    const j = datos.juego(id), i = j?.ranking.findIndex((x) => x.u === u) ?? -1;
    if (i < 0) return pintar(raiz, html`<div class="pagina pq"><header class="pq-cab">${volverA()}</header><p class="pq-texto">${datos.todos() ? 'No ha jugado ningún duelo de este juego.' : esperar()}</p></div>`);
    const l = datos.suyos(id, u), c = datos.cuenta(l, u), [bueno, malo] = rivales(l, u);
    const rival = (x, t, clase) => x && html`<a href="#/piques/cara/${u}/${x.r}" class="${clase}">${cara(x.r, 42)}<span><em>${t}</em><b>${quien(x.r)} ${x.V}–${x.D}</b></span></a>`;
    pintar(raiz, html`<div class="pagina pq pq-perfil" style="--c:${j.color}"><header class="pq-cab">${volverA()}<span class="crece"></span><a class="pq-chapa" href="#/piques/${id}">${deJuego(j.icono, 18)}${j.nombre}</a></header>
      <div class="quien">${cara(u, 78, 'color')}<span class="crece"><h1>${quien(u)}</h1><small>${i ? `Nº ${i + 1} del ranking` : `El rey de ${j.nombre}`}</small></span><span class="puntos"><b>${j.ranking[i].p}</b>${l.length > 0 && cambio(datos.mio(l[0], u).cambio)}</span></div>
      ${l.length > 0 && grafica(l, u)}
      <div class="pq-datos"><div><b>${c.V}–${c.D}</b><small>${c.E ? `y ${c.E} ${c.E === 1 ? 'empate' : 'empates'}` : 'ganados y perdidos'}</small></div><div><b>${Math.round((c.V / (l.length || 1)) * 100)} %</b><small>victorias</small></div><div><b>${mejorRacha(l, u)}</b><small>mejor racha</small></div></div>
      ${(bueno || malo) && html`<div class="pq-rivales">${rival(bueno, 'Se le da bien', 'si')}${rival(malo, 'Bestia negra', 'no')}</div>`}
      <section class="pq-sec"><span>Forma</span>${forma(ultimos(l, u, 10))}</section>
      ${u !== miId() && html`<a class="pq-boton" href="#/piques/cara/${miId()}/${u}">Cara a cara conmigo</a>`}
      <section class="pq-sec"><span>Últimos duelos</span>${l.slice(0, todo ? undefined : 8).map((d) => { const m = datos.mio(d, u);
        return html`<button type="button" class="pq-linea sin" data-duelo="${d.id}">${caras(m.rivales, 28)}<span class="crece"><b>${contra(m.rivales)}</b><small>${cuando(d.fecha)}${m.pareja.length > 0 && (m.pareja[0] === miId() ? ' · contigo' : ` · con ${equipo(m.pareja)}`)}</small></span><strong>${m.favor} – ${m.contra}</strong>${cambio(m.cambio)}</button>`; })}
        ${!todo && l.length > 8 && html`<button type="button" class="pq-nada" data-todo>Ver los ${l.length}</button>`}</section></div>`);
  }
  return pantalla(raiz, dibujar, (e) => { if (e.target.closest('[data-todo]')) { todo = true; dibujar(); } }, () => atras('#/piques', `#/piques/${id}`));
}
