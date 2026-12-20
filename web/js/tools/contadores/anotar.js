// Panel para anadir lo que ha pasado (frase e imagen) a una entrada, o para apuntar una nota suelta.
import { html, crear } from '../../core/html.js';
import { icono } from '../../core/iconos.js';
import { abrirCapa } from '../../core/ui.js';
import { mensaje } from '../../core/nube.js';
import { comprimir, subir, pedirImagen, hayCamara } from '../../core/imagenes.js';
import { miniatura } from '../../core/gente.js';
import { LETRAS, fuente, medidas, tiempoDe, ajustar } from './estilo.js';
import { fondo } from './franja.js';
import { anotar, apuntar, valorDe } from './datos.js';

// entrada: { id, promesa } recien apuntada o una ya guardada (con texto e imagen_url). Sin entrada = nota nueva.
export function abrirNota(c, { entrada = null, etiqueta, alGuardar } = {}) {
  let imagen = entrada?.imagen_url ?? null, blob = null, local = null, ocupado = false;
  const l = LETRAS[c.tipografia], f = fuente(c);
  const el = crear(html`<div class="cnt cnt-nota" role="dialog" aria-modal="true" aria-label="Añadir nota">
    <div class="cnt-nota-hero">${fondo(c, 1000)}<b style="${f.titulo}font-size:${l.titulo + 1}px">${c.titulo}</b>
      <span style="${f.numero}"><span>${c.tipo === 'contador' || c.tipo === 'competicion' ? valorDe(c) : tiempoDe(c).d}</span></span></div>
    <form>
      <div class="cnt-nota-tit"><div><span class="cnt-lab">${etiqueta ?? 'Nota'}</span><b class="cnt-ancho">¿Qué ha pasado?</b></div>${entrada && html`<span>Opcional</span>`}</div>
      <label class="cnt-lab" for="cnt-dicho">Lo que ha dicho</label>
      <textarea id="cnt-dicho" maxlength="500" placeholder="Escríbelo tal cual…">${entrada?.texto ?? ''}</textarea>
      <span class="cnt-lab">Foto o captura</span>
      <div class="cnt-fuentes"><button type="button" data-img="galeria">${icono('galeria', 18)}Galería</button>
        ${hayCamara && html`<button type="button" data-img="camara">${icono('camara', 18)}Cámara</button>`}</div>
      <div class="cnt-adjunta" hidden></div>
      <p class="error" role="alert" hidden></p>
      <div class="cnt-cierre"><button type="button" data-nada>${entrada ? 'Sin nada' : 'Cancelar'}</button><button class="si">Guardar</button></div>
    </form></div>`);
  const soltar = () => { if (local) URL.revokeObjectURL(local); local = null; };
  const capa = abrirCapa(el, soltar);
  const num = el.querySelector('.cnt-nota-hero > span > span');
  num.style.display = 'inline-block';
  ajustar(num, Math.round(medidas(c).gran * 0.65), el.querySelector('.cnt-nota-hero').clientWidth * 0.5);

  const $adj = el.querySelector('.cnt-adjunta'), $err = el.querySelector('.error'), $txt = el.querySelector('textarea');
  const error = (e) => { $err.textContent = mensaje(e); $err.hidden = false; };
  function pintarAdjunta(nombre = 'Imagen guardada') {
    const src = local ?? (imagen && miniatura(imagen, 200));
    $adj.hidden = !src;
    $adj.innerHTML = src ? String(html`<img src="${src}" alt=""><span>${nombre}</span><button type="button" class="cnt-b44" data-quitar aria-label="Quitar imagen">${icono('cerrar', 18)}</button>`) : '';
  }
  pintarAdjunta();
  el.addEventListener('click', async (e) => {
    if (e.target.closest('[data-nada]')) return capa.cerrar();
    if (e.target.closest('[data-quitar]')) { soltar(); blob = imagen = null; return pintarAdjunta(); }
    const b = e.target.closest('[data-img]');
    if (!b) return;
    $err.hidden = true;
    try {
      const archivo = await pedirImagen(b.dataset.img === 'camara');
      if (!archivo) return;
      blob = await comprimir(archivo); soltar(); local = URL.createObjectURL(blob); pintarAdjunta(archivo.name);
    }
    catch (x) { error(x); }
  });
  el.querySelector('form').addEventListener('submit', async (e) => {
    e.preventDefault();
    if (ocupado) return;
    const texto = $txt.value.trim() || null;
    const hayAlgo = texto || blob || imagen;
    if (!entrada && !hayAlgo) { $txt.focus(); return; }
    if (entrada?.promesa && !hayAlgo) return capa.cerrar();
    const b = el.querySelector('.si');
    ocupado = b.disabled = true;
    b.textContent = 'Guardando…';
    $err.hidden = true;
    try {
      if (blob) { imagen = await subir(blob); blob = null; }
      if (entrada) { await entrada.promesa; await anotar(entrada.id, { texto, imagen_url: imagen }); }
      else await apuntar(c, 'nota', { texto, imagen_url: imagen }).promesa;
      capa.cerrar();
      alGuardar?.();
    } catch (x) { error(x); }
    ocupado = b.disabled = false;
    b.textContent = 'Guardar';
  });
}
