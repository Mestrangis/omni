// Inicio "Hoy en el grupo": fecha y resumen, lanzador de herramientas (por uso), contadores fijados con +1,
// porras que cierran pronto o esperan resultado, pista de cartas de la semana y actividad. Lo que no tiene nada no sale.
import { html, pintar, crudo } from '../core/html.js';
import { icono } from '../core/iconos.js';
import { HERRAMIENTAS } from '../tools/manifiesto.js';
import { baldosa } from '../tools/baldosas.js';
import { hace, vibrar, aviso } from '../core/ui.js';
import { hayActualizacion, APK } from '../core/versiones.js';
import { iconoApp } from '../core/iconos-app.js';
import { miniatura } from '../core/gente.js';
import * as gente from '../core/gente.js';
import * as cache from '../core/cache.js';

const PASO = 15, POR_FILA = 4, VISIBLES = 8;
const DIAS = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const DIA = 864e5;

// Uso de cada herramienta en este movil: ordena el lanzador.
const USOS = 'inicio-usos';
const leerUsos = () => { try { return JSON.parse(localStorage.getItem(USOS)) ?? {}; } catch { return {}; } };
function usar(id) {
  const u = leerUsos();
  u[id] = (u[id] ?? 0) + 1;
  try { localStorage.setItem(USOS, JSON.stringify(u)); } catch { /* sin espacio */ }
}
// Mas usadas primero; a igualdad, el orden del manifiesto.
function porUso() {
  const u = leerUsos();
  return HERRAMIENTAS.map((h, i) => ({ h, i })).sort((a, b) => (u[b.h.id] ?? 0) - (u[a.h.id] ?? 0) || a.i - b.i).map((x) => x.h);
}

const cuando = (f) => {
  const d = new Date(f), hoy = new Date(); hoy.setHours(0, 0, 0, 0);
  const n = Math.floor((new Date(d).setHours(0, 0, 0, 0) - hoy) / DIA);
  const h = d.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
  return n <= 0 ? `hoy ${h}` : n === 1 ? `mañana ${h}` : n < 7 ? `${DIAS[d.getDay()].toLowerCase()} ${h}` : `${d.getDate()} ${MESES[d.getMonth()].slice(0, 3)}`;
};

