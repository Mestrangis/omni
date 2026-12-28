// Moderacion (#/admin/moderacion): todo el contenido, por herramienta o por persona, los castigos y el registro.
// Que se ve, que se puede cambiar y como se borra lo dice el servidor (funciones mod_*), y solo se lo dice al admin.
import { html, pintar, crear } from '../core/html.js';
import { icono } from '../core/iconos.js';
import { sb, pedir, mensaje, miId } from '../core/nube.js';
import { abrirCapa, aviso, campo, confirmar, enviar, hace, fecha, diaCorto, hora } from '../core/ui.js';
import { hueco, porLotes } from '../core/lista.js';
import * as gente from '../core/gente.js';
import { HERRAMIENTAS } from '../tools/manifiesto.js';
import { cabeceraDentro } from '../core/volver.js';
import { volver } from '../app.js';
import { atras, reemplazar } from '../core/rutas.js';
import { esperar } from '../core/espera.js';

const BASE = '#/admin/moderacion', TABS = ['contadores', 'porras', 'cartas', 'tierlists', 'juegos', 'bingo', 'piques', 'cuentas', 'capsulas', 'encuestas', 'azar'];
const nombreH = (id) => (id === 'todas' ? 'Todas las herramientas' : HERRAMIENTAS.find((h) => h.id === id)?.nombre ?? id);
const llamar = (f, d = {}) => pedir(sb.rpc(f, d));
const plano = (t) => String(t ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
const quien = (u) => (u ? (u === miId() ? 'Tú' : gente.nombreDe(u)) : 'Alguien que ya no está');
const cuando = (f) => `${diaCorto(f)}, ${hora(f)}`;
const cuantos = (n, uno, varios) => `${n.toLocaleString('es-ES')} ${n === 1 ? uno : varios}`;
// Que se pierde al borrar cada cosa.
const AL_BORRAR = {
  contador: 'Se borra con todo su historial.', entrada: 'Si era una suma o una resta, el contador cambia.', porra: 'Se borra con todas sus apuestas y deja de contar en el cuadro de honor.',
  apuesta: 'Si la porra ya tiene resultado, se vuelve a calcular quién gana.', carta: 'Desaparece de todas las colecciones.', tier: 'Se borra con sus elementos, sus votos y sus comentarios.',
  elemento: 'Se quita también de las versiones de todos. Durante 7 días puedes recuperarlo, con sus votos, en Tier lists, en el panel de admin.', comentario: 'Las respuestas se quedan.', bote: 'No volverá a salir.', sala: 'Quien esté dentro se sale.', partida: 'Se borra con sus cartones y su registro.',
  juego: 'Se borra con todos sus duelos y su ranking.', duelo: 'Se vuelven a calcular los puntos de todos en ese juego.', grupo: 'Se borran todos sus gastos y pagos: lo que se deben dejará de salir.',
  gasto: 'Cambian los saldos: lo que se debe cada uno se vuelve a calcular.', capsula: 'Se pierde lo que hay dentro, sin que nadie llegue a verlo.', lista: 'Deja de salir en la ruleta.',
  encuesta: 'Se borra con todos sus votos.', opcion: 'Quien la hubiera votado podrá votar otra vez.',
};
const SUELTAS = new Set(['entrada', 'apuesta']);

// Una hoja que se puede repintar. Devuelve { el, pon, cerrar }.
function hoja(titulo, alPulsar, alCerrar) {
  const el = crear(html`<div class="velo"><section class="hoja mod-hoja" role="dialog" aria-modal="true" aria-label="${titulo}"></section></div>`);
  const capa = abrirCapa(el, alCerrar), dentro = el.firstElementChild;
  el.addEventListener('click', (e) => { if (e.target === el || e.target.closest('[data-cerrar]')) capa.cerrar(); else { const b = e.target.closest('[data-x]'); if (b) alPulsar(b.dataset, b); } });
  return { el: dentro, pon: (h) => pintar(dentro, h), cerrar: () => capa.cerrar() };
}
const foto = (url, clase = 'mod-mini') => (url ? html`<img class="${clase}" src="${gente.miniatura(url, clase === 'mod-mini' ? 120 : 800)}" alt="" loading="lazy">` : '');
const fila = (x, i = null) => html`<button type="button" class="fila mod-fila" ${i === null ? html`data-c="${x.t}/${x.id}"` : html`data-x="parte" data-i="${i}"`}>${x.img ? foto(x.img) : gente.avatar(x.autor, 36)}
  <span class="crece"><b>${x.titulo}</b>${x.sub && html`<small>${x.sub}</small>`}<small>${quien(x.autor)} · ${hace(x.en)}${x.privado ? ' · no lo ve todo el grupo' : ''}</small></span>${icono('adelante', 14)}</button>`;

// Detalle -------------------------------------------------------------------
async function borrar(x, alHecho) {
  if (!(await confirmar(x.t === 'apuesta' ? `¿Borrar la apuesta de ${quien(x.autor)}?` : `¿Borrar «${x.titulo}»?`, `${AL_BORRAR[x.t] ?? ''}${x.t === 'elemento' ? '' : ' No se puede deshacer.'}`, x.t === 'elemento' ? 'Quitar' : 'Borrar para siempre'))) return false;
  try { await llamar('mod_borrar', { tipo: x.t, cual: x.id, de: x.de ?? null }); aviso('Borrado.'); alHecho(); return true; } catch (e) { aviso(mensaje(e)); return false; }
}
function abrir(t, id, alCambiar) {
  let d = null;
  const recargar = async () => {
    alCambiar();
    try { d = await llamar('mod_ver', { tipo: t, cual: id }); dibujar(); } catch { h.cerrar(); }
  };
  const acciones = {
    parte({ i }) {
      const p = d.partes[i];
      if (SUELTAS.has(p.t) && (p.t === 'apuesta' || p.suelta)) return borrar(p, recargar);
      abrir(p.t, p.id, recargar);
    },
    editar: () => editar(d, recargar),
    async borrar() { if (await borrar(d.cosa, alCambiar)) h.cerrar(); },
    async carta() {
      if (!(await confirmar('¿Ver la carta?', 'Es un spoiler: la verás entera, con sus claves, aunque no la hayas descubierto.', 'Verla', { peligro: false }))) return;
      try { const [, m] = await Promise.all([import('../tools/cartas/index.js'), import('../tools/cartas/moderar.js')]); m.spoiler(await llamar('mod_carta', { cual: id })); } catch (e) { aviso(mensaje(e)); }
    },
    resultado: () => resultado(d, recargar),
    reabrir: () => reabrir(d, recargar),
    castigar: () => castigar(d.cosa.autor, d.cosa.h, () => {}),
    persona() { h.cerrar(); location.hash = `${BASE}/persona/${d.cosa.autor}`; },
  };
  const h = hoja('Detalle', (x) => acciones[x.x]?.(x));
  h.pon(html`<p class="vacio">${esperar('poco')}</p><button type="button" class="boton fantasma" data-cerrar>Cerrar</button>`);
  function dibujar() {
    const x = d.cosa, largos = d.campos.filter((c) => c.tipo === 'largo' && c.valor), p = d.porra, abierta = p && p.estado === 'abierta' && new Date(p.cierre) > Date.now();
    h.pon(html`<div class="mod-cab">${gente.avatar(x.autor, 36)}<span><b>${quien(x.autor)}</b><small>${[...new Set([nombreH(x.h), x.grupo, fecha(x.en)])].join(' · ')}</small></span></div>
      <h2>${x.titulo}</h2>${x.img && foto(x.img, 'mod-foto')}${x.sub && html`<p>${x.sub}</p>`}
      ${largos.filter((c) => c.valor !== x.titulo).map((c) => html`<p class="mod-texto">${c.valor}</p>`)}
      ${x.oculta && html`<p class="suave">No la tienes: para verla entera te avisa antes de que es un spoiler.</p>`}
      ${d.datos?.length > 0 && html`<dl class="mod-datos">${d.datos.map(([n, v]) => html`<div><dt>${n}</dt><dd>${v}</dd></div>`)}</dl>`}
      ${d.partes?.length > 0 && html`<div class="panel mod-partes">${d.partes.map((y, i) => fila(y, i))}</div>`}
      ${d.campos.length > 0 && html`<button type="button" class="boton principal" data-x="editar">${icono('editar', 18)}Editar</button>`}
      ${x.t === 'carta' && html`<button type="button" class="boton principal" data-x="carta">${icono('ver', 18)}Ver la carta</button>`}
      ${p && p.estado !== 'cancelada' && html`<button type="button" class="boton secundario" data-x="resultado">${p.estado === 'resuelta' ? 'Cambiar el resultado' : 'Poner el resultado'}</button>`}
      ${p && !abierta && html`<button type="button" class="boton secundario" data-x="reabrir">Volver a abrirla</button>`}
      ${x.autor && x.autor !== miId() && html`<div class="mod-dos"><button type="button" class="boton secundario" data-x="persona">Todo lo suyo</button><button type="button" class="boton secundario" data-x="castigar">Castigar</button></div>`}
      <button type="button" class="boton peligro" data-x="borrar">${icono('borrar', 18)}Borrar</button><button type="button" class="boton fantasma" data-cerrar>Cerrar</button>`);
  }
  llamar('mod_ver', { tipo: t, cual: id }).then((x) => { d = x; dibujar(); }, (e) => { aviso(mensaje(e)); h.cerrar(); alCambiar(); });
}

// Un formulario en una hoja. cuerpo: los campos; alEnviar puede lanzar un Error y la hoja sigue abierta.
function formulario(titulo, texto, cuerpo, boton, alEnviar, alPulsar = () => {}) {
  const h = hoja(titulo, alPulsar);
  h.pon(html`<form><h2>${titulo}</h2>${texto && html`<p>${texto}</p>`}${cuerpo}<p class="error" role="alert" hidden></p><button class="boton principal">${boton}</button><button type="button" class="boton fantasma" data-cerrar>Cancelar</button></form>`);
  enviar(h.el.querySelector('form'), async (f) => { await alEnviar(f); h.cerrar(); });
  return h;
}
const aCampo = (f) => { if (!f) return ''; const d = new Date(f); return new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 16); };
const deCampo = (v) => (v ? new Date(v).toISOString() : '');
const elegible = (id, nombre, opciones, valor) => html`<label class="campo"><span>${nombre}</span><select name="${id}">${opciones.map(([v, n]) => html`<option value="${v}" ${String(v) === String(valor) && 'selected'}>${n}</option>`)}</select></label>`;
const TONOS = [['suave', 'Suave'], ['picante', 'Picante'], ['negro', 'Negro'], ['verde', 'Verde']];

