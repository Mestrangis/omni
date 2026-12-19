// Una plantilla: mi version (se arrastra o se toca), la del grupo y la de cada uno.
import { html, pintar, crear } from '../../core/html.js';
import { abrirCapa, aviso, confirmar, vibrar } from '../../core/ui.js';
import { mensaje, miId } from '../../core/nube.js';
import * as gentes from '../../core/gente.js';
import * as avisos from '../../core/avisos.js';
import { volver } from '../../app.js';
import * as datos from './datos.js';
import { cabecera, icono, ficha, tablero, hojaVotos, color, tamanos, tamano, ponerTamano, pixeles } from './piezas.js';
import { arrastrable } from './arrastre.js';

export function montar(raiz, id) {
  let vivo = true, vista = null, quien = null, comparar = false, t = 54, cargada = false, fallo = false, enviando = false, reloj = 0;
  pintar(raiz, html`<div class="pagina tl"><div data-p="cab" class="tl-parte"></div><div data-p="caras" class="tl-parte"></div><div data-p="tabla" class="tl-parte tl-mesa"></div></div>`);
  const parte = (n) => raiz.querySelector(`[data-p="${n}"]`), puestas = {};
  const rueda = { caras: '.tl-caras', tabla: '.tl-bandeja .tl-zona' };
  // Solo se toca lo que cambia, para que no parpadeen las fotos ni se pierda por donde iba cada fila.
  const poner = (n, h) => {
    const s = String(h);
    if (puestas[n] === s) return;
    puestas[n] = s;
    const x = rueda[n] && raiz.querySelector(rueda[n])?.scrollLeft;
    parte(n).innerHTML = s;
    if (x) { const y = raiz.querySelector(rueda[n]); if (y) y.scrollLeft = x; }
  };
  const cerrado = (d) => html`<div class="tl-cerrojo">${icono('candado', 30)}${d.ver_otros === 'cierre' ? html`<b>Se verá al cerrar</b><span>${datos.cierre(d)}. Hasta entonces, cada uno solo ve la suya.</span>`
    : html`<b>Primero, la tuya</b><span>Envía tu versión y verás la del grupo y las de los demás.</span>`}${vista !== 'mia' && !datos.enviada(d) && html`<button type="button" class="tl-btn" data-vista="mia">Ir a mi versión</button>`}</div>`;

  function dibujar() {
    if (!vivo || arrastre.activo) return;
    const d = datos.detalle(id);
    if (!d) {
      poner('cab', cabecera('Tier list')); poner('caras', '');
      return poner('tabla', html`<p class="tl-vacio">${cargada ? 'Esta tier list no existe o no es para ti.' : fallo ? 'No se ha podido cargar. Comprueba la conexión.' : 'Cargando\u2026'}</p>`);
    }
    const fin = datos.cerrada(d), gestiona = datos.gestiona(d);
    vista ??= fin && !datos.enviada(d) ? 'grupo' : 'mia';
    const boton = (v, n) => html`<button type="button" data-vista="${v}" aria-pressed="${String(v === vista)}">${n}</button>`;
    poner('cab', html`${cabecera(d.titulo, html`${gestiona && html`<a class="tl-redondo" href="#/tierlists/${id}/editar" aria-label="Editar la plantilla">${icono('lapiz')}</a>`}
        <a class="tl-redondo" href="#/tierlists/${id}/comentarios" aria-label="Comentarios: ${d.comentarios_n}">${icono('comentarios')}${d.comentarios_n > 0 && html`<b>${d.comentarios_n}</b>`}</a>`)}
      <div class="tl-chips" role="group" aria-label="Qué versión ver">${boton('mia', 'Mi versión')}${boton('grupo', 'Del grupo')}${boton('otros', 'De otros')}</div>
      <p class="tl-dato">${d.descripcion && html`<span>${d.descripcion}</span>`}${d.creador ? `De ${d.creador === miId() ? 'ti' : gentes.nombreDe(d.creador)} \u00b7 ` : ''}${datos.cierre(d)}${d.visibilidad === 'personas' ? ' \u00b7 la ven solo algunos' : ''}</p>
      ${!gestiona && d.abierta && !fin && html`<a class="tl-suelto" href="#/tierlists/${id}/anadir">${icono('mas', 14)}Añadir elementos</a>`}
      ${(vista === 'mia' || d.ve_resto) && tamanos()}`);
    clearTimeout(reloj);
    const queda = d.cierra_en ? new Date(d.cierra_en) - Date.now() : 0;
    if (queda > 0 && queda < 864e5) reloj = setTimeout(() => { datos.refrescarDetalle(id).catch(console.warn); dibujar(); }, queda + 1500); // al cerrarse se abre lo de los demas
    t = pixeles();
    parte('tabla').dataset.tam = tamano();
    parte('tabla').style.setProperty('--tam', `${t}px`);
    const porId = new Map(d.elementos.map((e) => [e.id, e]));
    if (vista !== 'otros') poner('caras', '');
    if (vista === 'mia') mia(d, porId, fin); else if (!d.ve_resto) { poner('caras', ''); poner('tabla', cerrado(d)); } else if (vista === 'grupo') grupo(d, porId); else otros(d, porId);
  }
  function mia(d, porId, fin) {
    const v = datos.mia(d), ya = datos.colocados(v), sueltos = d.elementos.filter((e) => !ya.has(e.id)), total = d.elementos.length, enviada = datos.enviada(d);
    const tabla = tablero(d.niveles, (n) => (v[n.id] ?? []).map((e) => ficha(porId.get(e), { t })), fin ? '' : 'Suelta aquí');
    if (fin) return poner('tabla', html`<p class="tl-cinta">${enviada ? 'Cerrada: ya no se puede cambiar.' : 'Se cerró sin que enviaras la tuya, así que no cuenta.'}</p>${tabla}`);
    poner('tabla', html`${tabla}<div class="tl-bandeja"><span class="tl-tirador"></span>
      <div class="tl-linea"><b>${sueltos.length ? `Sin colocar \u00b7 ${sueltos.length}` : enviada ? 'Versión enviada' : 'Todo colocado'}</b><small role="status">${sueltos.length ? `${ya.size} de ${total} colocados` : datos.estadoGuardado(id)}</small></div>
      <div class="tl-zona" data-zona="">${sueltos.map((e) => ficha(e, { t: t + 4 }))}${!sueltos.length && html`<small>${enviada ? 'Puedes seguir cambiándola: se guarda sola.' : 'Repásala y envíala. Podrás cambiarla después.'}</small>`}</div>
      ${(!enviada || sueltos.length > 0) && html`<div class="tl-botones">${sueltos.length > 0 && html`<button type="button" class="tl-btn claro" data-azar>Al azar</button>`}
        ${!enviada && html`<button type="button" class="tl-btn" data-enviar ${sueltos.length || enviando ? 'disabled' : ''}>${sueltos.length ? 'Enviar cuando estén todos' : enviando ? 'Enviando\u2026' : 'Enviar'}</button>`}</div>`}</div>`);
  }
  function grupo(d, porId) {
    const con = new Set(d.grupo.map((g) => g.elemento)), sin = d.elementos.filter((e) => !con.has(e.id)), pol = d.grupo.filter((g) => g.polemico).length;
    const una = (g) => ficha(porId.get(g.elemento), { t, marca: datos.decimal(g.media), dice: `media ${datos.decimal(g.media)}, ${g.votos === 1 ? '1 voto' : `${g.votos} votos`}`, polemico: g.polemico });
    poner('tabla', html`<div class="tl-rotulo"><h2>Tier del grupo</h2><p>${d.enviados.length} de ${d.votantes.length} han votado${datos.cerrada(d) ? '' : ' \u00b7 se actualiza con cada voto'}</p></div>
      ${pol > 0 && html`<p class="tl-alerta"><i>!</i><span>${pol === 1 ? '1 polémico: hay mucha diferencia entre votos. Tócalo' : `${pol} polémicos: hay mucha diferencia entre votos. Tócalos`} para ver quién puso qué.</span></p>`}
      ${d.enviados.length ? html`${tablero(d.niveles, (k) => d.grupo.filter((g) => g.nivel === k.id && porId.has(g.elemento)).map(una))}
        ${sin.length > 0 && html`<div class="tl-sueltos"><b>Sin votos \u00b7 ${sin.length}</b><div>${sin.map((e) => ficha(e, { t }))}</div></div>`}` : html`<p class="tl-vacio">Todavía no ha votado nadie.</p>`}`);
  }
  function otros(d, porId) {
    const l = d.votantes.filter((u) => u !== miId()).sort((a, b) => datos.enviada(d, b) - datos.enviada(d, a) || gentes.nombreDe(a).localeCompare(gentes.nombreDe(b), 'es'));
    if (!l.includes(quien) || !datos.enviada(d, quien)) quien = l.find((u) => datos.enviada(d, u)) ?? null;
    poner('caras', html`<div class="tl-caras" role="group" aria-label="De quién es la versión">${l.map((u) => { const ya = datos.enviada(d, u); return html`<button type="button" ${ya ? html`data-quien="${u}"` : 'disabled'} aria-pressed="${String(u === quien)}" aria-label="${gentes.nombreDe(u)}${ya ? '' : ', aún no ha votado'}">${gentes.avatar(u, 46)}<span>${gentes.nombreDe(u)}</span></button>`; })}</div>`);
    if (!quien) return poner('tabla', html`<p class="tl-vacio">Todavía no ha votado nadie más.</p>`);
    const v = datos.version(d, quien), mio = datos.mia(d), ya = datos.colocados(v), sueltos = d.elementos.filter((e) => !ya.has(e.id)), puedo = datos.colocados(mio).size > 0, nombre = gentes.nombreDe(quien);
    const donde = (x, e) => d.niveles.findIndex((n) => x[n.id]?.includes(e));
    const una = (e) => {
      const a = donde(mio, e), n = comparar && puedo && a >= 0 ? a - donde(v, e) : 0, k = Math.abs(n);
      return ficha(porId.get(e), n ? { t, marca: `${n > 0 ? '\u2191' : '\u2193'}${k}`, dice: `${k === 1 ? '1 tier' : `${k} tiers`} más ${n > 0 ? 'arriba' : 'abajo'} que en la tuya` } : { t });
    };
    poner('tabla', html`<div class="tl-linea"><h2>La de ${nombre}</h2>${puedo && html`<label class="tl-compara"><span id="tl-comp">Comparar con la mía</span><button type="button" role="switch" aria-labelledby="tl-comp" aria-checked="${String(comparar)}" data-comparar><i></i></button></label>`}</div>
      ${tablero(d.niveles, (n) => (v[n.id] ?? []).filter((e) => porId.has(e)).map(una))}
      ${sueltos.length > 0 && html`<div class="tl-sueltos"><b>Sin colocar \u00b7 ${sueltos.length}</b><div>${sueltos.map((e) => ficha(e, { t }))}</div></div>`}
      <p class="tl-dato">${comparar && puedo ? `La flecha dice si ${nombre} lo pone más arriba (\u2191) o más abajo (\u2193) que tú, y cuántas tiers. ` : ''}${l.some((u) => !datos.enviada(d, u)) ? 'Los atenuados aún no han votado.' : ''}</p>`);
  }

  // Menu rapido: un globo junto al elemento que lo manda al final de una tier.
  function menu(d, e, boton) {
    const v = datos.mia(d), en = d.niveles.find((n) => v[n.id]?.includes(e.id))?.id ?? '', r = boton.getBoundingClientRect();
    const el = crear(html`<div class="tl-velo-globo"><div class="tl-globo" role="dialog" aria-modal="true" aria-label="Mandar ${datos.nombreEl(e)} a una tier"><p><b>Mandar ${datos.nombreEl(e)} a</b><small>Mantén pulsado para arrastrar</small></p>
      <div>${d.niveles.map((n) => html`<button type="button" data-a="${n.id}" class="${n.nombre.length > 3 ? 'larga' : ''}" aria-pressed="${String(n.id === en)}" style="${color(n.color)}">${n.nombre}</button>`)}</div>
      ${(en || (!datos.gestiona(d) && e.autor === miId())) && html`<footer>${en && html`<button type="button" data-a="">Dejar sin colocar</button>`}${!datos.gestiona(d) && e.autor === miId() && html`<button type="button" data-quitar>Quitar de la lista</button>`}</footer>`}<i></i></div></div>`);
    const capa = abrirCapa(el), globo = el.firstElementChild, g = globo.getBoundingClientRect();
    const x = Math.max(12, Math.min(innerWidth - g.width - 12, r.left + r.width / 2 - g.width / 2)), arriba = r.top - g.height - 14 > 12;
    globo.style.cssText = `left:${x}px;top:${arriba ? r.top - g.height - 14 : Math.min(innerHeight - g.height - 12, r.bottom + 14)}px;--x:${Math.max(18, Math.min(g.width - 18, r.left + r.width / 2 - x))}px`;
    globo.classList.add(arriba ? 'arriba' : 'abajo');
    el.addEventListener('click', async (z) => {
      const b = z.target.closest('[data-a]'), quitar = z.target.closest('[data-quitar]');
      if (z.target === el || b || quitar) capa.cerrar();
      const ahora = datos.detalle(id);
      if (b && ahora && b.dataset.a !== en) { vibrar(10); datos.ponerMia(id, datos.mover(datos.mia(ahora), e.id, b.dataset.a)); }
      if (quitar && await confirmar('¿Quitar el elemento?', `«${datos.nombreEl(e)}» desaparecerá de las versiones de todos.`, 'Quitar')) datos.borrarElemento(id, e.id).catch((y) => aviso(mensaje(y)));
    });
  }
  function alAzar(d) {
    let v = datos.mia(d);
    const ya = datos.colocados(v), faltan = d.elementos.filter((e) => !ya.has(e.id)).map((e) => e.id);
    for (let i = faltan.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [faltan[i], faltan[j]] = [faltan[j], faltan[i]]; }
    for (const e of faltan) v = datos.mover(v, e, d.niveles[Math.floor(Math.random() * d.niveles.length)].id);
    vibrar(15);
    datos.ponerMia(id, v);
  }
  const pulsar = async (e) => {
    const en = (q) => e.target.closest(q), d = datos.detalle(id);
    if (en('[data-volver]')) return volver('#/tierlists');
    if (!d) return;
    if (en('[data-vista]')) { vista = en('[data-vista]').dataset.vista; return dibujar(); }
    if (en('[data-tam-a]')) { ponerTamano(en('[data-tam-a]').dataset.tamA); return dibujar(); }
    if (en('[data-quien]')) { quien = en('[data-quien]').dataset.quien; return dibujar(); }
    if (en('[data-comparar]')) { comparar = !comparar; return dibujar(); }
    if (en('[data-azar]')) return alAzar(d);
    if (en('[data-enviar]')) {
      if (enviando) return;
      enviando = true; dibujar();
      try { await datos.enviar(id); vibrar(20); aviso('Versión enviada'); if (vivo && datos.detalle(id)?.ve_resto) { vista = 'grupo'; scrollTo(0, 0); } }
      catch (x) { aviso(mensaje(x)); datos.refrescarDetalle(id).catch(() => {}); } finally { enviando = false; dibujar(); }
      return;
    }
    const b = en('[data-el]'), x = b && d.elementos.find((k) => k.id === b.dataset.el);
    if (x && vista === 'mia' && !datos.cerrada(d)) menu(d, x, b); else if (x && d.ve_resto) hojaVotos(d, x);
  };
  const arrastre = arrastrable(raiz, () => { const d = datos.detalle(id); return vista === 'mia' && !!d && !datos.cerrada(d) && !enviando; }, (e, zona, k, cambia) => {
    const d = datos.detalle(id);
    puestas.tabla = null; // el arrastre ha tocado la pantalla
    if (cambia && d && (zona || datos.colocados(datos.mia(d)).has(e))) datos.ponerMia(id, datos.mover(datos.mia(d), e, zona, k));
    dibujar();
  });
  raiz.addEventListener('click', pulsar);
  dibujar();
  avisos.ver(id);
  datos.cargarCache(id).then(() => datos.refrescarDetalle(id)).then(() => { cargada = true; dibujar(); }, () => { fallo = true; dibujar(); });
  const q = [datos.alCambiar(dibujar), gentes.alCambiar(dibujar), datos.enDirecto(id), avisos.alCambiar(() => { if (avisos.sinVer(id)) avisos.ver(id); })];
  return () => { vivo = false; clearTimeout(reloj); q.forEach((f) => f()); arrastre.fin(); raiz.removeEventListener('click', pulsar); };
}
