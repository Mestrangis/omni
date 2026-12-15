// Crear y editar listas de opciones (texto, con foto y color opcionales).
import { html, pintar } from '../../core/html.js';
import { icono as comun } from '../../core/iconos.js';
import { aviso, confirmar, elegir } from '../../core/ui.js';
import { mensaje } from '../../core/nube.js';
import { miniatura, nombreDe } from '../../core/gente.js';
import { subir, fotoEditada } from '../../core/imagenes.js';
import { volver } from '../../app.js';
import * as datos from './datos.js';
import { cabecera, PALETA, colores, tinta } from './piezas.js';

export function montar(raiz, id) {
  const nueva = id === 'nueva';
  let l = null, puede = true, ocupado = false;
  const fotos = new Map(); // indice -> blob pendiente de subir

  function cargar() {
    if (l) return;
    if (nueva) { l = { id: crypto.randomUUID(), nombre: '', visibilidad: 'privado', opciones: [{ texto: '' }, { texto: '' }] }; return; }
    const x = datos.una(id);
    if (x) { l = structuredClone(x); puede = datos.puedeEditar(x); }
  }
  function dibujar() {
    cargar();
    if (!l) return pintar(raiz, html`<div class="pagina az">${cabecera('Lista')}<p class="vacio">${datos.todas() ? 'Esta lista ya no existe.' : 'Cargando…'}</p></div>`);
    const c = colores(l.opciones);
    pintar(raiz, html`<div class="pagina az">${cabecera(nueva ? 'Nueva lista' : puede ? 'Editar lista' : l.nombre,
      !nueva && html`<a class="cuadrado" href="#/azar/ruleta/${l.id}" aria-label="Girar con esta lista">${comun('reiniciar', 20)}</a>`)}
      ${puede ? html`<label class="campo"><span>Nombre</span><input data-nombre maxlength="60" value="${l.nombre}" placeholder="Por ejemplo: Dónde cenamos" autocomplete="off"></label>
        <div class="campo"><span>Quién la ve</span><div class="az-seg" role="radiogroup">
          <button type="button" role="radio" data-vis="privado" aria-checked="${String(l.visibilidad === 'privado')}">${comun('privado', 16)}Solo yo</button>
          <button type="button" role="radio" data-vis="grupo" aria-checked="${String(l.visibilidad === 'grupo')}">${comun('grupo', 16)}Todo el grupo</button></div>
          ${l.visibilidad === 'grupo' && html`<small>Cualquiera del grupo puede usarla para sortear. Solo quien la creó y el admin pueden cambiarla.</small>`}</div>`
        : html`<p class="suave">Lista del grupo de ${nombreDe(l.creador)}. Solo quien la creó o el admin pueden cambiarla.</p>`}
      <section class="az-sec"><h2 class="etiqueta">Opciones (${l.opciones.length})</h2>
        <div class="panel az-opciones">${l.opciones.map((o, i) => html`<div class="az-op">
          <button type="button" class="az-color" data-color="${i}" style="background:${c[i]};color:${tinta(c[i])}" aria-label="Color de la opción" ${puede ? '' : 'disabled'}>${(fotos.has(i) || o.imagen_url) ? html`<img src="${fotos.has(i) ? fotos.get(i).url : miniatura(o.imagen_url, 120)}" alt="">` : ''}</button>
          ${puede ? html`<input data-texto="${i}" maxlength="60" value="${o.texto}" placeholder="Opción ${i + 1}" autocomplete="off" aria-label="Opción ${i + 1}">
            <button type="button" class="cuadrado az-sin" data-foto="${i}" aria-label="Foto de la opción">${comun('galeria', 18)}</button>
            <button type="button" class="cuadrado az-sin" data-quitar="${i}" aria-label="Quitar la opción">${comun('cerrar', 16)}</button>`
          : html`<span class="crece">${o.texto}</span>`}</div>`)}</div>
        ${puede && l.opciones.length < 60 && html`<button class="boton secundario" data-anadir>${comun('mas', 18)}Añadir opción</button>`}</section>
      ${puede && html`<p class="error" hidden></p><button class="boton principal" data-guardar>${nueva ? 'Crear lista' : 'Guardar'}</button>
        ${!nueva && html`<button class="boton peligro" data-borrar>Borrar la lista</button>`}`}</div>`);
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
    if (t('[data-vis]')) { leer(); l.visibilidad = t('[data-vis]').dataset.vis; return dibujar(); }
    if (t('[data-anadir]')) { leer(); l.opciones.push({ texto: '' }); dibujar(); return raiz.querySelector(`[data-texto="${l.opciones.length - 1}"]`)?.focus(); }
    if (t('[data-quitar]')) {
      leer();
      const i = +t('[data-quitar]').dataset.quitar;
      l.opciones.splice(i, 1);
      const resto = new Map();
      for (const [k, v] of fotos) if (k !== i) resto.set(k > i ? k - 1 : k, v);
      fotos.clear(); resto.forEach((v, k) => fotos.set(k, v));
      return dibujar();
    }
    if (t('[data-color]')) {
      leer();
      const i = +t('[data-color]').dataset.color;
      const r = await elegir({ titulo: 'Color de la opción', opciones: [{ id: '', nombre: 'Automático' }, ...PALETA.map((p) => ({ id: p, nombre: html`<span class="az-muestra" style="background:${p}"></span>${p}` }))] });
      if (r === null) return;
      if (r) l.opciones[i].color = r; else delete l.opciones[i].color;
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
      const err = raiz.querySelector('.error'), b = t('[data-guardar]');
      const mal = (m) => { err.textContent = m; err.hidden = false; };
      l.nombre = l.nombre.trim();
      if (!l.nombre) return mal('Ponle nombre a la lista.');
      const ops = l.opciones.map((o, i) => ({ o: { ...o, texto: o.texto.trim().replace(/\s+/g, ' ') }, i })).filter((x) => x.o.texto);
      if (ops.length < 2) return mal('Pon al menos dos opciones.');
      ocupado = true; b.disabled = true; err.hidden = true;
      try {
        for (const x of ops) if (fotos.has(x.i)) x.o.imagen_url = await subir(fotos.get(x.i).blob);
        await datos.guardar({ ...l, opciones: ops.map((x) => x.o) }, nueva);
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