function editar({ cosa, campos }, alHecho) {
  const fotos = {}; // las cambiadas: la URL nueva, o '' si se quita
  const deFoto = (c) => { const url = fotos[c.id] ?? c.valor; return html`${url ? html`<img src="${gente.miniatura(url, 400)}" alt="">` : html`<small>Sin imagen</small>`}<span><button type="button" class="boton secundario" data-x="foto" data-id="${c.id}">${url ? 'Cambiar' : 'Elegir'}</button>${url && c.opcional && html`<button type="button" class="boton secundario" data-x="sin" data-id="${c.id}">Quitar</button>`}</span>`; };
  const cuerpo = campos.map((c) => (c.tipo === 'foto' ? html`<div class="campo"><span>${c.nombre}</span><div class="mod-cambiar" data-foto="${c.id}">${deFoto(c)}</div></div>`
    : c.tipo === 'largo' || c.tipo === 'lineas' ? html`<label class="campo"><span>${c.nombre}</span><textarea name="${c.id}" maxlength="${c.max}" rows="4" ${!c.opcional && 'required'}>${c.valor ?? ''}</textarea></label>`
      : c.tipo === 'tono' ? elegible(c.id, c.nombre, TONOS, c.valor)
        : campo({ id: c.id, nombre: c.nombre, valor: c.tipo === 'fecha' ? aCampo(c.valor) : c.valor, tipo: c.tipo === 'fecha' ? 'datetime-local' : c.tipo === 'numero' ? 'number' : 'text', max: c.max ?? 60, opcional: c.opcional })));
  const h = formulario('Editar', cosa.titulo, cuerpo, 'Guardar', async (f) => {
    const d = {};
    for (const c of campos) {
      if (c.tipo === 'foto') { if (c.id in fotos && fotos[c.id] !== (c.valor ?? '')) d[c.id] = fotos[c.id]; continue; }
      const antes = c.tipo === 'fecha' ? aCampo(c.valor) : String(c.valor ?? ''), v = String(f[c.id] ?? '').trim();
      if (v !== antes) d[c.id] = c.tipo === 'fecha' ? deCampo(v) : v;
    }
    if (!Object.keys(d).length) return;
    await llamar('mod_editar', { tipo: cosa.t, cual: cosa.id, d });
    aviso('Cambios guardados.');
    alHecho();
  }, async ({ x, id }) => {
    if (x === 'sin') fotos[id] = '';
    else {
      try {
        const { fotoEditada, subir } = await import('../core/imagenes.js'), b = await fotoEditada('comentario');
        if (!b) return;
        aviso('Subiendo la imagen…');
        fotos[id] = await subir(b);
      } catch (e) { return aviso(mensaje(e)); }
    }
    pintar(h.el.querySelector(`[data-foto="${id}"]`), deFoto(campos.find((c) => c.id === id)));
  });
}
function resultado({ cosa, porra: p }, alHecho) {
  const cuerpo = p.tipo === 'opcion' ? elegible('opcion', 'Qué ha pasado', p.opciones.map((o, i) => [i, o]), p.opcion)
    : p.tipo === 'numero' ? campo({ id: 'numero', nombre: 'Cuánto ha sido', valor: p.numero, max: 20 })
      : html`${campo({ id: 'fecha', nombre: 'Qué día ha sido', tipo: 'date', valor: p.fecha, opcional: true })}<label class="mod-casilla"><input type="checkbox" name="nunca" ${p.nunca && 'checked'}>No ha pasado nunca</label>`;
  formulario(p.estado === 'resuelta' ? 'Cambiar el resultado' : 'Poner el resultado', 'Se vuelve a calcular quién gana y se avisa a quienes ven la porra.', cuerpo, 'Guardar el resultado', async (f) => {
    const n = p.tipo === 'numero' ? Number(f.numero.trim().replace(',', '.')) : null;
    if (Number.isNaN(n)) throw new Error('Pon un número.');
    if (p.tipo === 'fecha' && !f.fecha && !f.nunca) throw new Error('Pon el día o marca que no ha pasado.');
    await llamar('mod_porra_resultado', { cual: cosa.id, numero: n, fecha: p.tipo === 'fecha' && !f.nunca ? f.fecha : null, opcion: p.tipo === 'opcion' ? Number(f.opcion) : null, nunca: !!f.nunca });
    aviso('Resultado guardado.');
    alHecho();
  });
}
const reabrir = ({ cosa }, alHecho) => formulario('Volver a abrirla', 'Se quita el resultado, si lo tenía, y se puede apostar hasta la nueva fecha límite.',
  campo({ id: 'cierre', nombre: 'Nueva fecha límite', tipo: 'datetime-local', valor: aCampo(Date.now() + 864e5) }), 'Abrir la porra', async (f) => {
    await llamar('mod_porra_reabrir', { cual: cosa.id, cierre: deCampo(f.cierre) });
    aviso('Porra abierta otra vez.');
    alHecho();
  });
