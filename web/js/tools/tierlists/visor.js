// Visor a pantalla completa de los elementos de una tier list. En mi version, los botones de las tiers votan y pasan al
// siguiente sin colocar; en las demas (o si ya esta cerrada) solo se mira. Deslizar a los lados pasa de uno a otro,
// hacia abajo cierra, y con dos dedos (o dos toques, o la rueda) se acerca la foto.
import { html, crear, crudo } from '../../core/html.js';
import { abrirCapa, vibrar } from '../../core/ui.js';
import { hueco } from '../../core/lista.js';
import { avatar, nombreDe, miniatura, anchoPara, PALETA_PERSONAS } from '../../core/gente.js';
import { miId } from '../../core/nube.js';
import * as datos from './datos.js';
import { fichita, icono, letra, enBoton, conTexto, color, votosTexto, tierDeTecla } from './piezas.js';

const ACERCA = 2.5, TOPE = 5;
const quieto = matchMedia('(prefers-reduced-motion: reduce)');
const lim = (v, a, b) => Math.min(b, Math.max(a, v));

// orden: los elementos tal como se ven en la pantalla; no cambia al votar. quien: de quien es la version, en "De otros".
// alPasar(elemento): el que se esta viendo. alQuitar(elemento): quitar de la lista uno que anadi yo.
export function abrirVisor(id, { orden, elemento, modo, quien, alPasar, alQuitar, alCerrar }) {
  let actual = elemento, moviendo = null, z = { k: 1, x: 0, y: 0 };
  const el = crear(html`<div class="tl-visor" role="dialog" aria-modal="true" aria-label="Elemento" tabindex="-1">
    <header><button type="button" class="tl-v-redondo" data-cerrar aria-label="Cerrar">${icono('equis', 18)}</button><div data-v="cuenta"></div></header>
    <div class="tl-v-escena"><div class="tl-v-tira"></div>
      <button type="button" class="tl-v-redondo tl-v-paso" data-paso="-1" aria-label="Anterior">${crudo('<svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M15.5 3.5 7 12l8.5 8.5 2.1-2.1L11.2 12l6.4-6.4z"/></svg>')}</button>
      <button type="button" class="tl-v-redondo tl-v-paso" data-paso="1" aria-label="Siguiente">${icono('enviar', 24)}</button></div>
    <footer data-v="pie"></footer></div>`);
  const $ = (q) => el.querySelector(q), $escena = $('.tl-v-escena'), $tira = $('.tl-v-tira');
  const cuenta = hueco($('[data-v="cuenta"]')), pie = hueco($('[data-v="pie"]')), hojas = new Map(); // elemento -> su foto
  const capa = abrirCapa(el, () => { moviendo?.cancel(); bajas.forEach((f) => f()); removeEventListener('keydown', tecla, true); alCerrar?.(); });

  const uno = (d, e) => d.elementos.find((x) => x.id === e);
  const votando = (d) => modo === 'mia' && !datos.cerrada(d);
  const vecino = (p) => orden[orden.indexOf(actual) + p] ?? null;

  // Fotos: la que se ve y las de los lados, ya cargadas para que al deslizar no haya huecos.
  function hojaDe(e) {
    const n = datos.nombreEl(e), u = datos.fotoEl(e), clave = `${n}|${u}`;
    let h = hojas.get(e.id);
    if (h?.clave === clave) return h.nodo;
    h?.nodo.remove();
    const tinte = PALETA_PERSONAS[[...(e.usuario ?? n)].reduce((s, c) => (s * 31 + c.codePointAt(0)) >>> 0, 7) % PALETA_PERSONAS.length];
    const nodo = crear(html`<figure>${u ? html`<img class="previa" src="${miniatura(u, anchoPara(54))}" alt="" draggable="false"><img class="buena" src="${miniatura(u, 1600)}" alt="${n || 'Elemento sin nombre'}" draggable="false" decoding="async">`
      : html`<i style="${crudo(`--p:${tinte}`)}">${([...n.trim()][0] ?? '?').toLocaleUpperCase('es')}</i>`}</figure>`);
    const buena = nodo.querySelector('.buena');
    if (buena) { const ya = () => nodo.classList.add('lista'); if (buena.complete && buena.naturalWidth) ya(); else buena.addEventListener('load', ya, { once: true }); }
    hojas.set(e.id, { nodo, clave });
    return nodo;
  }
  function poner(d, sitios) { // [[elemento, posicion]]
    const quedan = new Set(sitios.map(([e]) => e));
    for (const [e, h] of hojas) if (!quedan.has(e)) { h.nodo.remove(); hojas.delete(e); }
    for (const [e, k] of sitios) {
      const x = uno(d, e);
      if (!x) continue;
      const n = hojaDe(x);
      n.style.left = `${k * 100}%`;
      n.setAttribute('aria-hidden', String(k !== 0));
      if (n.parentElement !== $tira) $tira.append(n);
    }
  }
  const alLado = (d) => poner(d, [-1, 1].map((p) => [vecino(p), p]).filter(([e]) => e).concat([[actual, 0]]));

  function dibujar() {
    const d = datos.detalle(id);
    if (!d) return capa.cerrar();
    // Si mientras tanto quitan o anaden elementos, se sigue por donde se iba.
    const i = orden.indexOf(actual), hay = new Set(d.elementos.map((e) => e.id));
    if (!hay.has(actual)) actual = orden.slice(i).find((e) => hay.has(e)) ?? orden.slice(0, i).reverse().find((e) => hay.has(e)) ?? d.elementos[0]?.id;
    if (!actual) return capa.cerrar();
    orden = orden.filter((e) => hay.has(e));
    for (const e of d.elementos) if (!orden.includes(e.id)) orden.push(e.id);
    if (!moviendo) { alLado(d); mover(0, 0); }

    const e = uno(d, actual), v = modo === 'otros' ? datos.version(d, quien) : datos.mia(d), en = (x) => d.niveles.find((n) => v[n.id]?.includes(x));
    const ya = datos.colocados(v), k = orden.indexOf(actual), delGrupo = new Map(d.grupo?.map((g) => [g.elemento, g]) ?? []);
    const nivel = (x) => (modo === 'grupo' ? d.niveles.find((n) => n.id === delGrupo.get(x)?.nivel) : en(x));
    cuenta(html`<p><b role="status">${modo === 'mia' ? `${ya.size} de ${orden.length} colocados` : modo === 'grupo' ? 'Tier del grupo' : `La de ${nombreDe(quien)}`}</b><span>${k + 1} / ${orden.length}</span></p>
      <div class="tl-v-puntos" aria-hidden="true">${orden.map((x) => { const n = nivel(x); return html`<i class="${x === actual ? 'aqui' : ''}${n ? ' con' : ''}" ${n && html`style="${color(n.color)}"`}></i>`; })}</div>`);
    const foco = el.contains(document.activeElement) ? document.activeElement.dataset.a : undefined;
    const cambia = pie(html`${datos.nombreEl(e) ? html`<h2>${datos.nombreEl(e)}</h2>` : modo !== 'mia' && fichita(e, 48)}${votando(d) ? botones(d, e, en(actual)) : lectura(d, e, nivel(actual), delGrupo.get(actual))}`);
    if (cambia && foco !== undefined) (el.querySelector(`[data-a="${foco}"]`) ?? el).focus({ preventScroll: true });
    for (const b of el.querySelectorAll('[data-paso]')) b.disabled = !vecino(+b.dataset.paso);
  }
  const botones = (d, e, en) => html`<div class="tl-v-tiers${d.niveles.some((n) => n.descripcion) ? ' con' : ''}${d.niveles.length > 6 ? ' muchas' : ''}" role="group" aria-label="Mandar a una tier">${d.niveles.map((n) => html`<button type="button" data-a="${n.id}" class="${n.nombre.length > 3 ? 'larga' : ''}" aria-pressed="${String(n === en)}" title="${n.descripcion ?? ''}" aria-label="Mandar a ${conTexto(n)}" style="${color(n.color)}">${enBoton(n)}</button>`)}</div>
    <div class="tl-v-mas"><button type="button" data-a="" aria-pressed="${String(!en)}">Sin colocar</button>${datos.puedeQuitar(d, e) && html`<button type="button" data-quitar>Quitar de la lista</button>`}</div>
    <p class="tl-v-teclas"><kbd>1</kbd>–<kbd>${Math.min(9, d.niveles.length)}</kbd> o su letra para votar · <kbd>←</kbd> <kbd>→</kbd> para pasar · <kbd>Esc</kbd> para cerrar</p>`;
  function lectura(d, e, nivel, g) {
    const votos = d.ve_resto ? d.votos.filter((v) => v.e === e.id && datos.enviada(d, v.u)) : [], puesto = new Map(d.niveles.map((n, i) => [n.id, i]));
    votos.sort((a, b) => puesto.get(a.n) - puesto.get(b.n));
    const media = d.ve_resto && (g ? `Media ${datos.decimal(g.media)} · ${votosTexto(g.votos)}` : 'Nadie lo ha colocado todavía');
    return html`<div class="tl-v-dato">${nivel ? html`<span style="${color(nivel.color)}">${letra(nivel)}</span>` : html`<span class="sin">Sin colocar</span>`}<div>${modo !== 'grupo' && html`<b>${modo === 'mia' ? 'En tu versión' : `Para ${nombreDe(quien)}`}</b>`}${nivel?.descripcion && html`<strong>${nivel.descripcion}</strong>`}${media && html`<small>${modo !== 'grupo' && 'Del grupo: '}${media}</small>`}</div>${g?.polemico && html`<em>Polémico</em>`}</div>
      ${votos.length > 0 && html`<ul class="tl-v-votos">${votos.map((v) => html`<li class="${modo === 'otros' && v.u === quien ? 'suyo' : ''}" style="${color(d.niveles[puesto.get(v.n)].color)}">${avatar(v.u, 26)}<span>${v.u === miId() ? 'Tú' : nombreDe(v.u)}</span><b>${d.niveles[puesto.get(v.n)].nombre}</b></li>`)}</ul>`}`;
  }

  // Pasar de uno a otro ----------------------------------------------------
  const mover = (x, y) => { $tira.style.transform = x || y ? `translate(${x}px, ${y}px)` : ''; el.style.setProperty('--ve', y > 0 ? 1 - Math.min(0.7, y / 500) : 1); };
  const acercar = () => { const h = hojas.get(actual)?.nodo; if (h) h.style.transform = z.k > 1 ? `translate(${z.x}px, ${z.y}px) scale(${z.k})` : ''; el.classList.toggle('cerca', z.k > 1); };
  const alejar = () => { z = { k: 1, x: 0, y: 0 }; acercar(); };
  function animar(x, y, fin) {
    const de = getComputedStyle($tira).transform, a = `translate(${x}px, ${y}px)`;
    moviendo = $tira.animate([{ transform: de === 'none' ? 'translate(0, 0)' : de }, { transform: a }], { duration: quieto.matches ? 0 : 210, easing: 'cubic-bezier(.2,.8,.2,1)' });
    moviendo.finished.then(() => { moviendo = null; fin(); dibujar(); }, () => {});
  }
  // hacia: 1 entra por la derecha, -1 por la izquierda.
  function ir(destino, hacia) {
    const d = datos.detalle(id);
    if (moviendo || !d || !destino || destino === actual) return;
    alejar();
    poner(d, [[actual, 0], [destino, hacia]]);
    animar(-hacia * $escena.clientWidth, 0, () => { actual = destino; mover(0, 0); alPasar?.(actual); });
  }
  const pasar = (p) => ir(vecino(p), p);
  function votar(nivel) {
    const d = datos.detalle(id);
    if (moviendo || !d || !votando(d)) return;
    const v = datos.mia(d), esta = nivel ? v[nivel]?.includes(actual) : !datos.colocados(v).has(actual);
    const despues = esta ? v : datos.mover(v, actual, nivel);
    if (!esta) { vibrar(10); datos.ponerMia(id, despues); } // avisa y se redibuja solo
    if (!nivel) return;
    // El siguiente sin colocar, dando la vuelta a la lista; si no queda ninguno, el que va detras.
    const i = orden.indexOf(actual), ya = datos.colocados(despues), sigue = [...orden.slice(i + 1), ...orden.slice(0, i)].find((e) => !ya.has(e)) ?? orden[i + 1];
    ir(sigue, 1);
  }

  // Gestos sobre la foto ---------------------------------------------------
  const dedos = new Map();
  let g = null, toque = null;
  const centro = () => { const r = $escena.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; };
  // Cambia el tamano dejando quieto el punto (px, py) de la pantalla.
  function zoom(k, px, py, de = z, dx = 0, dy = 0) {
    const [cx, cy] = centro(), n = lim(k, 1, TOPE), r = n / de.k;
    z = { k: n, x: (px - cx) - ((px - cx) - de.x) * r + dx, y: (py - cy) - ((py - cy) - de.y) * r + dy };
    dentro(); acercar();
  }
  // La foto ampliada no se sale mas alla de sus bordes.
  function dentro() {
    const f = hojas.get(actual)?.nodo, i = f?.querySelector('.buena, i');
    if (!i) return;
    let w = i.offsetWidth, h = i.offsetHeight;
    if (i.naturalWidth) { const s = Math.min(w / i.naturalWidth, h / i.naturalHeight); w = i.naturalWidth * s; h = i.naturalHeight * s; }
    const mx = Math.max(0, (w * z.k - $escena.clientWidth) / 2), my = Math.max(0, (h * z.k - $escena.clientHeight) / 2);
    z.x = lim(z.x, -mx, mx); z.y = lim(z.y, -my, my);
  }
  const dos = () => { const [a, b] = [...dedos.values()]; return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, d: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)) }; };
  const empezar = () => {
    if (dedos.size === 2) { if (g?.lado) mover(0, 0); g = { tipo: 'pinza', ...dos(), de: { ...z } }; toque = null; }
    else if (dedos.size === 1) { const [p] = dedos.values(); g = { tipo: z.k > 1 ? 'foto' : 'pase', x: p.x, y: p.y, de: { ...z }, lado: null, t: performance.now(), ult: [] }; } else g = null;
  };
  $escena.addEventListener('pointerdown', (e) => {
    if (e.button || moviendo || dedos.size > 1 || e.target.closest('button')) return;
    dedos.set(e.pointerId, { x: e.clientX, y: e.clientY });
    try { $escena.setPointerCapture(e.pointerId); } catch { /* ya se ha soltado */ }
    empezar();
  });
  $escena.addEventListener('pointermove', (e) => {
    const p = dedos.get(e.pointerId);
    if (!p || !g) return;
    p.x = e.clientX; p.y = e.clientY;
    if (g.tipo === 'pinza') { const a = dos(); return zoom(g.de.k * a.d / g.d, g.x, g.y, g.de, a.x - g.x, a.y - g.y); }
    const dx = p.x - g.x, dy = p.y - g.y;
    if (Math.hypot(dx, dy) > 8) g.movido = true;
    if (g.tipo === 'foto') { z = { k: z.k, x: g.de.x + dx, y: g.de.y + dy }; dentro(); return acercar(); }
    if (!g.lado) { if (!g.movido) return; g.lado = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y'; }
    g.ult.push([e.timeStamp, g.lado === 'x' ? p.x : p.y]);
    while (g.ult.length > 2 && e.timeStamp - g.ult[0][0] > 100) g.ult.shift();
    if (g.lado === 'x') mover(vecino(dx < 0 ? 1 : -1) ? dx : dx * 0.25, 0); else mover(0, Math.max(0, dy));
  });
  const soltar = (e) => {
    const p = dedos.get(e.pointerId);
    if (!p) return;
    dedos.delete(e.pointerId);
    const h = g, bien = e.type === 'pointerup';
    if (h.tipo === 'pinza') { if (z.k < 1.08) alejar(); return empezar(); } // el dedo que queda sigue moviendo la foto
    g = null;
    const dx = p.x - h.x, dy = p.y - h.y;
    if (!h.movido) {
      if (!bien) return;
      // Dos toques seguidos en el mismo sitio: acercar ahi, o volver.
      if (toque && performance.now() - toque.t < 320 && Math.hypot(p.x - toque.x, p.y - toque.y) < 40) { toque = null; if (z.k > 1) alejar(); else zoom(ACERCA, p.x, p.y); } else toque = { t: performance.now(), x: p.x, y: p.y };
      return;
    }
    if (h.tipo === 'foto') return;
    const [t0, v0] = h.ult[0] ?? [0, 0], v = h.ult.length > 1 ? ((h.lado === 'x' ? p.x : p.y) - v0) / Math.max(1, e.timeStamp - t0) : 0; // px por ms
    if (h.lado === 'y') { if (bien && (dy > 120 || (dy > 40 && v > 0.6))) return capa.cerrar(); return animar(0, 0, () => mover(0, 0)); }
    const paso = dx < 0 ? 1 : -1, si = bien && vecino(paso) && (Math.abs(dx) > $escena.clientWidth * 0.28 || (Math.abs(dx) > 30 && Math.abs(v) > 0.45 && Math.sign(v) === Math.sign(dx)));
    if (si) pasar(paso); else animar(0, 0, () => mover(0, 0));
  };
  $escena.addEventListener('pointerup', soltar);
  $escena.addEventListener('pointercancel', soltar);
  el.addEventListener('wheel', (e) => { if (e.target.closest('footer')) return; e.preventDefault(); if (!moviendo) { zoom(z.k * Math.exp(-e.deltaY * 0.0022), e.clientX, e.clientY); if (z.k < 1.02) alejar(); } }, { passive: false });

  el.addEventListener('click', (e) => {
    const t = (q) => e.target.closest(q);
    if (t('[data-cerrar]')) return capa.cerrar();
    if (t('[data-paso]')) return pasar(+t('[data-paso]').dataset.paso);
    if (t('[data-a]')) return votar(t('[data-a]').dataset.a);
    if (t('[data-quitar]')) alQuitar?.(actual);
  });
  const tecla = (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || document.querySelector('.velo')) return;
    const p = { ArrowLeft: -1, ArrowRight: 1 }[e.key], d = datos.detalle(id);
    if (p) { e.preventDefault(); return pasar(p); }
    if (!d || !votando(d) || e.repeat) return;
    if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); return votar(''); }
    const n = tierDeTecla(d.niveles, e.key);
    if (n) { e.preventDefault(); votar(n.id); }
  };
  addEventListener('keydown', tecla, true);
  const bajas = [datos.alCambiar(dibujar)];
  dibujar();
  el.focus({ preventScroll: true });
  return capa;
}
