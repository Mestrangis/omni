// Panel para anadir lo que ha pasado (frase e imagen) a una entrada, o para apuntar una nota suelta.
import { html, crear } from '../../core/html.js';
import { icono } from '../../core/iconos.js';
import { abrirCapa, aviso, hora } from '../../core/ui.js';
import { mensaje } from '../../core/nube.js';
import { comprimir, subir, pedirImagen, hayCamara } from '../../core/imagenes.js';
import { miniatura } from '../../core/gente.js';
import { LETRAS, fuente, medidas, tiempoDe, ajustar, enClaro } from './estilo.js';
import { fondo } from './franja.js';
import { anotar, apuntar, anotarTarde, valorDe } from './datos.js';
import { completar, alAcabar } from './cola.js';

// tarde: noches cerradas en las que aun se puede anotar ({ clave, desde, hasta, nombre }): es un +1 olvidado, uno solo.
//   previa: { hora, texto, foto } con lo que ya se sabia (un +1 que no se pudo enviar a tiempo).
// entrada: { id, promesa } recien apuntada o una ya guardada (con texto e imagen_url). Sin entrada = nota nueva.
export function abrirNota(c, { entrada = null, tarde = null, previa = null, etiqueta, alGuardar } = {}) {
  let noche = tarde?.[0]?.clave ?? null;
  const idTarde = crypto.randomUUID();
  let imagen = entrada?.imagen_url ?? null, blob = previa?.foto ?? null, local = blob && URL.createObjectURL(blob), ocupado = false;
  const l = LETRAS[c.tipografia], f = fuente(c);
  const el = crear(html`<div class="cnt cnt-nota" role="dialog" aria-modal="true" aria-label="Añadir nota">
    <div class="cnt-nota-hero">${fondo(c, 1000)}<b style="${f.titulo}font-size:${l.titulo + 1}px">${c.titulo}</b>
      <span style="${f.numero}${enClaro(c) ? 'color:#F5F2EA' : ''}"><span>${c.tipo === 'contador' || c.tipo === 'competicion' ? valorDe(c) : tiempoDe(c).d}</span></span></div>
    <form>
      <div class="cnt-nota-tit"><div><span class="cnt-lab">${tarde ? '+1 olvidado' : etiqueta ?? 'Nota'}</span><b class="cnt-ancho">${tarde ? 'Anotar tarde' : '¿Qué ha pasado?'}</b></div>${entrada && html`<span>Opcional</span>`}</div>
      ${tarde && html`<span class="cnt-lab">${c.periodo === 'dia' ? 'Día' : 'Noche'}</span><div class="cnt-cuales" role="radiogroup" aria-label="Cuándo">${tarde.map((t, i) => html`<button type="button" role="radio" data-noche="${t.clave}" aria-checked="${String(!i)}">${t.nombre}</button>`)}</div>
        <label class="cnt-lab" for="cnt-hora">Hora aproximada</label><input id="cnt-hora" class="cnt-hora" type="time" value="${previa?.hora ?? ''}" required>
        <p class="cnt-ayuda" data-franja></p>`}
      <label class="cnt-lab" for="cnt-dicho">${tarde ? 'Comentario (opcional)' : 'Lo que ha dicho'}</label>
      <textarea id="cnt-dicho" maxlength="500" placeholder="Escríbelo tal cual…">${entrada?.texto ?? previa?.texto ?? ''}</textarea>
      <span class="cnt-lab">${tarde ? 'Foto (opcional)' : 'Foto o captura'}</span>
      <div class="cnt-fuentes"><button type="button" data-img="galeria">${icono('galeria', 18)}Galería</button>
        ${hayCamara && html`<button type="button" data-img="camara">${icono('camara', 18)}Cámara</button>`}</div>
      <div class="cnt-adjunta" hidden></div>
      <p class="error" role="alert" hidden></p>
      <div class="cnt-cierre"><button type="button" data-nada>${entrada ? 'Sin nada' : 'Cancelar'}</button><button class="si">${tarde ? 'Anotar +1' : 'Guardar'}</button></div>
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
  const cual = () => tarde.find((t) => t.clave === noche);
  function pintarNoche() {
    el.querySelectorAll('[data-noche]').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.noche === noche)));
    el.querySelector('[data-franja]').textContent = `Entre las ${hora(cual().desde)} y las ${hora(cual().hasta)}. Cuenta para esa ${c.periodo === 'dia' ? 'fecha' : 'noche'} y sale como «anotado tarde».`;
  }
  if (tarde) pintarNoche();
  el.addEventListener('click', async (e) => {
    const n = e.target.closest('[data-noche]');
    if (n) { noche = n.dataset.noche; return pintarNoche(); }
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
    const [hh, mm] = tarde ? el.querySelector('.cnt-hora').value.split(':').map(Number) : [];
    if (tarde && !Number.isInteger(mm)) { $err.textContent = 'Pon una hora aproximada.'; $err.hidden = false; el.querySelector('.cnt-hora').focus(); return; }
    if (!entrada && !tarde && !hayAlgo) { $txt.focus(); return; }
    if (entrada?.promesa && !hayAlgo) return capa.cerrar();
    // De un +1 recien apuntado se encarga la cola: espera a que haya conexion y lo pone.
    if (entrada?.contador) {
      const baja = alAcabar((id) => { if (id === entrada.id) { baja(); alGuardar?.(); } });
      completar(c, entrada.id, { texto, foto: blob });
      if (!navigator.onLine) aviso('Sin conexión: se enviará con el +1.');
      return capa.cerrar();
    }
    const b = el.querySelector('.si');
    ocupado = b.disabled = true;
    b.textContent = 'Guardando…';
    $err.hidden = true;
    try {
      if (blob) { imagen = await subir(blob); blob = null; }
      if (entrada) { await entrada.promesa; await anotar(entrada.id, { texto, imagen_url: imagen }); }
      else if (tarde) await anotarTarde(c, { id: idTarde, noche, minuto: hh * 60 + mm, texto, imagen });
      else await apuntar(c, 'nota', { texto, imagen_url: imagen }).promesa;
      capa.cerrar();
      alGuardar?.();
    } catch (x) { error(x); }
    ocupado = b.disabled = false;
    b.textContent = tarde ? 'Anotar +1' : 'Guardar';
  });
}
