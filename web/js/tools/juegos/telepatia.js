// Telepatia: todos a la vez, una palabra que una las de la ronda anterior, hasta que coincidan.
import { html } from '../../core/html.js';
import { etq, boton, pie, sigue, espera, cuerpo, caraDe, nombre, tapado, CIFRAS } from './mesa.js';

export const ronda = (P) => `Ronda ${P.s.ronda}`;
const rendirse = (P) => P.jefe && P.s.ronda >= 8 && html`<button type="button" class="jp-enlace" data-ac="rendirse" data-pregunta="Rendirse|Se acaba la partida y se ve el camino.|Rendirse">Rendirse</button>`;
const palabras = (x) => Object.values(x.palabras);
const chip = (t, si) => html`<span class="jp-chip${si ? ' si' : ''}">${t}</span>`;
const veces = (n) => (n === 1 ? '1 ronda' : `${n} rondas`);
const tamano = (t) => (t.length > 18 ? ' larga' : t.length > 11 ? ' media' : '');

export function pintar(P) {
  const { d, l } = P, antes = (d.camino ?? []).filter((x) => x.r < P.s.ronda).at(-1), n = d.juegan.length;
  if (d.fase === 'escribiendo') {
    if (P.listos.includes(P.yo) && !l.cambia) return espera(P, { etiqueta: 'Palabras escritas', quienes: d.juegan, texto: 'Se enseñan todas a la vez.', extra: html`${tapado('palabra', 'tu palabra')}${rendirse(P)}`, cambiar: 'Cambiar mi respuesta' });
    return html`${cuerpo(html`${antes ? html`${etq(`En la ronda ${antes.r} salió`)}<div class="jp-chips">${[...new Set(palabras(antes))].map((t) => chip(t))}</div><div class="jp-centro"><h2 class="jp-t2">¿Qué palabra las une?</h2></div>`
      : html`<div class="jp-centro">${etq('Ronda 1')}<h2 class="jp-t1">Escribe una palabra</h2><p>La que quieras. Nadie la verá hasta que estéis todos.</p></div>`}
      <input class="jp-campo grande" data-b="palabra" maxlength="30" autocomplete="off" enterkeyhint="send" aria-label="Tu palabra">
      ${antes && html`<p class="jp-suave centro">Piensa en lo que pondría el resto. No vale repetir.</p>`}${rendirse(P)}`, antes ? '' : 'medio')}${pie(boton('Enviar', { dato: 'data-enviar="palabra"', no: P.ocupado }))}`;
  }
  if (d.fase === 'resultado' && d.coincide) {
    return html`${cuerpo(html`<div class="jp-tele"><i class="jp-rayos"></i>${etq(`Ronda ${P.s.ronda} · todos a la vez`)}<h3>¡Telepatía!</h3><b class="jp-palabra${tamano(d.palabra)}">${d.palabra}</b><div class="jp-pila">${d.juegan.map((u) => caraDe(u, 44))}</div>
      <p>${P.s.ronda === 1 ? 'A la primera.' : `En ${veces(P.s.ronda)}.`} ${d.antes === null || d.antes === undefined ? `Es vuestro primer récord siendo ${n}.` : P.s.ronda < d.antes ? `Récord nuevo siendo ${n}: antes, ${veces(d.antes)}.` : `Vuestro récord siendo ${n} es ${veces(d.record)}.`}</p></div>`, 'medio')}${sigue(P, 'Ver el camino')}`;
  }
  if (d.fase === 'resultado') {
    const k = d.iguales.length;
    return html`${cuerpo(html`<div class="jp-centro">${etq(`Ronda ${P.s.ronda}`)}<h2 class="jp-t2">${d.casi ? '¡Casi iguales!' : k ? `${k > n / 2 || n <= 4 ? '¡Casi! ' : ''}${CIFRAS[k][0].toUpperCase()}${CIFRAS[k].slice(1)} de ${CIFRAS[n]}` : 'Cada cual a lo suyo'}</h2></div>
      <div class="jp-palabras${n > 8 ? ' muchas' : ''}">${d.juegan.map((u) => html`<div class="${d.iguales.includes(u) ? 'si' : ''}"><b class="${tamano(d.palabras[u])}">${d.palabras[u]}</b><span>${caraDe(u, 24)}${nombre(u)}</span></div>`)}</div>
      <p class="jp-suave centro">${d.casi ? (P.jefe ? 'Se parecen mucho. ¿Las das por buenas?' : `Se parecen mucho: ${nombre(P.s.creador)} decide si valen.`) : 'Ahora buscad la que une estas palabras.'}</p>
      ${d.casi && P.jefe && boton('Darlas por buenas', { ac: 'dar', suave: true, no: P.ocupado })}${rendirse(P)}`, 'medio')}${sigue(P, `Ronda ${P.s.ronda + 1}`)}`;
  }
  const camino = d.camino ?? [], fin = d.coincide;
  return html`${cuerpo(html`<h2 class="jp-t1">El camino</h2><p class="jp-suave">${fin ? 'De palabras sueltas a una sola' : 'Esta vez no ha habido telepatía'}</p>
    <div class="jp-camino">${camino.map((x, i) => { const w = palabras(x), ult = fin && i === camino.length - 1; return html`<div class="${ult ? 'fin' : ''}"><em>${x.r}</em>${ult ? html`<b>${d.palabra} ×${w.length}</b>` : html`<div class="jp-chips">${w.map((t) => chip(t, w.filter((z) => z.toLowerCase() === t.toLowerCase()).length > 1))}</div>`}</div>`; })}</div>
    <div class="jp-dos"><div class="jp-tarjeta">${etq('Rondas')}<h3>${camino.length}</h3></div><div class="jp-tarjeta">${etq(`Mejor siendo ${d.n ?? n}`)}<h3>${d.record ?? '–'}</h3></div></div>`)}
    ${pie(P.jefe ? boton('Otra vez', { ac: 'otra', ico: 'otra', no: P.ocupado }) : html`<p class="jp-aguarda">Esperando a que ${nombre(P.s.creador)} empiece otra…</p>`)}`;
}
export const secreto = (P) => html`<b>${P.mi.respuesta ?? '…'}</b>`;
