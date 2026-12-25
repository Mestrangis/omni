// El contenido de los juegos nuevos (sus botes): meter cosas con aviso de repetidas, corregir y quitar lo de cada cual.
import { html, pintar } from '../../core/html.js';
import { aviso, confirmar } from '../../core/ui.js';
import { mensaje } from '../../core/nube.js';
import { atras } from '../../core/rutas.js';
import * as datos from './datos.js';
import { icono, cabecera, tono as etiquetaTono, ajustar } from './piezas.js';
import { meterEnBote } from './motor.js';
import { JUEGOS } from './nuevos.js';
import { esperar } from '../../core/espera.js';

export const limpia = (t) => t.replace(/^¿?\s*qui[eé]n es m[aá]s probable que\s*/i, '').replace(/^[.…]+\s*/, '').replace(/\?$/, '');
// El primer campo vacio de un formulario: se avisa y se pone el cursor en el. Devuelve si faltaba algo.
export function faltaAlgo(f) {
  const c = [...f.querySelectorAll('input, textarea')].find((x) => !x.value.trim());
  if (!c) return false;
  const nombre = c.closest('.jg-dato')?.querySelector('span')?.firstChild?.textContent.trim();
  aviso(nombre && f.querySelectorAll('input, textarea').length > 1 ? `Falta por rellenar: ${nombre.toLowerCase()}.` : 'Está vacío: escribe algo antes.');
  c.focus();
  return true;
}
const campo = (n, t, ejemplo, max) => html`<label class="jg-dato"><span>${t}</span><input class="az-campo" name="${n}" maxlength="${max}" autocomplete="off" placeholder="${ejemplo}"></label>`;
// De cada bote: como se llama, que se rellena, como se lee y como se escribe en la lista.
export const BOTES = {
  palabras: { uno: 'una palabra', varios: 'palabras', hecho: 'Palabra al bote.', campos: () => campo('t', 'Palabra', 'Un personaje, una cosa, un famoso…', 160), leer: (f) => ({ t: f.t.value }), linea: (e) => html`<b>${e.texto}</b>` },
  preguntas: { uno: 'una pregunta', varios: 'preguntas', hecho: 'Pregunta al bote.', campos: () => html`${campo('t', '¿Quién es más probable que…', 'acabe casándose en Las Vegas', 160)}<div class="az-seg" role="radiogroup" aria-label="Tono">${Object.entries(datos.TONOS).map(([k, v]) => html`<button type="button" data-tono="${k}" aria-pressed="${String(k === 'suave')}">${v}</button>`)}</div>`,
    leer: (f) => ({ t: limpia(f.t.value), tono: f.querySelector('[data-tono][aria-pressed=true]').dataset.tono }), linea: (e) => html`…${e.texto} ${etiquetaTono(e.tono)}` },
  diales: { uno: 'un dial', varios: 'diales', hecho: 'Dial al bote.', campos: () => html`${campo('t', 'Un extremo', 'Cutre', 30)}${campo('der', 'El otro extremo', 'Elegante', 30)}`,
    leer: (f) => ({ t: f.t.value, extra: { der: f.der.value } }), poner: (f, e) => { f.t.value = e.texto; f.der.value = e.extra.der; }, linea: (e) => html`<b>${e.texto}</b> – <b>${e.extra.der}</b>` },
  temas: { uno: 'un tema', varios: 'temas', hecho: 'Tema al bote.', campos: () => html`${campo('t', 'Tema', 'Antojos de madrugada', 50)}<label class="jg-dato"><span>Cosas, una por línea <em data-cuenta></em></span><textarea class="az-campo" name="cosas" rows="8" placeholder="Al menos diez"></textarea></label><p class="az-texto">Con más de diez, cada partida saca diez al azar.</p>`,
    leer: (f) => ({ t: f.t.value, extra: { cosas: f.cosas.value.split('\n').map((x) => x.trim()).filter(Boolean) } }), poner: (f, e) => { f.t.value = e.texto; f.cosas.value = e.extra.cosas.join('\n'); }, linea: (e) => html`<b>${e.texto}</b><small>${e.extra.cosas.length} cosas</small>` },
  contesta: { uno: 'una pregunta', varios: 'preguntas', hecho: 'Pregunta al bote.', campos: () => html`<label class="jg-dato"><span>Pregunta</span><textarea class="az-campo" name="t" rows="3" maxlength="160" placeholder="¿Qué compraría {nombre} con sus últimos diez euros?"></textarea></label><button type="button" class="az-btn linea" data-nombre>${icono('mas', 16)}<span>Poner {nombre}</span></button><p class="az-texto">Donde pongas {nombre} saldrá la persona a la que le toque.</p>`,
    leer: (f) => ({ t: f.t.value, extra: null }), poner: (f, e) => { f.t.value = e.texto; }, linea: (e) => e.texto },
  impostor: { uno: 'una palabra', varios: 'palabras', hecho: 'Palabra al bote.', campos: (cat) => html`${campo('t', 'Palabra', 'Faro', 30)}${campo('parecida', 'Palabra parecida', 'Torre', 30)}${campo('categoria', 'Categoría', 'Lugares', 30)}<div class="jg-chips">${cat.map((c) => html`<button type="button" data-cat="${c}">${c}</button>`)}</div>`,
    leer: (f) => ({ t: f.t.value, extra: { parecida: f.parecida.value, categoria: f.categoria.value } }), poner: (f, e) => { f.t.value = e.texto; f.parecida.value = e.extra.parecida; f.categoria.value = e.extra.categoria; }, linea: (e) => html`<b>${e.texto}</b><small>${e.extra.categoria} · parecida: ${e.extra.parecida}</small>` },
};

