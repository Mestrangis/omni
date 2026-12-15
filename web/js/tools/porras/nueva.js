// Crear una porra.
import { html, pintar } from '../../core/html.js';
import { icono as comun } from '../../core/iconos.js';
import { aviso } from '../../core/ui.js';
import { mensaje, miId } from '../../core/nube.js';
import { gente, avatar } from '../../core/gente.js';
import { subir, fotoEditada } from '../../core/imagenes.js';
import { volver } from '../../app.js';
import * as datos from './datos.js';
import { cabecera, TIPOS } from './piezas.js';

const local = (d) => new Date(d.getTime() - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 16);

export function montar(raiz) {
  const fin = new Date(Date.now() + 7 * 864e5); fin.setHours(23, 0, 0, 0);
  const f = { pregunta: '', descripcion: '', tipo: 'numero', opciones: ['', ''], cierre: local(fin), visibilidad: 'grupo', gente: new Set() };
  let foto = null, ocupado = false;

  function dibujar() {
    const otros = gente().filter((p) => p.activo && p.id !== miId());
    pintar(raiz, html`<div class="pagina po">${cabecera('Nueva porra')}
      <label class="campo"><span>Pregunta</span><textarea data-k="pregunta" rows="2" maxlength="140" placeholder="¿Cuántos días dura Pablo con su novia?">${f.pregunta}</textarea></label>
      <label class="campo"><span>Descripción <i>(opcional)</i></span><textarea data-k="descripcion" rows="3" maxlength="500" placeholder="Contexto, reglas, lo que haga falta">${f.descripcion}</textarea></label>
      <div class="campo"><span>Imagen <i>(opcional)</i></span>
        ${foto ? html`<div class="po-foto"><img src="${foto.url}" alt=""><button type="button" class="boton secundario" data-foto>Cambiar</button></div>`
          : html`<button type="button" class="boton secundario" data-foto>${comun('galeria', 18)}Añadir imagen</button>`}</div>
      <div class="campo"><span>Qué se apuesta</span><div class="po-seg po-tres" role="radiogroup">${Object.entries(TIPOS).map(([id, n]) => html`<button type="button" role="radio" data-tipo="${id}" aria-checked="${String(f.tipo === id)}">${n}</button>`)}</div>
        <small>${f.tipo === 'numero' ? 'Gana quien más se acerque al número real.' : f.tipo === 'fecha' ? 'Gana quien más se acerque a la fecha real.' : 'Gana quien acierte la opción.'} Si hay empate, ganan todos los empatados.</small></div>
      ${f.tipo === 'opcion' && html`<div class="campo"><span>Opciones</span><div class="po-opciones">${f.opciones.map((o, i) => html`<div class="po-op"><input data-op="${i}" maxlength="60" value="${o}" placeholder="Opción ${i + 1}" autocomplete="off">
          ${f.opciones.length > 2 && html`<button type="button" class="cuadrado po-sin" data-quitar="${i}" aria-label="Quitar la opción">${comun('cerrar', 16)}</button>`}</div>`)}</div>
        ${f.opciones.length < 12 && html`<button type="button" class="boton fantasma" data-anadir>${comun('mas', 16)}Añadir opción</button>`}</div>`}
      <label class="campo"><span>Fecha límite para apostar</span><input data-k="cierre" type="datetime-local" value="${f.cierre}" min="${local(new Date())}">
        <small>Hasta entonces nadie ve lo que apuestan los demás, solo cuánta gente ha apostado.</small></label>
      <div class="campo"><span>Quién puede verla y apostar</span><div class="po-seg" role="radiogroup">
        <button type="button" role="radio" data-vis="grupo" aria-checked="${String(f.visibilidad === 'grupo')}">${comun('grupo', 16)}Todo el grupo</button>
        <button type="button" role="radio" data-vis="personas" aria-checked="${String(f.visibilidad === 'personas')}">${comun('persona', 16)}Personas concretas</button></div></div>
      ${f.visibilidad === 'personas' && html`<div class="po-gente">${otros.map((p) => html`<button type="button" data-quien="${p.id}" aria-pressed="${String(f.gente.has(p.id))}">${avatar(p.id, 40, true)}<span>${p.nombre}</span></button>`)}</div>
        <small class="suave">Tú la ves siempre. ${f.gente.size === 1 ? 'Y 1 persona más.' : `Y ${f.gente.size} personas más.`}</small>`}
      <p class="error" hidden></p>
      <button class="boton principal" data-crear>Abrir la porra</button></div>`);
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
      const err = raiz.querySelector('.error'), b = t('[data-crear]');
      const mal = (m) => { err.textContent = m; err.hidden = false; };
      if (f.pregunta.trim().length < 3) return mal('Escribe la pregunta.');
      const cierre = new Date(f.cierre);
      if (!f.cierre || Number.isNaN(+cierre) || cierre <= Date.now() + 6e4) return mal('La fecha límite tiene que ser futura.');
      const ops = [...new Set(f.opciones.map((o) => o.trim()).filter(Boolean))];
      if (f.tipo === 'opcion' && ops.length < 2) return mal('Pon al menos dos opciones distintas.');
      if (f.visibilidad === 'personas' && !f.gente.size) return mal('Elige al menos a una persona.');
      ocupado = true; b.disabled = true; err.hidden = true;
      try {
        const imagen_url = foto ? await subir(foto.blob) : null;
        const id = await datos.crear({ pregunta: f.pregunta.trim(), descripcion: f.descripcion.trim(), imagen_url, tipo: f.tipo,
          opciones: f.tipo === 'opcion' ? ops : [], cierre: cierre.toISOString(), visibilidad: f.visibilidad }, [...f.gente]);
        aviso('Porra abierta');
        location.replace(`#/porras/${id}`);
      } catch (x) { mal(mensaje(x)); b.disabled = false; } finally { ocupado = false; }
    }
  };
  raiz.addEventListener('click', pulsar);
  dibujar();
  return () => { raiz.removeEventListener('click', pulsar); if (foto) URL.revokeObjectURL(foto.url); };
}
