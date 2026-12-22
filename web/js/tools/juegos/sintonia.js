// Sintonia: un dial con dos extremos, un punto que solo ve quien da la pista y la aguja de cada cual.
import { html, crudo } from '../../core/html.js';
import { colorDe } from '../../core/gente.js';
import { ic, etq, boton, pie, sigue, espera, final, cuerpo, caraDe, nombre, mas } from './mesa.js';

// v va de 0 (izquierda) a 100 (derecha). El centro de la esfera es 160,168.
const pto = (v, r) => { const a = Math.PI * (1 - v / 100); return [160 + r * Math.cos(a), 168 - r * Math.sin(a)]; };
const en = (v, r) => pto(v, r).map((n) => n.toFixed(1)).join(' ');
const sector = (a, b, r, c, clase = '') => { a = Math.max(0, a); b = Math.min(100, b); return b > a ? `<path class="${clase}" d="M160 168 L${en(a, r)} A${r} ${r} 0 0 1 ${en(b, r)}Z" fill="${c}"/>` : ''; };
const MARCAS = Array.from({ length: 19 }, (_, i) => { const v = (i / 18) * 100, g = i % 3 === 0, [x1, y1] = pto(v, 137), [x2, y2] = pto(v, g ? 124 : 131);
  return `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="#2C4744" stroke-opacity="${g ? 0.55 : 0.3}" stroke-width="${g ? 2.2 : 1.4}" stroke-linecap="round"/>`; }).join('');
const giro = (v) => `rotate(${((v - 50) * 1.8).toFixed(2)} 160 168)`;
const mando = (v) => `<g data-aguja transform="${giro(v)}"><line x1="160" y1="168" x2="160" y2="38" stroke="#FF6B4A" stroke-width="6" stroke-linecap="round"/><circle cx="160" cy="62" r="22" fill="#FF6B4A" fill-opacity=".22"/><circle cx="160" cy="62" r="15" fill="#FF6B4A" stroke="#F4EAD5" stroke-width="3"/><path d="M155.5 62l4-4v8zM164.5 62l-4-4v8z" fill="#200B05"/></g>`;

