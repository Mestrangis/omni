// Una plantilla: mi version (se arrastra o se toca), la tier del grupo, la de cada uno y los comentarios.
import { html, pintar, crear } from '../../core/html.js';
import { abrirCapa, aviso, confirmar, hace, vibrar } from '../../core/ui.js';
import { mensaje, miId } from '../../core/nube.js';
import { icono } from '../../core/iconos.js';
import { cabeceraDentro } from '../../core/volver.js';
import * as gentes from '../../core/gente.js';
import * as avisos from '../../core/avisos.js';
import { volver } from '../../app.js';
import * as datos from './datos.js';
import { ficha, foto, tablero, hojaVotos, color, votosTexto } from './piezas.js';
import { arrastrable } from './arrastre.js';

export function montar(raiz, id) {
  let vivo = true, vista = 'mia', cargada = false, fallo = false, enviando = false; // vista: 'mia', 'grupo' o el id de alguien
  pintar(raiz, html`<div class="pagina tl"><div data-p="cab" class="tl-parte"></div><div data-p="vistas" class="tl-parte"></div><div data-p="tabla" class="tl-parte"></div>
    <section class="bloque" data-p="coment" hidden><h2 class="etiqueta" data-p="ctitulo"></h2><div class="tl-coments" data-p="comentarios"></div>
      <form class="tl-escribir"><textarea rows="2" maxlength="1000" placeholder="Escribe un comentario" aria-label="Comentario"></textarea><button class="boton principal">Enviar</button></form></section></div>`);
  const parte = (n) => raiz.querySelector(`[data-p="${n}"]`), texto = raiz.querySelector('textarea');
  const puestas = {};
  // Solo se toca lo que cambia: ni se pierde lo que se esta escribiendo ni parpadean las fotos.
  const poner = (n, h) => {
    const s = String(h);
    if (puestas[n] === s) return;
    puestas[n] = s;
    const x = raiz.querySelector(n === 'vistas' ? '.tl-vistas' : '.tl-bandeja.fija .tl-zona'), antes = x && [x.scrollLeft, x.scrollTop];
    parte(n).innerHTML = s;
    const y = antes && raiz.querySelector(n === 'vistas' ? '.tl-vistas' : '.tl-bandeja.fija .tl-zona');
    if (y) [y.scrollLeft, y.scrollTop] = antes;
  };

  function dibujar() {
    if (!vivo || arrastre.activo) return;
    const d = datos.detalle(id);
    if (!d) {
      poner('cab', cabeceraDentro('Tier lists', 'Tier list')); poner('vistas', ''); parte('coment').hidden = true;
      return poner('tabla', html`<p class="vacio">${cargada ? 'Esta tier list no existe o no es para ti.' : fallo ? 'No se ha podido cargar. Comprueba la conexión.' : 'Cargando\u2026'}</p>`);
    }
    const otros = datos.quienes(d).filter((u) => u !== miId()).sort((a, b) => gentes.nombreDe(a).localeCompare(gentes.nombreDe(b), 'es'));
    if (vista !== 'mia' && vista !== 'grupo' && !otros.includes(vista)) vista = 'grupo';
    const porId = new Map(d.elementos.map((e) => [e.id, e])), gestiona = datos.gestiona(d);
    poner('cab', html`${cabeceraDentro('Tier lists', d.titulo, gestiona && html`<a class="cuadrado" href="#/tierlists/${id}/editar" aria-label="Editar la tier list">${icono('editar', 18)}</a>`)}
      ${d.descripcion && html`<p class="tl-desc">${d.descripcion}</p>`}
      <p class="suave">${d.creador ? `De ${d.creador === miId() ? 'ti' : gentes.nombreDe(d.creador)} \u00b7 ` : ''}${d.visibilidad === 'grupo' ? 'la ve todo el grupo' : 'la ven solo algunos'}</p>
      ${!gestiona && d.abierta && html`<a class="boton secundario" href="#/tierlists/${id}/anadir">${icono('mas', 16)}Añadir elementos</a>`}`);
    const boton = (v, cara, n) => html`<button type="button" data-vista="${v}" aria-pressed="${String(v === vista)}">${cara}<span>${n}</span></button>`;
    poner('vistas', html`<div class="tl-vistas" role="group" aria-label="De quién es la versión">${boton('mia', gentes.avatar(miId(), 48), 'La mía')}${boton('grupo', html`<span class="tl-todos">${icono('grupo', 24)}</span>`, 'Grupo')}
      ${otros.map((u) => boton(u, gentes.avatar(u, 48), gentes.nombreDe(u)))}</div>`);
    if (vista === 'grupo') tablaGrupo(d, porId); else tablaDe(d, porId);
    parte('coment').hidden = false;
    poner('ctitulo', `Comentarios${d.comentarios.length ? ` \u00b7 ${d.comentarios.length}` : ''}`);
    poner('comentarios', d.comentarios.length ? html`${d.comentarios.map((c) => html`<div class="tl-coment">${gentes.avatar(c.autor, 34)}<div><b>${gentes.nombreDe(c.autor)}</b><small>${hace(c.creado_en)}</small><p>${c.texto}</p></div>
      ${(c.autor === miId() || gentes.yo()?.es_admin) && html`<button type="button" data-borrar="${c.id}" aria-label="Borrar el comentario">${icono('cerrar', 14)}</button>`}</div>`)}` : html`<p class="suave">Nadie ha comentado todavía.</p>`);
  }
  function tablaDe(d, porId) {
    const mia = vista === 'mia', v = mia ? datos.mia(d) : datos.version(d, vista), ya = datos.colocados(v), sueltos = d.elementos.filter((e) => !ya.has(e.id));
    poner('tabla', html`<div class="tl-estado"><b>${mia ? 'Mi versión' : `La versión de ${gentes.nombreDe(vista)}`}</b>${mia && html`<small role="status">${datos.estadoGuardado(id)}</small>`}</div>
      ${mia && html`<p class="suave">Toca un elemento para mandarlo a una tier, o mantenlo pulsado y arrástralo.</p>`}
      <div class="tl-mesa">${tablero(d.niveles, (n) => (v[n.id] ?? []).map((e) => ficha(porId.get(e))))}
        ${(mia || sueltos.length > 0) && html`<div class="tl-bandeja${mia ? ' fija' : ''}"><span class="etiqueta">Sin colocar \u00b7 ${sueltos.length}</span>
          <div class="tl-zona" data-zona="">${sueltos.map((e) => ficha(e))}${!sueltos.length && html`<small>Todo colocado.</small>`}</div></div>`}</div>`);
  }
  function tablaGrupo(d, porId) {
    const con = new Set(d.grupo.map((g) => g.elemento)), sin = d.elementos.filter((e) => !con.has(e.id)), pol = d.grupo.filter((g) => g.polemico).length, n = datos.quienes(d).length;
    const una = (g) => ficha(porId.get(g.elemento), { pie: `${datos.decimal(g.media)} \u00b7 ${votosTexto(g.votos)}`, polemico: g.polemico });
    poner('tabla', html`<div class="tl-estado"><b>Tier del grupo</b><small>${n === 1 ? '1 versión' : `${n} versiones`}</small></div>
      <p class="suave">La media de todas las versiones, de 1 (la tier más baja) a ${d.niveles.length}. Toca un elemento para ver qué le ha dado cada uno.${pol ? ` En rojo, ${pol === 1 ? 'el polémico' : `los ${pol} polémicos`}.` : ''}</p>
      <div class="tl-mesa">${tablero(d.niveles, (k) => d.grupo.filter((g) => g.nivel === k.id).map(una))}
        ${sin.length > 0 && html`<div class="tl-bandeja"><span class="etiqueta">Sin votos \u00b7 ${sin.length}</span><div class="tl-zona" data-zona="">${sin.map((e) => ficha(e))}</div></div>`}</div>`);
  }

  // Menu rapido: tocar una tier manda el elemento al final de ella.
  function menu(d, e) {
    const v = datos.mia(d), en = d.niveles.find((n) => v[n.id]?.includes(e.id))?.id ?? '';
    const el = crear(html`<div class="velo"><section class="hoja tl-hoja" role="dialog" aria-modal="true" aria-label="Elegir tier para ${datos.nombreEl(e)}">
      <div class="tl-hoja-cab">${foto(e)}<div><h2>${datos.nombreEl(e)}</h2><p>${en ? 'Elige otra tier' : '¿A qué tier va?'}</p></div></div>
      <div class="tl-menu">${d.niveles.map((n) => html`<button type="button" data-a="${n.id}" aria-pressed="${String(n.id === en)}" style="${color(n.color)}">${n.nombre}</button>`)}</div>
      ${en && html`<button type="button" class="boton secundario" data-a="">Dejar sin colocar</button>`}
      ${!datos.gestiona(d) && e.autor === miId() && html`<button type="button" class="boton peligro" data-quitar>Quitarlo de la tier list</button>`}
      <button type="button" class="boton fantasma" data-cerrar>Cancelar</button></section></div>`);
    const capa = abrirCapa(el);
    el.addEventListener('click', async (x) => {
      const b = x.target.closest('[data-a]'), quitar = x.target.closest('[data-quitar]');
      if (x.target === el || b || quitar || x.target.closest('[data-cerrar]')) capa.cerrar();
      const ahora = datos.detalle(id);
      if (b && ahora && b.dataset.a !== en) { vibrar(10); datos.ponerMia(id, datos.mover(datos.mia(ahora), e.id, b.dataset.a)); }
      if (quitar && await confirmar('¿Quitar el elemento?', `«${datos.nombreEl(e)}» desaparecerá de las versiones de todos.`, 'Quitar')) datos.borrarElemento(id, e.id).catch((z) => aviso(mensaje(z)));
    });
  }
  const pulsar = async (e) => {
    const t = (q) => e.target.closest(q), d = datos.detalle(id);
    if (t('[data-volver]')) return volver('#/tierlists');
    if (!d) return;
    if (t('[data-vista]')) { vista = t('[data-vista]').dataset.vista; return dibujar(); }
    if (t('[data-el]')) { const x = d.elementos.find((k) => k.id === t('[data-el]').dataset.el); if (x) (vista === 'mia' ? menu : hojaVotos)(d, x); return; }
    const c = t('[data-borrar]')?.dataset.borrar;
    if (c && await confirmar('¿Borrar el comentario?', 'No se puede recuperar.', 'Borrar')) datos.borrarComentario(id, c).catch((x) => aviso(mensaje(x)));
  };
  const enviar = async (e) => {
    e.preventDefault();
    const s = texto.value.trim(), b = raiz.querySelector('.tl-escribir button');
    if (!s || enviando) return;
    enviando = b.disabled = true;
    try { await datos.comentar(id, s); texto.value = ''; } catch (x) { aviso(mensaje(x)); } finally { enviando = b.disabled = false; }
  };
  const arrastre = arrastrable(raiz, () => vista === 'mia' && !!datos.detalle(id), (e, zona, k, cambia) => {
    const d = datos.detalle(id);
    puestas.tabla = null; // el arrastre ha tocado la pantalla
    if (cambia && d && (zona || datos.colocados(datos.mia(d)).has(e))) datos.ponerMia(id, datos.mover(datos.mia(d), e, zona, k));
    dibujar();
  });
  raiz.addEventListener('click', pulsar);
  raiz.addEventListener('submit', enviar);
  dibujar();
  avisos.ver(id);
  datos.cargarCache(id).then(() => datos.refrescarDetalle(id)).then(() => { cargada = true; dibujar(); }, () => { fallo = true; dibujar(); });
  const q = [datos.alCambiar(dibujar), gentes.alCambiar(dibujar), datos.enDirecto(id), avisos.alCambiar(() => { if (avisos.sinVer(id)) avisos.ver(id); })];
  return () => { vivo = false; q.forEach((f) => f()); arrastre.fin(); raiz.removeEventListener('click', pulsar); raiz.removeEventListener('submit', enviar); };
}
