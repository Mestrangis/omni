// Encuesta nueva, o cambiar una mia. Lo de siempre a la vista y el resto en "Mas ajustes".
import { html, pintar } from '../../core/html.js';
import { hueco } from '../../core/lista.js';
import { abrirCapa, aviso, confirmar } from '../../core/ui.js';
import { mensaje, miId } from '../../core/nube.js';
import { gente, persona, nombreDe, alCambiar } from '../../core/gente.js';
import { quien, confirmarAnterior } from '../../core/quien.js';
import { selector } from '../../core/selector.js';
import { fotoEditada, subir } from '../../core/imagenes.js';
import { miniatura } from '../../core/gente.js';
import { reemplazar, atras } from '../../core/rutas.js';
import * as datos from './datos.js';
import { icono, cabecera, cara, cuando, hoja, COLORES } from './piezas.js';
import { ANONIMATO } from './ver.js';

const MAX = 20, VER = ['siempre', 'votar', 'cerrar'];
const plano = (t) => t.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/\s+/g, ' ').trim();
let nueva = null; // la que se esta escribiendo aguanta si se sale sin querer
let serie = 0;
const op = (o = {}) => ({ k: ++serie, id: null, t: '', u: null, f: null, foto: null, c: null, ...o });
const vacia = () => ({ id: crypto.randomUUID(), pregunta: '', ops: [op(), op()], varias: false, anonima: false, ver: 'siempre', anaden: false, cierre: '', dia: '', todos: true, quien: new Set([miId()]) });
const deEncuesta = (e) => ({ id: e.id, pregunta: e.pregunta, ops: e.opciones.map((o) => op({ id: o.id, t: o.t, u: o.u ?? null, f: o.f ?? null, c: o.c })), varias: e.varias, anonima: e.anonima, ver: e.ver, anaden: e.anaden,
  cierre: e.cierra_en ? 'ya' : '', dia: e.cierra_en ? local(e.cierra_en) : '', antes: e.cierra_en, todos: e.visibilidad === 'grupo', quien: new Set([miId(), ...(e.miembros ?? [])]) });
const local = (f) => { const d = new Date(f); return new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 16); };
const alas = (dias, h, m) => { const d = new Date(); d.setDate(d.getDate() + dias); d.setHours(h, m, 0, 0); return d; };

