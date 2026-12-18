// Crear una plantilla, cambiarla (quien la creo o el admin) o solo anadirle elementos (si deja).
import { html, pintar, crear } from '../../core/html.js';
import { abrirCapa, aviso, confirmar } from '../../core/ui.js';
import { mensaje, miId } from '../../core/nube.js';
import { icono } from '../../core/iconos.js';
import { gente, nombreDe } from '../../core/gente.js';
import { selector } from '../../core/selector.js';
import { reordenable } from '../../core/arrastrar.js';
import { subir, fotoEditada } from '../../core/imagenes.js';
import { cabeceraDentro } from '../../core/volver.js';
import { reemplazar, irAPestana } from '../../core/rutas.js';
import { volver } from '../../app.js';
import * as datos from './datos.js';
import { foto, color } from './piezas.js';

const DE_SERIE = [['S', '#F2543D'], ['A', '#FF9A4A'], ['B', '#F5C93B'], ['C', '#8CCB5E'], ['D', '#5AAEE8']];
const COLORES = ['#F2543D', '#FF9A4A', '#F5C93B', '#C9D94A', '#8CCB5E', '#3FA66B', '#37BDB1', '#5AAEE8', '#2E6BF0', '#7A6BE0', '#B468D9', '#E2578E', '#F5A9C4', '#B98A5E', '#9AA0A8', '#3A3D44'];
const MAX = 200, MAX_TIERS = 12;