function castigar(persona, herramienta, alHecho) {
  formulario(`Castigar a ${gente.nombreDe(persona)}`, 'No podrá crear nada nuevo hasta que acabe. Podrá seguir viendo, votando, apostando y sumando.', html`
    ${elegible('herramienta', 'Dónde', [['todas', 'En todas las herramientas'], ...TABS.map((t) => [t, `Solo en ${nombreH(t)}`])], herramienta ?? 'todas')}
    ${campo({ id: 'dias', nombre: 'Días', tipo: 'number', valor: 7, max: 3, ayuda: 'De 1 a 365.' })}${campo({ id: 'motivo', nombre: 'Motivo (solo lo ves tú)', max: 120, opcional: true })}`, 'Castigar', async (f) => {
    await llamar('mod_castigar', { persona, herramienta: f.herramienta, dias: Number(f.dias), motivo: f.motivo });
    aviso('Castigo puesto.');
    alHecho();
  });
}

// Pantallas -----------------------------------------------------------------
const pestanas = (actual) => html`<nav class="mod-tabs" aria-label="Moderación">${[['', 'General'], ...TABS.map((t) => [t, nombreH(t)])].map(([t, n]) => html`<a href="${BASE}${t && `/${t}`}" data-pestana="${BASE}" ${t === actual && html`aria-current="page"`}>${n}</a>`)}</nav>`;
const castigo = (c, conQuien = true) => html`<div class="fila">${conQuien ? gente.avatar(c.usuario, 36) : icono('privado', 20)}<span class="crece"><b>${conQuien ? `${quien(c.usuario)} · ` : ''}${nombreH(c.herramienta)}</b><small>Sin crear hasta el ${cuando(c.hasta)}${c.motivo && ` · ${c.motivo}`}</small></span>
  <button type="button" class="boton secundario mod-corto" data-levantar="${c.usuario}/${c.herramienta}">Levantar</button></div>`;
