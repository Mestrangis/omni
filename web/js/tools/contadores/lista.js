// Lista de franjas y sus gestos: tocar el numero, deslizar y mantener pulsado.
import { html, pintar, crear } from '../../core/html.js';
import { icono } from '../../core/iconos.js';
import { vibrar, aviso } from '../../core/ui.js';
import { mensaje } from '../../core/nube.js';
import * as gente from '../../core/gente.js';
import * as datos from './datos.js';
import { fuente } from './estilo.js';
import { franja, ponerNumero } from './franja.js';
import { abrirNota } from './anotar.js';
import { cada } from '../../core/vida.js';

const FILTROS = [['todos', 'Todos'], ['mio', 'Míos'], ['compartido', 'Compartidos'], ['grupo', 'Del grupo']];
const MANTENER = 450, BARRA = 5000;
const quieto = matchMedia('(prefers-reduced-motion: reduce)');
let filtro = 'todos';

export function montar(raiz, archivados) {
  const el = crear(html`<div class="cnt"><header class="cnt-cab"></header><div class="cnt-lista"></div></div>`);
  raiz.append(el);
  const $cab = el.querySelector('.cnt-cab'), $lista = el.querySelector('.cnt-lista');
  const hechas = new Map(); // id -> { sec, molde }
  const enVista = new Set();
  const vistas = new IntersectionObserver((l) => {
    for (const e of l) {
      if (e.isIntersecting) { enVista.add(e.target); const id = e.target.dataset.id, c = id && datos.uno(id); if (c && (c.tipo === 'tiempo' || c.tipo === 'cuenta')) ponerNumero(e.target, c); }
      else enVista.delete(e.target);
    }
  });
  let barra = null, tBarra, gesto = null, accion = null, fallo = false;

  function dibujar() {
    const lista = datos.todos()?.filter((c) => c.archivado === archivados) ?? null;
    const guardados = datos.todos()?.filter((c) => c.archivado).length ?? 0;
    const cuantos = (f) => lista?.filter((c) => f === 'todos' || datos.origen(c) === f).length ?? 0;
    pintar($cab, html`<div><a class="cnt-b44" data-atras href="${archivados ? '#/contadores' : '#/'}" aria-label="Volver">${icono('atras', 22)}</a>
      <h1 class="cnt-ancho">${archivados ? 'Archivados' : 'Contadores'}</h1>
      ${!archivados && html`<a class="cnt-b44 cnt-nuevo" href="#/contadores/nuevo" aria-label="Nuevo marcador">${icono('mas', 20)}</a>`}</div>
      <nav class="cnt-tabs" aria-label="Filtro">${FILTROS.map(([id, n]) => html`<button data-filtro="${id}" aria-pressed="${String(filtro === id)}">${n}<span>${cuantos(id)}</span></button>`)}</nav>`);

    const ver = lista?.filter((c) => filtro === 'todos' || datos.origen(c) === filtro) ?? [];
    let antes = null;
    const orden = ver.map((c) => {
      const gemela = !!antes && !c.imagen_url && !antes.imagen_url && antes.color_fondo === c.color_fondo && !antes.gemela;
      antes = { imagen_url: c.imagen_url, color_fondo: c.color_fondo, gemela };
      const modo = (c.tipo === 'contador' || c.tipo === 'competicion') && !archivados && datos.puedeSumar(c) ? 'sumar' : 'ver';
      const molde = String(franja(c, { modo, gemela }));
      let h = hechas.get(c.id);
      if (!h || (h.molde !== molde && gesto?.sec !== h.sec && accion?.sec !== h.sec)) {
        const sec = crear(molde);
        if (h) { vistas.unobserve(h.sec); enVista.delete(h.sec); }
        vistas.observe(sec);
        h?.sec.replaceWith(sec);
        h = { sec, molde, nuevo: true };
        hechas.set(c.id, h);
      }
      return { c, h };
    });
    const ids = new Set(ver.map((c) => c.id));
    for (const [id, h] of hechas) if (!ids.has(id)) { vistas.unobserve(h.sec); enVista.delete(h.sec); h.sec.remove(); hechas.delete(id); }
    orden.forEach(({ h }, i) => { if ($lista.children[i] !== h.sec) $lista.insertBefore(h.sec, $lista.children[i] ?? null); });
    while ($lista.children.length > orden.length) $lista.lastChild.remove();
    for (const { c, h } of orden) { ponerNumero(h.sec, c, h.nuevo); h.nuevo = false; }

    if (!orden.length) $lista.append(crear(vacio(lista)));
    if (!archivados && guardados) $lista.append(crear(html`<a class="cnt-enlace" href="#/contadores/archivados">${icono('archivo', 16)}Archivados (${guardados})</a>`));
    if (barra) barra.querySelector('b').textContent = `Va por ${datos.valorDe(datos.uno(barra.dataset.id) ?? { valor: 0 })}`;
  }
  const vacio = (lista) => !lista ? html`<div class="cnt-vacio"><span>${fallo ? 'No se ha podido cargar. Se intentará otra vez al recuperar la conexión.' : 'Cargando…'}</span></div>`
    : archivados || lista.length ? html`<div class="cnt-vacio"><span>No hay ninguno aquí.</span></div>`
      : html`<div class="cnt-vacio"><b class="cnt-ancho">Aún no hay marcadores</b><span>Crea el primero con el botón de arriba: un contador, el tiempo desde algo, una cuenta atrás o una competición.</span></div>`;

  // Sumar -----------------------------------------------------------------
  function golpe(c) {
    const num = hechas.get(c.id)?.sec.querySelector('.cnt-num');
    if (!num || quieto.matches) return;
    num.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.12)' }, { transform: 'scale(1)' }], { duration: 180, easing: 'cubic-bezier(.2,.9,.3,1.4)' });
    const mas = crear(html`<span class="cnt-mas1" aria-hidden="true" style="${fuente(c).numero}">+1</span>`);
    num.parentElement.append(mas);
    mas.animate([{ transform: 'translateY(24px)', opacity: 1 }, { transform: 'none', opacity: 0 }], { duration: 400, easing: 'ease-out' }).onfinish = () => mas.remove();
  }
  function quitarBarra() { clearTimeout(tBarra); barra?.remove(); barra = null; }
  function ponerBarra(c, e, signo) {
    quitarBarra();
    barra = crear(html`<div class="cnt-barra" role="status" data-id="${c.id}"><div><small>${signo} · ${c.titulo}</small><b class="cnt-ancho">Va por ${datos.valorDe(c)}</b></div>
      <button data-nota>${icono('nota', 16)}Nota</button><button data-deshacer>${icono('deshacer', 16)}Deshacer</button></div>`);
    barra.querySelector('[data-nota]').onclick = () => { quitarBarra(); abrirNota(c, { entrada: e, etiqueta: `${signo} apuntado` }); };
    barra.querySelector('[data-deshacer]').onclick = () => { quitarBarra(); datos.deshacer(c, e).catch(() => {}); };
    el.append(barra);
    tBarra = setTimeout(quitarBarra, BARRA);
  }
  function sumar(id, conNota) {
    const c = datos.uno(id);
    const e = datos.apuntar(c, 'suma');
    vibrar();
    golpe(c);
    if (conNota) { quitarBarra(); abrirNota(c, { entrada: e, etiqueta: '+1 apuntado' }); } else ponerBarra(c, e, '+1');
  }

  // Modo accion (mantener pulsado) ----------------------------------------
  function cerrarAccion() { accion?.remove(); if (accion) { accion = null; dibujar(); } }
  function abrirAccion(sec) {
    cerrarAccion();
    vibrar(25);
    const c = datos.uno(sec.dataset.id);
    accion = crear(html`<div class="cnt-accion"><button data-menos aria-label="Restar uno">−1</button><button data-anotar>${icono('nota', 18)}Nota</button></div>`);
    accion.sec = sec;
    sec.append(accion);
    accion.querySelector('[data-menos]').onclick = () => {
      cerrarAccion();
      if (datos.valorDe(c) <= 0) return aviso('Ya está a cero.');
      if (datos.esCompeticion(c)) return datos.quitarUltima(c).then((q) => q && aviso('Quitado tu último +1.'), () => {});
      ponerBarra(c, datos.apuntar(c, 'resta'), '−1');
    };
    accion.querySelector('[data-anotar]').onclick = () => { cerrarAccion(); abrirNota(c); };
  }

  // Gestos ----------------------------------------------------------------
  let tragar = false; // ignora el click que sigue a un gesto
  function abajo(e) {
    tragar = false;
    if (accion && !accion.contains(e.target)) { cerrarAccion(); tragar = true; return; }
    const sec = e.target.closest('.cnt-franja');
    if (!sec?.querySelector('.cnt-detras') || accion || !e.isPrimary || e.button) return;
    gesto = { sec, x: e.clientX, y: e.clientY, id: e.pointerId, capa: sec.querySelector('.cnt-capa'), dx: 0, arrastra: false };
    if (e.target.closest('button.cnt-num')) gesto.t = setTimeout(() => { const s = gesto?.sec; soltar(); if (s) { tragar = true; abrirAccion(s); } }, MANTENER);
  }
  function mueve(e) {
    if (!gesto || e.pointerId !== gesto.id) return;
    const dx = e.clientX - gesto.x, dy = e.clientY - gesto.y;
    if (Math.hypot(dx, dy) > 10) clearTimeout(gesto.t);
    if (!gesto.arrastra) {
      if (Math.abs(dy) > 12 && Math.abs(dy) > Math.abs(dx)) return soltar();
      if (dx < 12 || dx < Math.abs(dy) * 1.3) return;
      gesto.arrastra = tragar = true;
      gesto.capa.classList.remove('vuelve');
      gesto.sec.setPointerCapture(e.pointerId);
    }
    const w = gesto.sec.clientWidth, umbral = w / 3;
    const antes = gesto.dx > umbral;
    gesto.dx = Math.max(0, dx);
    if (gesto.dx > umbral && !antes) vibrar(8);
    gesto.capa.style.transform = `translateX(${gesto.dx > umbral ? umbral + (gesto.dx - umbral) * 0.35 : gesto.dx}px)`;
  }
  function soltar() {
    if (!gesto) return;
    clearTimeout(gesto.t);
    if (gesto.arrastra) { gesto.capa.classList.add('vuelve'); gesto.capa.style.transform = ''; }
    gesto = null;
  }
  function arriba(e) {
    if (!gesto || e.pointerId !== gesto.id) return;
    const { sec, dx, arrastra } = gesto;
    soltar();
    if (arrastra && dx > sec.clientWidth / 3) sumar(sec.dataset.id, true);
  }
  $lista.addEventListener('pointerdown', abajo);
  $lista.addEventListener('pointermove', mueve);
  $lista.addEventListener('pointerup', arriba);
  $lista.addEventListener('pointercancel', soltar);
  $lista.addEventListener('contextmenu', (e) => { if (e.target.closest('.cnt-franja')) e.preventDefault(); });
  $lista.addEventListener('dragstart', (e) => e.preventDefault());
  el.addEventListener('click', (e) => {
    // Un click de teclado (detail 0) nunca viene de un gesto.
    if (tragar && e.detail && !accion?.contains(e.target)) { tragar = false; e.preventDefault(); e.stopPropagation(); return; }
    tragar = false;
    const f = e.target.closest('[data-filtro]');
    if (f) { filtro = f.dataset.filtro; scrollTo(0, 0); return dibujar(); }
    const u = e.target.closest('[data-unirme]');
    if (u) { const c = datos.uno(u.dataset.unirme); u.disabled = true; datos.unirme(c).then(() => aviso(`Ya compites en «${c.titulo}».`), (x) => { u.disabled = false; aviso(mensaje(x)); }); return; }
    const n = e.target.closest('button.cnt-num');
    if (n) sumar(n.closest('.cnt-franja').dataset.id, false);
  }, true);

  const reajustar = () => { for (const [id, h] of hechas) { const c = datos.uno(id); if (c) ponerNumero(h.sec, c, true); } };
  addEventListener('resize', reajustar);
  document.fonts?.addEventListener('loadingdone', reajustar);
  // Los relojes (tiempo desde y cuenta atras) solo se mueven si se ven y la app esta delante.
  const pararTic = cada(1000, () => {
    for (const [id, h] of hechas) { if (!enVista.has(h.sec)) continue; const c = datos.uno(id); if (c && (c.tipo === 'tiempo' || c.tipo === 'cuenta')) ponerNumero(h.sec, c); }
  });
  const bajas = [datos.alCambiar(dibujar), gente.alCambiar(dibujar), datos.enDirecto(() => {})];
  datos.cargarCache().then(dibujar);
  datos.refrescar().catch(() => { fallo = true; dibujar(); });
  return () => {
    pararTic(); vistas.disconnect(); clearTimeout(tBarra); clearTimeout(gesto?.t);
    removeEventListener('resize', reajustar);
    document.fonts?.removeEventListener('loadingdone', reajustar);
    bajas.forEach((f) => f());
  };
}
