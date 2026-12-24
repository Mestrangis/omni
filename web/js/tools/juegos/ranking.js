// Ranking a ciegas: diez cosas, de una en una, a un puesto que ya no se mueve. Al final se comparan los rankings.
import { html } from '../../core/html.js';
import { miniatura } from '../../core/gente.js';
import { noMola } from './nomola.js';
import { ic, etq, boton, pie, espera, cuerpo, caraDe, nombre, nombres, tapado, CIFRAS } from './mesa.js';

export const ronda = (P) => `Cosa ${P.s.ronda} de 10`;
const foto = (c, t) => c.f && html`<img class="jp-foto" src="${miniatura(c.f, t * 3)}" alt="" width="${t}" height="${t}" loading="lazy">`;
const texto = (c) => c.t || 'Sin nombre';
// Donde puso cada uno la cosa de antes.
const franja = ({ d }) => d.anterior && Object.keys(d.anterior.puestos).length > 0 && html`<div class="jp-franja" aria-label="La anterior"><small>${texto(d.cosas[d.anterior.n - 1])}</small><div>${Object.entries(d.anterior.puestos).sort((a, b) => a[1] - b[1]).map(([u, p]) => html`<span>${caraDe(u, 24)}<b>${p}</b></span>`)}</div></div>`;

export function pintar(P) {
  const { d, mi, l } = P;
  if (d.fase === 'final') return final(P);
  const puestos = mi.puestos ?? {}, n = d.cosas.findIndex((_, i) => !(i + 1 in puestos)) + 1, en = Object.fromEntries(Object.entries(puestos).map(([k, p]) => [p, d.cosas[k - 1]]));
  if (!n) return espera(P, { etiqueta: html`<span class="jp-corta">${texto(d.cosas.at(-1))}</span>`, quienes: d.juegan, texto: P.s.ronda < 10 ? 'Cuando estéis todos, sale la siguiente.' : 'Era la última. Ahora, los rankings.',
    extra: html`${franja(P)}${tapado('puestos', 'tus puestos')}` });
  const c = d.cosas[n - 1];
  if (l.n !== n) { l.n = n; l.p = null; }
  return html`${cuerpo(html`${franja(P)}<div class="jp-cosa">${foto(c, 92)}<div>${etq(n < P.s.ronda ? `Cosa ${n} de 10 · vas con retraso` : `Cosa ${n} de 10`)}<h2 class="${texto(c).length > 26 ? 'larga' : ''}">${texto(c)}</h2><small>${d.tema}</small></div></div>
    <div class="jp-huecos">${Array.from({ length: 10 }, (_, i) => { const p = i + 1, x = en[p], si = l.p === p;
      return x ? html`<div class="puesto"><b>${p}</b>${foto(x, 28)}<span>${texto(x)}</span>${ic('candado', 15)}</div>`
        : html`<button type="button" data-p="${p}" aria-pressed="${String(si)}"><b>${p}</b><span>${si ? texto(c) : 'Libre'}</span>${si && ic('hecho', 17)}</button>`; })}</div>`, 'justo')}
    ${pie(boton(l.p ? `Colocar en el ${l.p}` : 'Elige un puesto', { ac: 'puesto', d: l.p && { n, p: l.p }, no: P.ocupado || !l.p }))}`;
}
function final(P) {
  const { d, l } = P, R = d.rankings ?? {}, us = Object.keys(R), jefe = pie(l.todos || !us.length ? (P.jefe ? boton('Otra lista', { ac: 'otra', ico: 'otra', no: P.ocupado }) : html`<p class="jp-aguarda">Esperando a que ${nombre(P.s.creador)} ponga otra…</p>`) : boton(`Ver los ${us.length > 2 ? CIFRAS[us.length] : 'dos'} rankings`, { dato: 'data-todos' }));
  if (!us.length) return html`${cuerpo(html`<div class="jp-centro">${etq(`Final · ${d.tema}`)}<h2 class="jp-t2">Nadie ha colocado las diez</h2><p>Para comparar hacen falta rankings enteros.</p></div>`, 'medio')}${jefe}`;
  if (l.todos) {
    const filas = d.cosas.map((c, i) => { const v = us.map((u) => R[u][i]), o = [...v].sort((a, b) => a - b), dif = o.at(-1) - o[0], med = o[Math.floor((o.length - 1) / 2)]; return { c, v, dif, med, t: v.reduce((a, b) => a + b, 0) }; }).sort((a, b) => a.t - b.t);
    return html`${cuerpo(html`<h2 class="jp-t1 menor">Los ${us.length > 2 ? CIFRAS[us.length] : 'dos'} rankings</h2><div class="jp-tabla${us.length > 5 ? ' ancha' : ''}${us.length > 9 ? ' muchos' : ''}" style="--n:${us.length}"><div class="cab"><span></span>${us.map((u) => html`<i title="${nombre(u)}">${caraDe(u, us.length > 9 ? 20 : 28)}</i>`)}</div>
      ${filas.map((f) => html`<div class="${f.dif <= 2 ? 'acuerdo' : ''}"><span>${texto(f.c)}</span>${f.v.map((v) => html`<b class="${f.dif >= 5 && (us.length === 2 || Math.abs(v - f.med) >= 3) ? 'raro' : ''}">${v}</b>`)}</div>`)}</div>
      <div class="jp-leyenda"><span><i></i>Casi de acuerdo</span><span><i class="raro"></i>Polémica</span></div>`)}${jefe}`;
  }
  const k = d.coincide, x = d.discute;
  return html`${cuerpo(html`<div class="jp-centro">${etq(html`Final · ${d.tema}`)}${noMola('temas', d.entrada, 'ranking')}</div>
    ${k && html`<div class="jp-tarjeta viva">${etq('Mayor coincidencia')}<div class="jp-pareja"><span>${caraDe(k.a, 56)}${caraDe(k.b, 56)}</span><div><h3>${nombres([k.a, k.b])}</h3><p>${k.n} de 10 iguales o a un puesto</p></div></div></div>`}
    ${x ? html`<div class="jp-tarjeta">${etq('Mayor discusión')}<div class="jp-cosa chica">${foto(d.cosas[x.n - 1], 56)}<h2>${texto(d.cosas[x.n - 1])}</h2></div><p class="jp-suave">${x.pa === 1 && x.pb === 10 ? 'Del primer puesto al último' : `Del puesto ${x.pa} al ${x.pb}`}</p><div class="jp-tirante"><i></i>${caraDe(x.alto, 44)}${caraDe(x.bajo, 44)}</div><div class="jp-dos grande"><b>${x.pa}.º</b><b>${x.pb}.º</b></div><div class="jp-dos"><small>${nombre(x.alto)}</small><small>${nombre(x.bajo)}</small></div></div>`
      : html`<div class="jp-tarjeta">${etq('Mayor discusión')}<h3>Ninguna: habéis puesto lo mismo</h3></div>`}`)}${jefe}`;
}
export function pulsar(e, P) {
  const p = e.target.closest('[data-p]');
  if (p) { P.l.p = +p.dataset.p; P.pintar(); return true; }
  if (e.target.closest('[data-todos]')) { P.l.todos = true; P.pintar(); return true; }
  return false;
}
export function secreto({ mi, d }) {
  const en = Object.fromEntries(Object.entries(mi.puestos ?? {}).map(([k, p]) => [p, d.cosas[k - 1]]));
  return html`<div class="jp-tuyos">${Array.from({ length: 10 }, (_, i) => en[i + 1] && html`<span><b>${i + 1}</b>${texto(en[i + 1])}</span>`)}</div>`;
}
