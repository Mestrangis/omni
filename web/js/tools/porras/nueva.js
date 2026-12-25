// Crear una porra o editarla (quien la creo).
import { html, pintar } from '../../core/html.js';
import { aviso, confirmar, vibrar } from '../../core/ui.js';
import { mensaje, miId } from '../../core/nube.js';
import { gente, nombreDe } from '../../core/gente.js';
import { quien as elegirQuien, confirmarAnterior } from '../../core/quien.js';
import { subir, fotoEditada } from '../../core/imagenes.js';
import { volver } from '../../app.js';
import * as datos from './datos.js';
import { icono, cara, caraOpcion, portada, tono, COLORES, TIPOS } from './piezas.js';
import { reemplazar } from '../../core/rutas.js';
import { esperar } from '../../core/espera.js';

const AYUDA = { opcion: 'Gana quien acierte', numero: 'Gana el más cercano', fecha: 'Gana el día más cercano' };
const MAX_OPCIONES = 60;
const dosCifras = (n) => String(n).padStart(2, '0');
const dia = (d) => `${d.getFullYear()}-${dosCifras(d.getMonth() + 1)}-${dosCifras(d.getDate())}`;

const hhmm = (d) => `${dosCifras(d.getHours())}:${dosCifras(d.getMinutes())}`;