async function levantar(v, alHecho) {
  const [persona, herramienta] = v.split('/');
  try { await llamar('mod_levantar', { persona, herramienta }); aviso('Castigo levantado.'); alHecho(); } catch (e) { aviso(mensaje(e)); }
}
// Lo comun: solo para el admin, el boton de volver y los toques.
function pantalla(raiz, salir, pulsar) {
  const toca = (e) => { if (e.target.closest('[data-volver]')) salir(); else pulsar(e); };
  const mirar = () => { if (gente.yo() && !gente.yo().es_admin) reemplazar('#/'); };
  raiz.addEventListener('click', toca);
  mirar();
  const baja = gente.alCambiar(mirar);
  return () => { baja(); raiz.removeEventListener('click', toca); };
}
const centrar = (raiz) => { const a = raiz.querySelector('[aria-current]'), n = a?.parentElement; if (n) n.scrollLeft = a.offsetLeft - (n.clientWidth - a.offsetWidth) / 2; };

function general(raiz) {
  let r = null, vivo = true;
  const cargar = () => llamar('mod_resumen').then((x) => { r = x; dibujar(); }, (e) => vivo && aviso(mensaje(e)));
  function dibujar() {
    if (!vivo) return;
    const izq = raiz.querySelector('.mod-tabs')?.scrollLeft ?? 0;
    pintar(raiz, html`<div class="pagina mod">${cabeceraDentro('Panel de admin', 'Moderación')}${pestanas('')}
      <section class="bloque"><h2 class="etiqueta">Castigos activos${r?.castigos.length > 0 && ` · ${r.castigos.length}`}</h2><div class="panel">${!r ? html`<p class="vacio">${esperar('poco')}</p>` : r.castigos.length ? r.castigos.map((c) => castigo(c)) : html`<p class="vacio">Nadie está castigado.</p>`}</div></section>
      <section class="bloque"><h2 class="etiqueta">Personas</h2><div class="panel">${gente.gente().map((p) => html`<a class="fila" href="${BASE}/persona/${p.id}">${gente.avatar(p.id, 36)}<span class="crece"><b>${p.nombre}</b><small>${r ? cuantos(r.por_persona[p.id] ?? 0, 'cosa creada', 'cosas creadas') : '…'}</small></span>${icono('adelante', 14)}</a>`)}</div></section>
      <section class="bloque"><h2 class="etiqueta">Registro</h2><div class="panel"><a class="fila" href="${BASE}/registro">${icono('escudo', 20)}<span class="crece">Lo que se ha hecho desde el panel<small>Qué, sobre qué y cuándo</small></span>${icono('adelante', 14)}</a></div></section></div>`);
    raiz.querySelector('.mod-tabs').scrollLeft = izq;
  }
  dibujar(); cargar();
  const fin = pantalla(raiz, () => volver('#/admin'), (e) => { const b = e.target.closest('[data-levantar]'); if (b) levantar(b.dataset.levantar, cargar); }), baja = gente.alCambiar(dibujar);
  return () => { vivo = false; fin(); baja(); };
}