export function montar(raiz, bote) {
  const B = BOTES[bote], [j, J] = Object.entries(JUEGOS).find(([, x]) => x.bote === bote);
  let vivo = true, mias = null, tot = null, editando = null, ocupado = false;
  pintar(raiz, html`<div class="pagina az jg">${cabecera(J.nombre, '', 'Atrás')}
    <div class="jg-total"><b class="az-dsp" data-n>…</b><span>${B.varios} en el bote</span></div>
    <form class="az-sec jg-meter" data-meter><h2 class="az-etq" data-tit></h2><div class="az-sec" style="gap:12px" data-campos></div>
      <button class="az-btn oro"><span data-boton></span></button><button type="button" class="az-btn linea" data-dejar hidden><span>Dejarlo como estaba</span></button></form>
    <section class="az-sec" style="gap:8px" data-mias></section><section class="az-sec" style="gap:8px" data-apartadas></section></div>`);
  const $ = (x) => raiz.querySelector(x), form = $('[data-meter]');
  let cats = '';
  function dibujar() {
    if (!vivo) return;
    $('[data-n]').textContent = tot?.[bote] ?? '…';
    $('[data-tit]').textContent = editando ? 'Corregir' : `Mete ${B.uno}`;
    $('[data-boton]').textContent = editando ? 'Guardar' : 'Al bote';
    $('[data-dejar]').hidden = !editando;
    const c = Object.keys(tot?.categorias ?? {}).sort((a, b) => a.localeCompare(b, 'es'));
    if (!form.t || c.join() !== cats) { const antes = form.t ? B.leer(form) : null; cats = c.join(); pintar($('[data-campos]'), B.campos(c)); if (antes) B.poner(form, { texto: antes.t, extra: antes.extra }); }
    pintar($('[data-mias]'), html`<h2 class="az-etq">Lo que has metido tú${mias ? ` · ${mias.length}` : ''}</h2>${!mias ? html`<p class="az-texto">${esperar('poco')}</p>` : !mias.length ? html`<p class="az-texto">Nada todavía. Cada cual solo ve lo suyo y el total.</p>`
      : html`<div class="jg-lista">${mias.map((e) => html`<div><span class="crece jg-linea">${B.linea(e)}${e.apartada_en && html`<small>Apartada: no sale</small>`}</span><button type="button" class="az-cuadro" data-editar="${e.id}" aria-label="Corregir ${e.texto}">${icono('lapiz', 16)}</button><button type="button" class="az-cuadro" data-quitar="${e.id}" aria-label="Quitar ${e.texto}">${icono('papelera', 16)}</button></div>`)}</div>`}`);
    ajustar(raiz);
  }
  const cargar = async () => { try { [tot, mias] = await Promise.all([datos.totales(), datos.mias(bote)]); dibujar(); } catch (e) { if (vivo) aviso(mensaje(e)); } };
  Promise.all([datos.totalesGuardados(), datos.miasGuardadas(bote)]).then(([t, m]) => { if (!mias && t && m) { tot = t; mias = m; dibujar(); } });
  const limpiar = () => { editando = null; form.reset(); contar(); };
  const contar = () => { const c = $('[data-cuenta]'); if (c) { const n = B.leer(form).extra.cosas.length; c.textContent = n ? `· ${n}` : ''; } };
  const enviar = async (e) => {
    e.preventDefault();
    if (ocupado) return;
    if (faltaAlgo(form)) return;
    const x = B.leer(form);
    ocupado = true;
    try {
      if (editando) {
        const r = await datos.editar(editando, x.t, x.extra);
        if (r.estado === 'repetida') aviso('Ya había otra igual en el bote.'); else { aviso('Corregido.'); limpiar(); }
      } else {
        const ha = await meterEnBote(bote, x.t, { extra: x.extra });
        if (ha) aviso(B.hecho);
        if (ha !== null) { const c = form.categoria?.value; limpiar(); if (ha && c) form.categoria.value = c; form.t.focus(); }
      }
      await cargar();
    } catch (z) { aviso(mensaje(z)); } finally { ocupado = false; }
  };
  const pulsar = async (e) => {
    if (e.target.closest('[data-volver]')) return atras('#/juegos', `#/juegos/${j}`);
    const ed = e.target.closest('[data-editar]'), q = e.target.closest('[data-quitar]'), c = e.target.closest('[data-cat]');
    if (c) { form.categoria.value = c.dataset.cat; return; }
    if (e.target.closest('[data-nombre]')) { const a = form.t, i = a.selectionStart ?? a.value.length; a.setRangeText('{nombre}', i, a.selectionEnd ?? i, 'end'); a.focus(); return; }
    if (e.target.closest('[data-dejar]')) { limpiar(); return dibujar(); }
    if (ed) { const x = mias.find((m) => m.id === ed.dataset.editar); editando = x.id; B.poner(form, x); contar(); dibujar(); form.scrollIntoView({ block: 'start', behavior: 'smooth' }); return; }
    if (q && (await confirmar('Quitar del bote', 'Deja de poder salir en los juegos.', 'Quitar', { oscura: true }))) {
      try { await datos.quitar(q.dataset.quitar); if (editando === q.dataset.quitar) limpiar(); await cargar(); } catch (x) { aviso(mensaje(x)); }
    }
  };
  raiz.addEventListener('submit', enviar); raiz.addEventListener('click', pulsar); raiz.addEventListener('input', contar);
  dibujar(); cargar();
  let baja = null; import('./nomola.js').then((m) => { if (vivo) baja = m.montarApartadas($('[data-apartadas]'), bote, cargar); });
  return () => { vivo = false; baja?.(); raiz.removeEventListener('submit', enviar); raiz.removeEventListener('click', pulsar); raiz.removeEventListener('input', contar); };
}
