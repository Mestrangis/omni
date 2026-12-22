// Contesta por otro: una pregunta sobre alguien, su verdad y lo que el resto cree que diria.
import { html } from '../../core/html.js';
import { nombreDe } from '../../core/gente.js';
import { etq, boton, pie, sigue, espera, final, cuerpo, caraDe, nombre, nombres, mas } from './mesa.js';

const LETRAS = 'ABCDEFGH';
export const ronda = (P) => `Ronda ${P.s.ronda} de ${P.d.rondas}`;
const nota = (t, extra = '', clase = '') => html`<div class="jp-nota ${clase}">${extra}<p class="jp-mano">${t}</p></div>`;
const POR = { acierta: 'acierto', misma: 'la misma verdad', engana: (n) => (n === 1 ? '1 engaño' : `${n} engaños`), fallan: (n) => (n === 1 ? '1 fallo del resto' : `${n} fallos del resto`) };

export function pintar(P) {
  const { d, mi, l } = P, q = d.prota, soy = q === P.yo, pregunta = (d.pregunta ?? '').replaceAll('{nombre}', q ? nombreDe(q) : '');
  if (d.fase === 'escribiendo') {
    if (P.listos.includes(P.yo) && !l.cambia) return espera(P, { etiqueta: 'Respuestas escritas', quienes: d.juegan, texto: 'Luego se mezclan y se vota.', extra: nota(mi.respuesta), cambiar: 'Cambiar mi respuesta' });
    return html`${cuerpo(html`${soy ? html`<div class="jp-centro"><span class="jp-grande">${caraDe(q, 72)}</span><h2 class="jp-t2">Va sobre ti, ${nombreDe(q)}</h2><p>Escribe la verdad. El resto intentará imitarte.</p></div><div class="jp-tarjeta"><h3 class="jp-preg">${pregunta}</h3></div>`
      : html`<div class="jp-tarjeta"><div class="jp-de">${caraDe(q, 40)}${etq(`Pregunta sobre ${nombreDe(q)}`)}</div><h3 class="jp-preg">${pregunta}</h3></div><h2 class="jp-t3">¿Qué contestaría ${nombreDe(q)}?</h2>`}
      <div class="jp-nota escribe"><textarea class="jp-mano" data-b="respuesta" maxlength="120" rows="3" autocomplete="off" aria-label="Tu respuesta" placeholder="${soy ? 'La verdad es que…' : 'Escríbelo como lo diría'}"></textarea></div>
      ${soy && !d.cambiado && html`<button type="button" class="jp-enlace" data-ac="cambiar" data-pregunta="Cambiar la pregunta|Sale otra y se borra lo que se haya escrito. Solo se puede una vez.|Cambiarla">Cambiar la pregunta (solo una vez)</button>`}`)}${pie(boton(soy ? 'Enviar mi verdad' : 'Enviar', { dato: 'data-enviar="respuesta"', no: P.ocupado }))}`;
  }
  const cab = html`<div class="jp-de">${caraDe(q, 48)}<div>${etq('¿Cuál es la de verdad?')}<b>${pregunta}</b></div></div>`;
  if (d.fase === 'votando') {
    const votan = d.juegan.filter((u) => u !== q), ya = P.listos.includes(P.yo);
    const hoja = (t, i, op = '') => nota(t, html`<em>${LETRAS[i]}</em>`, op);
    if (soy || (ya && !l.cambia)) return espera(P, { etiqueta: 'Votos', quienes: votan, texto: soy ? 'La pregunta va sobre ti: tú no votas.' : mi.acierta ? 'Escribiste la verdad: +3 para ti.' : 'Nadie ve los votos hasta que estén todos.', extra: html`<div class="jp-notas">${d.respuestas.map((t, i) => hoja(t, i, mi.voto === i ? 'elegida' : ''))}</div>`, cambiar: !soy && !mi.acierta && 'Cambiar mi respuesta' });
    if (mi.acierta) return html`${cuerpo(html`${cab}<div class="jp-centro"><h2 class="jp-t2">¡Has escrito la verdad!</h2><p>Tu respuesta se une a la de ${nombreDe(q)}: sumas 3 y esta vez no votas.</p></div>`, 'medio')}${pie(boton('Vale', { ac: 'voto', d: {}, no: P.ocupado }))}`;
    l.i ??= mi.voto ?? null;
    return html`${cuerpo(html`${cab}<div class="jp-notas">${d.respuestas.map((t, i) => (i === mi.mia ? html`<div class="jp-tuya">${hoja(t, i)}</div>` : html`<button type="button" data-i="${i}" aria-pressed="${String(l.i === i)}">${hoja(t, i, l.i === i ? 'elegida' : '')}</button>`))}</div>
      ${mi.mia !== undefined && html`<p class="jp-suave centro">La ${LETRAS[mi.mia]} es la tuya: no puedes votarla</p>`}`)}${pie(boton(l.i === null ? 'Elige una' : `Votar la ${LETRAS[l.i]}`, { ac: 'voto', d: l.i !== null && { i: l.i }, no: P.ocupado || l.i === null }))}`;
  }
  if (d.fase === 'resultado') {
    const orden = [...d.revelado].sort((a, b) => b.verdad - a.verdad || b.votos.length - a.votos.length), sumas = Object.entries(d.sumas).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]);
    return html`${cuerpo(html`<div class="jp-centro">${etq('Quién escribió cada una')}<b class="jp-pregunta">${pregunta}</b></div>
      <div class="jp-notas sueltas">${orden.map((g) => html`<div class="jp-nota${g.verdad ? ' verdad' : ''}"><p class="jp-mano">${g.t}</p><div class="jp-autor"><span class="jp-pila">${g.autores.map((u) => caraDe(u, 24))}</span><b>${nombres(g.autores)}</b>${g.verdad && html`<em>La verdad</em>`}</div>
        <div class="jp-autor"><small>${g.votos.length ? (g.verdad ? 'Aciertan' : 'Engaña a') : g.verdad ? 'No la acierta nadie' : 'No engaña a nadie'}</small>${g.votos.length > 0 && html`<span class="jp-pila">${g.votos.map((u) => caraDe(u, 24))}</span><small>${nombres(g.votos)}</small>`}</div></div>`)}</div>
      <div class="jp-tarjeta">${etq('Puntos de la ronda')}${sumas.length ? html`<div class="jp-filas lisas">${sumas.map(([u, n]) => html`<div>${caraDe(u, 32)}<span><b>${nombre(u)}</b><small>${d.detalle.filter((x) => x.u === u).map((x) => `${typeof POR[x.por] === 'function' ? POR[x.por](x.n) : POR[x.por]} +${x.p}`).join(' · ')}</small></span>${mas(n)}</div>`)}</div>` : html`<p class="jp-suave">Nadie ha sumado.</p>`}</div>`)}${sigue(P, P.s.ronda < d.rondas ? 'Siguiente pregunta' : 'Ver el final')}`;
  }
  const m = d.mejor;
  return final(P, 'Mejor imitación', m && html`<p class="jp-mano">«${m.t}»</p><div class="jp-mejor"><span class="jp-pila">${m.us.map((u) => caraDe(u, 36))}</span><p><b>${nombres(m.us)}</b> ${m.us.length > 1 ? 'engañaron' : m.us[0] === P.yo ? 'engañaste' : 'engañó'} a ${m.n === 1 ? 'una persona' : `${m.n} personas`} imitando a ${m.prota === P.yo ? 'ti' : nombre(m.prota)}</p></div>`);
}
export function pulsar(e, P) {
  const i = e.target.closest('[data-i]');
  if (i) { P.l.i = +i.dataset.i; P.pintar(); return true; }
  return false;
}