// La lista de una herramienta o de una persona, con buscador, autor y tipo.
function contenido(raiz, { h = null, persona = null }) {
  let l = null, vivo = true, busca = '', autor = '', grupo = '', r = null;
  const dePersona = persona && gente.persona(persona), extra = [];
  pintar(raiz, html`<div class="pagina mod">${cabeceraDentro(persona ? 'Moderación' : 'Panel de admin', persona ? gente.nombreDe(persona) : 'Moderación')}${!persona && pestanas(h)}
    <div data-h="persona"></div><div data-extra></div>
    <div class="mod-filtros"><input type="search" data-busca placeholder="Buscar" aria-label="Buscar" autocomplete="off" maxlength="60">${!persona && html`<select data-autor aria-label="Filtrar por autor"></select>`}</div>
    <div data-h="grupos"></div><h2 class="etiqueta" data-h="cuantas"></h2><div class="panel mod-lista" hidden></div><p class="vacio" data-h="nada"></p></div>`);
  const $ = (s) => raiz.querySelector(s), z = Object.fromEntries([...raiz.querySelectorAll('[data-h]')].map((x) => [x.dataset.h, hueco(x)]));
  const lista = porLotes($('.mod-lista'), { clave: (x) => `${x.t}/${x.id}`, plantilla: (x) => fila(persona ? { ...x, sub: [nombreH(x.h), x.sub].filter(Boolean).join(' · ') } : x), lote: 30, paso: 20 });
  if (!persona) centrar(raiz);
  function dibujar(otra = false) {
    if (!vivo) return;
    if (!persona) {
      const s = $('[data-autor]'), ids = [...new Set((l ?? []).map((x) => x.autor ?? ''))].sort((a, b) => quien(a).localeCompare(quien(b), 'es'));
      const op = String(html`<option value="">Todos</option>${ids.map((u) => html`<option value="${u || 'nadie'}">${quien(u)}</option>`)}`);
      if (s.dataset.op !== op) { s.dataset.op = op; s.innerHTML = op; s.value = autor; }
    }
    const q = plano(busca).trim(), clave = (x) => (persona ? x.h : x.grupo);
    const pasan = (l ?? []).filter((x) => (!autor || (x.autor ?? 'nadie') === autor) && (!q || plano(`${x.titulo} ${x.sub} ${quien(x.autor)}`).includes(q)));
    const gs = [...new Set((l ?? []).map(clave))];
    if (grupo && !gs.includes(grupo)) grupo = '';
    z.grupos(gs.length > 1 && html`<div class="mod-chips" role="group" aria-label="Tipo">${['', ...gs].map((g) => html`<button type="button" data-grupo="${g}" aria-pressed="${String(g === grupo)}">${!g ? 'Todo' : persona ? nombreH(g) : g}<span>${pasan.filter((x) => !g || clave(x) === g).length}</span></button>`)}</div>`);
    const ven = pasan.filter((x) => !grupo || clave(x) === grupo);
    z.cuantas(ven.length ? cuantos(ven.length, 'cosa', 'cosas') : '');
    lista.poner(ven, otra);
    $('.mod-lista').hidden = !ven.length;
    z.nada(!l ? esperar('poco') : ven.length ? '' : l.length ? 'Nada con esos filtros.' : 'No hay nada.');
    if (persona) {
      const suyos = r?.castigos.filter((c) => c.usuario === persona) ?? [], soyYo = persona === miId();
      z.persona(html`<div class="mod-persona">${gente.avatar(persona, 56)}<span>${!dePersona ? 'Ya no está en el grupo' : dePersona.es_admin ? 'Admin' : dePersona.activo ? 'En el grupo' : 'Desactivado'}</span></div>
        ${suyos.length > 0 && html`<div class="panel">${suyos.map((c) => castigo(c, false))}</div>`}
        ${!soyYo && html`<div class="mod-dos"><button type="button" class="boton secundario" data-castigar>Castigar</button><button type="button" class="boton peligro" data-todo ${!l?.length && 'disabled'}>Borrar todo lo suyo</button></div>`}`);
    }
  }
  const cargar = () => Promise.all([llamar('mod_lista', { herramienta: h, persona }), persona && llamar('mod_resumen')]).then(([x, y]) => { l = x; r = y; dibujar(); }, (e) => vivo && aviso(mensaje(e)));
  async function borrarTodo() {
    const nombre = gente.nombreDe(persona), n = cuantos(l.length, 'cosa', 'cosas');
    if (!(await confirmar(`¿Borrar todo lo de ${nombre}?`, `Son ${n} en todas las herramientas, con lo que cuelga de ellas aunque sea de otros (apuestas, gastos, comentarios, duelos…). No se puede deshacer.`, 'Seguir'))) return;
    formulario(`Borrar todo lo de ${nombre}`, `Se borran ${n} para siempre. Para confirmarlo, escribe su nombre.`, campo({ id: 'nombre', nombre: `Escribe «${nombre}»`, max: 40 }), 'Borrarlo todo', async (f) => {
      if (plano(f.nombre).trim() !== plano(nombre).trim()) throw new Error('El nombre no coincide.');
      const x = await llamar('mod_borrar_todo', { persona, nombre: f.nombre });
      aviso(x.quedan ? `Borrado. ${cuantos(x.quedan, 'cosa se ha quedado', 'cosas se han quedado')}: revísalas en la lista.` : 'Todo borrado.');
      await cargar();
    });
  }
  const fin = pantalla(raiz, () => (persona ? atras('#/admin', BASE) : volver('#/admin')), (e) => {
    const t = (q) => e.target.closest(q), c = t('[data-c]');
    if (c) { const [tipo, id] = c.dataset.c.split('/'); return abrir(tipo, id, cargar); }
    if (t('[data-grupo]')) { grupo = t('[data-grupo]').dataset.grupo; return dibujar(true); }
    if (t('[data-levantar]')) return levantar(t('[data-levantar]').dataset.levantar, cargar);
    if (t('[data-castigar]')) return castigar(persona, null, cargar);
    if (t('[data-todo]')) return borrarTodo();
  });
  const escribir = (e) => { if (e.target.matches('[data-busca]')) busca = e.target.value; else if (e.target.matches('[data-autor]')) autor = e.target.value; else return; dibujar(true); };
  raiz.addEventListener('input', escribir);
  // Cartas lleva ademas las pistas; los botes, la busqueda de repetidas.
  const $extra = $('[data-extra]');
  if (h === 'cartas') Promise.all([import('../tools/cartas/index.js'), import('../tools/cartas/moderar.js')]).then(([, m]) => { if (vivo) extra.push(m.montar($extra, cargar)); }).catch(console.warn);
  const botes = { juegos: [['palabras', 'palabras'], ['preguntas', 'preguntas'], ['diales', 'diales'], ['temas', 'temas'], ['contesta', 'preguntas de Contesta por otro'], ['impostor', 'palabras de El impostor']], bingo: [['bingo', 'frases']] }[h];
  if (botes) pintar($extra, html`<div class="panel">${botes.map(([b, n]) => html`<a class="fila" href="${BASE}/repetidas/${b}">${icono('buscar', 20)}<span class="crece">Buscar repetidas: ${n}<small>Las que se parecen, para quedarse con una</small></span>${icono('adelante', 14)}</a>`)}</div>`);
  dibujar(); cargar();
  const baja = gente.alCambiar(() => dibujar());
  return () => { vivo = false; fin(); baja(); lista.fin(); extra.forEach((f) => f()); raiz.removeEventListener('input', escribir); };
}