export function montar(raiz, id = null) {
  const fin = new Date(Date.now() + 7 * 864e5);
  const f = { pregunta: '', descripcion: '', tipo: 'opcion', color: Object.keys(COLORES)[Math.floor(Math.random() * 8)], opciones: [{ texto: '' }], dia: dia(fin), hora: '23:00', gente: new Set() };
  // opciones: { texto, usuario } si es alguien de la app; { texto, foto } si es libre (foto opcional).
  // foto: { blob, url } si es nueva; { url, remota: true } si ya estaba.
  let foto = null, ocupado = false, vivo = true, orig = null, cargada = !id;
  let tocada = false, vis = 'grupo';
  const creador = () => (orig ? orig.creador : miId());
  const personas = () => { const m = id ? datos.miembrosDe(id) : []; return gente().filter((p) => p.activo || m.includes(p.id) || p.id === creador()).map((p) => p.id); };
  const quien = elegirQuien({ tipo: () => vis, poner: (v) => { vis = v; }, personas, si: () => f.gente, cambia: () => { tocada = true; leer(); dibujar(); }, fijo: (u) => u === creador(), cara: (u) => cara(u, 48),
    motivo: (u) => (u === miId() ? 'La porra es tuya: la ves siempre.' : 'Quien creó la porra la ve siempre.') });
  const abierta = () => !orig || (orig.estado === 'abierta' && new Date(orig.cierre) > Date.now());

  function cargar() {
    const p = datos.una(id);
    if (!p) return false;
    if (!datos.gestiona(p)) { reemplazar(`#/porras/${id}`); return true; }
    const c = new Date(p.cierre);
    orig = { ...p, dia: dia(c), hora: hhmm(c) };
    Object.assign(f, { pregunta: p.pregunta, descripcion: p.descripcion ?? '', color: p.color, tipo: p.tipo, opciones: p.tipo === 'opcion' ? p.opciones.map((_, i) => {
      const o = datos.opcion(p, i);
      return { texto: o.guardado, usuario: o.usuario, foto: o.imagen && { url: o.imagen, remota: true } };
    }) : [], dia: orig.dia, hora: orig.hora });
    foto = p.imagen_url ? { url: p.imagen_url, remota: true } : null;
    completar(); elegir = true;
    cargada = true;
    return true;
  }

  const soltarFoto = (x) => { if (x && !x.remota) URL.revokeObjectURL(x.url); };
  // Siempre hay al final una fila libre donde escribir otra opcion.
  const vacia = (o) => !o.usuario && !o.texto.trim() && !o.foto;
  const completar = () => { if (f.opciones.length < MAX_OPCIONES && !(f.opciones.length && vacia(f.opciones.at(-1)))) f.opciones.push({ texto: '' }); };
  // Atajos del cierre; "Elegir..." abre el dia y la hora.
  let elegir = false;
  const dentroDe = (n) => dia(new Date(Date.now() + n * 864e5));
  const cierres = () => [['Hoy 23:00', dentroDe(0), '23:00'], ['Mañana 21:00', dentroDe(1), '21:00'], ['En una semana', dentroDe(7), '23:00']].filter(([, d, h]) => new Date(`${d}T${h}`) > Date.now() + 10 * 6e4);

  const fila = (o, i) => html`<div class="${vacia(o) ? 'nueva' : ''}">${o.usuario ? html`${cara(o.usuario, 40)}<b>${nombreDe(o.usuario)}</b>`
    : html`<button type="button" class="foto" data-fotoop="${i}" aria-label="${o.foto ? 'Cambiar la foto' : 'Añadir una foto'} de la opción ${i + 1}">${o.foto ? caraOpcion({ imagen: o.foto.url }, 40) : icono('camara', 18)}</button>
      <input data-op="${i}" maxlength="60" value="${o.texto}" placeholder="Otra opción…" aria-label="Opción ${i + 1}" autocomplete="off" enterkeyhint="next">`}
    <button type="button" class="quitar" data-quitar="${i}" aria-label="Quitar la opción">${icono('cerrar', 14)}</button></div>`;
  function opciones() {
    const ya = new Set(f.opciones.map((o) => o.usuario).filter(Boolean)), activos = gente().filter((p) => p.activo || ya.has(p.id));
    return html`<div class="po-campo"><span>Opciones</span><div class="po-tarjeta po-ops">${f.opciones.map(fila)}</div>
      <div class="po-anadir"><small>Toca para añadir gente del grupo</small><button type="button" data-todos>${activos.every((p) => ya.has(p.id)) ? 'Quitar a todos' : 'Añadir a todos'}</button></div>
      <div class="po-gente">${activos.map((p) => html`<button type="button" data-persona="${p.id}" aria-pressed="${String(ya.has(p.id))}" aria-label="${p.nombre}">${cara(p.id, 40)}<small>${p.nombre}</small></button>`)}</div></div>`;
  }
  const vista = () => portada({ id: id ?? 'nueva', tipo: f.tipo, color: f.color, imagen_url: foto?.url }, { alto: 170, ancho: 560, dentro: html`
    <button type="button" class="po-subir" data-foto>${icono('camara', 16)}${foto ? 'Cambiar portada' : 'Subir portada'}</button>${!foto && html`<small class="po-auto">Patrón automático</small>`}` });
  const cabeza = html`<header class="po-cab"><button type="button" class="volver" data-volver aria-label="Cerrar">${icono('cerrar')}</button><h1>${id ? 'Editar porra' : 'Nueva porra'}</h1></header>`;

  function dibujar() {
    if (!vivo) return;
    if (!cargada) return pintar(raiz, html`<div class="pagina po po-nuevo">${cabeza}<p class="po-vacio">${datos.todas() ? 'Esta porra no existe o no es para ti.' : esperar()}</p></div>`);
    if (!tocada) { vis = orig?.visibilidad ?? 'grupo'; f.gente = new Set(vis === 'personas' ? [...datos.miembrosDe(id), creador()] : [creador()]); }
    const ab = abierta(), gx = raiz.querySelector('.po-gente')?.scrollLeft;
    pintar(raiz, html`<div class="pagina po po-nuevo" style="${tono(f.color)}">${cabeza}
      <div data-vista>${vista()}</div>
      <div class="po-colores" role="radiogroup" aria-label="Color">${Object.entries(COLORES).map(([n, c]) => html`<button type="button" role="radio" data-color="${n}" aria-label="${n}" aria-checked="${String(n === f.color)}" style="--k:${c}"></button>`)}</div>
      <label class="po-campo"><span>La pregunta</span><textarea class="po-entrada pregunta" data-k="pregunta" rows="2" maxlength="140" placeholder="¿Cuántos días dura Pablo con su novia?">${f.pregunta}</textarea></label>
      <label class="po-campo"><span>Descripción · opcional</span><textarea class="po-entrada" data-k="descripcion" rows="2" maxlength="500" placeholder="Contexto, reglas, lo que haga falta">${f.descripcion}</textarea></label>
      ${ab ? html`<div class="po-campo"><span>Cómo se responde</span><div class="po-tipos" role="radiogroup">${Object.entries(TIPOS).map(([t, n]) => html`<button type="button" role="radio" data-tipo="${t}" aria-checked="${String(f.tipo === t)}">${icono(t, 24)}<b>${n}</b></button>`)}</div>
          <small>${orig?.apuestas ? `Ya hay ${orig.apuestas === 1 ? '1 apuesta' : `${orig.apuestas} apuestas`}: si cambias el tipo o las opciones, se borran.` : `${AYUDA[f.tipo]}. Si hay empate, ganan todos los empatados.`}</small></div>
        ${f.tipo === 'opcion' && opciones()}
        <div class="po-campo"><span>Se cierra</span><div class="po-chips">${cierres().map(([n, d, h]) => html`<button type="button" data-cierre="${d} ${h}" aria-pressed="${String(!elegir && f.dia === d && f.hora === h)}">${n}</button>`)}<button type="button" data-elegir aria-pressed="${String(elegir)}">Elegir…</button></div>
          ${elegir && html`<div class="po-dos"><input class="po-entrada" data-k="dia" type="date" aria-label="Día de cierre" value="${f.dia}" min="${dia(new Date())}"><input class="po-entrada" data-k="hora" type="time" aria-label="Hora de cierre" value="${f.hora}"></div>`}
          <small>Hasta entonces cada uno apuesta una vez y puede cambiarla. Nadie ve las apuestas de los demás, solo quién ha apostado ya.</small></div>`
        : html`<p class="po-suave">La porra ya ha cerrado: el tipo de respuesta, las opciones y la fecha límite ya no se pueden cambiar.</p>`}
      <div class="po-campo"><span>Quién la ve y apuesta</span>${quien.pintar()}
        ${orig?.apuestas > 0 && html`<small>Si quitas a alguien que ya ha apostado, deja de verla, pero su apuesta se queda y sigue contando.</small>`}</div>
      <p class="po-error" role="alert" hidden></p>
      <div class="po-abajo"><button type="button" class="po-boton" data-crear>${id ? 'Guardar cambios' : 'Crear porra'}</button></div></div>`);
    if (gx) raiz.querySelector('.po-gente').scrollLeft = gx;
  }
  const leer = () => {
    raiz.querySelectorAll('[data-k]').forEach((x) => { f[x.dataset.k] = x.value; });
    raiz.querySelectorAll('[data-op]').forEach((x) => { f.opciones[+x.dataset.op].texto = x.value; });
  };
  const pulsar = async (e) => {
    const t = (q) => e.target.closest(q);
    if (t('[data-volver]')) return volver(id ? `#/porras/${id}` : '#/porras');
    if (ocupado) return;
    if (t('[data-tipo]')) { leer(); f.tipo = t('[data-tipo]').dataset.tipo; return dibujar(); }
    if (quien.pulsar(e)) return;
    if (t('[data-color]')) {
      f.color = t('[data-color]').dataset.color; vibrar(8);
      raiz.firstElementChild.style.cssText = String(tono(f.color));
      return raiz.querySelectorAll('[data-color]').forEach((x) => x.setAttribute('aria-checked', String(x.dataset.color === f.color)));
    }
    if (t('[data-cierre]')) { leer(); [f.dia, f.hora] = t('[data-cierre]').dataset.cierre.split(' '); elegir = false; return dibujar(); }
    if (t('[data-elegir]')) { leer(); elegir = true; return dibujar(); }
    if (t('[data-persona]') || t('[data-todos]')) {
      leer();
      const u = t('[data-persona]')?.dataset.persona, ya = new Set(f.opciones.map((o) => o.usuario)), activos = gente().filter((p) => p.activo).map((p) => p.id);
      const faltan = u ? (ya.has(u) ? [] : [u]) : activos.filter((x) => !ya.has(x));
      const l = f.opciones.filter((o) => !vacia(o));
      if (l.length + faltan.length > MAX_OPCIONES) return aviso(`Como mucho, ${MAX_OPCIONES} opciones.`);
      f.opciones = faltan.length ? [...l, ...faltan.map((x) => ({ texto: nombreDe(x), usuario: x }))] : l.filter((o) => (u ? o.usuario !== u : !o.usuario));
      vibrar(8); completar();
      return dibujar();
    }
    if (t('[data-quitar]')) { leer(); const [o] = f.opciones.splice(+t('[data-quitar]').dataset.quitar, 1); soltarFoto(o.foto); completar(); return dibujar(); }
    if (t('[data-fotoop]')) {
      leer();
      const o = f.opciones[+t('[data-fotoop]').dataset.fotoop];
      let b;
      try { b = await fotoEditada('opcion', { quitar: !!o.foto }); } catch (x) { return aviso(mensaje(x)); }
      if (!b || !vivo) return;
      leer(); soltarFoto(o.foto);
      o.foto = b === 'quitar' ? null : { blob: b, url: URL.createObjectURL(b) };
      completar();
      return dibujar();
    }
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
      const err = raiz.querySelector('.po-error'), b = t('[data-crear]');
      const mal = (m) => { err.textContent = m; err.hidden = false; err.scrollIntoView({ behavior: 'smooth', block: 'center' }); };
      if (f.pregunta.trim().length < 3) return mal('Escribe la pregunta.');
      const cierre = new Date(`${f.dia}T${f.hora || '23:00'}`);
      const cierreCambia = !orig || (abierta() && (f.dia !== orig.dia || f.hora !== orig.hora));
      if (cierreCambia && (!f.dia || Number.isNaN(+cierre) || cierre <= Date.now() + 6e4)) return mal('El cierre tiene que ser en el futuro.');
      const porTexto = new Map();
      if (f.tipo === 'opcion') for (const o of f.opciones) {
        const texto = o.texto.trim().replace(/\s+/g, ' ');
        if (!texto && o.foto) return mal('Hay una foto sin texto: escribe qué opción es.');
        if (!texto) continue;
        if (porTexto.has(texto)) return mal(`La opción «${texto}» está repetida.`);
        porTexto.set(texto, o);
      }
      const ops = [...porTexto.keys()];
      if (f.tipo === 'opcion' && ops.length < 2) return mal('Pon al menos dos opciones distintas.');
      const visibilidad = vis, otros = personas().filter((u) => f.gente.has(u) && u !== creador());
      if (visibilidad === 'personas' && !otros.length) return mal('Elige al menos a otra persona.');
      if (orig && tocada && !(await confirmarAnterior({ tipo: orig.visibilidad, personas: [...datos.miembrosDe(id), creador()] }, { tipo: vis, personas: [creador(), ...otros] },
        { extra: abierta() ? 'Las apuestas siguen ocultas hasta el cierre.' : '' }))) return;
      ocupado = true; b.disabled = true; err.hidden = true;
      try {
        const imagen_url = !foto ? null : foto.remota ? foto.url : await subir(foto.blob);
        const opciones_datos = {};
        if (f.tipo === 'opcion') for (const [texto, o] of porTexto) {
          if (o.usuario) opciones_datos[texto] = { usuario: o.usuario };
          else if (o.foto) {
            if (!o.foto.remota) { const url = await subir(o.foto.blob); soltarFoto(o.foto); o.foto = { url, remota: true }; }
            opciones_datos[texto] = { imagen_url: o.foto.url };
          }
        }
        if (id) {
          const d = { pregunta: f.pregunta.trim(), descripcion: f.descripcion.trim(), color: f.color, imagen_url: imagen_url ?? '', tipo: f.tipo,
            opciones: f.tipo === 'opcion' ? ops : [], cierre: cierreCambia ? cierre.toISOString() : null,
            ...(abierta() && { opciones_datos }),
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
        const nuevaId = await datos.crear({ pregunta: f.pregunta.trim(), descripcion: f.descripcion.trim(), color: f.color, imagen_url, tipo: f.tipo,
          opciones: f.tipo === 'opcion' ? ops : [], opciones_datos, cierre: cierre.toISOString(), visibilidad }, visibilidad === 'personas' ? otros : []);
        aviso('Porra creada');
        reemplazar(`#/porras/${nuevaId}`);
      } catch (x) { mal(mensaje(x)); b.disabled = false; } finally { ocupado = false; }
    }
  };
  // Al escribir en la fila libre aparece otra debajo, sin volver a pintar (el teclado no se cierra).
  const escribir = (e) => {
    const i = +(e.target.dataset?.op ?? -1);
    if (i < 0) return;
    f.opciones[i].texto = e.target.value;
    e.target.parentElement.classList.toggle('nueva', vacia(f.opciones[i]));
    const antes = f.opciones.length;
    completar();
    if (f.opciones.length > antes) raiz.querySelector('.po-ops').insertAdjacentHTML('beforeend', String(fila(f.opciones.at(-1), antes)));
  };
  const tecla = (e) => { if (e.key === 'Enter' && e.target.dataset?.op) { e.preventDefault(); raiz.querySelector(`[data-op="${+e.target.dataset.op + 1}"]`)?.focus(); } };
  raiz.addEventListener('click', pulsar);
  raiz.addEventListener('input', escribir);
  raiz.addEventListener('keydown', tecla);
  if (id && !cargar()) datos.refrescar().then(() => { cargar(); dibujar(); }).catch((x) => aviso(mensaje(x)));
  dibujar();
  return () => { vivo = false; raiz.removeEventListener('click', pulsar); raiz.removeEventListener('input', escribir); raiz.removeEventListener('keydown', tecla); soltarFoto(foto); f.opciones.forEach((o) => soltarFoto(o.foto)); };
}