export function montar(raiz) {
  let vivo = true, feed = null, cuantas = PASO, nueva = null, fallo = false, todas = false, pista = null;
  let cnt = null, por = null; // modulos de datos de Contadores y Porras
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

  function dibujar() {
    if (!vivo) return;
    const yo = gente.yo(), hoy = new Date();
    const ayer = new Date(); ayer.setDate(ayer.getDate() - 1); ayer.setHours(0, 0, 0, 0);
    const movimientos = (feed ?? []).filter((a) => new Date(a.fecha) >= ayer && a.autor !== yo?.id).length;
    const finHoy = new Date(); finHoy.setHours(23, 59, 59, 999);
    const cierranHoy = (por?.todas() ?? []).filter((p) => por.estado(p) === 'abierta' && new Date(p.cierre) <= finHoy).length;
    const resumen = [cierranHoy && (cierranHoy === 1 ? '1 porra cierra hoy' : `${cierranHoy} porras cierran hoy`),
      feed && (movimientos === 1 ? '1 movimiento desde ayer' : movimientos ? `${movimientos} movimientos desde ayer` : 'Sin movimientos desde ayer')].filter(Boolean).join(' · ');

    const lanz = porUso(), sobran = lanz.length > VISIBLES && !todas;
    const visibles = sobran ? lanz.slice(0, VISIBLES - 1) : lanz;
    const fijados = contadoresFijados(), porras = porrasDestacadas();
    const pistas = pista?.palabras ?? [];

    pintar(raiz, html`<div class="pagina inicio">
      <header class="ini-cab"><span class="ini-logo">${crudo(iconoApp('oscuro', 32))}</span><b>Putedex</b>
        <a href="#/perfil" aria-label="Tu perfil">${gente.avatar(yo?.id, 36)}</a></header>
      <div class="ini-hoy"><span>${DIAS[hoy.getDay()]} ${hoy.getDate()} de ${MESES[hoy.getMonth()]}</span><h1>Hoy en el grupo</h1>
        ${resumen && html`<p>${resumen}</p>`}</div>
      ${nueva && html`<a class="panel fila" href="${APK}" target="_blank" rel="noopener">${icono('bajar', 20)}<span class="crece"><b>Hay una versión nueva</b><small>Toca para descargar la ${nueva}</small></span></a>`}

      <section class="bloque"><h2 class="etiqueta">Herramientas</h2>
        <div class="ini-lanzador" style="--cols:${POR_FILA}">${visibles.map((h) => html`<a href="#/${h.ruta}" data-usar="${h.id}">${baldosa(h, 60)}<span>${h.nombre}</span></a>`)}
          ${sobran && html`<button type="button" data-todas><span class="ini-todas">${icono('mas', 22)}</span><span>Todas</span></button>`}</div></section>

      ${fijados.length > 0 && html`<section class="bloque"><div class="ini-tit"><h2 class="etiqueta">Contadores fijados</h2><a href="#/contadores">Todos${icono('adelante', 12)}</a></div>
        <div class="ini-contadores">${fijados.map((c) => filaContador(c))}</div></section>`}

      ${porras.length > 0 && html`<section class="bloque"><div class="ini-tit"><h2 class="etiqueta">Porras</h2><a href="#/porras">Ver todas${icono('adelante', 12)}</a></div>
        <div class="ini-porras">${porras.map(({ p, n }) => boleto(p, n))}</div></section>`}

      ${pistas.length > 0 && html`<section class="bloque"><h2 class="etiqueta">Pista de cartas de la semana</h2>
        <a class="ini-pista" href="#/cartas/pistas"><b>${pistas.slice(0, 3).join(' · ')}</b><small>De cartas que nadie ha descubierto</small><span>Ir al tablón${icono('adelante', 12)}</span></a></section>`}

      ${(feed?.length > 0 || !feed) && html`<section class="bloque"><h2 class="etiqueta">Actividad</h2><div class="panel">
        ${feed?.slice(0, cuantas).map((a) => {
          const h = HERRAMIENTAS.find((x) => x.id === a.herramienta);
          return html`<a class="fila ini-act" href="${a.enlace}">${gente.avatar(a.autor, 34)}<span class="crece"><span><b>${gente.nombreDe(a.autor)}</b> ${a.texto}</span><small>${a.detalle ? `${a.detalle} · ` : ''}${hace(a.fecha)}</small></span>${h && baldosa(h, 24)}</a>`;
        })}
        ${!feed && html`<p class="vacio">${fallo ? 'No se ha podido cargar. Se intentará otra vez al recuperar la conexión.' : 'Cargando…'}</p>`}
      </div>${feed?.length > cuantas && html`<button class="boton fantasma" data-mas>Ver más</button>`}</section>`}
    </div>`);
  }

  function filaContador(c) {
    const img = c.imagen_url ? miniatura(c.imagen_url, 480) : null;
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
    if (t('[data-mas]')) { cuantas += PASO; return dibujar(); }
    if (t('[data-todas]')) { todas = true; return dibujar(); }
    if (t('[data-usar]')) return usar(t('[data-usar]').dataset.usar);
    const s = t('[data-sumar]');
    if (s && cnt) {
      const c = cnt.uno(s.dataset.sumar);
      if (!c) return;
      vibrar(12);
      cnt.apuntar(c, 'suma').promesa.catch(() => {});
    }
  }
  raiz.addEventListener('click', alPulsar);

  async function refrescar() {
    const r = await Promise.allSettled(HERRAMIENTAS.map(async (h) => {
      const m = await h.cargar();
      await m.resumen?.();
      return ((await m.actividad?.()) ?? []).map((a) => ({ ...a, herramienta: h.id }));
    }));
    const bien = r.filter((x) => x.status === 'fulfilled').map((x) => x.value);
    fallo = bien.length < r.length;
    if (bien.length) {
      feed = bien.flat().sort((a, b) => new Date(b.fecha) - new Date(a.fecha));
      if (!fallo) cache.guardar('inicio3', { feed });
    }
    dibujar();
  }
  async function cargarPista() {
    try {
      const m = await import('../tools/cartas/datos.js');
      const t = await m.tablon();
      pista = { palabras: t.pistas.filter((p) => p.semana === t.semana && !p.descubierta).map((p) => p.palabra) };
      cache.guardar('inicio-pista', pista);
      dibujar();
    } catch { /* sin pista */ }
  }

  (async () => {
    // 'inicio2' guardaba textos de la version anterior (con nombres de cartas): se descarta.
    cache.guardar('inicio2', null);
    const [g, gp] = await Promise.all([cache.leer('inicio3'), cache.leer('inicio-pista')]);
    if (g) ({ feed } = g);
    if (gp) pista = gp;
    [cnt, por] = await Promise.all([import('../tools/contadores/datos.js'), import('../tools/porras/datos.js')]);
    await Promise.all([cnt.cargarCache(), por.cargarCache()]).catch(() => {});
    if (!vivo) return;
    bajas.push(cnt.alCambiar(dibujar), por.alCambiar(dibujar));
    dibujar();
    // Las entradas de las herramientas se cargan a la vez; los avisos de cambios se agrupan en un solo refresco.
    const mods = await Promise.all(HERRAMIENTAS.map((h) => h.cargar().catch(() => null)));
    if (!vivo) return;
    let t = 0;
    const pronto = () => { clearTimeout(t); t = setTimeout(() => { if (vivo) refrescar(); }, 400); };
    bajas.push(() => clearTimeout(t));
    for (const m of mods) if (m?.escucharCambios) bajas.push(m.escucharCambios(pronto));
    refrescar();
    cargarPista();
    nueva = await hayActualizacion();
    if (nueva) dibujar();
  })().catch((e) => { console.warn(e); aviso('No se ha podido cargar el inicio.'); });
  bajas.push(gente.alCambiar(dibujar));
  return () => { vivo = false; raiz.removeEventListener('click', alPulsar); bajas.forEach((f) => f()); };
}
