// Botes de palabras y preguntas: meter cosas (con aviso de repetidas), ver lo tuyo y, el admin, revisarlo todo.
import { html, pintar } from '../../core/html.js';
import { aviso, elegir, confirmar } from '../../core/ui.js';
import { mensaje } from '../../core/nube.js';
import * as gente from '../../core/gente.js';
import { icono as comun } from '../../core/iconos.js';
import { volver } from '../../app.js';
import * as datos from './datos.js';
import { hueco, porLotes } from '../../core/lista.js';
import { icono, cabecera, tono as etiquetaTono, ajustar } from './piezas.js';
import { pila, reemplazar } from '../../core/rutas.js';

const NOMBRE = { palabras: 'Palabras', preguntas: 'Preguntas' };
const seg = (bote, base) => html`<div class="az-seg" role="tablist">${['palabras', 'preguntas'].map((b) => html`<a href="#/juegos/${base}/${b}" data-pestana="#/juegos/${base}" ${b === bote ? html`aria-current="page"` : ''}>${NOMBRE[b]}</a>`)}</div>`;

export function montar(raiz, bote) {
  let vivo = true, tot = null, mias = null, tono = 'suave', ocupado = false, texto = '';
  const pregunta = bote === 'preguntas';
  function dibujar() {
    if (!vivo) return;
    const n = tot?.[bote];
    pintar(raiz, html`<div class="pagina az jg">${cabecera('Los botes', gente.yo()?.es_admin ? html`<a class="az-cuadro" href="#/juegos/revisar/${bote}" aria-label="Revisar todo el bote">${comun('escudo', 18)}</a>` : '')}
      ${seg(bote, 'bote')}
      <div class="jg-total"><b class="az-dsp">${n ?? '…'}</b><span>${pregunta ? 'preguntas' : 'palabras'} en el bote</span>
        ${pregunta && tot && html`<div class="jg-tonos">${Object.keys(datos.TONOS).map((t) => html`<span>${etiquetaTono(t)} ${tot.tonos?.[t] ?? 0}</span>`)}</div>`}</div>
      <form class="az-sec jg-meter" data-meter>
        <h2 class="az-etq">${pregunta ? 'Mete una pregunta' : 'Mete una palabra'}</h2>
        ${pregunta && html`<p class="jg-prefijo">¿Quién es más probable que…</p>`}
        <input class="az-campo" name="t" maxlength="160" autocomplete="off" value="${texto}" placeholder="${pregunta ? 'acabe casándose en Las Vegas' : 'Un personaje, una cosa, un famoso…'}" aria-label="${pregunta ? 'Pregunta' : 'Palabra'}">
        ${pregunta && html`<div class="az-seg" role="radiogroup" aria-label="Tono">${Object.entries(datos.TONOS).map(([k, v]) => html`<button type="button" data-tono="${k}" aria-pressed="${String(k === tono)}">${v}</button>`)}</div>`}
        <button class="az-btn oro" ${ocupado ? 'disabled' : ''}>${icono('mas', 20)}<span>Al bote</span></button></form>
      <section class="az-sec" style="gap:8px"><h2 class="az-etq">Lo que has metido tú${mias ? ` · ${mias.length}` : ''}</h2>
        ${!mias ? html`<p class="az-texto">Cargando…</p>` : !mias.length ? html`<p class="az-texto">Nada todavía. Los demás tampoco verán lo tuyo: solo el total.</p>`
          : html`<div class="jg-lista">${mias.map((e) => html`<div><span class="crece">${pregunta ? `…${e.texto}` : e.texto}${e.tono && html` ${etiquetaTono(e.tono)}`}</span>
            <button type="button" class="az-cuadro" data-quitar="${e.id}" aria-label="Quitar ${e.texto}">${icono('papelera', 16)}</button></div>`)}</div>`}</section></div>`);
    ajustar(raiz);
  }
  const cargar = async () => {
    try { [tot, mias] = await Promise.all([datos.totales(), datos.mias(bote)]); dibujar(); } catch (e) { if (vivo) aviso(mensaje(e)); }
  };
  async function meter(t, forzar = false) {
    const r = await datos.anadir(bote, t, pregunta ? tono : null, forzar);
    if (r.estado === 'repetida') { aviso('Ya estaba en el bote.'); texto = ''; return; }
    if (r.estado === 'parecida') {
      const que = await elegir({ titulo: `¿Es la misma que «${r.texto}»?`, texto: 'Ya hay algo muy parecido en el bote.', oscura: true,
        opciones: [{ id: 'si', nombre: 'Sí, es la misma', clase: 'secundario' }, { id: 'no', nombre: 'No, añádela', clase: 'principal' }] });
      if (que === 'si') { aviso('Pues ya estaba en el bote.'); texto = ''; }
      if (que === 'no') return meter(t, true);
      return;
    }
    texto = '';
    aviso(pregunta ? 'Pregunta al bote.' : 'Palabra al bote.');
  }
  const enviar = async (e) => {
    e.preventDefault();
    const t = e.target.t.value.trim();
    if (!t || ocupado) return;
    texto = t; ocupado = true; dibujar();
    try { await meter(t.replace(/^¿?\s*qui[eé]n es m[aá]s probable que\s*/i, '').replace(/^[.…]+\s*/, '').replace(/\?$/, '')); }
    catch (x) { aviso(mensaje(x)); }
    finally { ocupado = false; await cargar(); raiz.querySelector('[name=t]')?.focus(); }
  };
  const pulsar = async (e) => {
    if (e.target.closest('[data-volver]')) return volver('#/juegos');
    const t = e.target.closest('[data-tono]');
    if (t) { texto = raiz.querySelector('[name=t]').value; tono = t.dataset.tono; return dibujar(); }
    const q = e.target.closest('[data-quitar]');
    if (q && (await confirmar('Quitar del bote', 'Deja de poder salir en los juegos.', 'Quitar', { oscura: true }))) {
      try { await datos.quitar(q.dataset.quitar); await cargar(); } catch (x) { aviso(mensaje(x)); }
    }
  };
  raiz.addEventListener('submit', enviar);
  raiz.addEventListener('click', pulsar);
  dibujar();
  cargar();
  return () => { vivo = false; raiz.removeEventListener('submit', enviar); raiz.removeEventListener('click', pulsar); };
}

