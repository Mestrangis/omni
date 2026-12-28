// Una plantilla: mi version (se arrastra o se toca), la del grupo y la de cada uno.
import { html, pintar, crear } from '../../core/html.js';
import { aviso, confirmar, vibrar } from '../../core/ui.js';
import { mensaje, miId } from '../../core/nube.js';
import * as gentes from '../../core/gente.js';
import * as avisos from '../../core/avisos.js';
import { volver } from '../../app.js';
import * as datos from './datos.js';
import { teclaLibre } from '../../core/pc.js';
import { montar as montarCharla } from './comentarios.js';
import * as novedades from '../../core/novedades.js';
import { cabecera, icono, ficha, fichita, tablero, tierDeTecla, enBoton, conTexto, hojaTier, detalleVotos, votosTexto, color, tamanos, tamano, ponerTamano, pixeles } from './piezas.js';
import { arrastrable } from './arrastre.js';
import { abrirVisor } from './visor.js';
import { abrir as abrirAnadir } from './anadir.js';
import { esperar } from '../../core/espera.js';
import { apuntar } from '../../core/rutas.js';
import * as coincidir from './coincidir.js';

const ANADIR = html`<button type="button" class="tl-btn claro tl-mas" data-anadir>${icono('mas', 16)}Añadir elemento</button>`;
let pareja = false; // en el PC, la mia y la otra lado a lado
// ancho: en el PC, con la bandeja, el detalle del elemento elegido o los comentarios en una columna a la derecha.
export function montar(raiz, id, { ancho = false, charla = false, coincide = false, con = '' } = {}) {
  let vivo = true, vista = coincide ? 'coincide' : null, finCoin = null, falloCon = false, listo = 0, quien = null, comparar = false, t = 54, cargada = false, fallo = false, enviando = false, quitando = false, reloj = 0;
  let elegido = null, panel = charla ? 'charla' : 'cosa', finCharla = null, globo = null, visor = null;
  pintar(raiz, html`<div class="pagina tl${ancho ? ' tl-pc-centro' : ''}"><div data-p="cab" class="tl-parte"></div><div data-p="caras" class="tl-parte"></div><div data-p="tabla" class="tl-parte tl-mesa"></div></div>${ancho && html`<aside class="tl tl-pc-lado"><div data-p="pestanas" class="tl-parte"></div><div data-p="bandeja" class="tl-parte tl-mesa"></div><div data-p="cosa" class="tl-parte tl-pc-cosa"></div><div class="tl-pc-charla" hidden></div></aside>`}`);
  const parte = (n) => raiz.querySelector(`[data-p="${n}"]`), puestas = {};
  const rueda = { caras: '.tl-caras', tabla: '.tl-bandeja:not(.tl-pc-bandeja) .tl-zona', bandeja: '.tl-pc-bandeja .tl-zona' };
  // Solo se toca lo que cambia, para que no parpadeen las fotos ni se pierda por donde iba cada fila.
  const poner = (n, h) => {
    const s = String(h);
    if (puestas[n] === s) return;
    puestas[n] = s;
    const z = rueda[n] && raiz.querySelector(rueda[n]), x = z?.scrollLeft, y0 = z?.scrollTop;
    parte(n).innerHTML = s;
    if (x || y0) { const y = raiz.querySelector(rueda[n]); if (y) { y.scrollLeft = x; y.scrollTop = y0; } }
  };
  const cerrado = (d) => html`<div class="tl-cerrojo">${icono('candado', 30)}${d.ver_otros === 'cierre' ? html`<b>Se verá al cerrar</b><span>${datos.cierre(d)}. Hasta entonces, cada uno solo ve la suya.</span>`
    : html`<b>Primero, la tuya</b><span>Envía tu versión y verás la del grupo y las de los demás.</span>`}${vista !== 'mia' && !datos.enviada(d) && html`<button type="button" class="tl-btn" data-vista="mia">Ir a mi versión</button>`}</div>`;

  function dibujar() {
    if (!vivo || arrastre.activo) return;
    pintarTodo();
    if (ancho) { marcar(); if (globo && !globo.de.isConnected) quitarGlobo(); }
  }
  function pintarTodo() {
    const d = datos.detalle(id);
    if (!d) {
      poner('cab', cabecera('Tier list')); poner('caras', '');
      return poner('tabla', html`<p class="tl-vacio">${cargada ? 'Esta tier list no existe o no es para ti.' : fallo ? 'No se ha podido cargar. Comprueba la conexión.' : esperar()}</p>`);
    }
    const fin = datos.cerrada(d), gestiona = datos.gestiona(d);
    if (elegido && !d.elementos.some((e) => e.id === elegido)) elegido = null;
    vista ??= fin && !datos.enviada(d) ? 'grupo' : 'mia';
    const boton = (v, n) => html`<button type="button" data-vista="${v}" aria-pressed="${String(v === vista)}">${n}</button>`;
    poner('cab', html`${cabecera(d.titulo, html`${gestiona && html`<a class="tl-redondo" href="#/tierlists/${id}/editar" aria-label="Editar la plantilla">${icono('lapiz')}</a>`}
        <a class="tl-redondo" href="#/tierlists/${id}/comentarios" aria-label="Comentarios: ${d.comentarios_n}">${icono('comentarios')}${d.comentarios_n > 0 && html`<b class="${d.comentarios?.some((c) => novedades.es(c.id)) ? 'con-nuevo' : ''}">${d.comentarios_n}</b>`}</a>`)}
      <div class="tl-chips tl-vistas" role="group" aria-label="Qué versión ver">${boton('mia', 'Mi versión')}${boton('grupo', 'Del grupo')}${boton('otros', 'De otros')}${boton('coincide', 'Coincidencias')}</div>
      <p class="tl-dato">${d.descripcion && html`<span>${d.descripcion}</span>`}${d.creador ? `De ${d.creador === miId() ? 'ti' : gentes.nombreDe(d.creador)} \u00b7 ` : ''}${datos.cierre(d)}${d.visibilidad === 'personas' ? ' \u00b7 la ven solo algunos' : ''}</p>
      ${!ancho && vista === 'mia' && datos.puedeAnadir(d) && ANADIR}
      ${(vista === 'mia' || d.ve_resto && vista !== 'coincide') && tamanos()}`);
    clearTimeout(reloj);
    const queda = d.cierra_en ? new Date(d.cierra_en) - Date.now() : 0;
    if (queda > 0 && queda < 864e5) reloj = setTimeout(() => { datos.refrescarDetalle(id).catch(console.warn); dibujar(); }, queda + 1500 + Math.random() * 3000); // al cerrarse se abre lo de los demas
    t = pixeles();
    parte('tabla').dataset.tam = tamano();
    parte('tabla').style.setProperty('--tam', `${t}px`);
    const porId = new Map(d.elementos.map((e) => [e.id, e]));
    if (ancho) columna(d, porId, fin);
    if (vista !== 'otros') poner('caras', '');
    if (vista !== 'coincide') { finCoin?.(); finCoin = null; }
    if (vista === 'mia') mia(d, porId, fin); else if (vista === 'coincide') coinciden(d, fin); else if (!d.ve_resto) { poner('caras', ''); poner('tabla', cerrado(d)); } else if (vista === 'grupo') grupo(d, porId); else otros(d, porId);
  }
  function mia(d, porId, fin) {
    const v = datos.mia(d), ya = datos.colocados(v), sueltos = d.elementos.filter((e) => !ya.has(e.id)), enviada = datos.enviada(d);
    const tabla = tablero(d.niveles, (n) => (v[n.id] ?? []).map((e) => ficha(porId.get(e), { t })), fin ? '' : 'Suelta aquí');
    if (fin || ancho) return poner('tabla', html`${fin && html`<p class="tl-cinta">${enviada ? 'Cerrada: ya no se puede cambiar.' : 'Se cerró sin que enviaras la tuya, así que no cuenta.'}</p>`}${tabla}`);
    poner('tabla', html`${tabla}${bandeja(d, v, ya, sueltos)}`);
  }
  function bandeja(d, v, ya, sueltos) {
    const total = d.elementos.length, enviada = datos.enviada(d);
    return html`<div class="tl-bandeja${ancho ? ' tl-pc-bandeja' : ''}"><span class="tl-tirador"></span>
      <div class="tl-linea"><b>${sueltos.length ? `Sin colocar \u00b7 ${sueltos.length}` : enviada ? 'Versión enviada' : 'Todo colocado'}</b><small role="status">${sueltos.length ? `${ya.size} de ${total} colocados` : datos.estadoGuardado(id)}</small></div>
      ${ancho && datos.puedeAnadir(d) && ANADIR}
      <div class="tl-zona" data-zona="">${sueltos.map((e) => ficha(e, { t: ancho ? Math.round(t * 0.85) : t + 4 }))}${!sueltos.length && html`<small>${enviada ? 'Puedes seguir cambiándola: se guarda sola.' : 'Repásala y envíala. Podrás cambiarla después.'}</small>`}</div>
      ${(!enviada || sueltos.length > 0) && html`<div class="tl-botones">${sueltos.length > 0 && html`<button type="button" class="tl-btn claro" data-azar>Al azar</button>`}
        ${!enviada && html`<button type="button" class="tl-btn" data-enviar ${sueltos.length || enviando ? 'disabled' : ''}>${sueltos.length ? 'Enviar cuando estén todos' : enviando ? 'Enviando\u2026' : 'Enviar'}</button>`}</div>`}</div>`;
  }
  // Con quien coincido. En el PC, la comparacion al lado; en el movil se abre en su pantalla.
  function coinciden(d, fin) {
    if (!datos.enviada(d)) return poner('tabla', fin ? html`<p class="tl-vacio">Se cerró sin que enviaras la tuya, así que no hay con qué comparar.</p>`
      : html`<div class="tl-cerrojo">${icono('candado', 30)}<b>Primero, la tuya</b><span>Envía tu versión y verás con quién coincides más.</span><button type="button" class="tl-btn" data-vista="mia">Ir a mi versión</button></div>`);
    if (!d.ve_resto) return poner('tabla', cerrado(d));
    const l = datos.coincidencias(id);
    if (!finCoin) { falloCon = false; finCoin = datos.seguirCoinciden(id, () => { falloCon = true; dibujar(); }); }
    if (!l) return poner('tabla', falloCon ? html`<p class="tl-vacio">No se ha podido cargar. Comprueba la conexión.</p>` : esperar());
    if (!ancho) return poner('tabla', html`<div class="tc">${coincidir.gente(d, l)}</div>`);
    const x = l.find((k) => k.u === con && !k.faltan) ?? l.find((k) => !k.faltan);
    poner('tabla', html`<div class="tc tc-pc"><div class="tc-lista">${coincidir.gente(d, l, { ancho, elegida: x?.u })}</div>${x && html`<div class="tc-dentro">${coincidir.comparacion(d, x, { ancho })}</div>`}</div>`);
    if (x) { clearTimeout(listo); listo = coincidir.preparar(d, x); }
  }
  const donde = (d, x, e) => d.niveles.findIndex((n) => x[n.id]?.includes(e));
  // Cuantas tiers mas arriba o mas abajo que en la mia esta un elemento que en la otra va en la tier "ahi".
  function diferencia(d, mio, e, ahi) {
    const a = donde(d, mio, e), n = a >= 0 && ahi >= 0 ? a - ahi : 0, k = Math.abs(n);
    return n ? { marca: `${n > 0 ? '\u2191' : '\u2193'}${k}`, dice: `${k === 1 ? '1 tier' : `${k} tiers`} más ${n > 0 ? 'arriba' : 'abajo'} que en la tuya` } : {};
  }
  const aLado = (mio) => datos.colocados(mio).size > 0 && html`<label class="tl-compara"><span id="tl-par">Lado a lado con la mía</span><button type="button" role="switch" aria-labelledby="tl-par" aria-checked="${String(pareja)}" data-pareja><i></i></button></label>`;
  const enPareja = (d, porId, mio, t, titulo, otra) => html`<div class="tl-pareja"><section><h3>La mía</h3>${tablero(d.niveles, (n) => (mio[n.id] ?? []).filter((e) => porId.has(e)).map((e) => ficha(porId.get(e), { t })))}</section><section><h3>${titulo}</h3>${otra}</section></div>`;

  // PC: la columna de la derecha ------------------------------------------
  function columna(d, porId, fin) {
    const mia = vista === 'mia' && !fin, v = datos.mia(d), ya = datos.colocados(v), sueltos = d.elementos.filter((e) => !ya.has(e.id)), e = elegido && porId.get(elegido);
    const boton = (p, n, c) => html`<button type="button" data-panel="${p}" aria-pressed="${String(p === panel)}">${n}${c > 0 && html`<b>${c}</b>`}</button>`;
    poner('pestanas', html`<div class="tl-chips" role="group" aria-label="Qué ver al lado">${mia ? boton('cosa', 'Sin colocar', sueltos.length) : boton('cosa', 'Elemento')}${boton('charla', 'Comentarios', d.comentarios_n)}</div>`);
    const $charla = raiz.querySelector('.tl-pc-charla');
    $charla.hidden = panel !== 'charla';
    parte('cosa').hidden = panel === 'charla';
    if (panel === 'charla') finCharla ??= montarCharla($charla, id, { panel: true });
    parte('bandeja').hidden = panel === 'charla';
    parte('bandeja').dataset.tam = tamano();
    parte('bandeja').style.setProperty('--tam', `${Math.round(t * 0.85)}px`);
    poner('bandeja', mia ? bandeja(d, v, ya, sueltos) : '');
    if (!mia) return poner('cosa', e && d.ve_resto ? detalleVotos(d, e) : e ? html`<div class="tl-hoja-cab">${fichita(e, datos.nombreEl(e) ? 60 : 84)}<div>${datos.nombreEl(e) && html`<h2>${datos.nombreEl(e)}</h2>`}</div></div>` : html`<p class="tl-vacio">Haz clic en un elemento para ver ${d.ve_resto ? 'su media y qué puso cada uno' : 'su nombre completo'}.</p>`);
    const en = e && d.niveles.find((n) => v[n.id]?.includes(e.id));
    poner('cosa', html`<section class="tl-pc-uno">${e ? html`<div class="tl-hoja-cab">${fichita(e, 52)}<div>${datos.nombreEl(e) && html`<h2>${datos.nombreEl(e)}</h2>`}<span>${en ? `En ${conTexto(en)}` : 'Sin colocar'}</span></div></div>
        <div class="tl-pc-a">${d.niveles.map((n, i) => html`<button type="button" data-a="${n.id}" class="${n.nombre.length > 3 ? 'larga' : ''}" aria-pressed="${String(n === en)}" title="${n.descripcion ?? ''}" aria-label="Mandar a ${conTexto(n)}" style="${color(n.color)}">${enBoton(n)}${i < 9 && html`<small>${i + 1}</small>`}</button>`)}</div>
        ${(en || datos.puedeQuitar(d, e)) && html`<div class="tl-pc-mas">${en && html`<button type="button" class="tl-suelto" data-a="">Dejar sin colocar</button>`}${datos.puedeQuitar(d, e) && html`<button type="button" class="tl-suelto" data-quitar-el>Quitar de la lista</button>`}</div>`}`
        : html`<p class="tl-dato">Haz clic en un elemento para verlo en grande y votarlo, o arrástralo a su tier.</p>`}</section>
      <p class="tl-pc-teclas"><span><kbd>1</kbd>\u2013<kbd>${Math.min(9, d.niveles.length)}</kbd> o su letra: a esa tier</span><span><kbd>Tab</kbd> siguiente sin colocar</span><span><kbd>Supr</kbd> a la bandeja</span><span><kbd>\u2190</kbd><kbd>\u2191</kbd><kbd>\u2192</kbd><kbd>\u2193</kbd> moverte</span></p>`);
  }
  // Sin repintar: las fotos no parpadean al moverse entre elementos.
  function marcar(ver = false) {
    raiz.querySelectorAll('.tl-el.elegido').forEach((x) => x.classList.remove('elegido'));
    const l = elegido ? raiz.querySelectorAll(`.tl-pc-centro [data-el="${elegido}"], .tl-pc-bandeja [data-el="${elegido}"]`) : [];
    l.forEach((x) => x.classList.add('elegido'));
    if (ver) l[0]?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }
  function elegir(e) { elegido = e; panel = 'cosa'; dibujar(); marcar(true); }
  function mandar(nivel) {
    const d = datos.detalle(id), v = d && datos.mia(d);
    if (!d || !elegido || (nivel ? v[nivel]?.includes(elegido) : !datos.colocados(v).has(elegido))) return;
    datos.ponerMia(id, datos.mover(v, elegido, nivel));
    marcar(true);
  }
  async function quitarEl(d, e) {
    if (quitando) return;
    quitando = true;
    try {
      const n = await datos.votosDe(id, [e.id]);
      if (!(await confirmar('¿Quitar el elemento?', `${datos.nombreEl(e) ? `«${datos.nombreEl(e)}»` : 'Este elemento'} desaparecerá de las versiones de todos.${n ? ` ${n === 1 ? 'Se pierde 1 voto' : `Se pierden ${n} votos`}.` : ' Nadie lo ha votado todavía.'}`, 'Quitar'))) return;
      await datos.borrarElemento(id, e.id);
      aviso('Elemento quitado', { boton: 'Deshacer', alPulsar: () => datos.deshacerBorrado(id, [e.id]).then(() => aviso('Deshecho'), (y) => aviso(mensaje(y))) });
    } catch (y) { aviso(mensaje(y)); } finally { quitando = false; }
  }
  // El elemento que hay al lado del elegido en esa direccion; sin ninguno elegido, el primero.
  function vecino(dx, dy) {
    const l = [...raiz.querySelectorAll('.tl-pc-centro [data-el], .tl-pc-bandeja [data-el]')], yo = l.find((x) => x.dataset.el === elegido);
    if (!yo) return l[0]?.dataset.el;
    const en = (x) => { const r = x.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }, [x0, y0] = en(yo);
    let mejor = null, coste = Infinity;
    for (const x of l) {
      const [a, b] = en(x), va = (a - x0) * dx + (b - y0) * dy, lado = Math.abs((a - x0) * dy) + Math.abs((b - y0) * dx), c = va + lado * 3;
      if (va > 6 && x.dataset.el !== elegido && c < coste) { mejor = x; coste = c; }
    }
    return mejor?.dataset.el;
  }
  const FLECHAS = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
  const tecla = (e) => {
    const d = datos.detalle(id);
    if (!d || !teclaLibre(e) || arrastre.activo) return;
    const fl = FLECHAS[e.key], suyo = document.activeElement === document.body || document.activeElement?.matches('[data-el], [data-a]');
    if (fl) { const x = vecino(...fl); if (x) { e.preventDefault(); elegir(x); } return; }
    if (e.key === 'Escape' && elegido) return elegir(null);
    if (vista !== 'mia' || datos.cerrada(d) || enviando) return;
    if (e.key === 'Tab' && !e.shiftKey && suyo) {
      const ya = datos.colocados(datos.mia(d)), l = d.elementos.filter((x) => !ya.has(x.id)), i = l.findIndex((x) => x.id === elegido);
      if (l.length) { e.preventDefault(); elegir(l[(i + 1) % l.length].id); }
      return;
    }
    if (!elegido) return;
    if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); return mandar(''); }
    const n = tierDeTecla(d.niveles, e.key);
    if (n) { e.preventDefault(); mandar(n.id); }
  };
  // Nombre completo (y, en la del grupo, media y votos) al pasar el raton.
  function quitarGlobo() { globo?.remove(); globo = null; }
  const encima = (e) => {
    const b = e.pointerType === 'mouse' && !e.buttons && e.target.closest('[data-el]'), d = b && !arrastre.activo && datos.detalle(id), x = d && d.elementos.find((k) => k.id === b.dataset.el);
    quitarGlobo();
    if (!x || b.closest('.tl-pc-charla') || (!datos.nombreEl(x) && !(vista === 'grupo' && d.ve_resto))) return;
    const g = vista === 'grupo' && d.ve_resto && d.grupo.find((k) => k.elemento === x.id), r = b.getBoundingClientRect();
    globo = crear(html`<div class="tl-pc-globo" role="tooltip">${datos.nombreEl(x) && html`<b>${datos.nombreEl(x)}</b>`}${vista === 'grupo' && d.ve_resto && html`<span>${g ? `Media ${datos.decimal(g.media)} \u00b7 ${votosTexto(g.votos)}` : 'Sin votos'}</span>`}</div>`);
    globo.de = b;
    document.body.append(globo);
    const a = globo.getBoundingClientRect(), arriba = r.top - a.height - 8;
    globo.style.left = `${Math.max(8, Math.min(innerWidth - a.width - 8, r.left + r.width / 2 - a.width / 2))}px`;
    globo.style.top = `${arriba > 4 ? arriba : r.bottom + 8}px`;
  };

  function grupo(d, porId) {
    const con = new Set(d.grupo.map((g) => g.elemento)), sin = d.elementos.filter((e) => !con.has(e.id)), pol = d.grupo.filter((g) => g.polemico).length;
    const mio = datos.mia(d), dos = ancho && pareja && datos.colocados(mio).size > 0, p = dos ? Math.round(t * 0.75) : t;
    const una = (g) => (dos ? ficha(porId.get(g.elemento), { t: p, ...diferencia(d, mio, g.elemento, d.niveles.findIndex((n) => n.id === g.nivel)) }) : ficha(porId.get(g.elemento), { t, marca: datos.decimal(g.media), dice: `media ${datos.decimal(g.media)}, ${g.votos === 1 ? '1 voto' : `${g.votos} votos`}`, polemico: g.polemico }));
    const suya = () => tablero(d.niveles, (k) => d.grupo.filter((g) => g.nivel === k.id && porId.has(g.elemento)).map(una));
    poner('tabla', html`<div class="tl-rotulo">${ancho ? html`<div class="tl-linea"><h2>Tier del grupo</h2>${aLado(mio)}</div>` : html`<h2>Tier del grupo</h2>`}<p>${d.enviados.length} de ${d.votantes.length} han votado${datos.cerrada(d) ? '' : ' \u00b7 se actualiza con cada voto'}</p></div>
      ${pol > 0 && html`<p class="tl-alerta"><i>!</i><span>${pol === 1 ? '1 polémico: hay mucha diferencia entre votos. Tócalo' : `${pol} polémicos: hay mucha diferencia entre votos. Tócalos`} para ver quién puso qué.</span></p>`}
      ${d.enviados.length ? html`${dos ? enPareja(d, porId, mio, p, 'La del grupo', suya()) : suya()}
        ${sin.length > 0 && html`<div class="tl-sueltos"><b>Sin votos \u00b7 ${sin.length}</b><div>${sin.map((e) => ficha(e, { t }))}</div></div>`}` : html`<p class="tl-vacio">Todavía no ha votado nadie.</p>`}`);
  }
  function otros(d, porId) {
    const l = d.votantes.filter((u) => u !== miId()).sort((a, b) => datos.enviada(d, b) - datos.enviada(d, a) || gentes.nombreDe(a).localeCompare(gentes.nombreDe(b), 'es'));
    if (!l.includes(quien) || !datos.enviada(d, quien)) quien = l.find((u) => datos.enviada(d, u)) ?? null;
    poner('caras', html`<div class="tl-caras" role="group" aria-label="De quién es la versión">${l.map((u) => { const ya = datos.enviada(d, u); return html`<button type="button" ${ya ? html`data-quien="${u}"` : 'disabled'} aria-pressed="${String(u === quien)}" aria-label="${gentes.nombreDe(u)}${ya ? '' : ', aún no ha votado'}">${gentes.avatar(u, 46)}<span>${gentes.nombreDe(u)}</span></button>`; })}</div>`);
    if (!quien) return poner('tabla', html`<p class="tl-vacio">Todavía no ha votado nadie más.</p>`);
    const v = datos.version(d, quien), mio = datos.mia(d), ya = datos.colocados(v), sueltos = d.elementos.filter((e) => !ya.has(e.id)), puedo = datos.colocados(mio).size > 0, nombre = gentes.nombreDe(quien), dos = ancho && pareja && puedo, p = dos ? Math.round(t * 0.75) : t;
    const una = (e) => ficha(porId.get(e), { t: p, ...((comparar && puedo) || dos ? diferencia(d, mio, e, donde(d, v, e)) : {}) });
    const suya = tablero(d.niveles, (n) => (v[n.id] ?? []).filter((e) => porId.has(e)).map(una));
    poner('tabla', html`<div class="tl-linea"><h2>La de ${nombre}</h2>${ancho && aLado(mio)}${puedo && !dos && html`<label class="tl-compara"><span id="tl-comp">Comparar con la mía</span><button type="button" role="switch" aria-labelledby="tl-comp" aria-checked="${String(comparar)}" data-comparar><i></i></button></label>`}</div>
      ${dos ? enPareja(d, porId, mio, p, `La de ${nombre}`, suya) : suya}
      ${sueltos.length > 0 && html`<div class="tl-sueltos"><b>Sin colocar \u00b7 ${sueltos.length}</b><div>${sueltos.map((e) => ficha(e, { t }))}</div></div>`}
      <p class="tl-dato">${(comparar && puedo) || dos ? `La flecha dice si ${nombre} lo pone más arriba (\u2191) o más abajo (\u2193) que tú, y cuántas tiers. ` : ''}${l.some((u) => !datos.enviada(d, u)) ? 'Los atenuados aún no han votado.' : ''}</p>`);
  }

  // Tocar un elemento lo abre a pantalla completa; en el orden en que se ven aqui.
  function ver(e) {
    quitarGlobo();
    const orden = [...new Set([...raiz.querySelectorAll('.tl-mesa [data-el]')].filter((x) => !x.closest('.tl-pareja section:first-child')).map((x) => x.dataset.el))];
    visor = abrirVisor(id, { orden: orden.includes(e) ? orden : [e, ...orden], elemento: e, modo: vista, quien,
      alPasar(x) { if (ancho) { elegido = x; dibujar(); marcar(true); } },
      alQuitar(x) { const d = datos.detalle(id), y = d?.elementos.find((k) => k.id === x); if (y) quitarEl(d, y); },
      alCerrar() { visor = null; } });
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
    if (en('.tl-pc-charla')) return; // los comentarios se apanan solos
    if (en('[data-volver]')) return volver('#/tierlists');
    if (!d) return;
    if (en('[data-tier-texto]')) return hojaTier(d.niveles.find((n) => n.id === en('[data-tier-texto]').dataset.tierTexto));
    if (en('[data-panel]')) { panel = en('[data-panel]').dataset.panel; return dibujar(); }
    if (en('[data-anadir]')) return abrirAnadir(id);
    if (en('[data-pareja]')) { pareja = !pareja; return dibujar(); }
    if (en('.tl-pc-lado [data-a]')) return mandar(en('[data-a]').dataset.a);
    if (en('[data-quitar-el]')) return quitarEl(d, d.elementos.find((k) => k.id === elegido));
    if (en('[data-vista]')) {
      vista = en('[data-vista]').dataset.vista;
      apuntar(vista === 'coincide' ? coincidir.ruta(id) : `#/tierlists/${id}`); // para volver aqui desde una comparacion
      return dibujar();
    }
    if (en('[data-con]')) { con = en('[data-con]').dataset.con; return dibujar(); }
    if (en('[data-compartir]')) { const x = datos.coincidencias(id)?.find((k) => k.u === en('[data-compartir]').dataset.compartir); return x && coincidir.compartir(d, x); }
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
    if (!x || enviando) return;
    if (ancho) elegir(x.id);
    ver(x.id);
  };
  const arrastre = arrastrable(raiz, () => { const d = datos.detalle(id); return vista === 'mia' && !!d && !datos.cerrada(d) && !enviando; }, (e, zona, k, cambia) => {
    const d = datos.detalle(id);
    puestas.tabla = puestas.bandeja = null; // el arrastre ha tocado la pantalla
    if (ancho) elegido = e;
    if (cambia && d && (zona || datos.colocados(datos.mia(d)).has(e))) datos.ponerMia(id, datos.mover(datos.mia(d), e, zona, k));
    dibujar();
  });
  raiz.addEventListener('click', pulsar);
  if (ancho) {
    addEventListener('keydown', tecla);
    addEventListener('resize', dibujar);
    raiz.addEventListener('pointerover', encima);
    raiz.addEventListener('pointerleave', quitarGlobo);
    raiz.addEventListener('pointerdown', quitarGlobo);
  }
  dibujar();
  avisos.ver(id);
  datos.cargarCache(id).then(() => datos.refrescarDetalle(id)).then(() => { cargada = true; dibujar(); }, () => { fallo = true; dibujar(); });
  const q = [datos.alCambiar(dibujar), gentes.alCambiar(dibujar), datos.enDirecto(id), avisos.alCambiar(() => { if (avisos.sinVer(id)) avisos.ver(id); })];
  return () => { vivo = false; finCoin?.(); visor?.cerrar(); clearTimeout(reloj); clearTimeout(listo); q.forEach((f) => f()); arrastre.fin(); raiz.removeEventListener('click', pulsar); finCharla?.(); quitarGlobo(); removeEventListener('keydown', tecla); removeEventListener('resize', dibujar);
    for (const [n, f] of [['pointerover', encima], ['pointerleave', quitarGlobo], ['pointerdown', quitarGlobo]]) raiz.removeEventListener(n, f); };
}
