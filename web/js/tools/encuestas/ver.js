// Una encuesta: votar y ver como va es la misma pantalla. Tocar una opcion pega mi cara, tocar otra la mueve y tocar la misma la quita.
import { html, pintar, crear } from '../../core/html.js';
import { hueco } from '../../core/lista.js';
import { abrirCapa, aviso, confirmar, vibrar } from '../../core/ui.js';
import { mensaje, miId } from '../../core/nube.js';
import * as gente from '../../core/gente.js';
import { miniatura, anchoPara, nombreDe } from '../../core/gente.js';
import * as novedades from '../../core/novedades.js';
import { cada } from '../../core/vida.js';
import { atras } from '../../core/rutas.js';
import * as datos from './datos.js';
import { icono, redondo, cabecera, ficha, cara, dentro, monton, claves, cierre, cabeza, ganadora, texto, juntar, votos, hoja, COLORES } from './piezas.js';
import { girar } from './ruleta.js';
import { esperar } from '../../core/espera.js';

const quieto = matchMedia('(prefers-reduced-motion: reduce)');
const MUCHAS = 6;
export const ANONIMATO = 'No se muestra a nadie quién ha votado qué, tampoco a quien la creó ni al admin.';

export function montar(raiz, id, { ancho = false } = {}) {
  let vivo = true, directo = false, cargada = false, forma = null, vuelo = null, dicho = '', relojDicho = 0, ops = [], hecho = false;
  pintar(raiz, html`<div class="pagina en en-ver${ancho ? ' ancho' : ''}"><div data-h="cab"></div><div class="en-col"><div data-h="anon"></div><div data-h="de"></div><div data-h="titulo"></div><div data-h="fichas"></div><div data-h="oculto"></div>
    <div class="en-ops" data-ops></div><div data-h="pie"></div></div>${ancho && html`<aside data-h="lado"></aside>`}<div class="en-dicho" data-h="dicho" role="status"></div></div>`);
  const $ops = raiz.querySelector('[data-ops]'), h = Object.fromEntries([...raiz.querySelectorAll('[data-h]')].map((el) => [el.dataset.h, hueco(el)]));

  const foto = (o, css) => (o.f ? html`<img src="${miniatura(o.f, anchoPara(css))}" alt="" decoding="async">` : '');
  // Las opciones: mientras esta abierta, en su orden; al cerrarse, por votos.
  function enOrden(e) {
    if (!datos.cerrada(e) || !e.ve) return e.opciones;
    const g = ganadora(e);
    return e.opciones.map((o, i) => [o, i]).sort(([a, i], [b, j]) => (b.id === g) - (a.id === g) || (b.n ?? 0) - (a.n ?? 0) || i - j).map(([o]) => o);
  }
  function clase(e, o) {
    const fin = datos.cerrada(e) && e.ve;
    if (fin && ganadora(e) === o.id) return 'grande';
    if (e.opciones.some((x) => x.f)) return 'foto';
    if (e.opciones.length > MUCHAS || (fin && !cabeza(e)?.ids.includes(o.id))) return 'fina';
    return 'normal';
  }
  const larga = (t) => (t.length > 34 ? 'larga' : t.length > 20 ? 'media' : '');
  function bloque(e, o, c) {
    const t = texto(o), marca = html`<i class="en-ok" data-ok hidden>${icono('hecho', 16)}</i>`, n = html`<em data-n></em>`, ed = o.ed && html`<small class="en-ed">editada</small>`;
    const quien = (px) => (o.u ? cara(o.u, px) : '');
    const cuerpo = c === 'foto' ? html`<span class="en-tapa${o.f || o.u ? '' : ' sin'}">${o.f ? foto(o, 240) : o.u ? dentro(o.u, 240) : ''}<span class="en-monton" data-m></span><span class="en-tapada" data-tapada hidden>${icono('oculto', 16)}?</span></span><span class="en-rotulo"><b class="${larga(t)}">${t}</b>${ed}${marca}${n}</span>`
      : c === 'fina' ? html`${quien(34)}<b class="${larga(t)}">${t}${ed}</b><span class="en-monton" data-m></span><span class="en-tapada" data-tapada hidden>${icono('oculto', 16)}?</span>${marca}${n}`
        : c === 'grande' ? html`<span class="en-gana">${(o.f || o.u) && html`<span class="en-cara" style="--t:78px">${o.f ? html`<span class="en-foto">${foto(o, 78)}</span>` : dentro(o.u, 78)}</span>`}<span><b class="${larga(t)}">${t}</b>${ed}<strong data-de></strong></span></span><span class="en-monton" data-m></span>`
          : html`<span class="en-linea">${quien(40)}<b class="${larga(t)}">${t}${ed}</b>${marca}${n}</span><span class="en-monton" data-m></span><span class="en-vacia" data-vacia hidden><i></i>Toca para pegar ${e.anonima ? 'una pegatina' : 'tu cara'}</span><span class="en-tapada" data-tapada hidden>${icono('oculto', 16)}?</span>`;
    return html`<button type="button" class="en-op ${c}" data-op="${o.id}" style="--c:${COLORES[o.c]}"><span class="en-cinta" data-cinta hidden></span>${cuerpo}</button>`;
  }
  const poner = (el, si) => { if (el && el.hidden === si) el.hidden = !si; };
  const escribir = (el, t) => { if (el && el.textContent !== t) el.textContent = t; };

  function opciones(e, animar) {
    const orden = enOrden(e), cerr = datos.cerrada(e), nueva = JSON.stringify([ancho, cerr, orden.map((o) => [o.id, clase(e, o), texto(o), o.f, o.u && gente.persona(o.u)?.foto_url, o.c, o.ed]), e.anonima, gente.gente().length]);
    if (nueva !== forma) {
      forma = nueva; animar = false; vuelo?.();
      const fotos = orden.some((o) => clase(e, o) === 'foto');
      $ops.className = `en-ops${fotos ? ' fotos' : ''}`;
      pintar($ops, html`${orden.map((o) => bloque(e, o, clase(e, o)))}`);
      ops = [...$ops.children];
    }
    const c = cabeza(e), g = ganadora(e), yo = miId(), mias = datos.mias(e), votable = !cerr;
    orden.forEach((o, i) => {
      const el = ops[i], q = (s) => el.querySelector(s), mia = mias.includes(o.id), tipo = clase(e, o);
      const lista = e.ve ? claves(e, o) : mia ? [e.anonima ? 'b0' : yo] : [];
      const caja = tipo === 'foto' ? el.clientWidth - 24 : tipo === 'fina' ? Math.min(el.clientWidth * 0.46, 260) : el.clientWidth - 32;
      const $m = q('[data-m]');
      monton($m, lista, { ancho: Math.max(90, caja), bajo: tipo === 'fina' || tipo === 'foto', mia: mia ? (e.anonima ? lista.at(-1) : yo) : null, animar });
      el.setAttribute('aria-pressed', String(mia));
      el.classList.toggle('cerrada', !votable);
      escribir(q('[data-n]'), e.ve && (tipo !== 'normal' || lista.length || cerr) ? String(o.n ?? 0) : '');
      escribir(q('[data-de]'), `${o.n} de ${votos(e.n)}`);
      poner(q('[data-ok]'), mia && (e.varias || e.anonima || tipo === 'foto' || tipo === 'fina'));
      poner(q('[data-vacia]'), votable && e.ve && !lista.length);
      poner(q('[data-tapada]'), !e.ve && !mia);
      const cinta = !c || !c.ids.includes(o.id) ? '' : g === o.id ? (cerr ? 'Gana' : 'Va ganando') : c.ids.length > 1 ? 'Empate' : '', $c = q('[data-cinta]');
      if ($c.dataset.t !== cinta) { $c.dataset.t = cinta; $c.hidden = !cinta; pintar($c, cinta ? html`${icono('corona', 14)}${cinta}` : ''); }
      el.setAttribute('aria-label', `${texto(o)}${e.ve ? `, ${votos(o.n ?? 0)}` : ''}${mia ? ', tu voto' : ''}${cinta ? `, ${cinta.toLowerCase()}` : ''}`);
    });
  }

  function dibujar(animar = true) {
    if (!vivo) return;
    const e = datos.una(id);
    if (!e) {
      forma = null;
      h.cab(cabecera()); for (const k of ['anon', 'de', 'fichas', 'pie', 'dicho']) h[k](''); h.lado?.(''); pintar($ops, '');
      h.oculto(''); return void h.titulo(html`<p class="en-suave">${cargada ? 'Esta encuesta ya no existe o no es para ti.' : esperar()}</p>`);
    }
    const cerr = datos.cerrada(e), mias = datos.mias(e), gestiona = datos.gestiona(e), c = cabeza(e), empate = cerr && !e.desempate && c?.ids.length > 1;
    h.cab(cabecera('', gestiona && !ancho ? redondo('menu', 'puntos', 'Opciones') : ''));
    h.anon(e.anonima && (mias.length || cerr ? html`<p class="en-anonima chica">${icono('antifaz', 20)}<span><b>Anónima.</b> ${ANONIMATO}</span></p>` : html`<p class="en-anonima"><i>${icono('antifaz', 24)}</i><span><b>Anónima</b>${ANONIMATO}</span></p>`));
    h.de(cerr ? html`<p class="en-de">${ficha('candado', `Cerrada · ${cierre(e, true).replace('cerrada ', '')}`)}</p>` : html`<p class="en-de">${cara(e.creador, 26)}<span>De <b>${e.creador ? (gestiona ? 'ti' : nombreDe(e.creador)) : 'alguien que ya no está'}</b> · ${cierre(e, true)}</span></p>`);
    h.titulo(html`<h1 class="${e.pregunta.length > 90 ? 'larga' : e.pregunta.length > 45 ? 'media' : ''}">${e.pregunta}</h1>`);
    const verVotos = e.ve && !e.anonima && e.n > 0;
    h.fichas(html`<p class="en-fichas">${!ancho && ficha(e.varias ? 'varias' : 'una', e.varias ? 'Varias respuestas' : 'Una respuesta')}
      <${verVotos ? html`button type="button" data-x="votos"` : 'span'} class="en-ficha">${icono('gente', 14)}${e.n} de ${e.total}</${verVotos ? 'button' : 'span'}>${directo && !cerr && !ancho && ficha('directo', 'En directo', 'vivo')}${e.editada && ficha('editar', 'Editada')}</p>`);
    const han = !e.n ? 'Aún no ha votado nadie.' : e.n === 1 ? '1 ya ha votado.' : `${e.n} ya han votado.`;
    h.oculto(empate ? html`<p class="en-empate">Empate <b>${c.n}</b> ${Array.from({ length: c.ids.length - 1 }, () => html`a <b>${c.n}</b> `)}</p>`
      : e.ve ? '' : html`<p class="en-oculta">${icono('oculto', 24)}<span>${e.falta === 'tres' ? (cerr ? html`<b>No llegó a 3 votos</b>Con menos, se podría adivinar quién ha votado qué.` : html`<b>Se verán con 3 votos</b>${han} Así no se adivina quién ha votado qué.`)
        : e.falta === 'votar' && !mias.length ? html`<b>Se ven cuando votes</b>${e.n ? `${han} Vota y verás cómo va.` : 'Aún no ha votado nadie.'}`
          : e.falta === 'votar' ? html`<b>Ahora se ven</b>En cuanto llegue tu voto.`
            : html`<b>Se ven al cerrar</b>${han} ${e.cierra_en ? (cerr ? 'Un momento…' : `Cierra ${cierre(e, true).replace('cierra ', '')}.`) : gestiona ? 'Se verán cuando la cierres.' : `Se verán cuando ${nombreDe(e.creador)} la cierre.`}`}</span></p>`);
    opciones(e, animar && hecho); hecho = true;
    const todos = cerr && c && c.ids.length === 1 && c.n === e.n && e.n > 2, puede = !cerr && (e.anaden || gestiona) && e.opciones.length < 20;
    h.pie(html`${puede && html`<button type="button" class="en-anadir" data-x="anadir">${icono('mas', 18)}Añadir opción</button>`}
      ${!ancho && !cerr && e.faltan?.length > 0 && mias.length > 0 && html`<p class="en-faltan"><span>Faltan</span>${e.faltan.slice(0, 7).map((u) => cara(u, 30))}${e.faltan.length > 7 && html`<span>+${e.faltan.length - 7}</span>`}</p>`}
      ${todos && html`<p class="en-nota"><b>Los ${e.n}, en la misma</b></p>`}${e.desempate && html`<p class="en-nota">${icono('ruleta', 16)}Desempatada con la ruleta</p>`}
      ${empate && gestiona && html`<button type="button" class="en-boton sol" data-x="ruleta">${icono('ruleta', 20)}Desempatar con la ruleta</button>`}`);
    h.lado?.(html`<section class="en-panel">${!cerr && directo && ficha('directo', 'En directo', 'vivo')}<p class="en-grande"><b>${e.n}</b> de ${e.total}</p><p class="en-suave">${e.anonima ? 'han votado' : e.n === 1 ? 'ha pegado su cara' : 'han pegado su cara'} · ${cierre(e, true)}</p>
        ${e.faltan?.length > 0 && !cerr && html`<h2>Faltan</h2><p class="en-faltan izq">${e.faltan.map((u) => cara(u, 34))}</p>`}<h2>Ajustes</h2><p class="en-fichas">${ficha(e.varias ? 'varias' : 'una', e.varias ? 'Varias respuestas' : 'Una respuesta')}${ficha(e.anonima ? 'antifaz' : 'gente', e.anonima ? 'Anónima' : 'Con nombre')}${e.anaden && ficha('mas', 'Se añaden opciones')}</p></section>
      ${gestiona && html`<section class="en-panel"><h2>Tu encuesta</h2>${acciones(cerr, e)}</section>`}`);
    const sinRed = datos.pendiente(id) && !navigator.onLine;
    h.dicho(sinRed ? html`<p>${icono('pega', 20)}<span>Sin conexión. Tu voto está guardado y se enviará solo.</span></p>` : dicho);
  }

  const boton = (x, ic, t, sub, cls = '') => html`<button type="button" class="en-accion ${cls}" data-x="${x}"><i>${icono(ic, 20)}</i><span><b>${t}</b>${!ancho && html`<small>${sub}</small>`}</span></button>`;
  const acciones = (cerr, e) => html`${cerr ? !e.desempate && boton('reabrir', 'ruleta', 'Reabrir', 'Se puede volver a votar') : html`${boton('editar', 'editar', 'Editar', 'Pregunta, opciones y ajustes')}${boton('cerrar', 'parar', 'Cerrar ya', 'Nadie más podrá votar')}`}${boton('borrar', 'borrar', 'Borrar', 'Se borra para todos', 'mal')}`;

  // Pegar la cara -----------------------------------------------------------------------------------------------------------
  const centro = (r) => [r.left + r.width / 2, r.top + r.height / 2];
  function decir(e, mio) {
    const t = (o) => texto(e.opciones.find((x) => x.id === o)), que = !mio.length ? '' : e.anonima ? html`<p>${icono('antifaz', 20)}<span>Votado. Solo tú sabes que es <b>${juntar(mio.map(t))}</b>.</span></p>`
      : html`<p>${cara(miId(), 30)}<span>${mio.length > 1 ? html`Tu cara está en <b>${mio.length} opciones</b>. Toca una para quitarla.` : e.varias ? html`Tu cara está en <b>${t(mio[0])}</b>. Puedes elegir más.` : html`Tu cara ya está en <b>${t(mio[0])}</b>. Toca otra para cambiarla.`}</span></p>`;
    dicho = que; clearTimeout(relojDicho);
    relojDicho = setTimeout(() => { dicho = ''; if (vivo) dibujar(); }, 3500);
  }
  function tocar(o, ev) {
    const e = datos.una(id);
    if (!e || datos.cerrada(e)) return;
    vuelo?.();
    const antes = datos.mias(e), quita = antes.includes(o), mio = quita ? antes.filter((x) => x !== o) : e.varias ? [...antes, o] : [o];
    const vieja = !e.varias && !quita && antes[0] && ops.find((x) => x.dataset.op === antes[0])?.querySelector('.en-pega.mia');
    const el = ops.find((x) => x.dataset.op === o), r = el.getBoundingClientRect(), desde = vieja ? centro(vieja.getBoundingClientRect()) : ev.clientX || ev.clientY ? [ev.clientX, ev.clientY] : centro(r);
    if (vieja && !quieto.matches) {
      const hoyo = crear(html`<i class="en-hoyo" data-fuera="1"></i>`), escala = vieja.getBoundingClientRect().width / 60;
      hoyo.style.transform = vieja.style.transform; vieja.parentElement.append(hoyo);
      hoyo.animate([{ opacity: 0.7 }, { opacity: 0 }], { duration: 700, easing: 'ease-in' }).finished.catch(() => {}).then(() => hoyo.remove());
      void escala;
    }
    vibrar(12);
    decir(e, mio);
    datos.votar(id, mio);
    if (!quita) pegar(el, desde, !!vieja);
  }
  function pegar(el, [x0, y0], mueve) {
    const mia = el.querySelector('.en-pega.mia');
    if (!mia) return;
    if (quieto.matches) { mia.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 160 }); return; }
    const tr = mia.style.transform, giro = +(tr.match(/rotate\(([-\d.]+)/)?.[1] ?? 0), escala = +(tr.match(/scale\(([\d.]+)/)?.[1] ?? 1), [x1, y1] = centro(mia.getBoundingClientRect());
    const c = crear(html`<div class="en-vuela" aria-hidden="true"></div>`), copia = mia.cloneNode(true);
    copia.style.transform = ''; c.append(copia); document.body.append(c);
    mia.style.opacity = '0';
    const en = (x, y, g, s) => `translate3d(${(x - 27).toFixed(1)}px, ${(y - 27).toFixed(1)}px, 0) rotate(${g}deg) scale(${s})`;
    const a = mueve ? c.animate([{ transform: en(x0, y0, giro, escala), easing: 'ease-out' }, { transform: en((x0 + x1) / 2, Math.min(y0, y1) - 46, giro - 14, 1.5), offset: 0.5, easing: 'ease-in' }, { transform: en(x1, y1, giro, escala) }], { duration: 340, fill: 'forwards' })
      : c.animate([{ transform: en(x0, y0, -16, 1.1), opacity: 0.2, easing: 'ease-out' }, { transform: en(x0, y0 - 6, -16, 1.6), opacity: 1, offset: 0.3, easing: 'cubic-bezier(.3,1.4,.5,1)' }, { transform: en(x1, y1, giro, escala), opacity: 1 }], { duration: 320, fill: 'forwards' });
    let listo = false;
    const fin = (bien) => {
      if (listo) return;
      listo = true; vuelo = null; c.remove(); mia.style.opacity = '';
      if (!bien || !mia.isConnected) return;
      const t = mia.style.transform;
      mia.animate([{ transform: `${t} scale(1.12, .84)` }, { transform: `${t} scale(.97, 1.05)`, offset: 0.55 }, { transform: t }], { duration: 170, easing: 'ease-out' });
      const [x, y] = centro(mia.getBoundingClientRect()), rayos = crear(html`<div class="en-rayos" aria-hidden="true" style="left:${x}px;top:${y}px">${[0, 1, 2, 3, 4, 5].map((i) => html`<i style="--g:${i * 60 + 15}deg"></i>`)}</div>`);
      document.body.append(rayos); setTimeout(() => rayos.remove(), 320);
      const n = datos.una(id)?.ve && el.querySelector('[data-n]');
      if (n) { const mas = crear(html`<span class="en-masuno" aria-hidden="true">+1</span>`); el.append(mas); setTimeout(() => mas.remove(), 700); }
    };
    vuelo = () => { a.cancel(); fin(false); };
    a.onfinish = () => fin(true);
    setTimeout(() => fin(true), 900); // por si el movil ha parado las animaciones
  }

  // Hojas -------------------------------------------------------------------------------------------------------------------
  function menu(e) {
    const cerr = datos.cerrada(e), el = hoja('Tu encuesta', html`<h2>Tu encuesta${cerr && ' cerrada'}</h2><p>Solo lo ves tú, porque la creaste.</p>${acciones(cerr, e)}`), capa = abrirCapa(el);
    el.addEventListener('click', (x) => { const b = x.target.closest('[data-x]'); if (x.target === el || b) capa.cerrar(); if (b) hacer(b.dataset.x); });
  }
  function verVotos(e) {
    const el = hoja('Votos', html`<h2>Quién ha votado</h2>${enOrden(e).filter((o) => o.q?.length).map((o) => html`<div class="en-quienes"><b><i style="--c:${COLORES[o.c]}"></i>${texto(o)}<em>${o.n}</em></b>${o.q.map((u) => html`<span>${cara(u, 32)}${u === miId() ? 'Tú' : nombreDe(u)}</span>`)}</div>`)}
      ${e.faltan?.length > 0 && html`<div class="en-quienes"><b>${datos.cerrada(e) ? 'No votaron' : 'Faltan'}<em>${e.faltan.length}</em></b>${e.faltan.map((u) => html`<span>${cara(u, 32)}${u === miId() ? 'Tú' : nombreDe(u)}</span>`)}</div>`}<button type="button" class="en-boton" data-cerrar>Cerrar</button>`), capa = abrirCapa(el);
    el.addEventListener('click', (x) => { if (x.target === el || x.target.closest('[data-cerrar]')) capa.cerrar(); });
  }
  function anadir(e) {
    const usados = new Set(e.opciones.map((o) => o.c)), libres = [...COLORES.keys()].sort((a, b) => usados.has(a) - usados.has(b) || a - b).slice(0, 5);
    let c = libres[0], ocupado = false;
    const el = hoja('Añadir una opción', html`<form><h2>Añadir una opción</h2><p>${datos.gestiona(e) && !e.anaden ? 'Solo tú puedes añadir opciones en esta.' : datos.gestiona(e) ? 'Dejas que cualquiera añada opciones.' : `${nombreDe(e.creador)} deja que cualquiera añada opciones.`}${e.anonima && ' Al ser anónima, no se dice quién la ha añadido.'}</p>
      <label class="en-op normal nueva" style="--c:${COLORES[c]}"><input name="t" maxlength="80" autocomplete="off" enterkeyhint="done" aria-label="Opción" placeholder="Escribe la opción"><span class="en-vacia"><i></i>Aquí irá ${e.anonima ? 'tu pegatina' : 'tu cara'}</span></label>
      <div class="en-colores" role="radiogroup" aria-label="Color">${libres.map((x) => html`<button type="button" role="radio" data-c="${x}" aria-checked="${String(x === c)}" aria-label="Color ${x + 1}" style="--c:${COLORES[x]}"></button>`)}<span>Color</span></div>
      <p class="error" role="alert" hidden></p><button class="en-boton tinta">${icono('pega', 20)}Añadir y pegar ${e.anonima ? 'mi pegatina' : 'mi cara'}</button></form>`), capa = abrirCapa(el), form = el.querySelector('form'), mal = el.querySelector('.error');
    el.addEventListener('click', (x) => {
      if (x.target === el) return capa.cerrar();
      const b = x.target.closest('[data-c]');
      if (b) { c = +b.dataset.c; el.querySelector('.en-op').style.setProperty('--c', COLORES[c]); el.querySelectorAll('[data-c]').forEach((y) => y.setAttribute('aria-checked', String(y === b))); }
    });
    form.addEventListener('submit', async (x) => {
      x.preventDefault();
      const t = form.t.value.trim();
      if (ocupado) return;
      if (!t) { mal.textContent = 'Está vacía: escribe la opción.'; mal.hidden = false; return form.t.focus(); }
      ocupado = true; form.lastElementChild.disabled = true; mal.hidden = true;
      try { await datos.anadir(id, { t, c }); capa.cerrar(); vibrar(12); } catch (q) { mal.textContent = mensaje(q); mal.hidden = false; } finally { ocupado = false; form.lastElementChild.disabled = false; }
    });
    form.t.focus();
  }
  async function hacer(x) {
    const e = datos.una(id);
    if (!e) return;
    try {
      if (x === 'menu') menu(e);
      else if (x === 'votos') verVotos(e);
      else if (x === 'anadir') anadir(e);
      else if (x === 'editar') location.hash = `#/encuestas/${id}/editar`;
      else if (x === 'cerrar') { if (await confirmar('¿Cerrar la encuesta?', e.ve ? 'Nadie más podrá votar.' : 'Nadie más podrá votar y todos verán los resultados.', 'Cerrar ya', { peligro: false })) { await datos.cerrar(id); vibrar(20); } }
      else if (x === 'reabrir') { if (await confirmar('¿Reabrir la encuesta?', 'Se podrá volver a votar. Los resultados se seguirán viendo, porque ya se han visto.', 'Reabrir', { peligro: false })) await datos.reabrir(id); }
      else if (x === 'borrar') { if (await confirmar('¿Borrar la encuesta?', 'Se borra para todos, con sus votos. No se puede deshacer.', 'Borrar')) { await datos.borrar(id); aviso('Encuesta borrada.'); atras('#/encuestas', '#/encuestas'); } }
      else if (x === 'ruleta') {
        const ids = cabeza(e).ids;
        if (!(await confirmar('¿Desempatar con la ruleta?', 'Solo se puede una vez. Lo que salga se queda guardado y lo ven todos.', 'Girar la ruleta', { peligro: false }))) return;
        await girar(ids.map((o) => { const y = e.opciones.find((z) => z.id === o); return { id: o, t: texto(y), c: COLORES[y.c] }; }), async () => { await datos.desempatar(id); return datos.una(id).desempate.gana; });
      }
    } catch (q) { aviso(mensaje(q)); }
  }
  const pulsar = (ev) => {
    if (ev.target.closest('[data-volver]')) return atras('#/encuestas', '#/encuestas');
    const o = ev.target.closest('[data-op]');
    if (o) { const e = datos.una(id); return e && datos.cerrada(e) && e.ve && !e.anonima && e.n ? verVotos(e) : tocar(o.dataset.op, ev); }
    const x = ev.target.closest('[data-x]')?.dataset.x;
    if (x) hacer(x);
  };
  raiz.addEventListener('click', pulsar);
  const medir = () => dibujar(false), red = () => dibujar();
  addEventListener('resize', medir); addEventListener('offline', red); addEventListener('online', red);
  novedades.abrir(id);
  dibujar();
  const bajas = [datos.alCambiar(dibujar), gente.alCambiar(() => dibujar(false)), cada(20e3, dibujar)];
  let seguir = null;
  datos.cargarCache().then(() => { if (!vivo) return; dibujar(); seguir = datos.seguir(id, (si) => { directo = si; dibujar(); }); return datos.traer(id); }).then(() => { cargada = true; dibujar(); }, (q) => { cargada = true; if (!datos.una(id)) aviso(mensaje(q)); dibujar(); });
  return () => { vivo = false; vuelo?.(); clearTimeout(relojDicho); seguir?.(); bajas.forEach((f) => f()); raiz.removeEventListener('click', pulsar); removeEventListener('resize', medir); removeEventListener('offline', red); removeEventListener('online', red); };
}
