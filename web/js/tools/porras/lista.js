// Lista de porras por estado (boletos) y Cuadro de honor.
import { html, pintar } from '../../core/html.js';
import { mensaje } from '../../core/nube.js';
import * as gentes from '../../core/gente.js';
import { nombreDe } from '../../core/gente.js';
import * as cache from '../../core/cache.js';
import { volver } from '../../app.js';
import { cada } from '../../core/vida.js';
import * as datos from './datos.js';
import { cabecera, icono, sello, cara, cuentaAtras, palotes, fechaSello, TIPOS, ajustarSiempre, ajustar } from './piezas.js';
import { boton } from '../../core/tutorial.js';
import { hueco, porLotes } from '../../core/lista.js';

const SECCIONES = [['abierta', 'Abiertas'], ['cerrada', 'Esperando resultado'], ['resuelta', 'Resueltas'], ['cancelada', 'Canceladas']];
const POCAS = 5;

export function montar(raiz) {
  let vivo = true, fallo = false;
  const todas = new Set();
  pintar(raiz, html`<div class="pagina po">
      <header class="pr-cab"><a class="pr-cuadro" data-atras href="#/" aria-label="Volver al inicio">${icono('atras')}</a><span class="pr-hueco"></span>
        ${boton('porras', '', 'pr-cuadro')}<a class="pr-cuadro" href="#/porras/clasificacion" aria-label="Cuadro de honor">${icono('copa')}</a>
        <a class="pr-cuadro lleno pr-press" href="#/porras/nueva" aria-label="Nueva porra">${icono('mas')}</a></header>
      <div style="display:flex;flex-direction:column;gap:4px"><h1 class="pr-titulo">Porras</h1><span class="pr-lema">Solo por honor. Gana quien acierte o quien más se acerque.</span></div>
      ${SECCIONES.map(() => html`<section class="pr-sec" hidden><div class="pr-tit"></div><div class="pr-lista"></div></section>`)}<div data-vacia></div></div>`);
  // Cada seccion repinta solo los boletos que cambian.
  const secciones = [...raiz.querySelectorAll('.pr-sec')].map((sec) => ({ sec, tit: hueco(sec.firstElementChild),
    lista: porLotes(sec.lastElementChild, { plantilla: boleto, lote: 10, alCrear: (l) => l.forEach(ajustar) }) }));
  const vacia = hueco(raiz.querySelector('[data-vacia]'));
  function dibujar() {
    if (!vivo) return;
    const l = datos.todas();
    SECCIONES.forEach(([e, n], i) => {
      const { sec, tit, lista } = secciones[i], ps = l?.filter((p) => datos.estado(p) === e) ?? [];
      const corta = (e === 'resuelta' || e === 'cancelada') && ps.length > POCAS && !todas.has(e);
      sec.hidden = !ps.length;
      tit(html`<h2 class="pr-etq">${n} · ${ps.length}</h2>
          ${corta ? html`<button type="button" data-todas="${e}">Ver todas</button>` : e === 'resuelta' ? html`<a href="#/porras/clasificacion">Cuadro de honor</a>` : ''}`);
      lista.poner(corta ? ps.slice(0, POCAS) : ps);
    });
    vacia(html`${l && !l.length && html`<div class="pr-papel"><p class="pr-vacio"><b>Aún no hay porras</b>Abre la primera con el botón +: una pregunta, una fecha límite y a apostar.</p></div>`}
      ${!l && html`<p class="pr-vacio">${fallo ? 'No se ha podido cargar. Se intentará otra vez al recuperar la conexión.' : 'Cargando…'}</p>`}`);
  }
  function boleto(p) {
    const e = datos.estado(p), mia = datos.miApuesta(p.id);
    let matriz, estado;
    if (e === 'abierta') {
      const c = cuentaAtras(p.cierre);
      matriz = html`<div class="pr-matriz${c.urgente ? ' urgente' : ''}"><span class="pr-etq">Cierra en</span><big>${c.grande}</big>${c.chico && html`<small>${c.chico}</small>`}</div>`;
      estado = mia ? html`<i class="tinta">${icono('hecho', 13)}Has apostado</i>` : html`<i class="rojo">${icono('lapiz', 13)}Sin apostar</i>`;
    } else if (e === 'resuelta') {
      const g = p.ganadores, r = g.length ? datos.ranking(p).find((a) => a.gana) : null;
      const dijo = !r ? '' : p.tipo === 'opcion' ? (g.length > 1 ? 'acertaron' : 'acertó')
        : p.tipo === 'fecha' ? (r.dist === 0 ? 'día exacto' : `a ${r.dist === 1 ? '1 día' : `${r.dist} días`}`)
          : `dijo ${datos.texto(p, r)} · fueron ${datos.texto(p, datos.resultado(p))}`;
      matriz = g.length ? html`<div class="pr-matriz"><span class="pr-caras">${g.slice(0, 3).map((u) => cara(u, 40))}</span>
          <b data-ajusta="10">${g.length === 1 ? `Gana ${nombreDe(g[0])}` : `Ganan ${g.length}`}</b><small class="dijo" data-ajusta="8">${dijo}</small></div>`
        : html`<div class="pr-matriz">${sello('resuelta')}<small class="dijo">${p.apuestas ? 'nadie acertó' : 'nadie apostó'}</small></div>`;
      estado = html`<i class="rojo">Resuelta</i>`;
    } else {
      matriz = html`<div class="pr-matriz">${sello(e)}</div>`;
      estado = e === 'cerrada' ? html`<i class="azul">Falta el resultado</i>` : html`<i class="gris">Cancelada</i>`;
    }
    return html`<a class="pr-boleto" href="#/porras/${p.id}">${matriz}
      <div class="pr-cuerpo"><span class="pr-num">${TIPOS[p.tipo]}${p.visibilidad === 'personas' ? ' · Privada' : ''} · ${fechaSello(p.creado_en, false)}</span><b>${p.pregunta}</b>
        <div class="pr-pie">${cara(p.creador, 22)}<span class="n">${p.apuestas === 1 ? '1 apuesta' : `${p.apuestas} apuestas`}</span>${estado}</div></div></a>`;
  }
  const pulsar = (e) => {
    const b = e.target.closest('[data-todas]');
    if (b) { todas.add(b.dataset.todas); dibujar(); }
  };
  raiz.addEventListener('click', pulsar);
  dibujar();
  const fin = ajustarSiempre(raiz);
  datos.cargarCache().then(dibujar);
  datos.refrescar().catch(() => { fallo = true; dibujar(); });
  const t = cada(60e3, dibujar); // solo para la cuenta atras
  const q = [datos.alCambiar(dibujar), gentes.alCambiar(dibujar), datos.enDirecto(() => {})];
  return () => { vivo = false; t(); fin(); secciones.forEach((s) => s.lista.fin()); raiz.removeEventListener('click', pulsar); q.forEach((f) => f()); };
}

