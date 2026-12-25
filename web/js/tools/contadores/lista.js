// Lista de franjas y sus gestos: tocar abre el detalle, deslizar a la derecha suma (mas lejos, suma y abre la camara) y
// mantener pulsado la coge:
// si se suelta sin moverla, resta o anota; si se arrastra arriba o abajo, cambia de sitio. Con raton hay ademas un asa
// y, en el PC, un boton de +1; alli las franjas van en columnas y la lista se desplaza por su cuenta.
import { html, pintar, crear } from '../../core/html.js';
import { icono } from '../../core/iconos.js';
import { vibrar, aviso } from '../../core/ui.js';
import { mensaje } from '../../core/nube.js';
import * as novedades from '../../core/novedades.js';
import * as gente from '../../core/gente.js';
import * as datos from './datos.js';
import { fuente } from './estilo.js';
import { temaDe } from './temas.js';
import { golpear, latir } from './escenas.js';
import { franja, ponerNumero } from './franja.js';
import { abrirNota } from './anotar.js';
import { fotoDe, hayCamara } from './foto.js';
import { pendientes } from './cola.js';
import * as tutorial from '../../core/tutorial.js';
import { cada, alCambiarPlano, enPrimerPlano } from '../../core/vida.js';
import { volver } from '../../app.js';
import { reemplazar } from '../../core/rutas.js';
import { botonVolver } from '../../core/volver.js';
import { esperar } from '../../core/espera.js';

const FILTROS = [['todos', 'Todos'], ['mio', 'Míos'], ['compartido', 'Compartidos'], ['grupo', 'Del grupo']];
const MANTENER = 400, BARRA = 5000, BARRA_FOTO = 12000, BORDE = 110;
const CORTO = 1 / 3, LARGO = 0.58; // del ancho de la franja: desde donde suma y desde donde ademas abre la camara
const quieto = matchMedia('(prefers-reduced-motion: reduce)');
let filtro = 'todos', altura = 0; // altura: por donde iba la lista del PC, para no perder el sitio al abrir uno