export function dial(x, { punto = null, agujas = [], v = null, mueve = false, chico = false } = {}) {
  const franjas = punto === null ? '' : `<g class="jp-franjas">${sector(punto - 10, punto + 10, 140, '#F6B73C')}${sector(punto - 6.12, punto + 6.12, 140, '#FF7A45')}${sector(punto - 2.23, punto + 2.23, 140, '#E23B4E')}${[[-8.06, 2], [-4.17, 3], [0, 4], [4.17, 3], [8.06, 2]].map(([d, n]) => {
    const p = punto + d; if (p < 2 || p > 98) return ''; const [a, b] = pto(p, 116); return `<text x="${a.toFixed(1)}" y="${(b + 4.5).toFixed(1)}" text-anchor="middle" font-weight="800" font-size="${n === 4 ? 15 : 12}" fill="#2A0D08">${n}</text>`; }).join('')}</g>`;
  const lineas = agujas.map(({ u, v: a }) => { const [x2, y2] = pto(a, 128); return `<line x1="160" y1="168" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="#0B1F20" stroke-opacity=".35" stroke-width="7" stroke-linecap="round"/><line x1="160" y1="168" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="${colorDe(u)}" stroke-width="4.5" stroke-linecap="round"/>`; }).join('');
  // Las caras, por fuera de la esfera; si dos caen juntas, la segunda se aparta.
  const cabezas = [...agujas].sort((a, b) => a.v - b.v).map((g, i, l) => { let r = 158; for (let k = i - 1, n = 1; k >= 0 && g.v - l[k].v < 6 * n; k--, n++) r = [158, 128, 98][n % 3]; const [a, b] = pto(g.v, r); return html`<span style="left:${(a / 3.2).toFixed(2)}%;top:${((b + 12) / 1.98).toFixed(2)}%">${caraDe(g.u, 28)}</span>`; });
  return html`<div class="jp-dial${chico ? ' chico' : ''}"><div class="jp-esfera" ${mueve && crudo(`data-mueve role="slider" tabindex="0" aria-label="Tu aguja" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(v)}"`)}>${crudo(`<svg viewBox="0 -12 320 198" aria-hidden="true"><path d="M160 168 L8 168 A152 152 0 0 1 312 168Z" fill="#0E2E30" stroke="rgba(244,234,213,.25)"/><path d="M160 168 L20 168 A140 140 0 0 1 300 168Z" fill="#F4EAD5"/>${franjas}${MARCAS}${punto === null && !mueve ? '<text x="160" y="112" text-anchor="middle" font-size="48" font-weight="600" font-family="Fraunces" fill="#2C4744" fill-opacity=".35">?</text>' : ''}${lineas}${v !== null ? mando(v) : ''}<circle cx="160" cy="168" r="16" fill="#0E2E30" stroke="#F4EAD5" stroke-opacity=".5" stroke-width="2"/><circle cx="160" cy="168" r="5" fill="#FF6B4A"/></svg>`)}${cabezas}</div>
    <div class="jp-extremos"><span>${x.izq}</span><span>${x.der}</span></div></div>`;
}
const CERCA = { 4: 'En el centro', 3: 'Muy cerca', 2: 'Cerca', 0: 'Lejos' };

export const ronda = (P) => `Ronda ${P.s.ronda} de ${P.d.rondas}`;
export function pintar(P) {
  const { d, mi, l } = P, da = d.da, otros = d.juegan.filter((u) => u !== da);
  if (d.fase === 'pista') {
    if (da !== P.yo) return html`${cuerpo(html`<div class="jp-centro"><span class="jp-grande">${caraDe(da, 96)}</span><h2 class="jp-t2">${nombre(da)} piensa una pista</h2><p>Ve el punto entre estos dos extremos.</p></div>${dial(d.dial)}`, 'medio')}${P.sin([da])}`;
    return html`${cuerpo(html`<div class="jp-dos">${etq('Solo tú ves el punto')}<span class="jp-acento">${ic('ojo', 22)}</span></div>${dial(d.dial, { punto: mi.punto ?? null })}
      <input class="jp-campo cursiva" data-b="pista" maxlength="60" autocomplete="off" enterkeyhint="done" placeholder="Escribe tu pista" aria-label="Tu pista"><p class="jp-suave">Una pista corta, sin números ni gestos.</p>
      ${!d.cambiado && html`<button type="button" class="jp-enlace" data-ac="cambiar">${ic('otra', 18)}Cambiar el dial (solo una vez)</button>`}`, 'medio')}${pie(boton('Dar la pista', { dato: 'data-enviar="pista"', no: P.ocupado }))}`;
  }
  if (d.fase === 'agujas') {
    if (da === P.yo || (P.listos.includes(P.yo) && !l.cambia)) {
      return espera(P, { etiqueta: 'Agujas fijadas', quienes: otros, texto: da === P.yo ? `Tu pista: «${d.pista}»` : `${nombre(da)} no mueve aguja: ha dado la pista.`, extra: dial(d.dial, da === P.yo ? { punto: mi.punto ?? null, chico: true } : { v: Number(mi.respuesta ?? 50), chico: true }), cambiar: da !== P.yo && 'Cambiar mi respuesta' });
    }
    l.v ??= Number(mi.respuesta ?? 50);
    return html`${cuerpo(html`<div class="jp-de">${caraDe(da, 40)}${etq(`La pista de ${nombre(da)}`)}</div><h2 class="jp-pista">«${d.pista}»</h2>${dial(d.dial, { v: l.v0 ??= l.v, mueve: true })}<p class="jp-suave centro">Arrastra la aguja</p>`, 'medio')}${pie(boton('Fijar aquí', { dato: 'data-fijar', ico: 'candado', no: P.ocupado }))}`;
  }
  if (d.fase === 'resultado') {
    const lista = Object.entries(d.agujas).sort((a, b) => b[1].p - a[1].p || Math.abs(a[1].v - d.punto) - Math.abs(b[1].v - d.punto));
    return html`${cuerpo(html`<div class="jp-centro">${etq(da === P.yo ? 'Tu pista' : `Pista de ${nombre(da)}`)}<h2 class="jp-pista menor">«${d.pista}»</h2></div>${dial(d.dial, { punto: Number(d.punto), agujas: lista.map(([u, a]) => ({ u, v: Number(a.v) })) })}
      <div class="jp-filas">${lista.map(([u, a]) => html`<div>${caraDe(u, 44)}<span><b>${nombre(u)}</b><small>${CERCA[a.p]}</small></span>${mas(a.p)}</div>`)}</div>
      <p class="jp-suave centro">${nombre(da)} ${da === P.yo ? 'sumas' : 'suma'} ${d.sumas[da] ? `+${d.sumas[da]}, lo mismo que la mejor aguja` : '0: ninguna aguja ha entrado'}</p>`)}${sigue(P, P.s.ronda < d.rondas ? 'Siguiente dial' : 'Ver el final')}`;
  }
  const m = d.mejor;
  return final(P, 'La mejor lectura', m && html`<div class="jp-mejor">${caraDe(m.u, 48)}<p><b>${nombre(m.u)}</b> ${m.d <= 2.23 ? (m.u === P.yo ? 'clavaste' : 'clavó') : (m.u === P.yo ? 'te acercaste más que nadie a' : 'se acercó más que nadie a')} ${m.da === P.yo ? 'tu pista' : `la pista de ${nombre(m.da)}`} en <i>${m.dial.izq} – ${m.dial.der}</i></p></div>`);
}
export function pulsar(e, P) {
  if (e.target.closest('[data-fijar]')) { P.jugar('aguja', { v: P.l.v }).then((ok) => { if (ok) { P.l.cambia = false; P.l.v0 = null; P.pintar(); } }); return true; }
  return false;
}
// Mover la aguja: con el dedo o con las flechas. Solo se gira la aguja, sin repintar.
export function alPintar(raiz, P) {
  const el = raiz.querySelector('[data-mueve]');
  if (!el || el.listo) return;
  el.listo = true;
  const g = el.querySelector('[data-aguja]');
  const poner = (v) => { P.l.v = Math.max(0, Math.min(100, Math.round(v * 10) / 10)); g.setAttribute('transform', giro(P.l.v)); el.setAttribute('aria-valuenow', Math.round(P.l.v)); };
  poner(P.l.v);
  const mover = (e) => {
    const r = el.querySelector('svg').getBoundingClientRect(), k = 320 / r.width, x = (e.clientX - r.left) * k - 160, y = 168 - ((e.clientY - r.top) * k - 12);
    if (Math.hypot(x, y) < 14) return;
    poner(y <= 0 ? (x < 0 ? 0 : 100) : 100 * (1 - Math.atan2(y, x) / Math.PI));
  };
  el.addEventListener('pointerdown', (e) => { e.preventDefault(); el.setPointerCapture(e.pointerId); mover(e); });
  el.addEventListener('pointermove', (e) => { if (el.hasPointerCapture(e.pointerId)) mover(e); });
  el.addEventListener('keydown', (e) => { const p = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1 }[e.key]; if (p) { e.preventDefault(); poner(P.l.v + p); } });
}