export function montarClasificacion(raiz) {
  let l = null, fallo = null, vivo = true;
  function dibujar() {
    if (!vivo) return;
    let puesto = 0;
    const filas = (l ?? []).map((r, i) => {
      if (i === 0 || r.victorias !== l[i - 1].victorias) puesto = i + 1;
      return { ...r, puesto };
    });
    const resueltas = (datos.todas() ?? []).filter((p) => p.estado === 'resuelta');
    const primera = resueltas.length ? new Date(Math.min(...resueltas.map((p) => +new Date(p.resuelta_en ?? p.creado_en)))) : null;
    const podio = filas.filter((r) => r.victorias > 0).slice(0, 3);
    const ALTO = [128, 96, 76];
    pintar(raiz, html`<div class="pagina po">${cabecera('Clasificación')}
      <div style="display:flex;flex-direction:column;gap:4px"><h1 class="pr-titulo" style="font-size:44px">Cuadro de honor</h1>
        <span class="pr-lema">${resueltas.length === 1 ? '1 porra resuelta' : `${resueltas.length} porras resueltas`}${primera ? ` desde ${primera.toLocaleDateString('es-ES', { month: 'long', year: primera.getFullYear() === new Date().getFullYear() ? undefined : 'numeric' })}` : ''}. Si hay empate, ganan todos.</span></div>
      ${podio.length > 0 && html`<div class="pr-podio">${[1, 0, 2].map((i) => podio[i] ? html`<div>${cara(podio[i].usuario, i === 0 ? 64 : 50)}<b data-ajusta="11">${nombreDe(podio[i].usuario)}</b>
          <div class="pr-peana" style="--c:${gentes.colorDe(podio[i].usuario)};height:${ALTO[i]}px"><big>${podio[i].victorias}</big><small>${podio[i].victorias === 1 ? 'victoria' : 'victorias'}</small><i>${podio[i].puesto}º</i></div></div>` : html`<div></div>`)}</div>`}
      <div class="pr-papel" style="padding:16px;gap:8px"><div class="pr-tit"><h2 class="pr-etq">Victorias por persona</h2><span class="pr-nota">ganadas / jugadas</span></div>
        <ol class="pr-filas pr-honor">${filas.map((r) => html`<li><span class="pos">${r.puesto}</span>${cara(r.usuario, 30)}<span class="quien">${nombreDe(r.usuario)}</span>
          <span class="palotes">${palotes(r.victorias)}</span><span class="cuenta">${r.victorias}/${r.jugadas}</span></li>`)}</ol>
        ${l && !l.length && html`<p class="pr-vacio">Cuando se resuelva la primera porra, aquí saldrá quién va ganando.</p>`}
        ${!l && html`<p class="pr-vacio">${fallo ?? 'Cargando…'}</p>`}</div></div>`);
    ajustar(raiz);
  }
  const pulsar = (e) => { if (e.target.closest('[data-volver]')) volver('#/porras'); };
  raiz.addEventListener('click', pulsar);
  cache.leer('porras-clas').then((g) => { if (g && !l) { l = g; dibujar(); } });
  const cargar = () => datos.clasificacion().then((r) => { l = r; fallo = null; cache.guardar('porras-clas', r); dibujar(); }).catch((x) => { fallo = mensaje(x); dibujar(); });
  dibujar(); cargar();
  datos.cargarCache().then(dibujar);
  const fin = ajustarSiempre(raiz);
  const q = [gentes.alCambiar(dibujar), datos.alCambiar(dibujar), datos.enDirecto(cargar)];
  return () => { vivo = false; fin(); raiz.removeEventListener('click', pulsar); q.forEach((f) => f()); };
}
