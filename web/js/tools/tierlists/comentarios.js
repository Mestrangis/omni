// Los comentarios de una plantilla: se ven despues de votar. Con imagen, respuestas, "me gusta" y mencion de un elemento.
import { html, pintar } from '../../core/html.js';
import { abrirCapa, aviso, confirmar, hace } from '../../core/ui.js';
import { mensaje, miId } from '../../core/nube.js';
import * as gentes from '../../core/gente.js';
import * as novedades from '../../core/novedades.js';
import { subir, fotoEditada } from '../../core/imagenes.js';
import { volver } from '../../app.js';
import * as datos from './datos.js';
import { cabecera, icono, ficha, fichita, hoja, hojaVotos, miniaturaTiers } from './piezas.js';
import { esperar } from '../../core/espera.js';

// panel: dentro de la columna derecha del PC, sin cabecera y con su propio desplazamiento.
export function montar(raiz, id, { panel = false } = {}) {
  let vivo = true, cargada = false, fallo = false, enviando = false, imagen = null, padre = null, elemento = null; // imagen: { blob, url }
  pintar(raiz, html`<div class="pagina tl tl-charla">${!panel && cabecera('Comentarios')}<div class="tl-parte" data-p="lista"></div>
    <form class="tl-escribir" hidden><div class="tl-adjuntos" data-p="adjuntos"></div><div><button type="button" class="tl-cuadro" data-imagen aria-label="Añadir una imagen">${icono('imagen')}</button>
      <button type="button" class="tl-cuadro" data-mencion aria-label="Mencionar un elemento">${icono('elemento')}</button>
      <textarea rows="1" maxlength="1000" placeholder="Escribe algo\u2026" aria-label="Comentario"></textarea><button class="tl-cuadro negro" aria-label="Enviar">${icono('enviar')}</button></div></form></div>`);
  const parte = (n) => raiz.querySelector(`[data-p="${n}"]`), form = raiz.querySelector('form'), texto = raiz.querySelector('textarea'), puestas = {};
  const poner = (n, h) => { const s = String(h); if (puestas[n] !== s) { puestas[n] = s; parte(n).innerHTML = s; } };

  function uno(d, c, hijos = []) {
    const e = c.elemento && d.elementos.find((x) => x.id === c.elemento), g = e && d.grupo.find((x) => x.elemento === e.id), n = g && d.niveles.find((x) => x.id === g.nivel);
    return html`<article class="tl-coment${c.padre ? ' hijo' : ''}">${c.borrado ? html`<p class="tl-ido">Comentario borrado</p>` : html`${gentes.avatar(c.autor, c.padre ? 28 : 36)}<div>
        <header><b>${c.autor === miId() ? 'Tú' : gentes.nombreDe(c.autor)}</b><small>${hace(c.creado_en)}</small>${novedades.marca(c.id)}</header>${c.texto && html`<p>${c.texto}</p>`}
        ${c.imagen_url && html`<button type="button" class="tl-imagen" data-ver="${c.imagen_url}" aria-label="Ver la imagen"><img src="${gentes.miniatura(c.imagen_url, 800)}" alt="Imagen del comentario" loading="lazy"></button>`}
        ${e && html`<button type="button" class="tl-mencion" data-el="${e.id}" aria-label="${datos.nombreEl(e) || 'Elemento sin nombre'}">${fichita(e, datos.nombreEl(e) ? 24 : 44)}${(datos.nombreEl(e) || n) && html`<span>${datos.nombreEl(e)}${n ? html`${datos.nombreEl(e) ? ', en ' : 'En '}<b>${n.nombre}</b> del grupo` : ''}</span>`}</button>`}
        <footer><button type="button" data-gusta="${c.id}" aria-pressed="${String(c.me_gusta)}" aria-label="Me gusta: ${c.gustos}">${icono('llama', 14)}${c.gustos || 'Me gusta'}</button><button type="button" data-responder="${c.id}">Responder</button>
          ${c.autor === miId() && html`<button type="button" data-borrar="${c.id}">Borrar</button>`}</footer></div>`}
      ${hijos.length > 0 && html`<div class="tl-hijos">${hijos.map((h) => uno(d, h))}</div>`}</article>`;
  }
  function dibujar() {
    if (!vivo) return;
    const d = datos.detalle(id);
    form.hidden = !d?.ve_comentarios;
    if (!d) return poner('lista', html`<p class="tl-vacio">${cargada ? 'Esta tier list no existe o no es para ti.' : fallo ? 'No se ha podido cargar. Comprueba la conexión.' : esperar()}</p>`);
    const v = datos.mia(d), l = d.comentarios;
    const carta = !panel && html`<div class="tl-tira">${miniaturaTiers(d.niveles.map((n) => ({ ...n, n: v[n.id]?.length ?? 0 })), 52)}<span class="crece"><b>${d.titulo}</b><small>${!d.ve_comentarios ? 'Los comentarios se ven después de votar' : datos.enviada(d) ? 'Solo ves comentarios porque ya has votado' : 'Ya está cerrada: los comentarios están abiertos'}</small></span></div>`;
    if (!d.ve_comentarios) {
      return poner('lista', html`${carta}<div class="tl-cerrojo">${icono('candado', 30)}<b>${d.comentarios_n === 1 ? 'Hay 1 comentario' : d.comentarios_n ? `Hay ${d.comentarios_n} comentarios` : 'Aún no hay comentarios'}</b><span>Envía tu versión para leerlos y escribir.</span>${!panel && html`<a class="tl-btn" href="#/tierlists/${id}">Ir a mi versión</a>`}</div>`);
    }
    if (padre && !l.some((c) => c.id === padre && !c.borrado)) padre = null;
    if (elemento && !d.elementos.some((e) => e.id === elemento)) elemento = null;
    poner('lista', html`${carta}${l.length ? html`<div>${l.filter((c) => !c.padre).map((c) => uno(d, c, l.filter((x) => x.padre === c.id)))}</div>` : html`<p class="tl-vacio">Nadie ha comentado todavía.</p>`}`);
    const e = elemento && d.elementos.find((x) => x.id === elemento), p = padre && l.find((c) => c.id === padre);
    const quitar = (q, n) => html`<button type="button" data-quitar="${q}" aria-label="${n}">${icono('equis', 10)}</button>`;
    poner('adjuntos', html`${p && html`<span>Respondes a ${p.autor === miId() ? 'ti' : gentes.nombreDe(p.autor)}${quitar('padre', 'No responder')}</span>`}
      ${e && html`<span>${fichita(e, datos.nombreEl(e) ? 24 : 36)}${datos.nombreEl(e)}${quitar('elemento', 'Quitar la mención')}</span>`}${imagen && html`<span><img src="${imagen.url}" alt="">Imagen${quitar('imagen', 'Quitar la imagen')}</span>`}`);
  }
  const soltar = () => { if (imagen) URL.revokeObjectURL(imagen.url); imagen = null; };
  const crecer = () => { texto.style.height = 'auto'; texto.style.height = `${Math.min(120, texto.scrollHeight + 2)}px`; };
  function mencionar(d) {
    const el = hoja('Mencionar un elemento', html`<h2>Mencionar un elemento</h2><div class="tl-rejilla">${d.elementos.map((e) => ficha(e, { t: 62 }))}</div>`), capa = abrirCapa(el);
    el.addEventListener('click', (x) => {
      const b = x.target.closest('[data-el]');
      if (b) { elemento = b.dataset.el; dibujar(); }
      if (b || x.target === el || x.target.closest('.tl-tirador')) { capa.cerrar(); if (b) texto.focus(); }
    });
  }
  function verImagen(url) {
    const el = hoja('Imagen', html`<img class="tl-entera" src="${gentes.miniatura(url, 1600)}" alt="Imagen del comentario">`), capa = abrirCapa(el);
    el.addEventListener('click', () => capa.cerrar());
  }
  const pulsar = async (e) => {
    const t = (q) => e.target.closest(q), d = datos.detalle(id), dice = (p) => p.catch((x) => aviso(mensaje(x)));
    if (t('[data-volver]')) return volver(`#/tierlists/${id}`);
    if (!d) return;
    if (t('[data-gusta]')) { const b = t('[data-gusta]'); if (b.disabled) return; b.disabled = true; await dice(datos.gusta(id, b.dataset.gusta, b.getAttribute('aria-pressed') !== 'true')); b.disabled = false; return; }
    if (t('[data-responder]')) { padre = t('[data-responder]').dataset.responder; dibujar(); return texto.focus(); }
    if (t('[data-ver]')) return verImagen(t('[data-ver]').dataset.ver);
    if (t('[data-el]')) { const x = d.elementos.find((k) => k.id === t('[data-el]').dataset.el); if (x && d.ve_resto) hojaVotos(d, x); return; }
    if (t('[data-borrar]')) {
      const c = t('[data-borrar]').dataset.borrar;
      if (await confirmar('¿Borrar el comentario?', 'No se puede recuperar. Las respuestas se quedan.', 'Borrar')) dice(datos.borrarComentario(id, c));
      return;
    }
    if (enviando) return;
    if (t('[data-quitar]')) { const q = t('[data-quitar]').dataset.quitar; if (q === 'imagen') soltar(); else if (q === 'padre') padre = null; else elemento = null; return dibujar(); }
    if (t('[data-mencion]')) return mencionar(d);
    if (t('[data-imagen]')) {
      let b;
      try { b = await fotoEditada('comentario'); } catch (x) { return aviso(mensaje(x)); }
      if (!b || !vivo) return;
      soltar();
      imagen = { blob: b, url: URL.createObjectURL(b) };
      dibujar();
    }
  };
  const enviar = async (e) => {
    e.preventDefault();
    const s = texto.value.trim(), b = form.querySelector('button.negro');
    if ((!s && !imagen) || enviando) return;
    enviando = b.disabled = true;
    try {
      const url = imagen && (imagen.subida ??= await subir(imagen.blob));
      await datos.comentar(id, { texto: s, imagen: url, padre, elemento });
      const suelto = !padre;
      texto.value = ''; padre = elemento = null; soltar(); crecer(); dibujar();
      if (suelto && vivo) (panel ? parte('lista') : window).scrollTo({ top: 1e7, behavior: 'smooth' });
    } catch (x) { aviso(mensaje(x)); } finally { enviando = b.disabled = false; }
  };
  raiz.addEventListener('click', pulsar);
  form.addEventListener('submit', enviar);
  texto.addEventListener('input', crecer);
  dibujar();
  datos.cargarCache(id).then(() => datos.refrescarDetalle(id)).then(() => { cargada = true; dibujar(); }, () => { fallo = true; dibujar(); });
  const q = [datos.alCambiar(dibujar), novedades.alCambiar(dibujar), gentes.alCambiar(dibujar), datos.enDirecto(id)];
  return () => { vivo = false; q.forEach((f) => f()); raiz.removeEventListener('click', pulsar); soltar(); };
}