export function montar(raiz, id = null) {
  let b = id ? null : (nueva ??= vacia()), e = null, vista = 'todo', ocupado = '', vivo = true;
  pintar(raiz, html`<div class="pagina en en-crear"><div data-h="cab"></div><form data-v="todo"><textarea class="en-pregunta" name="pregunta" rows="2" maxlength="160" aria-label="Pregunta" placeholder="¿Qué quieres preguntar?"></textarea>
      <h2>Opciones</h2><div data-h="ops" class="en-escribe"></div><div data-h="mas"></div></form><div data-v="ajustes" data-h="ajustes" hidden></div><footer data-h="pie"></footer></div>`);
  const h = Object.fromEntries([...raiz.querySelectorAll('[data-h]')].map((el) => [el.dataset.h, hueco(el)])), $p = raiz.querySelector('[name=pregunta]');
  const sel = quien({ tipo: () => (b.todos ? 'grupo' : 'personas'), poner: (v) => { b.todos = v === 'grupo'; }, personas: () => gente().filter((p) => p.activo || b.quien.has(p.id)).map((p) => p.id), si: () => b.quien, fijo: (u) => u === miId(), motivo: () => 'Tú la ves siempre.', cambia: () => dibujar(), cara: (u) => cara(u, 48) });
  const cierra = () => (!b.cierre ? null : b.cierre === 'noche' ? alas(0, 23, 59) : b.cierre === 'manana' ? alas(1, 23, 59) : b.dia ? (b.antes && b.dia === local(b.antes) ? new Date(b.antes) : new Date(b.dia)) : null);
  const llenas = () => b.ops.filter((o) => o.u || o.t.trim());
  const nombre = (o) => (o.u ? persona(o.u)?.nombre ?? o.t : o.t);
  const repes = () => { const v = new Map(), r = new Set(); for (const o of llenas()) { const k = plano(nombre(o)); if (v.has(k)) r.add(o.k); v.set(k, o); } return r; };
  const crece = () => { $p.style.height = 'auto'; $p.style.height = `${$p.scrollHeight + 5}px`; };

  function falta() {
    const l = llenas(), c = cierra(), n = b.todos ? gente().filter((p) => p.activo).length : b.quien.size;
    if (!b.pregunta.trim()) return 'Escribe la pregunta';
    if (l.length < 2) return 'Pon al menos dos opciones';
    if (repes().size) return 'Hay opciones repetidas';
    if (b.cierre === 'elegir' && !b.dia) return 'Elige cuándo se cierra';
    if (c && c <= Date.now()) return 'Esa hora de cierre ya ha pasado';
    if (!b.todos && b.quien.size < 2) return 'Elige quién la ve';
    if (b.anonima && n < 3) return 'Una anónima necesita al menos tres personas';
    return '';
  }
  function pie() {
    const f = falta();
    h.pie(vista === 'ajustes' ? html`<button type="button" class="en-boton sol" data-x="listo">Listo</button>` : html`${f && b.pregunta.trim() && llenas().length > 1 && html`<p class="en-nota">${f}.</p>`}<button type="button" class="en-boton sol" data-x="publicar" ${ocupado || f ? 'disabled' : ''}>${ocupado || (id ? 'Guardar' : 'Publicar')}</button>`);
    // Las repetidas se marcan sin volver a dibujar, para no perder el foco.
    const r = repes(); for (const el of raiz.querySelectorAll('[data-k]')) el.classList.toggle('repe', r.has(+el.dataset.k));
  }
  const color = (o, i) => o.c ?? i % 10;
  // Quitar una con los resultados tapados diria cuantos votos tenia: el servidor no deja, y aqui no se ofrece.
  const quitable = (o) => !(e && o.id && e.n > 0 && !e.ve);
  function dibujarOpciones() {
    h.ops(html`${b.ops.map((o, i) => html`<div class="en-escrita" data-k="${o.k}">${o.u ? cara(o.u, 32) : html`<button type="button" class="en-pinta${o.foto || o.f ? ' con' : ''}" data-x="foto" data-i="${i}" aria-label="${o.foto || o.f ? 'Cambiar o quitar la foto' : 'Poner una foto'} de la opción ${i + 1}" style="--c:${COLORES[color(o, i)]}">${o.foto || o.f ? html`<img src="${o.foto?.ver ?? miniatura(o.f, 80)}" alt="">` : icono('foto', 16)}</button>`}
        ${o.u ? html`<b>${nombre(o)}</b>` : html`<input name="o${o.k}" value="${o.t}" maxlength="80" autocomplete="off" enterkeyhint="next" aria-label="Opción ${i + 1}" placeholder="Opción ${i + 1}">`}
        ${quitable(o) && (b.ops.length > 2 || o.u || o.t || o.f || o.foto) && html`<button type="button" class="en-fuera" data-x="fuera" data-i="${i}" aria-label="Quitar la opción ${i + 1}">${icono('cerrar', 16)}</button>`}</div>`)}
      ${b.ops.length < MAX ? html`<div class="en-dos"><button type="button" class="en-anadir" data-x="otra">${icono('mas', 18)}Añadir opción</button><button type="button" class="en-anadir" data-x="personas">${icono('gente', 18)}Personas</button></div>` : html`<p class="en-nota">Caben 20 opciones como mucho.</p>`}
      ${e && e.n > 0 && !e.ve && html`<p class="en-nota">Mientras los resultados estén tapados no se puede quitar una opción: se sabría cuántos votos tenía.</p>`}`);
  }
  const trozo = (k, v, ic, t, no = false) => html`<button type="button" role="radio" data-pon="${k}" data-v="${v}" aria-checked="${String(String(b[k]) === v)}" ${no && 'disabled'}>${ic && icono(ic, 16)}${t}</button>`;
  function dibujar() {
    if (!vivo || !b) return;
    raiz.querySelectorAll('[data-v="todo"], [data-v="ajustes"]').forEach((el) => { if (el.matches('form, [data-h=ajustes]')) el.hidden = el.dataset.v !== vista; });
    h.cab(cabecera(vista === 'ajustes' ? 'Más ajustes' : id ? 'Editar encuesta' : 'Nueva encuesta'));
    dibujarOpciones();
    const c = cierra(), hay = !!e && e.n > 0;
    h.mas(html`<button type="button" class="en-mas" data-x="ajustes"><span><b>Más ajustes</b><small>${[b.varias ? 'Varias respuestas' : 'Una respuesta', b.anonima ? 'Anónima' : 'Con nombre', { siempre: 'Resultados siempre', votar: 'Resultados al votar', cerrar: 'Resultados al cerrar' }[b.ver], b.anaden && 'Otros añaden opciones', c && `Cierra ${cuando(c, true)}`,
      b.todos ? 'Todo el grupo' : `${b.quien.size} personas`].filter(Boolean).join(' · ')}</small></span>${icono('abajo', 20)}</button>`);
    const nivel = e ? VER.indexOf(e.ver) : 9;
    h.ajustes(html`<h2>Respuestas</h2><div class="en-trozos" role="radiogroup" aria-label="Respuestas">${trozo('varias', 'false', 'una', 'Una', hay && e.varias)}${trozo('varias', 'true', 'varias', 'Varias')}</div>
      <h2>Votos</h2><div class="en-trozos" role="radiogroup" aria-label="Votos">${trozo('anonima', 'false', 'gente', 'Con nombre', e?.anonima)}${trozo('anonima', 'true', 'antifaz', 'Anónima', hay && !e.anonima)}</div>
      ${b.anonima && html`<p class="en-nota izq">${ANONIMATO} Los resultados aparecen a partir de tres votos. Una anónima no puede pasar a ser con nombre.</p>`}
      <h2>Resultados</h2><div class="en-trozos" role="radiogroup" aria-label="Resultados">${VER.map((v, i) => trozo('ver', v, '', ['Siempre', 'Al votar', 'Al cerrar'][i], i > nivel))}</div>
      ${b.ver !== 'siempre' && html`<p class="en-nota izq">${b.ver === 'votar' ? 'Cada uno los ve cuando vota.' : c ? `Se ven cuando se cierre, ${cuando(c, true)}, o si la cierras antes.` : 'Sin fecha de cierre: se ven cuando tú la cierres.'}</p>`}
      <button type="button" class="en-conmuta" role="switch" data-x="anaden" aria-checked="${String(b.anaden)}">Otros pueden añadir opciones<i></i></button>
      <h2>Cierre</h2><div class="en-cierres" role="radiogroup" aria-label="Cierre">${[['', 'Sin fecha'], new Date().getHours() < 23 && ['noche', 'Esta noche'], ['manana', 'Mañana']].filter(Boolean).map(([v, t]) => trozo('cierre', v, '', t))}<button type="button" role="radio" data-pon="cierre" data-v="elegir" aria-checked="${String(b.cierre === 'elegir' || b.cierre === 'ya')}">${icono('dia', 16)}${b.dia && (b.cierre === 'elegir' || b.cierre === 'ya') ? cuando(new Date(b.dia), true) : 'Elegir'}</button></div>
      <label class="en-cuando" ${b.cierre !== 'elegir' && b.cierre !== 'ya' ? 'hidden' : ''}><span>Día y hora</span><input type="datetime-local" name="dia" value="${b.dia}" min="${local(new Date())}" aria-label="Día y hora de cierre"></label>${c && b.cierre !== 'elegir' && html`<p class="en-nota izq">Se cierra ${cuando(c, true)}.</p>`}
      <h2>Quién la ve</h2>${sel.pintar()}`);
    pie();
  }

  function personas() {
    const ya = new Set(b.ops.map((o) => o.u).filter(Boolean)), si = new Set(), l = () => gente().filter((p) => p.activo && !ya.has(p.id)).map((p) => p.id);
    if (!l().length) return aviso('Ya están todas las personas.');
    const el = hoja('Personas como opciones', html`<h2>Personas como opciones</h2><p>Salen con su foto de perfil.</p><div data-s></div><button type="button" class="en-boton sol" data-ok></button>`), capa = abrirCapa(el), $s = hueco(el.querySelector('[data-s]')), ok = el.querySelector('[data-ok]');
    const s = selector({ personas: l, si, conNombre: true, cara: (u) => cara(u, 48), cambia: () => ver() }), ver = () => { $s(s.pintar()); ok.textContent = si.size ? `Añadir ${si.size}` : 'Elige alguna'; ok.disabled = !si.size; };
    ver();
    el.addEventListener('click', (x) => {
      if (x.target === el) return capa.cerrar();
      if (s.pulsar(x) || !x.target.closest('[data-ok]')) return;
      const caben = MAX - llenas().length;
      if (si.size > caben) return aviso(caben ? `Solo caben ${caben} más.` : 'Caben 20 opciones como mucho.');
      b.ops = [...b.ops.filter((o) => o.id || o.u || o.t.trim() || o.f || o.foto), ...[...si].map((u) => op({ u, t: nombreDe(u) }))];
      capa.cerrar(); dibujar();
    });
  }
  const soltar = (o) => { if (o.foto) URL.revokeObjectURL(o.foto.ver); };
  async function publicar() {
    if (ocupado || falta()) return;
    const w = b, l = llenas(), gentes = w.todos ? [] : [...w.quien].filter((u) => u !== miId()), c = cierra();
    if (e && !(await confirmarAnterior({ tipo: e.visibilidad, personas: [miId(), ...(e.miembros ?? [])] }, { tipo: w.todos ? 'grupo' : 'personas', personas: [...w.quien] }))) return;
    ocupado = id ? 'Guardando…' : 'Publicando…'; pie();
    try {
      const suben = l.filter((o) => o.foto && !o.u);
      for (const [i, o] of suben.entries()) { ocupado = `Subiendo foto ${i + 1} de ${suben.length}…`; if (vivo) pie(); o.f = await subir(o.foto.blob); soltar(o); o.foto = null; }
      ocupado = id ? 'Guardando…' : 'Publicando…'; if (vivo) pie();
      const d = { id: w.id, pregunta: w.pregunta.trim(), varias: w.varias, anonima: w.anonima, ver: w.ver, anaden: w.anaden, visibilidad: w.todos ? 'grupo' : 'personas', cierra_en: c?.toISOString() ?? null,
        opciones: l.map((o) => ({ ...(o.id && { id: o.id }), ...(o.u ? { u: o.u } : { t: o.t.trim(), f: o.f }), c: color(o, w.ops.indexOf(o)) })) };
      if (!id) { await datos.crear(d, gentes); if (nueva === w) nueva = null; }
      else {
        let r = await datos.editar(id, d, gentes);
        if (r.estado === 'votos') {
          if (!(await confirmar('¿Quitar la opción?', r.votos === 1 ? 'Una persona la ha votado: perderá ese voto y podrá volver a votar.' : `${r.votos} personas la han votado: perderán ese voto y podrán volver a votar.`, 'Quitarla'))) { ocupado = ''; return vivo && pie(); }
          r = await datos.editar(id, d, gentes, true);
        }
      }
      ocupado = '';
      if (vivo) { vivo = false; if (id) atras('#/encuestas', `#/encuestas/${id}`); else reemplazar(`#/encuestas/${w.id}`); }
    } catch (x) { ocupado = ''; aviso(mensaje(x)); if (vivo) { dibujarOpciones(); pie(); } }
  }
  const enfocar = (k) => raiz.querySelector(`[name=o${k}]`)?.focus();
  const otra = () => { if (b.ops.length >= MAX) return; const n = op(); b.ops.push(n); dibujar(); enfocar(n.k); };
  const pulsar = async (ev) => {
    if (ev.target.closest('[data-volver]')) { if (vista === 'ajustes') { vista = 'todo'; dibujar(); return scrollTo(0, 0); } return id ? atras('#/encuestas', `#/encuestas/${id}`) : atras('#/encuestas', '#/encuestas'); }
    if (!b || ocupado || sel.pulsar(ev)) return;
    const t = ev.target.closest('button')?.dataset;
    if (!t) return;
    if (t.pon) {
      b[t.pon] = t.pon === 'varias' || t.pon === 'anonima' ? t.v === 'true' : t.v;
      if (t.v === 'elegir') { b.dia ||= local(alas(1, 21, 0)); }
      dibujar();
      if (t.v === 'elegir') { const c = raiz.querySelector('[name=dia]'); try { c.showPicker(); } catch { c.focus(); } }
      return;
    }
    const i = +t.i, o = b.ops[i];
    if (t.x === 'publicar') return publicar();
    if (t.x === 'ajustes' || t.x === 'listo') { vista = t.x === 'listo' ? 'todo' : 'ajustes'; dibujar(); return scrollTo(0, 0); }
    if (t.x === 'anaden') { b.anaden = !b.anaden; return dibujar(); }
    if (t.x === 'otra') return otra();
    if (t.x === 'personas') return personas();
    if (t.x === 'fuera') { soltar(o); b.ops.splice(i, 1); while (b.ops.length < 2) b.ops.push(op()); return dibujar(); }
    if (t.x === 'foto') {
      try {
        const f = await fotoEditada('encuesta', { quitar: !!(o.foto || o.f) });
        if (!f) return;
        soltar(o); o.foto = f === 'quitar' ? null : { blob: f, ver: URL.createObjectURL(f) }; o.f = null;
        dibujar();
      } catch (x) { aviso(mensaje(x)); }
    }
  };
  const escribir = (ev) => {
    const { name: n, value: v } = ev.target;
    if (n === 'pregunta') { b.pregunta = v.replace(/\n/g, ' '); if (b.pregunta !== v) $p.value = b.pregunta; crece(); return pie(); }
    if (n === 'dia') { b.dia = v; b.cierre = 'elegir'; return pie(); }
    const o = b.ops.find((x) => `o${x.k}` === n);
    if (o) { const habia = !!o.t; o.t = v; if (habia !== !!v) { const donde = ev.target.selectionStart; dibujarOpciones(); const c = raiz.querySelector(`[name=${n}]`); if (c !== ev.target) { c.focus(); c.setSelectionRange(donde, donde); } } pie(); }
  };
  const salirDia = (ev) => { if (ev.target.name === 'dia') dibujar(); };
  // Intro: a la siguiente opcion, y si es la ultima, una mas.
  const tecla = (ev) => {
    if (ev.key !== 'Enter' || ev.isComposing || !/^(o\d+|pregunta)$/.test(ev.target.name ?? '')) return;
    ev.preventDefault();
    const l = b.ops.filter((o) => !o.u), i = l.findIndex((o) => `o${o.k}` === ev.target.name), s = l[i + 1];
    if (s) enfocar(s.k); else if (ev.target.value.trim()) otra();
  };
  const oyen = { click: pulsar, input: escribir, change: salirDia, keydown: tecla, submit: (ev) => ev.preventDefault() };
  for (const [k, f] of Object.entries(oyen)) raiz.addEventListener(k, f);
  const llenar = () => { $p.value = b.pregunta; dibujar(); crece(); };
  if (b) llenar();
  else {
    h.cab(cabecera('Editar encuesta'));
    datos.cargarCache().then(() => datos.traer(id)).then((x) => {
      if (!vivo) return;
      if (!x || !datos.gestiona(x) || datos.cerrada(x)) { if (x && datos.gestiona(x)) aviso('Ya está cerrada: reábrela para cambiarla.'); return reemplazar(x ? `#/encuestas/${id}` : '#/encuestas'); }
      e = x; b = deEncuesta(x); llenar();
    }).catch((x) => { aviso(mensaje(x)); if (vivo) reemplazar(`#/encuestas/${id}`); });
  }
  const baja = alCambiar(() => dibujar());
  return () => { vivo = false; baja(); for (const [k, f] of Object.entries(oyen)) raiz.removeEventListener(k, f); };
}