// Admin: todo el bote, las posibles repetidas arriba, y fusionar o borrar.
const normal = (t) => t.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, ' ').trim()
  .split(' ').map((p) => p.replace(/^(.{2,})ces$/, '$1z').replace(/^(.{2,}[lnrdj])es$/, '$1').replace(/^(.{3,})s$/, '$1')).join(' ');
function distancia(a, b) {
  if (Math.abs(a.length - b.length) > 3) return 9;
  let p = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const c = [i];
    for (let j = 1; j <= b.length; j++) c[j] = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    p = c;
  }
  return p[b.length];
}
const limite = (n) => (n <= 5 ? 1 : n <= 14 ? 2 : 3);

export function montarAdmin(raiz, bote) {
  const deAdmin = pila.at(-2) === '#/admin';
  let vivo = true, l = null, filtro = '', fundiendo = null, paresDe = null, todos = [], filtrado = '';
  pintar(raiz, html`<div class="pagina az jg">${cabecera('Revisar el bote', '', deAdmin ? 'Panel de admin' : 'Los botes')}${seg(bote, 'revisar')}<div class="jg-hueco"></div>
    <section class="az-sec" style="gap:8px"><h2 class="az-etq"></h2>
      <input class="az-campo" data-filtro placeholder="Buscar" aria-label="Buscar en el bote" autocomplete="off">
      <p class="az-texto">Cargando…</p><div class="jg-lista admin"></div></section></div>`);
  const $seccion = raiz.querySelector('section'), arriba = hueco(raiz.querySelector('.jg-hueco'));
  const fila = (e) => html`<button type="button" class="jg-fila${fundiendo?.id === e.id ? ' marcada' : ''}" data-e="${e.id}"><span class="crece"><b>${e.texto}</b>
      <small>${e.autor ? gente.nombreDe(e.autor) : 'Nadie'} · ${e.veces === 1 ? 'ha salido 1 vez' : `ha salido ${e.veces} veces`}</small></span>${e.tono && etiquetaTono(e.tono)}</button>`;
  const lista = porLotes($seccion.lastElementChild, { plantilla: fila, lote: 30, paso: 15 });
  function dibujar() {
    if (!vivo) return;
    if (gente.yo() && !gente.yo().es_admin) return void reemplazar('#/juegos');
    const f = normal(filtro), vis = (l ?? []).filter((e) => !f || e.n.includes(f));
    // Buscar parecidas compara todas con todas: solo al cambiar el bote, no en cada letra.
    if (l && paresDe !== l) { paresDe = l; todos = []; for (let i = 0; i < l.length && todos.length < 30; i++) for (let j = i + 1; j < l.length; j++) if (distancia(l[i].n, l[j].n) <= limite(Math.min(l[i].n.length, l[j].n.length))) todos.push([l[i], l[j]]); }
    const pares = f ? [] : todos;
    arriba(html`${fundiendo && html`<p class="jg-aviso fijo"><span class="crece"><b>Fusionar «${fundiendo.texto}»</b><small>Toca la que se queda. Esta se quita y su historial pasa a la otra.</small></span><button type="button" class="az-btn nada" style="width:auto" data-cancelar>Cancelar</button></p>`}
      ${pares.length > 0 && html`<section class="az-sec" style="gap:8px"><h2 class="az-etq">Posibles repetidas</h2>${pares.map(([a, b]) => html`<div class="jg-par">${fila(a)}${fila(b)}</div>`)}</section>`}`);
    $seccion.querySelector('h2').textContent = `Todo el bote${l ? ` · ${l.length}` : ''}`;
    $seccion.querySelector('.az-texto').hidden = !!l;
    lista.poner(vis, filtro !== filtrado);
    filtrado = filtro;
  }
  const cargar = async () => {
    try { l = (await datos.todas(bote)).map((e) => ({ ...e, n: normal(e.texto) })); dibujar(); } catch (e) { if (vivo) aviso(mensaje(e)); }
  };
  const pulsar = async (e) => {
    if (e.target.closest('[data-volver]')) return volver(deAdmin ? '#/admin' : '#/juegos/bote/' + bote);
    if (e.target.closest('[data-cancelar]')) { fundiendo = null; return dibujar(); }
    const b = e.target.closest('[data-e]');
    if (!b) return;
    const x = l.find((y) => y.id === b.dataset.e);
    try {
      if (fundiendo) {
        if (fundiendo.id === x.id) { fundiendo = null; return dibujar(); }
        if (!(await confirmar('Fusionar', `Se queda «${x.texto}» y se quita «${fundiendo.texto}».`, 'Fusionar', { oscura: true, peligro: false }))) return;
        await datos.fusionar(x.id, fundiendo.id);
        fundiendo = null;
        return cargar();
      }
      const que = await elegir({ titulo: x.texto, oscura: true, opciones: [{ id: 'fusionar', nombre: 'Fusionar con otra' }, { id: 'borrar', nombre: 'Borrar', clase: 'peligro' }] });
      if (que === 'fusionar') { fundiendo = x; dibujar(); }
      if (que === 'borrar' && (await confirmar('Borrar del bote', `«${x.texto}» no volverá a salir.`, 'Borrar', { oscura: true }))) { await datos.quitar(x.id); cargar(); }
    } catch (y) { aviso(mensaje(y)); }
  };
  const escribir = (e) => {
    if (!e.target.matches('[data-filtro]')) return;
    filtro = e.target.value;
    dibujar();
  };
  raiz.addEventListener('click', pulsar);
  raiz.addEventListener('input', escribir);
  dibujar();
  cargar();
  return () => { vivo = false; lista.fin(); raiz.removeEventListener('click', pulsar); raiz.removeEventListener('input', escribir); };
}

// La parte de Juegos en el panel de admin.
export function filaAdmin(el) {
  pintar(el, html`<section class="bloque"><h2 class="etiqueta">Juegos</h2><div class="panel">
    <a class="fila" href="#/juegos/revisar/palabras">${comun('editar', 20)}<span class="crece">Bote de palabras<small>Fusionar o borrar repetidas</small></span>${comun('adelante', 16)}</a>
    <a class="fila" href="#/juegos/revisar/preguntas">${comun('editar', 20)}<span class="crece">Bote de preguntas<small>Fusionar o borrar repetidas</small></span>${comun('adelante', 16)}</a></div></section>`);
  return () => {};
}
