// Crear y editar listas de opciones (texto, con foto y color opcionales).
import { html, pintar } from '../../core/html.js';
import { aviso, confirmar } from '../../core/ui.js';
import { mensaje, miId } from '../../core/nube.js';
import { gente, miniatura, nombreDe } from '../../core/gente.js';
import { quien as elegirQuien, confirmarAnterior } from '../../core/quien.js';
import { subir, fotoEditada } from '../../core/imagenes.js';
import { volver } from '../../app.js';
import * as datos from './datos.js';
import { cabecera, PALETA, colores, icono, ajustar } from './piezas.js';
import { esperar } from '../../core/espera.js';

export function montar(raiz, id) {
  const nueva = id === 'nueva';
  let l = null, puede = true, ocupado = false, abierta = -1, antes = null;
  const si = new Set([miId()]); // con quien se comparte
  const quien = elegirQuien({ tipos: ['privado', 'grupo', 'personas'], tipo: () => l.visibilidad, poner: (v) => { l.visibilidad = v; }, si, cambia: () => { leer(); dibujar(); },
    personas: () => gente().filter((p) => p.activo || si.has(p.id)).map((p) => p.id), fijo: (u) => u === miId(), motivo: () => 'La lista es tuya: la ves siempre.' });
  const fotos = new Map(); // indice -> blob pendiente de subir

  function cargar() {
    if (l) return;
    if (nueva) { l = { id: crypto.randomUUID(), nombre: '', visibilidad: 'privado', opciones: [{ texto: '' }, { texto: '' }] }; return; }
    const x = datos.una(id);
    if (x) { l = structuredClone(x); puede = datos.puedeEditar(x); (l.miembros ?? []).forEach((u) => si.add(u)); antes = { tipo: x.visibilidad, personas: [...si] }; }
  }
  function dibujar() {
    cargar();
    if (!l) return pintar(raiz, html`<div class="pagina az">${cabecera('Lista')}<p class="vacio">${datos.todas() ? 'Esta lista ya no existe.' : esperar()}</p></div>`);
    const c = colores(l.opciones);
    if (!puede) {
      pintar(raiz, html`<div class="pagina az">${cabecera(l.nombre, html`<a class="az-cuadro" href="#/azar/ruleta/${l.id}" aria-label="Girar con esta lista">${icono('otra', 18)}</a>`)}
        <p class="az-texto">Lista de ${nombreDe(l.creador)}${l.visibilidad === 'grupo' ? ' para todo el grupo' : ''}. Solo puede cambiarla quien la creó.</p>
        <ul class="az-ops">${l.opciones.map((o, i) => html`<li style="--c:${c[i]}"><div><span class="raya"></span>${o.imagen_url && html`<span class="foto"><img src="${miniatura(o.imagen_url, 132)}" alt="" loading="lazy"></span>`}<span style="flex:1;min-width:0;font-weight:500;overflow-wrap:anywhere">${o.texto}</span></div></li>`)}</ul>
        <div class="az-pie"><a class="az-btn oro" href="#/azar/ruleta/${l.id}"><span>Girar con esta lista</span></a></div></div>`);
      return ajustar(raiz);
    }
    pintar(raiz, html`<div class="pagina az">
      <header class="az-cab-lista"><button type="button" data-volver>Cancelar</button><h1><span data-ajusta="16">${nueva ? 'Nueva lista' : 'Editar lista'}</span></h1><button type="button" data-guardar>Guardar</button></header>
      <label class="az-grupo"><span class="az-etq">Nombre</span><input class="az-campo az-nombre-lista" data-nombre maxlength="60" value="${l.nombre}" placeholder="Dónde cenamos" autocomplete="off"></label>
      <div class="az-grupo"><h2 class="az-etq">Quién la ve</h2>
        ${quien.pintar()}
        ${l.visibilidad !== 'privado' && html`<p class="az-texto" style="font-size:12.5px">Quien la ve puede usarla en la ruleta. Solo la cambias tú.</p>`}</div>
      <section class="az-sec" style="gap:10px"><div class="az-tit"><h2 class="az-etq">Opciones · ${l.opciones.length}</h2>${!nueva && html`<a href="#/azar/ruleta/${l.id}">Girar con ella</a>`}</div>
        <ul class="az-ops">${l.opciones.map((o, i) => html`<li class="${abierta === i ? 'abierta' : ''}" style="--c:${c[i]}"><div>
            <span class="raya" aria-hidden="true"></span>
            <button type="button" class="foto" data-foto="${i}" aria-label="Foto de la opción">${(fotos.has(i) || o.imagen_url) ? html`<img src="${fotos.has(i) ? fotos.get(i).url : miniatura(o.imagen_url, 132)}" alt="">` : 'Foto'}</button>
            <input data-texto="${i}" maxlength="60" value="${o.texto}" placeholder="Opción ${i + 1}" autocomplete="off" aria-label="Texto de la opción ${i + 1}">
            <button type="button" class="mas" data-abrir="${i}" aria-label="Color y más" aria-expanded="${String(abierta === i)}">${icono('puntos', 18)}</button></div>
          ${abierta === i && html`<div class="muestras"><button type="button" data-pon="" aria-label="Color automático" aria-pressed="${String(!o.color)}"></button>
            ${PALETA.map((p) => html`<button type="button" data-pon="${p}" aria-label="Color ${p}" aria-pressed="${String(o.color === p)}" style="--c:${p}"></button>`)}
            <button type="button" class="quitar" data-quitar="${i}">Quitar opción</button></div>`}</li>`)}</ul>
        ${l.opciones.length < 60 && html`<button type="button" class="az-anadir" data-anadir>${icono('mas', 16)}Añadir opción</button>`}</section>
      <p class="error" hidden></p>
      <div class="az-pie" style="gap:6px"><button class="az-btn oro" data-guardar><span>${nueva ? 'Crear lista' : 'Guardar lista'}</span></button>
        ${!nueva && html`<button class="az-btn nada" data-borrar><span>Borrar lista</span></button>`}</div></div>`);
    ajustar(raiz);
  }
  const leer = () => {
    const n = raiz.querySelector('[data-nombre]');
    if (n) l.nombre = n.value;
    raiz.querySelectorAll('[data-texto]').forEach((x) => { l.opciones[+x.dataset.texto].texto = x.value; });
  };
  const pulsar = async (e) => {
    const t = (s) => e.target.closest(s);
    if (t('[data-volver]')) return volver('#/azar');
    if (!l || !puede || ocupado) return;
    if (quien.pulsar(e)) return;
    if (t('[data-anadir]')) { leer(); l.opciones.push({ texto: '' }); dibujar(); return raiz.querySelector(`[data-texto="${l.opciones.length - 1}"]`)?.focus(); }
    if (t('[data-quitar]')) {
      leer();
      const i = +t('[data-quitar]').dataset.quitar;
      l.opciones.splice(i, 1); abierta = -1;
      const resto = new Map();
      for (const [k, v] of fotos) if (k !== i) resto.set(k > i ? k - 1 : k, v);
      fotos.clear(); resto.forEach((v, k) => fotos.set(k, v));
      return dibujar();
    }
    if (t('[data-abrir]')) { leer(); const i = +t('[data-abrir]').dataset.abrir; abierta = abierta === i ? -1 : i; return dibujar(); }
    if (t('[data-pon]') && abierta >= 0) {
      leer();
      const r = t('[data-pon]').dataset.pon;
      if (r) l.opciones[abierta].color = r; else delete l.opciones[abierta].color;
      return dibujar();
    }
    if (t('[data-foto]')) {
      leer();
      const i = +t('[data-foto]').dataset.foto, tiene = fotos.has(i) || !!l.opciones[i].imagen_url;
      let f;
      try { f = await fotoEditada('opcion', { quitar: tiene }); } catch (x) { return aviso(mensaje(x)); }
      if (f === 'quitar') { fotos.delete(i); delete l.opciones[i].imagen_url; }
      else if (f) { fotos.set(i, { blob: f, url: URL.createObjectURL(f) }); }
      return dibujar();
    }
    if (t('[data-borrar]')) {
      if (!(await confirmar('¿Borrar la lista?', `Se borra «${l.nombre}» para siempre.`, 'Borrar'))) return;
      try { await datos.borrar(l.id); volver('#/azar'); } catch (x) { aviso(mensaje(x)); }
      return;
    }
    if (t('[data-guardar]')) {
      leer();
      const err = raiz.querySelector('.error'), b = raiz.querySelector('.az-pie [data-guardar]');
      const mal = (m) => { err.textContent = m; err.hidden = false; };
      l.nombre = l.nombre.trim();
      if (!l.nombre) return mal('Ponle nombre a la lista.');
      const ops = l.opciones.map((o, i) => ({ o: { ...o, texto: o.texto.trim().replace(/\s+/g, ' ') }, i })).filter((x) => x.o.texto);
      if (ops.length < 2) return mal('Pon al menos dos opciones.');
      l.miembros = l.visibilidad === 'personas' ? [...si].filter((u) => u !== miId()) : [];
      if (l.visibilidad === 'personas' && !l.miembros.length) return mal('Elige al menos a otra persona.');
      if (!(await confirmarAnterior(antes, { tipo: l.visibilidad, personas: [...si] }))) return;
      ocupado = true; b.disabled = true; err.hidden = true;
      try {
        for (const x of ops) if (fotos.has(x.i)) x.o.imagen_url = await subir(fotos.get(x.i).blob);
        await datos.guardar({ ...l, opciones: ops.map((x) => x.o) });
        aviso(nueva ? 'Lista creada' : 'Guardada');
        volver('#/azar');
      } catch (x) { mal(mensaje(x)); b.disabled = false; } finally { ocupado = false; }
    }
  };
  raiz.addEventListener('click', pulsar);
  dibujar();
  datos.cargarCache().then(() => { if (!l) dibujar(); });
  datos.refrescar().then(() => { if (!l) dibujar(); }).catch(() => {});
  return () => { raiz.removeEventListener('click', pulsar); fotos.forEach((f) => URL.revokeObjectURL(f.url)); };
}
