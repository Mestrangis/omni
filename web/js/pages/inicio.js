// Inicio "Hoy en el grupo": fecha y resumen, lanzador de herramientas (por uso o en el orden de cada uno), contadores fijados con +1,
// salas de Juegos que te esperan, porras que cierran pronto o esperan resultado y pistas de cartas. Lo que no tiene nada no sale.
import { html, pintar, crudo } from '../core/html.js';
import { icono } from '../core/iconos.js';
import { baldosa } from '../tools/baldosas.js';
import { vibrar, aviso } from '../core/ui.js';
import { iconoApp } from '../core/iconos-app.js';
import { miniatura } from '../core/gente.js';
import * as gente from '../core/gente.js';
import * as cache from '../core/cache.js';
import { hueco, enCalma } from '../core/lista.js';
import * as orden from '../core/orden.js';
import { reordenable } from '../core/arrastrar.js';
import { mensaje } from '../core/nube.js';

const POR_FILA = 4, VISIBLES = 8;
const DIAS = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const DIA = 864e5;

const cuando = (f) => {
  const d = new Date(f), hoy = new Date(); hoy.setHours(0, 0, 0, 0);
  const n = Math.floor((new Date(d).setHours(0, 0, 0, 0) - hoy) / DIA);
  const h = d.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
  return n <= 0 ? `hoy ${h}` : n === 1 ? `mañana ${h}` : n < 7 ? `${DIAS[d.getDay()].toLowerCase()} ${h}` : `${d.getDate()} ${MESES[d.getMonth()].slice(0, 3)}`;
};

// Los datos de las herramientas se piden a la vez que esta pagina, sin esperar a pintarla.
const modulos = Promise.all([import('../tools/contadores/datos.js'), import('../tools/porras/datos.js'), import('../tools/juegos/datos.js')]);
const guardado = Promise.all([cache.leer('inicio-pista'), modulos.then(([c, p]) => Promise.all([c.cargarCache(), p.cargarCache()]))]);
modulos.catch(() => {}); guardado.catch(() => {});