export function montar(raiz, id = null, soloAnadir = false) {
  const f = { titulo: '', descripcion: '', abierta: false, niveles: DE_SERIE.map(([nombre, c]) => ({ nombre, color: c })), elementos: [], gente: new Set() };
  let vivo = true, ocupado = false, listo = !id, orig = null, tocada = false, orden = null;
  const creador = () => (orig ? orig.creador : miId());
  const personas = () => gente().filter((p) => p.activo || p.id === creador() || orig?.miembros.includes(p.id)).map((p) => p.id);
  const paraTodos = () => personas().every((u) => f.gente.has(u));
  const quien = selector({ personas, si: () => f.gente, cambia: () => { tocada = true; leer(); dibujar(); }, fijo: (u) => u === creador(),
    motivo: (u) => (u === miId() ? 'La tier list es tuya: la ves siempre.' : 'Quien la creó la ve siempre.') });

  function cargar() {
    const d = datos.detalle(id);
    if (!d || listo) return;
    if (!datos.gestiona(d) && !(soloAnadir && d.abierta)) return reemplazar(`#/tierlists/${id}`);
    orig = d;
    if (!soloAnadir) Object.assign(f, { titulo: d.titulo, descripcion: d.descripcion ?? '', abierta: d.abierta, niveles: d.niveles.map((n) => ({ ...n })), elementos: d.elementos.map((e) => ({ ...e })) });
    listo = true;
  }
  const soltar = (e) => { if (e.blob) URL.revokeObjectURL(e.foto_url); };

  const filaElemento = (e, i) => html`<div class="fila tl-edita">${e.usuario ? html`<span class="tl-ef">${foto(e, 48)}</span><span class="crece"><b>${datos.nombreEl(e)}</b><small>De la app</small></span>`
    : html`<button type="button" class="tl-ef" data-foto="${i}" aria-label="${e.foto_url ? 'Cambiar' : 'Poner'} la foto del elemento ${i + 1}">${e.foto_url ? foto(e, 48) : html`<span class="tl-foto">${icono('camara', 18)}</span>`}</button>
      <input class="tl-entrada" data-el-nombre="${i}" value="${e.nombre}" maxlength="40" placeholder="Nombre" aria-label="Nombre del elemento ${i + 1}" autocomplete="off">`}
    <button type="button" class="tl-x" data-quitar="${i}" aria-label="Quitar el elemento ${i + 1}">${icono('cerrar', 14)}</button></div>`;
  const filaTier = (n, i) => html`<div class="fila tl-edita" data-tier><span class="tl-asa" aria-hidden="true">${icono('opciones', 18)}</span>
    <button type="button" class="tl-color" data-color="${i}" style="${color(n.color)}" aria-label="Color de la tier ${i + 1}"></button>
    <input class="tl-entrada" data-tier-nombre="${i}" value="${n.nombre}" maxlength="20" placeholder="Nombre" aria-label="Nombre de la tier ${i + 1}" autocomplete="off">
    ${f.niveles.length > 2 && html`<button type="button" class="tl-x" data-quitar-tier="${i}" aria-label="Quitar la tier ${i + 1}">${icono('cerrar', 14)}</button>`}</div>`;
  function dibujar() {
    if (!vivo) return;
    if (!listo) return pintar(raiz, html`<div class="pagina tl">${cabeceraDentro('Tier list', 'Editar')}<p class="vacio">Cargando\u2026</p></div>`);
    if (!tocada) f.gente = new Set(orig?.visibilidad === 'personas' ? [...orig.miembros, creador()] : personas());
    pintar(raiz, html`<div class="pagina tl">${cabeceraDentro(id ? 'Tier list' : 'Tier lists', soloAnadir ? 'Añadir elementos' : id ? 'Editar' : 'Nueva tier list')}
      ${soloAnadir ? html`<p class="suave">Se añadirán a «${orig.titulo}» y cada uno los tendrá sin colocar en su versión.</p>` : html`
        <label class="campo"><span>Título</span><input data-k="titulo" maxlength="80" value="${f.titulo}" placeholder="Las mejores pelis de miedo" autocomplete="off"></label>
        <label class="campo"><span>Descripción, si quieres</span><textarea class="tl-entrada" data-k="descripcion" rows="2" maxlength="500">${f.descripcion}</textarea></label>`}
      <section class="bloque"><h2 class="etiqueta">${soloAnadir ? 'Elementos nuevos' : `Elementos \u00b7 ${f.elementos.length}`}</h2>
        ${f.elementos.length > 0 && html`<div class="panel">${f.elementos.map(filaElemento)}</div>`}
        <button type="button" class="boton secundario" data-nuevo>${icono('camara', 18)}Añadir con foto</button>
        <button type="button" class="boton secundario" data-texto>${icono('mas', 16)}Añadir solo con nombre</button>
        <button type="button" class="boton secundario" data-usuarios>${icono('grupo', 18)}Añadir usuarios</button></section>
      ${!soloAnadir && html`<section class="bloque"><h2 class="etiqueta">Tiers, de mejor a peor</h2>
        <div class="panel tl-tiers">${f.niveles.map(filaTier)}</div>
        ${f.niveles.length < MAX_TIERS && html`<button type="button" class="boton secundario" data-tier-nueva>${icono('mas', 16)}Añadir tier</button>`}
        <p class="suave">Arrástralas por la izquierda para ordenarlas.${id ? ' Si quitas una, sus elementos pasan a «sin colocar» en la versión de cada uno.' : ''}</p></section>
      <div class="panel"><div class="fila"><span class="crece" id="tl-abierta">Los demás pueden añadir elementos<small>Cada uno podrá quitar los que ponga</small></span>
        <button type="button" class="interruptor" role="switch" aria-labelledby="tl-abierta" aria-checked="${String(f.abierta)}" data-abierta></button></div></div>
      <section class="bloque"><h2 class="etiqueta">Quién la ve</h2>${quien.pintar()}
        <p class="suave">${paraTodos() ? 'Con todos marcados, también la verá quien entre después en la app.' : 'Solo la verán las personas marcadas.'}</p></section>`}
      <p class="error" role="alert" hidden></p>
      <button type="button" class="boton principal" data-guardar>${soloAnadir ? 'Añadir' : id ? 'Guardar cambios' : 'Crear tier list'}</button>
      ${id && !soloAnadir && html`<button type="button" class="boton peligro" data-borrar>Borrar la tier list</button>`}</div>`);
    orden?.fin();
    const caja = raiz.querySelector('.tl-tiers');
    orden = caja && reordenable(caja, '[data-tier]', (a, b) => { leer(); f.niveles.splice(b, 0, ...f.niveles.splice(a, 1)); dibujar(); }, { asa: '.tl-asa' });
  }
  const leer = () => {
    raiz.querySelectorAll('[data-k]').forEach((x) => { f[x.dataset.k] = x.value; });
    raiz.querySelectorAll('[data-el-nombre]').forEach((x) => { f.elementos[+x.dataset.elNombre].nombre = x.value; });
    raiz.querySelectorAll('[data-tier-nombre]').forEach((x) => { f.niveles[+x.dataset.tierNombre].nombre = x.value; });
  };
  const caben = (n = 1) => {
    if ((soloAnadir ? orig.elementos.length : 0) + f.elementos.length + n <= MAX) return true;
    aviso(`Como mucho, ${MAX} elementos.`);
    return false;
  };

  function elegirUsuarios() {
    const puestos = new Set((soloAnadir ? orig.elementos : []).map((e) => e.usuario)), si = new Set(f.elementos.map((e) => e.usuario).filter(Boolean));
    const ids = [...new Set([...gente().filter((p) => p.activo && !puestos.has(p.id)).map((p) => p.id), ...si])];
    if (!ids.length) return aviso('Ya están todos.');
    const el = crear(html`<div class="velo"><section class="hoja" role="dialog" aria-modal="true" aria-label="Añadir usuarios"><h2>Añadir usuarios</h2>
      <p>Cada persona marcada será un elemento, con su foto.</p><div data-lista></div>
      <button type="button" class="boton principal" data-listo>Listo</button><button type="button" class="boton fantasma" data-cerrar>Cancelar</button></section></div>`);
    const poner = () => pintar(el.querySelector('[data-lista]'), s.pintar()), s = selector({ personas: () => ids, si, cambia: poner });
    poner();
    const capa = abrirCapa(el);
    el.addEventListener('click', (e) => {
      if (e.target === el || e.target.closest('[data-cerrar]')) return capa.cerrar();
      if (s.pulsar(e) || !e.target.closest('[data-listo]')) return;
      const ya = new Set(f.elementos.map((x) => x.usuario)), quedan = f.elementos.filter((x) => !x.usuario || si.has(x.usuario)), nuevos = ids.filter((u) => si.has(u) && !ya.has(u));
      if (!caben(nuevos.length - (f.elementos.length - quedan.length))) return;
      // Si se desmarca y se vuelve a marcar a alguien que ya estaba, sigue siendo el mismo elemento.
      f.elementos = [...quedan, ...nuevos.map((u) => (!soloAnadir && orig?.elementos.find((x) => x.usuario === u)) || { nombre: nombreDe(u), usuario: u })];
      capa.cerrar(); dibujar();
    });
  }
  function elegirColor(n) {
    const suyo = n.color.toUpperCase();
    const el = crear(html`<div class="velo"><section class="hoja" role="dialog" aria-modal="true" aria-label="Color de la tier"><h2>Color de la tier</h2>
      <div class="tl-colores">${COLORES.map((c, i) => html`<button type="button" data-c="${c}" aria-label="Color ${i + 1}" aria-pressed="${String(c === suyo)}" style="${color(c)}"></button>`)}</div>
      <button type="button" class="boton fantasma" data-cerrar>Cancelar</button></section></div>`);
    const capa = abrirCapa(el);
    el.addEventListener('click', (e) => {
      const b = e.target.closest('[data-c]');
      if (b) { n.color = b.dataset.c; dibujar(); }
      if (b || e.target === el || e.target.closest('[data-cerrar]')) capa.cerrar();
    });
  }
  async function ponerFoto(e = null) {
    let b;
    try { b = await fotoEditada('elemento', { quitar: !!e?.foto_url }); } catch (x) { return aviso(mensaje(x)); }
    if (!b || !vivo) return;
    leer();
    const x = e ?? { nombre: '' };
    soltar(x);
    x.blob = b === 'quitar' ? null : b;
    x.foto_url = b === 'quitar' ? null : URL.createObjectURL(b);
    if (!e) f.elementos.push(x);
    dibujar();
    if (!e) raiz.querySelector(`[data-el-nombre="${f.elementos.length - 1}"]`)?.focus();
  }
  async function guardar(b) {
    const err = raiz.querySelector('.error'), rotulo = b.textContent;
    const mal = (m) => { err.textContent = m; err.hidden = false; err.scrollIntoView({ behavior: 'smooth', block: 'center' }); };
    const limpio = (t) => t.trim().replace(/\s+/g, ' ');
    const els = f.elementos.filter((e) => e.usuario || e.id || e.foto_url || limpio(e.nombre));
    if (!soloAnadir && limpio(f.titulo).length < 2) return mal('Ponle un título.');
    if (els.some((e) => !e.usuario && !limpio(e.nombre))) return mal('Hay un elemento sin nombre.');
    if (els.length < (soloAnadir ? 1 : 2)) return mal(soloAnadir ? 'Añade al menos un elemento.' : 'Pon al menos dos elementos.');
    if (!soloAnadir && f.niveles.some((n) => !limpio(n.nombre))) return mal('Hay una tier sin nombre.');
    const todos = paraTodos(), otros = personas().filter((u) => f.gente.has(u) && u !== creador());
    if (!soloAnadir && !todos && !otros.length) return mal('Elige al menos a otra persona.');
    const quitar = soloAnadir ? [] : (orig?.elementos ?? []).filter((e) => !els.some((x) => x.id === e.id)).map((e) => e.id);
    const sinTier = soloAnadir ? [] : (orig?.niveles ?? []).filter((n) => !f.niveles.some((x) => x.id === n.id)).map((n) => n.id);
    ocupado = b.disabled = true; err.hidden = true;
    try {
      if (orig?.votos.some((v) => quitar.includes(v.e) || sinTier.includes(v.n))
        && !(await confirmar('Cambian las versiones ya hechas', `${quitar.length ? 'Los elementos que has quitado desaparecen de todas. ' : ''}${sinTier.length ? 'Lo que estaba en las tiers quitadas pasa a «sin colocar».' : ''}`, 'Guardar'))) return;
      const suben = els.filter((e) => e.blob);
      for (const [i, e] of suben.entries()) {
        b.textContent = `Subiendo fotos: ${i + 1} de ${suben.length}`;
        const url = await subir(e.blob);
        soltar(e);
        e.blob = null; e.foto_url = url;
      }
      b.textContent = 'Guardando\u2026';
      const elementos = els.map((e) => ({ ...(e.id && { id: e.id }), nombre: e.usuario ? datos.nombreEl(e).slice(0, 40) : limpio(e.nombre), foto_url: e.foto_url ?? null, usuario: e.usuario ?? null }));
      if (soloAnadir) {
        await datos.anadir(id, elementos);
        aviso(elementos.length === 1 ? 'Elemento añadido' : 'Elementos añadidos');
        return volver(`#/tierlists/${id}`);
      }
      const r = await datos.guardar({ ...(id && { id }), titulo: limpio(f.titulo), descripcion: f.descripcion.trim(), abierta: f.abierta, visibilidad: todos ? 'grupo' : 'personas', miembros: todos ? [] : otros,
        niveles: f.niveles.map((n) => ({ ...(n.id && { id: n.id }), nombre: limpio(n.nombre), color: n.color })), elementos, quitar });
      aviso(id ? 'Cambios guardados' : 'Tier list creada');
      if (id) volver(`#/tierlists/${id}`); else reemplazar(`#/tierlists/${r}`);
    } catch (x) { mal(mensaje(x)); } finally { ocupado = b.disabled = false; b.textContent = rotulo; }
  }
  const pulsar = async (e) => {
    const t = (q) => e.target.closest(q);
    if (t('[data-volver]')) return volver(id ? `#/tierlists/${id}` : '#/tierlists');
    if (ocupado || !listo || (!soloAnadir && quien.pulsar(e))) return;
    const b = t('button');
    if (!b) return;
    leer();
    const x = b.dataset;
    if ('nuevo' in x) return caben() && ponerFoto();
    if ('foto' in x) return ponerFoto(f.elementos[+x.foto]);
    if ('texto' in x) {
      if (!caben()) return;
      f.elementos.push({ nombre: '' }); dibujar();
      return raiz.querySelector(`[data-el-nombre="${f.elementos.length - 1}"]`)?.focus();
    }
    if ('usuarios' in x) return elegirUsuarios();
    if ('quitar' in x) { soltar(f.elementos.splice(+x.quitar, 1)[0]); return dibujar(); }
    if ('color' in x) return elegirColor(f.niveles[+x.color]);
    if ('quitarTier' in x) { f.niveles.splice(+x.quitarTier, 1); return dibujar(); }
    if ('tierNueva' in x) {
      f.niveles.push({ nombre: '', color: COLORES.find((c) => !f.niveles.some((n) => n.color.toUpperCase() === c)) ?? COLORES[0] }); dibujar();
      return raiz.querySelector(`[data-tier-nombre="${f.niveles.length - 1}"]`)?.focus();
    }
    if ('abierta' in x) { f.abierta = !f.abierta; return b.setAttribute('aria-checked', String(f.abierta)); }
    if ('guardar' in x) return guardar(b);
    if ('borrar' in x && await confirmar('¿Borrar la tier list?', `«${orig.titulo}» se borrará para todos, con las versiones y los comentarios. No se puede recuperar.`, 'Borrar')) {
      ocupado = true;
      try { await datos.borrar(id); aviso('Tier list borrada'); irAPestana('#/tierlists', '#/tierlists'); } catch (z) { aviso(mensaje(z)); } finally { ocupado = false; }
    }
  };
  raiz.addEventListener('click', pulsar);
  dibujar();
  // Se edita sobre lo ultimo del servidor, no sobre la copia guardada.
  if (id) datos.refrescarDetalle(id).then(() => { if (!vivo) return; cargar(); if (listo) dibujar(); else if (!datos.detalle(id)) reemplazar('#/tierlists'); }, (x) => aviso(mensaje(x)));
  return () => { vivo = false; orden?.fin(); raiz.removeEventListener('click', pulsar); f.elementos.forEach(soltar); };
}
