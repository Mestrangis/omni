// El impostor, con varios moviles: la palabra (o el papel) se ve manteniendo pulsado, pistas en voz alta y voto a la vez.
import { html, crudo } from '../../core/html.js';
import { nombreDe } from '../../core/gente.js';
import { ic, etq, boton, pie, sigue, espera, final, cuerpo, caraDe, nombre, mas } from './mesa.js';

export const ronda = (P) => `Ronda ${P.s.ronda} de ${P.d.rondas}`;
// El circulo que se mantiene pulsado. Lo secreto solo entra en la pantalla mientras se pulsa.
export const tapa = (chica = false) => (chica ? html`<button type="button" class="jp-ver" data-ver>${ic('dedo', 20)}<span>Mantén pulsado aquí para ver tu palabra</span></button>`
  : html`<div class="jp-centro"><button type="button" class="jp-hold" data-ver><span>${ic('dedo', 56)}<b>Mantén pulsado<br>para ver tu palabra</b></span></button></div>`);
export const papel = (m) => (m.impostor ? html`${ic('impostor', 52)}<strong>Eres el<br>impostor</strong><small>Categoría: ${m.categoria}. Disimula.</small>` : m.palabra ? html`<small>Tu palabra</small><strong class="${m.palabra.length > 9 ? 'larga' : ''}">${m.palabra}</strong><small>${m.categoria && `Categoría: ${m.categoria}`}</small>` : html`<small>Un momento…</small>`);
export function alMantener(raiz, que, visto) {
  for (const el of raiz.querySelectorAll('[data-ver]')) {
    if (el.listo) continue;
    el.listo = true;
    const antes = el.innerHTML, chica = el.classList.contains('jp-ver');
    let tapar = () => {};
    const ver = () => {
      const m = que();
      el.classList.add('viendo'); el.classList.toggle('malo', !!m.impostor);
      el.innerHTML = chica ? String(html`<b>${m.impostor ? `Eres el impostor · ${m.categoria}` : m.palabra ?? '…'}</b>`) : String(html`<span>${papel(m)}</span>`);
      tapar = () => { tapar = () => {}; el.classList.remove('viendo', 'malo'); el.innerHTML = antes; if (m.impostor || m.palabra) visto?.(); };
      addEventListener('blur', () => tapar(), { once: true }); document.addEventListener('visibilitychange', () => tapar(), { once: true });
    };
    el.addEventListener('pointerdown', (e) => { e.preventDefault(); el.setPointerCapture(e.pointerId); ver(); });
    for (const x of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(x, () => tapar());
    el.addEventListener('keydown', (e) => { if (!e.repeat && (e.key === ' ' || e.key === 'Enter')) { e.preventDefault(); ver(); } });
    el.addEventListener('keyup', () => tapar());
    el.addEventListener('contextmenu', (e) => e.preventDefault());
  }
}
export const quienVota = (l, elegido, dato, yo = null) => html`<div class="jp-votar${l.length > 6 ? ' muchos' : ''}">${l.map((u) => (u.id === yo ? html`<div class="no">A ti<br>no puedes<br>votarte</div>`
  : html`<button type="button" ${crudo(dato)}="${u.id}" aria-pressed="${String(elegido === u.id)}">${u.cara}<b>${u.nombre}</b>${elegido === u.id && html`<em>${ic('hecho', 18)}</em>`}</button>`))}</div>`;

export function pintar(P) {
  const { d, mi, l } = P, j = d.juegan, ya = P.listos.includes(P.yo) && !l.cambia;
  if (d.fase === 'papel') {
    if (P.listos.includes(P.yo)) return espera(P, { etiqueta: 'Palabras vistas', quienes: j, texto: 'Deja el móvil boca abajo. Ahora vienen las pistas.', extra: tapa(true) });
    return html`${cuerpo(html`<div class="jp-centro">${etq('Que no te vea nadie')}</div>${tapa()}<p class="jp-suave centro">${l.visto ? 'Puedes volver a mirarla las veces que quieras.' : 'Acércate el móvil antes de pulsar.'}</p>`, 'medio')}${pie(boton('Ya la tengo', { ac: 'lista', no: P.ocupado || !l.visto }))}`;
  }
  if (d.fase === 'pistas') {
    const n = j.length, k = d.turno % n, vuelta = Math.floor(d.turno / n) + 1, toca = j[k];
    return html`${cuerpo(html`<h2 class="jp-t1 menor">Ronda de pistas</h2><p class="jp-suave">Una palabra cada persona, en este orden.${d.vueltas > 1 ? ` Vuelta ${vuelta} de ${d.vueltas}.` : ''}</p>
      <div class="jp-orden">${j.map((u, i) => (i === k ? html`<div class="toca"><em>${i + 1}</em>${caraDe(u, 40)}<span><b>${u === P.yo ? 'Te toca' : html`Le toca a ${nombreDe(u)}`}</b><small>${u === P.yo ? 'Di una palabra en voz alta' : 'Escucha bien'}</small></span>${ic('voz', 26)}</div>`
        : html`<div class="${i < k ? 'dicha' : ''}"><em>${i + 1}</em>${caraDe(u, 32)}<b>${nombre(u)}</b><small>${i < k ? 'Dicha' : 'Después'}</small></div>`))}</div>${tapa(true)}
      ${P.jefe && toca !== P.yo && html`<div class="jp-dos centro"><button type="button" class="jp-enlace" data-ac="dicha" data-d="${JSON.stringify({ turno: d.turno })}">${nombreDe(toca)} ya la ha dicho</button></div>`}${P.sinBotones([toca])}`)}
      ${toca === P.yo && pie(boton('Ya la he dicho', { ac: 'dicha', d: { turno: d.turno }, no: P.ocupado, ico: 'hecho' }))}`;
  }
  if (d.fase === 'votando') {
    if (ya) return espera(P, { etiqueta: 'Votos', quienes: j, texto: 'El voto es secreto hasta la revelación.', cambiar: 'Cambiar mi respuesta' });
    l.u ??= mi.voto ?? null;
    return html`${cuerpo(html`<h2 class="jp-t1">¿Quién es?</h2><p class="jp-suave">Hablad lo que haga falta y votad a la vez.</p>${quienVota(j.map((u) => ({ id: u, nombre: nombre(u), cara: caraDe(u, 64) })), l.u, 'data-u', P.yo)}`)}${pie(boton(l.u ? `Votar a ${nombreDe(l.u)}` : 'Elige a alguien', { ac: 'voto', d: l.u && { u: l.u }, no: P.ocupado || !l.u }))}`;
  }
  const quien = html`<div class="jp-revela">${etq('El impostor era')}<i>${caraDe(d.impostor, 132)}<em>${ic('impostor', 30)}</em></i><h2 data-ajusta="26">${nombre(d.impostor)}</h2>${!d.anulada && html`<b class="${d.pillado ? '' : 'escapa'}">${d.pillado ? 'Pillado' : 'Se escapa'}</b>`}</div>`;
  if (d.fase === 'adivina') {
    if (d.impostor === P.yo) return cuerpo(html`${quien}<div class="jp-centro"><h2 class="jp-t2">Última oportunidad</h2><p>Di en voz alta qué palabra crees que era. El resto marca si aciertas.</p></div>`);
    return html`${cuerpo(html`${quien}<div class="jp-tarjeta"><div class="jp-dos">${etq('La palabra')}</div><h3>${mi.palabra ?? '…'}</h3><p class="jp-suave">Que no la vea ${nombreDe(d.impostor)}. Tiene un intento en voz alta.</p></div>`)}${pie(boton('Ha acertado: +1', { ac: 'adivina', d: { si: true }, no: P.ocupado }), boton('No ha acertado', { ac: 'adivina', d: { si: false }, no: P.ocupado, suave: true }))}`;
  }
  if (d.fase === 'resultado') {
    const votos = Object.entries(d.votos ?? {}), sumas = Object.entries(d.sumas).filter(([, n]) => n > 0);
    return html`${cuerpo(html`${quien}${d.anulada && html`<p class="jp-suave centro">Ronda anulada: faltaba gente para seguir. No suma nadie.</p>`}
      <div class="jp-tarjeta"><div class="jp-dos arriba"><div>${etq('La palabra era')}<h3>${d.palabra}</h3></div>${d.parecida && html`<div class="der">${etq('La parecida')}<h3 class="suave">${d.parecida}</h3></div>`}</div>${d.acierta && html`<p class="jp-suave">Ha acertado la palabra: +1</p>`}</div>
      ${votos.length > 0 && html`<div class="jp-tarjeta">${etq('Votos y puntos')}<div class="jp-filas lisas">${j.map((u) => html`<div>${caraDe(u, 32)}<span><b>${nombre(u)}</b><small>${d.votos[u] ? `Votó a ${d.votos[u] === P.yo ? 'ti' : nombreDe(d.votos[u])}` : ''}</small></span>${mas(sumas.find(([x]) => x === u)?.[1] ?? 0)}</div>`)}</div></div>`}`)}${sigue(P, P.s.ronda < d.rondas ? 'Siguiente ronda' : 'Ver el final')}`;
  }
  const [mejor, n] = Object.entries(d.marcas ?? {}).sort((a, b) => b[1] - a[1])[0] ?? [];
  return final(P, 'La mejor coartada', mejor && html`<div class="jp-mejor">${caraDe(mejor, 48)}<p><b>${nombre(mejor)}</b> ${mejor === P.yo ? 'te escapaste' : 'se escapó'} ${n === 1 ? 'una vez' : `${n} veces`} siendo el impostor</p></div>`);
}
export function pulsar(e, P) {
  const u = e.target.closest('[data-u]');
  if (u) { P.l.u = u.dataset.u; P.pintar(); return true; }
  return false;
}
export const alPintar = (raiz, P) => alMantener(raiz, () => P.mi, () => { if (!P.l.visto) { P.l.visto = true; P.pintar(); } });