export function montar(raiz) {
  let arrastre = null;
  let vivo = true, todas = false, pista = null, salas = [];
  let cnt = null, por = null, jue = null; // modulos de datos de Contadores, Porras y Juegos
  const bajas = [];

  function contadoresFijados() {
    if (!cnt) return [];
    return cnt.fijadosEnInicio().map((id) => cnt.uno(id)).filter((c) => c && !c.archivado);
  }
  function porrasDestacadas() {
    if (!por) return [];
    const l = por.todas() ?? [], ahora = Date.now();
    const numero = new Map([...l].sort((a, b) => new Date(a.creado_en) - new Date(b.creado_en)).map((p, i) => [p.id, i + 1]));
    const abiertas = l.filter((p) => por.estado(p) === 'abierta' && new Date(p.cierre) - ahora < 7 * DIA).sort((a, b) => new Date(a.cierre) - new Date(b.cierre));
    const esperan = l.filter((p) => por.estado(p) === 'cerrada').sort((a, b) => new Date(a.cierre) - new Date(b.cierre));
    return [...abiertas.slice(0, 6), ...esperan.slice(0, 4)].map((p) => ({ p, n: numero.get(p.id) }));
  }

  // Cada bloque se repinta solo si cambia lo suyo.
  pintar(raiz, html`<div class="pagina inicio">${['cabecera', 'hoy', 'salas', 'lanzador', 'contadores', 'porras', 'pistas'].map((k) => html`<div class="ini-hueco" data-b="${k}"></div>`)}</div>`);
  const b = Object.fromEntries([...raiz.querySelectorAll('[data-b]')].map((el) => [el.dataset.b, hueco(el)]));

  function dibujar() {
    if (!vivo) return;
    const yo = gente.yo(), hoy = new Date();
    const finHoy = new Date(); finHoy.setHours(23, 59, 59, 999);
    const cierranHoy = (por?.todas() ?? []).filter((p) => por.estado(p) === 'abierta' && new Date(p.cierre) <= finHoy).length;
    const resumen = [salas.length && (salas.length === 1 ? 'Te esperan en una sala' : `Te esperan en ${salas.length} salas`),
      cierranHoy && (cierranHoy === 1 ? '1 porra cierra hoy' : `${cierranHoy} porras cierran hoy`)].filter(Boolean).join(' · ');

    const lanz = orden.lista(), sobran = lanz.length > VISIBLES && !todas;
    const visibles = sobran ? lanz.slice(0, VISIBLES - 1) : lanz;
    const fijados = contadoresFijados(), porras = porrasDestacadas();
    const pistas = pista?.palabras ?? [];

    b.cabecera(html`<header class="ini-cab"><span class="ini-logo">${crudo(iconoApp('oscuro', 32))}</span><b>Putedex</b>
        <a href="#/perfil" aria-label="Tu perfil">${gente.avatar(yo?.id, 36)}</a></header>`);
    b.hoy(html`<div class="ini-hoy"><span>${DIAS[hoy.getDay()]} ${hoy.getDate()} de ${MESES[hoy.getMonth()]}</span><h1>Hoy en el grupo</h1>
        ${resumen && html`<p>${resumen}</p>`}</div>`);
    b.salas(html`${salas.map((s) => html`<a class="panel fila ini-sala" href="#/juegos/sala/${s.id}">${gente.avatar(s.creador, 40)}<span class="crece"><b>${gente.nombreDe(s.creador)} te espera en una sala</b><small>¿Quién es más probable que…? · ${s.dentro.length} dentro</small></span><span class="ini-entrar">Entrar</span></a>`)}`);
    if (!arrastre?.activo) b.lanzador(html`<section class="bloque"><div class="ini-tit"><h2 class="etiqueta">Herramientas</h2>${orden.aMano() && html`<button type="button" data-por-uso>Ordenar por uso</button>`}</div>
        <div class="ini-lanzador" style="--cols:${POR_FILA}">${visibles.map((h) => html`<a href="#/${h.ruta}" data-herramienta>${baldosa(h, 60)}<span>${h.nombre}</span></a>`)}
          ${sobran && html`<button type="button" data-todas><span class="ini-todas">${icono('mas', 22)}</span><span>Todas</span></button>`}</div></section>`);
    b.contadores(html`${fijados.length > 0 && html`<section class="bloque"><div class="ini-tit"><h2 class="etiqueta">Contadores fijados</h2><a href="#/contadores">Todos${icono('adelante', 12)}</a></div>
        <div class="ini-contadores">${fijados.map((c) => filaContador(c))}</div></section>`}`);
    b.porras(html`${porras.length > 0 && html`<section class="bloque"><div class="ini-tit"><h2 class="etiqueta">Porras</h2><a href="#/porras">Ver todas${icono('adelante', 12)}</a></div>
        <div class="ini-porras">${porras.map(({ p, n }) => boleto(p, n))}</div></section>`}`);
    b.pistas(html`${(pistas.length > 0 || pista?.yaTienes) && html`<section class="bloque"><h2 class="etiqueta">Pistas de cartas</h2>
        <a class="ini-pista" href="#/cartas/pistas">${pistas.length > 0 ? html`<b>${pistas.slice(0, 3).join(' · ')}</b><small>De cartas que nadie ha descubierto y que no tienes</small>` : html`<small>Ya tienes todas las cartas de las pistas de hoy</small>`}<span>Ir al tablón${icono('adelante', 12)}</span></a></section>`}`);
  }

  function filaContador(c) {
    const img = c.imagen_url ? miniatura(c.imagen_url, gente.anchoPara(Math.min(innerWidth, 560))) : null;
    const fondo = img ? `background-image:url("${img}")` : `background:${c.color_fondo ?? '#3A2A22'}`;
    const sumar = (c.tipo === 'contador' || c.tipo === 'competicion') && cnt.puedeSumar(c);
    let valor, unidad = '';
    if (c.tipo === 'contador' || c.tipo === 'competicion') valor = cnt.valorDe(c).toLocaleString('es-ES');
    else {
      const s = Math.max(0, Math.floor((c.tipo === 'cuenta' ? new Date(c.hasta) - Date.now() : Date.now() - new Date(c.desde)) / 1000));
      const d = Math.floor(s / 86400);
      valor = d.toLocaleString('es-ES'); unidad = d === 1 ? 'día' : 'días';
    }
    return html`<div class="ini-cnt"><div class="ini-cnt-img" style="${fondo}"></div><div class="ini-cnt-velo"></div>
      <a href="#/contadores/${c.id}"><span>${c.titulo}</span><b>${valor}${unidad && html`<small>${unidad}</small>`}</b></a>
      ${sumar ? html`<button type="button" data-sumar="${c.id}" aria-label="Sumar 1 a ${c.titulo}">+1</button>` : c.tipo === 'tiempo' || c.tipo === 'cuenta' ? html`<em>en directo</em>` : ''}</div>`;
  }
  function boleto(p, n) {
    const abierta = por.estado(p) === 'abierta', mia = por.miApuesta(p.id), pronto = new Date(p.cierre) - Date.now() < DIA;
    const num = `Nº ${String(n).padStart(3, '0')}`;
    if (!abierta) {
      return html`<a class="ini-boleto cerrada" href="#/porras/${p.id}"><span class="ini-sello">Cerrada</span>
        <div><small>${num}</small><b>${p.pregunta}</b><span>Espera resultado de ${gente.nombreDe(p.creador) || 'quien la creó'}</span></div></a>`;
    }
    return html`<a class="ini-boleto" href="#/porras/${p.id}"><div class="ini-talon"><small>Cierra</small><b class="${pronto ? 'rojo' : ''}">${cuando(p.cierre)}</b></div>
      <div><small>${num}</small><b>${p.pregunta}</b><span class="${mia ? 'hecha' : ''}">${mia ? 'Has apostado' : 'Sin apostar'}</span></div></a>`;
  }

  function alPulsar(e) {
    const t = (q) => e.target.closest(q);
    if (t('[data-todas]')) { todas = true; return dibujar(); }
    if (t('[data-por-uso]')) { const p = orden.ordenar(null); dibujar(); return void p.catch((x) => { aviso(mensaje(x)); dibujar(); }); }
    const s = t('[data-sumar]');
    if (s && cnt) {
      const c = cnt.uno(s.dataset.sumar);
      if (!c) return;
      vibrar(12);
      cnt.apuntar(c, 'suma').promesa.catch(() => {});
    }
  }
  raiz.addEventListener('click', alPulsar);
  // Manteniendo pulsada una herramienta se cambia de sitio; desde entonces se respeta ese orden.
  arrastre = reordenable(raiz.querySelector('[data-b="lanzador"]'), '[data-herramienta]', (desde, hasta) => {
    const ids = orden.lista().map((h) => h.id), [x] = ids.splice(desde, 1);
    ids.splice(hasta, 0, x);
    const p = orden.ordenar(ids);
    dibujar();
    p.catch((e) => { aviso(mensaje(e)); dibujar(); });
  });
  dibujar(); // cabecera y herramientas, sin esperar a nada

  async function refrescar() {
    // A la vez, y cada uno se pinta en cuanto llega (contadores y porras avisan solos).
    await Promise.allSettled([cnt.refrescar(), por.refrescar(), jue.invitaciones().then((l) => { salas = l; dibujar(); })]);
  }
  async function cargarPista() {
    try {
      const m = await import('../tools/cartas/datos.js');
      const t = await m.tablon();
      pista = { palabras: t.pistas.filter((p) => p.turno === t.turno && !p.descubierta).map((p) => p.palabra), yaTienes: t.ya_tienes };
      cache.guardar('inicio-pista', pista);
      dibujar();
    } catch { /* sin pista */ }
  }

  (async () => {
    [cnt, por, jue] = await modulos;
    if (!vivo) return;
    bajas.push(cnt.alCambiar(dibujar), por.alCambiar(dibujar));
    dibujar();
    // En directo mientras el inicio esta delante; los avisos de cambios se agrupan en un solo refresco.
    let t = 0;
    const pronto = () => { clearTimeout(t); t = setTimeout(() => { if (vivo) refrescar(); }, 400); };
    bajas.push(() => clearTimeout(t), cnt.enDirecto(pronto), por.enDirecto(pronto), jue.enDirecto(pronto));
    // Lo nuevo se pide ya; lo guardado se pinta en cuanto se lee. Lo que no se ve al abrir, despues:
    // las pistas y dejar la coleccion lista para abrirla al instante.
    const llega = refrescar();
    orden.sincronizar().then((cambia) => { if (cambia) dibujar(); }, () => {});
    guardado.then(([gp]) => { pista ??= gp ?? null; dibujar(); }, () => {});
    llega.finally(() => enCalma(() => {
      if (!vivo) return;
      cargarPista();
      Promise.all([import('../tools/cartas/datos.js').then((m) => m.cargarCache()), import('../tools/cartas/index.js'), import('../tools/cartas/coleccion.js')]).then(([, , m]) => m.preparar()).catch(() => {});
    }));
  })().catch((e) => { console.warn(e); aviso('No se ha podido cargar el inicio.'); });
  bajas.push(gente.alCambiar(dibujar));
  return () => { vivo = false; raiz.removeEventListener('click', alPulsar); arrastre.fin(); bajas.forEach((f) => f()); };
}