// Parecidas de un bote: se elige con cual quedarse.
function repetidas(raiz, bote) {
  let pares = null, vivo = true, ocupado = false;
  const dibujar = () => vivo && pintar(raiz, html`<div class="pagina mod">${cabeceraDentro('Moderación', 'Posibles repetidas')}
    ${!pares ? html`<p class="vacio">${esperar('poco')}</p>` : !pares.length ? html`<p class="vacio">No hay ninguna que se parezca a otra.</p>` : html`<p class="suave">Toca la que se queda. La otra se quita y las veces que ha salido se suman.</p>
      ${pares.map(([a, b], i) => html`<div class="panel">${[a, b].map((x, j) => html`<button type="button" class="fila" data-queda="${i}/${j}">${gente.avatar(x.autor, 32)}<span class="crece"><b>${x.texto}</b><small>${quien(x.autor)} · ${x.veces === 1 ? 'ha salido 1 vez' : `ha salido ${x.veces} veces`}</small></span></button>`)}</div>`)}`}</div>`);
  const cargar = async () => {
    try { const [{ normal, parejas }, l] = await Promise.all([import('../tools/juegos/motor.js'), llamar('mod_bote', { b: bote })]); pares = parejas(l.map((e) => { const texto = e.extra?.der ? `${e.texto} – ${e.extra.der}` : e.texto; return { ...e, texto, n: normal(texto) }; })); dibujar(); } catch (e) { if (vivo) aviso(mensaje(e)); }
  };
  dibujar(); cargar();
  const fin = pantalla(raiz, () => volver(`${BASE}/${bote === 'bingo' ? 'bingo' : 'juegos'}`), async (e) => {
    const b = e.target.closest('[data-queda]');
    if (!b || ocupado) return;
    const [i, j] = b.dataset.queda.split('/').map(Number), queda = pares[i][j], quita = pares[i][1 - j];
    if (!(await confirmar('Quedarse con una', `Se queda «${queda.texto}» y se quita «${quita.texto}».`, 'Fusionar', { peligro: false }))) return;
    ocupado = true;
    try { await llamar('juegos_fusionar', { queda: queda.id, quita: quita.id }); await cargar(); } catch (x) { aviso(mensaje(x)); } finally { ocupado = false; }
  });
  return () => { vivo = false; fin(); };
}

