// Crear una porra.
import { html, pintar } from '../../core/html.js';
import { aviso } from '../../core/ui.js';
import { mensaje, miId } from '../../core/nube.js';
import { gente } from '../../core/gente.js';
import { subir, fotoEditada } from '../../core/imagenes.js';
import { volver } from '../../app.js';
import * as datos from './datos.js';
import { cabecera, icono, cara } from './piezas.js';

const TIPOS = [['numero', 'Número', 'Gana el más cercano'], ['fecha', 'Fecha', 'Gana el día más cercano'], ['opcion', 'Opciones', 'Gana quien acierte']];
const LETRAS = 'ABCDEFGHIJKL';
const dosCifras = (n) => String(n).padStart(2, '0');
const dia = (d) => `${d.getFullYear()}-${dosCifras(d.getMonth() + 1)}-${dosCifras(d.getDate())}`;

export function montar(raiz) {
  const fin = new Date(Date.now() + 7 * 864e5);
  const f = { pregunta: '', descripcion: '', tipo: 'numero', opciones: ['', ''], dia: dia(fin), hora: '23:00', visibilidad: 'grupo', gente: new Set() };
  let foto = null, ocupado = false;

  function dibujar() {
    const otros = gente().filter((p) => p.activo && p.id !== miId());
    pintar(raiz, html`<div class="pagina po">${cabecera('Nueva porra')}
      <div class="pr-papel" style="gap:18px">
        <span class="pr-num">Porra · Borrador</span>
        <label class="pr-campo"><span>La pregunta</span><textarea class="pr-rayado" data-k="pregunta" rows="3" maxlength="140" placeholder="¿Cuántos días dura Pablo con su novia?">${f.pregunta}</textarea></label>
        <label class="pr-campo"><span>Descripción · opcional</span><textarea class="pr-rayado fino" data-k="descripcion" rows="3" maxlength="500" placeholder="Contexto, reglas, lo que haga falta">${f.descripcion}</textarea></label>
        <div class="pr-campo"><span>Imagen · opcional</span>
          <button type="button" class="pr-foto" data-foto>${foto ? html`<img src="${foto.url}" alt="Imagen de la porra (toca para cambiarla)">` : html`${icono('galeria', 18)}Toca para añadir una imagen`}</button></div>
        <div class="pr-campo"><span>Tipo de respuesta</span><div class="pr-tipos" role="radiogroup">${TIPOS.map(([id, n, d]) => html`<button type="button" role="radio" data-tipo="${id}" aria-checked="${String(f.tipo === id)}"><b>${n}</b><small>${d}</small></button>`)}</div>
          <span class="pr-nota">Si hay empate, ganan todos los empatados.</span></div>
        ${f.tipo === 'opcion' && html`<div class="pr-campo"><span>Opciones</span><div class="pr-ops">${f.opciones.map((o, i) => html`<div><i>${LETRAS[i]}</i><input class="pr-entrada" data-op="${i}" maxlength="60" value="${o}" placeholder="Opción ${i + 1}" autocomplete="off">
            ${f.opciones.length > 2 && html`<button type="button" class="pr-cuadro" data-quitar="${i}" aria-label="Quitar la opción">${icono('cerrar', 16)}</button>`}</div>`)}</div>
          ${f.opciones.length < 12 && html`<button type="button" class="pr-btn linea" data-anadir>${icono('mas', 16)}Añadir opción</button>`}</div>`}
        <div class="pr-campo"><span>Cierre de apuestas</span><div class="pr-dos">
            <input class="pr-entrada" data-k="dia" type="date" aria-label="Día de cierre" value="${f.dia}" min="${dia(new Date())}">
            <input class="pr-entrada" data-k="hora" type="time" aria-label="Hora de cierre" value="${f.hora}"></div>
          <span class="pr-nota">Hasta entonces cada uno apuesta una vez y puede cambiarla. Nadie ve las apuestas de los demás, solo cuántas hay.</span></div>
        <div class="pr-campo"><span>Quién la ve y apuesta</span><div class="pr-seg" role="radiogroup">
            <button type="button" role="radio" data-vis="grupo" aria-checked="${String(f.visibilidad === 'grupo')}">Todo el grupo</button>
            <button type="button" role="radio" data-vis="personas" aria-checked="${String(f.visibilidad === 'personas')}">Solo algunos</button></div>
          ${f.visibilidad === 'personas' && html`<div class="pr-elige">${otros.map((p) => html`<button type="button" data-quien="${p.id}" aria-pressed="${String(f.gente.has(p.id))}">${cara(p.id, 48)}<b>${p.nombre}</b></button>`)}</div>
            <span class="pr-nota">Tú la ves siempre. ${f.gente.size === 1 ? 'Y 1 persona más.' : `Y ${f.gente.size} personas más.`}</span>`}</div>
        <p class="pr-error" hidden></p></div>
      <button class="pr-btn" data-crear>Crear porra</button></div>`);
  }
  const leer = () => {
    raiz.querySelectorAll('[data-k]').forEach((x) => { f[x.dataset.k] = x.value; });
    raiz.querySelectorAll('[data-op]').forEach((x) => { f.opciones[+x.dataset.op] = x.value; });
  };
  const pulsar = async (e) => {
    const t = (q) => e.target.closest(q);
    if (t('[data-volver]')) return volver('#/porras');
    if (ocupado) return;
    if (t('[data-tipo]')) { leer(); f.tipo = t('[data-tipo]').dataset.tipo; return dibujar(); }
    if (t('[data-vis]')) { leer(); f.visibilidad = t('[data-vis]').dataset.vis; return dibujar(); }
    if (t('[data-quien]')) { leer(); const id = t('[data-quien]').dataset.quien; if (!f.gente.delete(id)) f.gente.add(id); return dibujar(); }
    if (t('[data-anadir]')) { leer(); f.opciones.push(''); dibujar(); return raiz.querySelector(`[data-op="${f.opciones.length - 1}"]`)?.focus(); }
    if (t('[data-quitar]')) { leer(); f.opciones.splice(+t('[data-quitar]').dataset.quitar, 1); return dibujar(); }
    if (t('[data-foto]')) {
      leer();
      let b;
      try { b = await fotoEditada('porra', { quitar: !!foto }); } catch (x) { return aviso(mensaje(x)); }
      if (b === 'quitar') { URL.revokeObjectURL(foto.url); foto = null; } else if (b) { if (foto) URL.revokeObjectURL(foto.url); foto = { blob: b, url: URL.createObjectURL(b) }; }
      return dibujar();
    }
    if (t('[data-crear]')) {
      leer();
      const err = raiz.querySelector('.pr-error'), b = t('[data-crear]');
      const mal = (m) => { err.textContent = m; err.hidden = false; err.scrollIntoView({ behavior: 'smooth', block: 'center' }); };
      if (f.pregunta.trim().length < 3) return mal('Escribe la pregunta.');
      const cierre = new Date(`${f.dia}T${f.hora || '23:00'}`);
      if (!f.dia || Number.isNaN(+cierre) || cierre <= Date.now() + 6e4) return mal('El cierre tiene que ser en el futuro.');
      const ops = [...new Set(f.opciones.map((o) => o.trim()).filter(Boolean))];
      if (f.tipo === 'opcion' && ops.length < 2) return mal('Pon al menos dos opciones distintas.');
      if (f.visibilidad === 'personas' && !f.gente.size) return mal('Elige al menos a una persona.');
      ocupado = true; b.disabled = true; err.hidden = true;
      try {
        const imagen_url = foto ? await subir(foto.blob) : null;
        const id = await datos.crear({ pregunta: f.pregunta.trim(), descripcion: f.descripcion.trim(), imagen_url, tipo: f.tipo,
          opciones: f.tipo === 'opcion' ? ops : [], cierre: cierre.toISOString(), visibilidad: f.visibilidad }, [...f.gente]);
        aviso('Porra creada');
        location.replace(`#/porras/${id}`);
      } catch (x) { mal(mensaje(x)); b.disabled = false; } finally { ocupado = false; }
    }
  };
  raiz.addEventListener('click', pulsar);
  dibujar();
  return () => { raiz.removeEventListener('click', pulsar); if (foto) URL.revokeObjectURL(foto.url); };
}