// ancho: en el PC; actual: el que esta abierto en el panel.
export function montar(raiz, archivados, { ancho = false, actual = null } = {}) {
  const el = crear(html`<div class="cnt"><header class="cnt-cab"></header><div class="cnt-lista"></div></div>`);
  raiz.append(el);
  const $cab = el.querySelector('.cnt-cab'), $lista = el.querySelector('.cnt-lista');
  const hechas = new Map(); // id -> { sec, molde }
  const enVista = new Set();
  const vistas = new IntersectionObserver((l) => {
    for (const e of l) {
      e.target.classList.toggle('viva', e.isIntersecting && enPrimerPlano() && !quieto.matches); // solo se mueven los temas que se ven
      if (e.isIntersecting) { enVista.add(e.target); const id = e.target.dataset.id, c = id && datos.uno(id); if (c && (c.tipo === 'tiempo' || c.tipo === 'cuenta')) ponerNumero(e.target, c); }
      else enVista.delete(e.target);
    }
  });
  let barra = null, tBarra, gesto = null, accion = null, fallo = false, cogida = null, falta = false, colocada = !ancho;
  const rueda = ancho ? raiz : document.scrollingElement; // lo que se desplaza
  if (ancho) raiz.addEventListener('scroll', () => { if (colocada) altura = raiz.scrollTop; }, { passive: true });

  function dibujar() {
    if (cogida) { falta = true; return; } // al soltar
    falta = false;
    const lista = datos.todos()?.filter((c) => c.archivado === archivados) ?? null;
    const guardados = datos.todos()?.filter((c) => c.archivado).length ?? 0;
    const cuantos = (f) => lista?.filter((c) => f === 'todos' || datos.origen(c) === f).length ?? 0;
    pintar($cab, html`<div class="${archivados ? 'dentro' : ''}">${botonVolver(archivados ? 'Contadores' : '')}
      <h1>${archivados ? 'Archivados' : 'Contadores'}</h1>
      ${!archivados && html`${tutorial.boton('contadores')}<a class="cnt-b44 cnt-nuevo" href="#/contadores/nuevo" aria-label="Nuevo marcador">${icono('mas', 20)}</a>`}</div>
      <nav class="cnt-tabs" aria-label="Filtro">${FILTROS.map(([id, n]) => html`<button data-filtro="${id}" aria-pressed="${String(filtro === id)}">${n}${lista && html`<span>${cuantos(id)}</span>`}</button>`)}</nav>`);

    const ver = lista?.filter((c) => filtro === 'todos' || datos.origen(c) === filtro) ?? [];
    let antes = null;
    const orden = ver.map((c) => {
      const gemela = !!antes && !temaDe(c) && !c.imagen_url && !antes.imagen_url && antes.color_fondo === c.color_fondo && !antes.gemela;
      antes = temaDe(c) ? null : { imagen_url: c.imagen_url, color_fondo: c.color_fondo, gemela };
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
    for (const { c, h } of orden) { ponerNumero(h.sec, c, h.nuevo); h.nuevo = false; h.sec.classList.toggle('abierta', c.id === actual); }

    if (!orden.length) $lista.append(crear(vacio(lista)));
    if (!archivados && guardados) $lista.append(crear(html`<a class="cnt-enlace" href="#/contadores/archivados">${icono('archivo', 16)}Archivados (${guardados})</a>`));
    if (!colocada && lista) { rueda.scrollTop = altura; colocada = true; }
    if (barra) barra.querySelector('b').textContent = `Va por ${datos.valorDe(datos.uno(barra.dataset.id) ?? { valor: 0 })}`;
  }
  const vacio = (lista) => !lista ? html`<div class="cnt-vacio"><span>${fallo ? 'No se ha podido cargar. Se intentará otra vez al recuperar la conexión.' : esperar()}</span></div>`
    : archivados || lista.length ? html`<div class="cnt-vacio"><span>No hay ninguno aquí.</span></div>`
      : html`<div class="cnt-vacio"><b class="cnt-ancho">Aún no hay marcadores</b><span>Crea el primero con el botón de arriba: un contador, el tiempo desde algo, una cuenta atrás o una competición.</span></div>`;

  // Sumar -----------------------------------------------------------------
  function golpe(c) {
    const sec = hechas.get(c.id)?.sec, num = sec?.querySelector('.cnt-num'), conTema = temaDe(c) && c.tema_suma !== false;
    if (!num) return;
    if (conTema) { golpear(sec.querySelector('.cnt-capa'), c); latir(num, c); }
    if (quieto.matches) return;
    if (!conTema) num.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.12)' }, { transform: 'scale(1)' }], { duration: 180, easing: 'cubic-bezier(.2,.9,.3,1.4)' });
    const mas = crear(html`<span class="cnt-mas1" aria-hidden="true" style="${fuente(c).numero}">+1</span>`);
    num.parentElement.append(mas);
    mas.animate([{ transform: 'translateY(24px)', opacity: 1 }, { transform: 'none', opacity: 0 }], { duration: 400, easing: 'ease-out' }).onfinish = () => mas.remove();
  }
  function quitarBarra() { clearTimeout(tBarra); barra?.remove(); barra = null; }
  // foto: con el boton grande de la camara, por si el movil no la ha dejado abrir con el gesto.
  function ponerBarra(c, e, signo, foto = false) {
    quitarBarra();
    barra = crear(html`<div class="cnt-barra${foto ? ' con-foto' : ''}" role="status" data-id="${c.id}">${foto && html`<button class="cnt-hacer cnt-ancho" data-hacer>${icono('camara', 26)}Hacer foto</button>`}<div><small>${signo} · ${c.titulo}</small><b class="cnt-ancho">Va por ${datos.valorDe(c)}</b></div>
      <button data-nota>${icono('nota', 16)}Nota</button><button data-deshacer>${icono('deshacer', 16)}Deshacer</button></div>`);
    barra.querySelector('[data-nota]').onclick = () => { quitarBarra(); abrirNota(c, { entrada: e, etiqueta: `${signo} apuntado` }); };
    barra.querySelector('[data-deshacer]').onclick = () => { quitarBarra(); datos.deshacer(c, e).catch(() => {}); };
    if (foto) barra.querySelector('[data-hacer]').onclick = () => sacar(e);
    el.append(barra);
    tBarra = setTimeout(quitarBarra, foto ? BARRA_FOTO : BARRA);
  }
  const sacar = (e) => { const suya = barra; fotoDe(e, { hecha: () => { if (barra === suya) quitarBarra(); } }); };
  function sumar(id, foto = false) {
    const c = datos.uno(id);
    const e = datos.apuntar(c, 'suma');
    vibrar();
    golpe(c);
    ponerBarra(c, e, '+1', foto);
    if (foto) sacar(e); // lo ultimo, y sin esperas: en la web solo se abre dentro del gesto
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
      const sinMandar = pendientes(c.id).at(-1);
      if (sinMandar) return void datos.deshacer(c, { id: sinMandar.id, delta: 1 }).then(() => aviso('Quitado el último +1 pendiente.'), () => {});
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
    if (!sec || accion || !e.isPrimary || e.button) return;
    if (cogida) dejar(false);
    soltar();
    gesto = { sec, x: e.clientX, y: e.clientY, id: e.pointerId, capa: sec.querySelector('.cnt-capa'), dx: 0, arrastra: false, suma: !!sec.querySelector('.cnt-detras'), paso: 0,
      siempre: hayCamara && datos.fotoSiempre(datos.uno(sec.dataset.id) ?? {}) };
    if (e.target.closest('.cnt-asa')) { e.preventDefault(); coger(true); } else if (!e.target.closest('button')) gesto.t = setTimeout(coger, MANTENER, false);
  }
  // Coger una franja: sube con el dedo y las demas le abren hueco. El orden se guarda al soltarla.
  function coger(asa) {
    const { sec, id, x, y } = gesto;
    soltar();
    tragar = true;
    const todas = [...$lista.querySelectorAll('.cnt-franja')], desde = todas.indexOf(sec);
    if (desde < 0) return;
    cogida = { sec, id, x0: x, x, y0: y, y, alto0: rueda.scrollTop, todas, desde, hasta: desde, asa, movida: false, sitios: todas.map((s) => ({ x: s.offsetLeft, y: s.offsetTop })), alto: sec.offsetHeight, cuadro: 0 };
    try { sec.setPointerCapture(id); } catch { /* ya se ha soltado */ }
    $lista.classList.add('ordenando');
    sec.classList.add('cogida');
    vibrar(25);
    llevar();
  }
  function llevar() {
    if (!cogida) return;
    cogida.cuadro = requestAnimationFrame(llevar);
    const { sec, todas, desde, sitios, alto } = cogida;
    if (!cogida.movida && Math.hypot(ancho ? cogida.x - cogida.x0 : 0, cogida.y - cogida.y0) < 8) return;
    cogida.movida = true;
    // Cerca de un borde, la lista se desplaza.
    const v = cogida.y < BORDE ? cogida.y - BORDE : cogida.y > innerHeight - BORDE ? cogida.y - innerHeight + BORDE : 0;
    if (v) rueda.scrollTop += Math.max(-16, Math.min(16, v / 5));
    const yo = sitios[desde], lado = ancho ? yo.x + cogida.x - cogida.x0 : yo.x; // en el movil solo se mueve arriba y abajo
    const arriba = Math.max(sitios[0].y - alto / 3, Math.min(sitios.at(-1).y + alto / 3, yo.y + cogida.y - cogida.y0 + rueda.scrollTop - cogida.alto0));
    sec.style.transform = `translate(${lado - yo.x}px, ${arriba - yo.y}px) scale(1.02)`;
    const d = sitios.map((s) => Math.hypot(s.x - lado, s.y - arriba)), hasta = d.indexOf(Math.min(...d));
    if (hasta === cogida.hasta) return;
    cogida.hasta = hasta;
    vibrar(6);
    todas.forEach((s, i) => {
      const k = i > desde && i <= hasta ? i - 1 : i < desde && i >= hasta ? i + 1 : i;
      if (s !== sec) s.style.transform = k === i ? '' : `translate(${sitios[k].x - sitios[i].x}px, ${sitios[k].y - sitios[i].y}px)`;
    });
  }
  function dejar(bien) {
    const { sec, todas, desde, hasta, asa, movida, cuadro } = cogida;
    cogida = null;
    cancelAnimationFrame(cuadro);
    const antes = sec.getBoundingClientRect();
    // Los sitios nuevos son los que ya se ven: se quitan los desplazamientos sin animar.
    $lista.classList.remove('ordenando');
    sec.classList.remove('cogida');
    todas.forEach((s) => { s.style.transform = ''; });
    if (bien && hasta !== desde) {
      const ids = todas.map((s) => s.dataset.id);
      ids.splice(hasta, 0, ...ids.splice(desde, 1));
      datos.ordenar(ids);
    } else if (falta) dibujar();
    const ahora = sec.getBoundingClientRect(), dx = sec.isConnected ? antes.left - ahora.left : 0, dy = sec.isConnected ? antes.top - ahora.top : 0;
    if ((dx || dy) && !quieto.matches) sec.animate([{ transform: `translate(${dx}px, ${dy}px) scale(1.02)`, zIndex: 4 }, { transform: 'none', zIndex: 4 }], { duration: 180, easing: 'ease-out' });
    if (bien && !movida && !asa && sec.querySelector('.cnt-detras')) abrirAccion(sec);
  }
  function mueve(e) {
    if (cogida) { if (e.pointerId === cogida.id) { cogida.x = e.clientX; cogida.y = e.clientY; } return; }
    if (!gesto || e.pointerId !== gesto.id) return;
    const dx = e.clientX - gesto.x, dy = e.clientY - gesto.y;
    if (Math.hypot(dx, dy) > 10) clearTimeout(gesto.t);
    if (!gesto.arrastra) {
      if (Math.abs(dy) > 12 && Math.abs(dy) > Math.abs(dx)) return soltar();
      if (!gesto.suma || dx < 12 || dx < Math.abs(dy) * 1.3) return;
      gesto.arrastra = tragar = true;
      gesto.capa.classList.remove('vuelve');
      gesto.sec.setPointerCapture(e.pointerId);
    }
    // Paso 1: +1. Paso 2 (solo si hay camara): +1 y foto; la franja da un salto, cambia de color y sale la camara.
    const w = gesto.sec.clientWidth, umbral = w * CORTO;
    gesto.dx = Math.max(0, dx);
    const paso = gesto.dx <= umbral ? 0 : hayCamara && !gesto.siempre && gesto.dx > w * LARGO ? 2 : 1;
    if (paso !== gesto.paso) {
      if (paso > gesto.paso) vibrar(paso === 2 ? 25 : 8);
      if (paso === 2 || gesto.paso === 2) { const { capa } = gesto; capa.classList.add('salta'); clearTimeout(gesto.salto); gesto.salto = setTimeout(() => capa.classList.remove('salta'), 160); }
      gesto.paso = paso;
      gesto.sec.dataset.paso = paso;
    }
    const x = paso === 2 ? w * 0.56 + (gesto.dx - w * LARGO) * 0.2 : paso ? umbral + (gesto.dx - umbral) * 0.35 : gesto.dx;
    gesto.sec.style.setProperty('--hueco', `${Math.max(x, 1)}px`);
    gesto.capa.style.transform = `translateX(${x}px)`;
  }
  function soltar() {
    if (!gesto) return;
    clearTimeout(gesto.t);
    if (gesto.arrastra) { gesto.capa.classList.remove('salta'); gesto.capa.classList.add('vuelve'); gesto.capa.style.transform = ''; delete gesto.sec.dataset.paso; }
    gesto = null;
  }
  function arriba(e) {
    if (cogida) { if (e.pointerId === cogida.id) dejar(true); return; }
    if (!gesto || e.pointerId !== gesto.id) return;
    const { sec, paso, arrastra, siempre } = gesto;
    soltar();
    if (arrastra && paso) sumar(sec.dataset.id, paso === 2 || siempre);
  }
  $lista.addEventListener('pointerdown', abajo);
  $lista.addEventListener('pointermove', mueve);
  $lista.addEventListener('pointerup', arriba);
  $lista.addEventListener('pointercancel', (e) => { if (cogida?.id === e.pointerId) dejar(false); else if (!cogida) soltar(); });
  $lista.addEventListener('touchmove', (e) => { if (cogida) e.preventDefault(); }, { passive: false }); // si no, se desplazaria la pagina
  $lista.addEventListener('contextmenu', (e) => { if (e.target.closest('.cnt-franja')) e.preventDefault(); });
  $lista.addEventListener('dragstart', (e) => e.preventDefault());
  el.addEventListener('click', (e) => {
    if (e.target.closest('[data-volver]')) return volver(archivados ? '#/contadores' : '#/');
    // Un click de teclado (detail 0) nunca viene de un gesto.
    if (tragar && e.detail && !accion?.contains(e.target)) { tragar = false; e.preventDefault(); e.stopPropagation(); return; }
    tragar = false;
    const f = e.target.closest('[data-filtro]');
    if (f) { filtro = f.dataset.filtro; rueda.scrollTop = 0; return dibujar(); }
    const mas = e.target.closest('[data-mas]');
    if (mas) return sumar(mas.dataset.mas);
    // Con uno ya abierto en el panel, abrir otro lo cambia: atras vuelve a la lista.
    const otro = actual && !e.metaKey && !e.ctrlKey && !e.shiftKey && e.target.closest('a.cnt-abrir');
    if (otro) { e.preventDefault(); return reemplazar(otro.getAttribute('href')); }
    const u = e.target.closest('[data-unirme]');
    if (u) { const c = datos.uno(u.dataset.unirme); u.disabled = true; datos.unirme(c).then(() => aviso(`Ya compites en «${c.titulo}».`), (x) => { u.disabled = false; aviso(mensaje(x)); }); }
  }, true);

  const reajustar = () => { for (const [id, h] of hechas) { const c = datos.uno(id); if (c) ponerNumero(h.sec, c, true); } };
  addEventListener('resize', reajustar);
  document.fonts?.addEventListener('loadingdone', reajustar);
  // Los relojes (tiempo desde y cuenta atras) solo se mueven si se ven y la app esta delante.
  const pararTic = cada(1000, () => {
    for (const [id, h] of hechas) { if (!enVista.has(h.sec)) continue; const c = datos.uno(id); if (c && (c.tipo === 'tiempo' || c.tipo === 'cuenta')) ponerNumero(h.sec, c); }
  });
  const animar = () => { for (const { sec } of hechas.values()) sec.classList.toggle('viva', enVista.has(sec) && enPrimerPlano() && !quieto.matches); };
  quieto.addEventListener('change', animar);
  const bajas = [alCambiarPlano(animar), datos.alCambiar(dibujar), novedades.alCambiar(dibujar), gente.alCambiar(dibujar), datos.enDirecto(() => {}), () => quieto.removeEventListener('change', animar)];
  if (!archivados && !actual) tutorial.primeraVez('contadores');
  datos.cargarCache().then(dibujar);
  datos.refrescar().catch(() => { fallo = true; dibujar(); });
  return () => {
    pararTic(); vistas.disconnect(); clearTimeout(tBarra); clearTimeout(gesto?.t); cancelAnimationFrame(cogida?.cuadro);
    removeEventListener('resize', reajustar);
    document.fonts?.removeEventListener('loadingdone', reajustar);
    bajas.forEach((f) => f());
  };
}