const TIPOS = { contador: 'Contador', entrada: 'Entrada de un contador', porra: 'Porra', apuesta: 'Apuesta', carta: 'Carta', tier: 'Tier list', elemento: 'Elemento', comentario: 'Comentario', bote: 'Entrada de un bote', sala: 'Sala', partida: 'Partida de bingo',
  juego: 'Juego de Piques', duelo: 'Duelo', grupo: 'Grupo de gastos', gasto: 'Gasto', capsula: 'Cápsula', lista: 'Lista de Azar' };
const HECHO = { editar: 'Editar', borrar: 'Borrar', ver: 'Ver entera', reabrir: 'Volver a abrir', resultado: 'Poner resultado', fusionar: 'Fusionar', castigar: 'Castigo', levantar: 'Levantar castigo', borrar_todo: 'Borrar todo', ignorar: 'Ignorar avisos',
  codigo: 'Código nuevo', activar: 'Volver a activar', desactivar: 'Desactivar', eliminar: 'Eliminar la cuenta' };
function registro(raiz) {
  let l = null, mas = false, vivo = true;
  const dibujar = () => vivo && pintar(raiz, html`<div class="pagina mod">${cabeceraDentro('Moderación', 'Registro')}<p class="suave">Todo lo que se hace desde el panel. Solo lo ves tú.</p>
    ${!l ? html`<p class="vacio">${esperar('poco')}</p>` : !l.length ? html`<p class="vacio">Todavía no hay nada.</p>` : html`<div class="panel">${l.map((x) => html`<div class="fila mod-reg"><span class="crece"><b>${HECHO[x.accion] ?? x.accion}${x.tipo && ` · ${TIPOS[x.tipo] ?? x.tipo}`}</b>
      ${x.titulo && html`<span>${x.accion === 'castigar' || x.accion === 'levantar' ? nombreH(x.titulo) : x.titulo}</span>`}${x.detalle && html`<small>${x.detalle}</small>`}<small>${[x.persona_nombre && `De ${x.persona_nombre}`, cuando(x.en)].filter(Boolean).join(' · ')}</small></span></div>`)}</div>
      ${mas && html`<button type="button" class="boton secundario" data-mas>Ver más</button>`}`}</div>`);
  const cargar = async () => { try { const x = await llamar('mod_registro_leer', { antes: l?.at(-1)?.id ?? null }); l = [...(l ?? []), ...x]; mas = x.length === 60; dibujar(); } catch (e) { if (vivo) aviso(mensaje(e)); } };
  dibujar(); cargar();
  const fin = pantalla(raiz, () => volver(BASE), (e) => { if (e.target.closest('[data-mas]')) cargar(); });
  return () => { vivo = false; fin(); };
}

export function montar(raiz, [a = '', b = '']) {
  if (a === 'registro') return registro(raiz);
  if (a === 'persona' && b) return contenido(raiz, { persona: b });
  if (a === 'repetidas' && ['palabras', 'preguntas', 'bingo', 'diales', 'temas', 'contesta', 'impostor'].includes(b)) return repetidas(raiz, b);
  if (TABS.includes(a)) return contenido(raiz, { h: a });
  return general(raiz);
}
