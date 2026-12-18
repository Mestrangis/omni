// Crear una porra o editarla (quien la creo o el admin).
import { html, pintar } from '../../core/html.js';
import { aviso, confirmar } from '../../core/ui.js';
import { mensaje, miId } from '../../core/nube.js';
import { gente } from '../../core/gente.js';
import { selector } from '../../core/selector.js';
import { subir, fotoEditada } from '../../core/imagenes.js';
import { volver } from '../../app.js';
import * as datos from './datos.js';
import { cabecera, icono, cara } from './piezas.js';
import { reemplazar } from '../../core/rutas.js';

const TIPOS = [['numero', 'Número', 'Gana el más cercano'], ['fecha', 'Fecha', 'Gana el día más cercano'], ['opcion', 'Opciones', 'Gana quien acierte']];
const LETRAS = 'ABCDEFGHIJKL';
const dosCifras = (n) => String(n).padStart(2, '0');
const dia = (d) => `${d.getFullYear()}-${dosCifras(d.getMonth() + 1)}-${dosCifras(d.getDate())}`;

const hhmm = (d) => `${dosCifras(d.getHours())}:${dosCifras(d.getMinutes())}`;

export function montar(raiz, id = null) {
  const fin = new Date(Date.now() + 7 * 864e5);
  const f = { pregunta: '', descripcion: '', tipo: 'numero', opciones: ['', ''], dia: dia(fin), hora: '23:00', gente: new Set() };
  // foto: { blob, url } si es nueva; { url, remota: true } si ya estaba.
  let foto = null, ocupado = false, vivo = true, orig = null, cargada = !id;
  // Se empieza con todos marcados. Con todos, la porra es de todo el grupo (tambien de quien entre despues).
  let tocada = false;
  const creador = () => (orig ? orig.creador : miId());
  const personas = () => { const m = id ? datos.miembrosDe(id) : []; return gente().filter((p) => p.activo || m.includes(p.id) || p.id === creador()).map((p) => p.id); };
  const paraTodos = () => personas().every((u) => f.gente.has(u));
  const quien = selector({ personas, si: () => f.gente, cambia: () => { tocada = true; leer(); dibujar(); }, fijo: (u) => u === creador(), cara: (u) => cara(u, 48),
    motivo: (u) => (u === miId() ? 'La porra es tuya: la ves siempre.' : 'Quien creó la porra la ve siempre.') });
  const abierta = () => !orig || (orig.estado === 'abierta' && new Date(orig.cierre) > Date.now());

  function cargar() {
    const p = datos.una(id);
    if (!p) return false;
    if (!datos.gestiona(p)) { reemplazar(`#/porras/${id}`); return true; }
    const c = new Date(p.cierre);
    orig = { ...p, dia: dia(c), hora: hhmm(c) };
    Object.assign(f, { pregunta: p.pregunta, descripcion: p.descripcion ?? '', tipo: p.tipo, opciones: p.tipo === 'opcion' ? [...p.opciones] : ['', ''], dia: orig.dia, hora: orig.hora });
    foto = p.imagen_url ? { url: p.imagen_url, remota: true } : null;
    cargada = true;
    return true;
  }

  function dibujar() {
    if (!vivo) return;
    if (!cargada) return pintar(raiz, html`<div class="pagina po">${cabecera('Editar porra')}<div class="pr-papel"><p class="pr-vacio">${datos.todas() ? 'Esta porra no existe o no es para ti.' : 'Cargando…'}</p></div></div>`);
    if (!tocada) f.gente = new Set(orig?.visibilidad === 'personas' ? [...datos.miembrosDe(id), creador()] : personas());
    const ab = abierta(), cambiaTipo = ab;
    pintar(raiz, html`<div class="pagina po">${cabecera(id ? 'Editar porra' : 'Nueva porra')}
      <div class="pr-papel" style="gap:18px">
        <span class="pr-num">${id ? 'Porra · Edición' : 'Porra · Borrador'}</span>
        <label class="pr-campo"><span>La pregunta</span><textarea class="pr-rayado" data-k="pregunta" rows="3" maxlength="140" placeholder="¿Cuántos días dura Pablo con su novia?">${f.pregunta}</textarea></label>
        <label class="pr-campo"><span>Descripción · opcional</span><textarea class="pr-rayado fino" data-k="descripcion" rows="3" maxlength="500" placeholder="Contexto, reglas, lo que haga falta">${f.descripcion}</textarea></label>
        <div class="pr-campo"><span>Imagen · opcional</span>
          <button type="button" class="pr-foto" data-foto>${foto ? html`<img src="${foto.url}" alt="Imagen de la porra (toca para cambiarla)">` : html`${icono('galeria', 18)}Toca para añadir una imagen`}</button></div>
        ${cambiaTipo ? html`<div class="pr-campo"><span>Tipo de respuesta</span><div class="pr-tipos" role="radiogroup">${TIPOS.map(([t, n, d]) => html`<button type="button" role="radio" data-tipo="${t}" aria-checked="${String(f.tipo === t)}"><b>${n}</b><small>${d}</small></button>`)}</div>
          <span class="pr-nota">${orig?.apuestas ? `Ya hay ${orig.apuestas === 1 ? '1 apuesta' : `${orig.apuestas} apuestas`}: si cambias el tipo o las opciones, se borran.` : 'Si hay empate, ganan todos los empatados.'}</span></div>
        ${f.tipo === 'opcion' && html`<div class="pr-campo"><span>Opciones</span><div class="pr-ops">${f.opciones.map((o, i) => html`<div><i>${LETRAS[i]}</i><input class="pr-entrada" data-op="${i}" maxlength="60" value="${o}" placeholder="Opción ${i + 1}" autocomplete="off">
            ${f.opciones.length > 2 && html`<button type="button" class="pr-cuadro" data-quitar="${i}" aria-label="Quitar la opción">${icono('cerrar', 16)}</button>`}</div>`)}</div>
          ${f.opciones.length < 12 && html`<button type="button" class="pr-btn linea" data-anadir>${icono('mas', 16)}Añadir opción</button>`}</div>`}`
          : html`<p class="pr-nota">La porra ya ha cerrado: el tipo de respuesta, las opciones y la fecha límite ya no se pueden cambiar.</p>`}
        ${ab && html`<div class="pr-campo"><span>Cierre de apuestas</span><div class="pr-dos">
            <input class="pr-entrada" data-k="dia" type="date" aria-label="Día de cierre" value="${f.dia}" min="${dia(new Date())}">
            <input class="pr-entrada" data-k="hora" type="time" aria-label="Hora de cierre" value="${f.hora}"></div>
          <span class="pr-nota">Hasta entonces cada uno apuesta una vez y puede cambiarla. Nadie ve las apuestas de los demás, solo cuántas hay.</span></div>`}
        <div class="pr-campo"><span>Quién la ve y apuesta</span>${quien.pintar()}
          <span class="pr-nota">${paraTodos() ? 'Con todos marcados, también la verá quien entre después en la app.' : 'Solo la verán las personas marcadas.'}${orig?.apuestas ? ' A quien ya ha apostado no se le puede quitar.' : ''}</span></div>
        <p class="pr-error" hidden></p></div>
      <button class="pr-btn" data-crear>${id ? 'Guardar cambios' : 'Crear porra'}</button></div>`);
  }
  const leer = () => {
    raiz.querySelectorAll('[data-k]').forEach((x) => { f[x.dataset.k] = x.value; });
    raiz.querySelectorAll('[data-op]').forEach((x) => { f.opciones[+x.dataset.op] = x.value; });
  };
  const pulsar = async (e) => {
    const t = (q) => e.target.closest(q);
    if (t('[data-volver]')) return volver(id ? `#/porras/${id}` : '#/porras');
    if (ocupado) return;
    if (t('[data-tipo]')) { leer(); f.tipo = t('[data-tipo]').dataset.tipo; return dibujar(); }
    if (quien.pulsar(e)) return;
    if (t('[data-anadir]')) { leer(); f.opciones.push(''); dibujar(); return raiz.querySelector(`[data-op="${f.opciones.length - 1}"]`)?.focus(); }
    if (t('[data-quitar]')) { leer(); f.opciones.splice(+t('[data-quitar]').dataset.quitar, 1); return dibujar(); }
    if (t('[data-foto]')) {
      leer();
      let b;
      try { b = await fotoEditada('porra', { quitar: !!foto }); } catch (x) { return aviso(mensaje(x)); }
      const soltar = () => { if (foto && !foto.remota) URL.revokeObjectURL(foto.url); };
      if (b === 'quitar') { soltar(); foto = null; } else if (b) { soltar(); foto = { blob: b, url: URL.createObjectURL(b) }; }
      return dibujar();
    }
    if (t('[data-crear]')) {
      leer();
      const err = raiz.querySelector('.pr-error'), b = t('[data-crear]');
      const mal = (m) => { err.textContent = m; err.hidden = false; err.scrollIntoView({ behavior: 'smooth', block: 'center' }); };
      if (f.pregunta.trim().length < 3) return mal('Escribe la pregunta.');
      const cierre = new Date(`${f.dia}T${f.hora || '23:00'}`);
      const cierreCambia = !orig || (abierta() && (f.dia !== orig.dia || f.hora !== orig.hora));
      if (cierreCambia && (!f.dia || Number.isNaN(+cierre) || cierre <= Date.now() + 6e4)) return mal('El cierre tiene que ser en el futuro.');
      const ops = [...new Set(f.opciones.map((o) => o.trim()).filter(Boolean))];
      if (f.tipo === 'opcion' && ops.length < 2) return mal('Pon al menos dos opciones distintas.');
      const visibilidad = paraTodos() ? 'grupo' : 'personas', otros = personas().filter((u) => f.gente.has(u) && u !== creador());
      if (visibilidad === 'personas' && !otros.length) return mal('Elige al menos a otra persona.');
      ocupado = true; b.disabled = true; err.hidden = true;
      try {
        const imagen_url = !foto ? null : foto.remota ? foto.url : await subir(foto.blob);
        if (id) {
          const d = { pregunta: f.pregunta.trim(), descripcion: f.descripcion.trim(), imagen_url: imagen_url ?? '', tipo: f.tipo,
            opciones: f.tipo === 'opcion' ? ops : [], cierre: cierreCambia ? cierre.toISOString() : null,
            ...(tocada && { visibilidad, miembros: visibilidad === 'personas' ? otros : [] }) };
          let r = await datos.editar(id, d);
          if (r?.estado === 'hay_apuestas') {
            const n = r.apuestas;
            if (!(await confirmar('Se borrarán las apuestas', `Ya ${n === 1 ? 'hay 1 apuesta' : `hay ${n} apuestas`} y al cambiar el tipo de respuesta o las opciones se borran. Habrá que volver a apostar.`, 'Guardar y borrarlas'))) { b.disabled = false; return; }
            r = await datos.editar(id, d, true);
          }
          aviso('Porra guardada');
          return void reemplazar(`#/porras/${id}`);
        }
        const nuevaId = await datos.crear({ pregunta: f.pregunta.trim(), descripcion: f.descripcion.trim(), imagen_url, tipo: f.tipo,
          opciones: f.tipo === 'opcion' ? ops : [], cierre: cierre.toISOString(), visibilidad }, visibilidad === 'personas' ? otros : []);
        aviso('Porra creada');
        reemplazar(`#/porras/${nuevaId}`);
      } catch (x) { mal(mensaje(x)); b.disabled = false; } finally { ocupado = false; }
    }
  };
  raiz.addEventListener('click', pulsar);
  if (id && !cargar()) datos.refrescar().then(() => { cargar(); dibujar(); }).catch((x) => aviso(mensaje(x)));
  dibujar();
  return () => { vivo = false; raiz.removeEventListener('click', pulsar); if (foto && !foto.remota) URL.revokeObjectURL(foto.url); };
}
